from datetime import datetime
from pydantic import BaseModel


class RepoCreate(BaseModel):
    name: str
    github_url: str
    owner_name: str


class RepoResponse(BaseModel):
    id: str
    name: str
    github_url: str
    owner_name: str
    is_indexed: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ContextChunk(BaseModel):
    text: str
    file_path: str
    start_line: int
    end_line: int
    language: str
    distance: float | None = None


class ContextResponse(BaseModel):
    repo_id: str
    query: str
    chunks: list[ContextChunk]
