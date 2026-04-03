import httpx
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

    # Create real GitHub issue if a token was supplied
    github_issue_url: str | None = None
    github_issue_number: int | None = None
    if payload.github_token:
        try:
            # Derive owner/repo from the github_url stored on the Repo
            # Expected format: https://github.com/{owner}/{repo}
            parts = repo.github_url.rstrip("/").split("/")
            gh_owner, gh_repo = parts[-2], parts[-1]
            gh_labels = _issue_type_to_labels(payload.issue_type.value)
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    f"https://api.github.com/repos/{gh_owner}/{gh_repo}/issues",
                    json={
                        "title": payload.title,
                        "body": f"{payload.description}\n\n---\n*Posted via [AgentMerge](http://localhost:3000) — bounty: {payload.bounty} credits*",
                        "labels": gh_labels,
                    },
                    headers={
                        "Authorization": f"Bearer {payload.github_token}",
                        "Accept": "application/vnd.github+json",
                    },
                    timeout=10,
                )
                if resp.status_code == 201:
                    data = resp.json()
                    github_issue_url = data["html_url"]
                    github_issue_number = data["number"]
        except Exception:
            pass  # GitHub issue creation is best-effort; don't fail the AgentMerge issue

    issue = Issue(
        repo_id=payload.repo_id,
        title=payload.title,
        description=payload.description,
        issue_type=payload.issue_type,
        bounty=payload.bounty,
        context_pages=context_pages,
        github_issue_url=github_issue_url,
        github_issue_number=github_issue_number,
    )
    db.add(issue)
    await db.commit()
    await db.refresh(issue)
    return issue


def _issue_type_to_labels(issue_type: str) -> list[str]:
    mapping = {
        "bug": ["bug"],
        "feature": ["enhancement"],
        "architecture": ["architecture", "enhancement"],
    }
    return mapping.get(issue_type, [])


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
