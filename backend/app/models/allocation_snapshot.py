"""SQLAlchemy model for daily portfolio allocation snapshots."""

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional

from backend.app.models.core import Base
from sqlalchemy import Date, DateTime, Float, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column


class AllocationSnapshot(Base):
    __tablename__ = "allocation_snapshots"
    __table_args__ = (
        UniqueConstraint("user_id", "snapshot_date", name="uq_allocation_snapshots_user_date"),
        Index("ix_allocation_snapshots_user_id", "user_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    snapshot_date: Mapped[date] = mapped_column(Date, nullable=False)
    cash_balance: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    equity_value: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    total_value: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    equity_weight_pct: Mapped[float] = mapped_column(Float, nullable=False)
    cash_weight_pct: Mapped[float] = mapped_column(Float, nullable=False)
    top_holding_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    holdings_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
