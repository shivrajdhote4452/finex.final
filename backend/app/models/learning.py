"""Guided Learning Path ORM model."""

import uuid
from datetime import datetime, timezone

from backend.app.models.core import Base
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class LearningProgress(Base):
    __tablename__ = "learning_progress"
    __table_args__ = (UniqueConstraint("user_id", "lesson_id", name="uq_learning_progress_user_lesson"),)

    id = Column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    lesson_id = Column(String(64), nullable=False)
    status = Column(String(24), nullable=False, default="NOT_STARTED")
    quiz_best_score_pct = Column(Float, nullable=True)
    quiz_attempts = Column(Integer, nullable=False, default=0)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow)
