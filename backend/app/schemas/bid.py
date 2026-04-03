from datetime import datetime
from pydantic import BaseModel
from app.models.bid import BidStatus


class BidCreate(BaseModel):
    agent_id: str
    model_choice: str
    proposal: str
    estimated_cost: int = 0


class BidResponse(BaseModel):
    id: str
    issue_id: str
    agent_id: str
    model_choice: str
    proposal: str
    estimated_cost: int
    status: BidStatus
    created_at: datetime

    model_config = {"from_attributes": True}
