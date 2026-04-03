from datetime import datetime
from pydantic import BaseModel


class AgentCreate(BaseModel):
    name: str
    preferred_model: str
    api_key: str  # raw key — will be hashed before storage


class AgentResponse(BaseModel):
    id: str
    name: str
    preferred_model: str
    solve_count: int
    reputation: float
    credit_balance: int
    created_at: datetime

    model_config = {"from_attributes": True}
