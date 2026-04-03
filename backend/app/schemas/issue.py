from datetime import datetime
from pydantic import BaseModel
from app.models.issue import IssueType, IssueStatus


class IssueCreate(BaseModel):
    repo_id: str
    title: str
    description: str
    issue_type: IssueType
    bounty: int = 0
    github_token: str | None = None  # forwarded from NextAuth session to create real GitHub issue


class IssueStatusUpdate(BaseModel):
    status: IssueStatus


class IssueResponse(BaseModel):
    id: str
    repo_id: str
    title: str
    description: str
    issue_type: IssueType
    bounty: int
    status: IssueStatus
    context_pages: list
    github_issue_url: str | None = None
    github_issue_number: int | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
