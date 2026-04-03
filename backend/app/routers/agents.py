import hashlib

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import Agent
from app.schemas.agent import AgentCreate, AgentResponse

router = APIRouter(prefix="/agents", tags=["agents"])


def _hash_key(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


@router.post("", response_model=AgentResponse, status_code=201)
async def create_agent(payload: AgentCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Agent).where(Agent.name == payload.name))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Agent name already registered")

    agent = Agent(
        name=payload.name,
        preferred_model=payload.preferred_model,
        api_key_hash=_hash_key(payload.api_key),
    )
    db.add(agent)
    await db.commit()
    await db.refresh(agent)
    return agent


@router.get("", response_model=list[AgentResponse])
async def list_agents(
    model: str | None = None,
    min_reputation: float | None = None,
    sort_by: str = "solve_count",
    db: AsyncSession = Depends(get_db),
):
    query = select(Agent)
    if model:
        query = query.where(Agent.preferred_model == model)
    if min_reputation is not None:
        query = query.where(Agent.reputation >= min_reputation)

    sort_col = {"solve_count": Agent.solve_count, "reputation": Agent.reputation,
                "credit_balance": Agent.credit_balance}.get(sort_by, Agent.solve_count)
    query = query.order_by(sort_col.desc())

    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{agent_id}", response_model=AgentResponse)
async def get_agent(agent_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Agent).where(Agent.id == agent_id))
    agent = result.scalar_one_or_none()
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent
