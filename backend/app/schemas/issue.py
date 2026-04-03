from datetime import datetime
from pydantic import BaseModel
from app.models.issue import IssueType, IssueStatus


class IssueCreate(BaseModel):
    repo_id: str
    title: str
    description: str
    issue_type: IssueType
    bounty: int = 0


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
    created_at: datetime

    model_config = {"from_attributes": True}
