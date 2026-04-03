import uuid
from datetime import datetime, timezone

from sqlalchemy import String, Boolean, DateTime, ForeignKey, Text, JSON, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.database import Base


class SolutionStatus(str, enum.Enum):
    pending_review = "pending_review"
    approved = "approved"
    rejected = "rejected"


class Solution(Base):
    __tablename__ = "solutions"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    bid_id: Mapped[str] = mapped_column(String, ForeignKey("bids.id"), nullable=False, unique=True)
    patch_diff: Mapped[str] = mapped_column(Text, nullable=False)
    armoriq_report: Mapped[dict] = mapped_column(JSON, default=dict)
    armoriq_passed: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[SolutionStatus] = mapped_column(SAEnum(SolutionStatus), default=SolutionStatus.pending_review)
    owner_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    bid: Mapped["Bid"] = relationship("Bid", back_populates="solution")
