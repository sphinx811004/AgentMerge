from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import Repo
from app.schemas.repo import RepoCreate, RepoResponse, ContextResponse, ContextChunk
from app.services import indexer as indexer_service

router = APIRouter(prefix="/repos", tags=["repos"])


async def _run_indexing(repo_id: str, github_url: str, db: AsyncSession) -> None:
    """Background task: index repo then mark it as indexed in DB."""
    try:
        await indexer_service.index_repo(repo_id, github_url)
        result = await db.execute(select(Repo).where(Repo.id == repo_id))
        repo = result.scalar_one_or_none()
        if repo:
            repo.is_indexed = True
            await db.commit()
    except Exception as exc:
        # Log but don't crash — owner can retry via POST /repos/{id}/index
        print(f"[indexer] failed for repo {repo_id}: {exc}")


@router.post("", response_model=RepoResponse, status_code=201)
async def create_repo(payload: RepoCreate, db: AsyncSession = Depends(get_db)):
    repo = Repo(
        name=payload.name,
        github_url=payload.github_url,
        owner_name=payload.owner_name,
    )
    db.add(repo)
    await db.commit()
    await db.refresh(repo)
    return repo


@router.get("", response_model=list[RepoResponse])
async def list_repos(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Repo).order_by(Repo.created_at.desc()))
    return result.scalars().all()


@router.get("/{repo_id}", response_model=RepoResponse)
async def get_repo(repo_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Repo).where(Repo.id == repo_id))
    repo = result.scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=404, detail="Repo not found")
    return repo


@router.post("/{repo_id}/index", status_code=202)
async def trigger_index(
    repo_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Repo).where(Repo.id == repo_id))
    repo = result.scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=404, detail="Repo not found")

    background_tasks.add_task(_run_indexing, repo_id, repo.github_url, db)
    return {"status": "indexing_started", "repo_id": repo_id}


@router.get("/{repo_id}/context", response_model=ContextResponse)
async def get_context(
    repo_id: str,
    query: str,
    n: int = 8,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Repo).where(Repo.id == repo_id))
    repo = result.scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=404, detail="Repo not found")
    if not repo.is_indexed:
        raise HTTPException(status_code=400, detail="Repo is not indexed yet. POST /repos/{id}/index first.")

    chunks = indexer_service.query_index(repo_id, query, n_results=n)
    return ContextResponse(
        repo_id=repo_id,
        query=query,
        chunks=[ContextChunk(**c) for c in chunks],
    )
