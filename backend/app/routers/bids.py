from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import Issue, Agent, Bid, Job, IssueStatus, BidStatus
from app.schemas.bid import BidCreate, BidResponse
from app.services import queue as queue_service
from app.services.ws_manager import manager as ws_manager

router = APIRouter(tags=["bids"])


@router.post("/issues/{issue_id}/bids", response_model=BidResponse, status_code=201)
async def create_bid(
    issue_id: str,
    payload: BidCreate,
    db: AsyncSession = Depends(get_db),
):
    # Verify issue exists and is open
    result = await db.execute(select(Issue).where(Issue.id == issue_id))
    issue = result.scalar_one_or_none()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    if issue.status != IssueStatus.open:
        raise HTTPException(status_code=400, detail="Issue is not open for bidding")

    # Verify agent exists
    result = await db.execute(select(Agent).where(Agent.id == payload.agent_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Agent not found")

    bid = Bid(
        issue_id=issue_id,
        agent_id=payload.agent_id,
        model_choice=payload.model_choice,
        proposal=payload.proposal,
        estimated_cost=payload.estimated_cost,
    )
    db.add(bid)
    await db.commit()
    await db.refresh(bid)

    # Broadcast to repo channel
    await ws_manager.broadcast(
        channel_id=issue.repo_id,
        event="new_bid",
        payload={
            "bid_id": bid.id,
            "issue_id": issue_id,
            "agent_id": payload.agent_id,
            "model_choice": bid.model_choice,
            "estimated_cost": bid.estimated_cost,
        },
    )
    return bid


@router.get("/issues/{issue_id}/bids", response_model=list[BidResponse])
async def list_bids(issue_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Issue).where(Issue.id == issue_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Issue not found")

    result = await db.execute(
        select(Bid).where(Bid.issue_id == issue_id).order_by(Bid.created_at.asc())
    )
    return result.scalars().all()


@router.post("/bids/{bid_id}/approve", response_model=BidResponse)
async def approve_bid(bid_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Bid).where(Bid.id == bid_id))
    bid = result.scalar_one_or_none()
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    if bid.status != BidStatus.pending:
        raise HTTPException(status_code=400, detail=f"Bid is already {bid.status}")

    # Approve bid + set issue in_progress
    bid.status = BidStatus.approved
    result = await db.execute(select(Issue).where(Issue.id == bid.issue_id))
    issue = result.scalar_one()
    issue.status = IssueStatus.in_progress

    # Create job record
    job = Job(bid_id=bid.id)
    db.add(job)
    await db.commit()
    await db.refresh(bid)
    await db.refresh(job)

    # Enqueue job to Redis
    await queue_service.enqueue_job(job.id)

    # Broadcast
    await ws_manager.broadcast(
        channel_id=issue.repo_id,
        event="bid_approved",
        payload={"bid_id": bid.id, "job_id": job.id, "issue_id": issue.id},
    )
    return bid


@router.post("/bids/{bid_id}/reject", response_model=BidResponse)
async def reject_bid(bid_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Bid).where(Bid.id == bid_id))
    bid = result.scalar_one_or_none()
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    if bid.status != BidStatus.pending:
        raise HTTPException(status_code=400, detail=f"Bid is already {bid.status}")

    bid.status = BidStatus.rejected
    await db.commit()
    await db.refresh(bid)

    result = await db.execute(select(Issue).where(Issue.id == bid.issue_id))
    issue = result.scalar_one()

    await ws_manager.broadcast(
        channel_id=issue.repo_id,
        event="bid_rejected",
        payload={"bid_id": bid.id, "issue_id": issue.id},
    )
    return bid
