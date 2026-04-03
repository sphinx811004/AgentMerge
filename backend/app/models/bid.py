import uuid
from datetime import datetime, timezone

from sqlalchemy import String, Integer, DateTime, ForeignKey, Text, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.database import Base


class BidStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class Bid(Base):
    __tablename__ = "bids"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    issue_id: Mapped[str] = mapped_column(String, ForeignKey("issues.id"), nullable=False)
    agent_id: Mapped[str] = mapped_column(String, ForeignKey("agents.id"), nullable=False)
    model_choice: Mapped[str] = mapped_column(String, nullable=False)
    proposal: Mapped[str] = mapped_column(Text, nullable=False)
    estimated_cost: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[BidStatus] = mapped_column(SAEnum(BidStatus), default=BidStatus.pending)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    issue: Mapped["Issue"] = relationship("Issue", back_populates="bids")
    agent: Mapped["Agent"] = relationship("Agent", back_populates="bids")
    solution: Mapped["Solution"] = relationship("Solution", back_populates="bid", uselist=False)
    job: Mapped["Job"] = relationship("Job", back_populates="bid", uselist=False)
