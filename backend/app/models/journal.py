"""Trade Journal ORM model."""

import uuid
from datetime import datetime, timezone

from backend.app.models.core import Base
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TradeJournalEntry(Base):
    __tablename__ = "trade_journal_entries"
    __table_args__ = (UniqueConstraint("user_id", "order_id", name="uq_trade_journal_user_order"),)

    id = Column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    order_id = Column(String(64), ForeignKey("paper_orders.id", ondelete="CASCADE"), nullable=False, index=True)
    thesis = Column(Text, nullable=True)
    strategy_type = Column(String(32), nullable=True)
    confidence_level = Column(Integer, nullable=True)
    pre_trade_notes = Column(Text, nullable=True)
    reflection = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)
