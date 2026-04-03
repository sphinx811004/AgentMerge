import uuid
from datetime import datetime, timezone

from sqlalchemy import String, Integer, DateTime, ForeignKey, JSON, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.database import Base


class IssueType(str, enum.Enum):
    bug = "bug"
    feature = "feature"
    architecture = "architecture"


class IssueStatus(str, enum.Enum):
    open = "open"
    in_progress = "in_progress"
    resolved = "resolved"
    closed = "closed"


class Issue(Base):
    __tablename__ = "issues"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    repo_id: Mapped[str] = mapped_column(String, ForeignKey("repos.id"), nullable=False)
    title: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(String, nullable=False)
    issue_type: Mapped[IssueType] = mapped_column(SAEnum(IssueType), nullable=False)
    bounty: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[IssueStatus] = mapped_column(SAEnum(IssueStatus), default=IssueStatus.open)
    context_pages: Mapped[list] = mapped_column(JSON, default=list)
    github_issue_url: Mapped[str | None] = mapped_column(String, nullable=True)
    github_issue_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    repo: Mapped["Repo"] = relationship("Repo", back_populates="issues")
    bids: Mapped[list["Bid"]] = relationship("Bid", back_populates="issue")
