from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import Repo, Issue, IssueStatus
from app.schemas.issue import IssueCreate, IssueStatusUpdate, IssueResponse
from app.services import indexer as indexer_service

router = APIRouter(prefix="/issues", tags=["issues"])


@router.post("", response_model=IssueResponse, status_code=201)
async def create_issue(payload: IssueCreate, db: AsyncSession = Depends(get_db)):
    # Verify repo exists
    result = await db.execute(select(Repo).where(Repo.id == payload.repo_id))
    repo = result.scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=404, detail="Repo not found")

    # Auto-attach context pages if repo is indexed
    context_pages: list = []
    if repo.is_indexed:
        try:
            chunks = indexer_service.query_index(payload.repo_id, payload.description, n_results=8)
            context_pages = chunks
        except Exception:
            pass  # don't fail issue creation if context retrieval errors

    issue = Issue(
        repo_id=payload.repo_id,
        title=payload.title,
        description=payload.description,
        issue_type=payload.issue_type,
        bounty=payload.bounty,
        context_pages=context_pages,
    )
    db.add(issue)
    await db.commit()
    await db.refresh(issue)
    return issue


@router.get("", response_model=list[IssueResponse])
async def list_issues(
    status: IssueStatus | None = None,
    repo_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
):
    query = select(Issue).order_by(Issue.created_at.desc()).limit(limit).offset(offset)
    if status:
        query = query.where(Issue.status == status)
    if repo_id:
        query = query.where(Issue.repo_id == repo_id)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{issue_id}", response_model=IssueResponse)
async def get_issue(issue_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Issue).where(Issue.id == issue_id))
    issue = result.scalar_one_or_none()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    return issue


@router.patch("/{issue_id}", response_model=IssueResponse)
async def update_issue_status(
    issue_id: str,
    payload: IssueStatusUpdate,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Issue).where(Issue.id == issue_id))
    issue = result.scalar_one_or_none()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    issue.status = payload.status
    await db.commit()
    await db.refresh(issue)
    return issue
