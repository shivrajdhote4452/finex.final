"""Trade Journal API Router (owner-scoped, plain-text notes)."""

from datetime import datetime, timezone
from typing import Literal, Optional

from backend.app.core.envelope import create_response_envelope
from backend.app.database import get_db
from backend.app.models.journal import TradeJournalEntry
from backend.app.models.paper_trading import PaperOrder
from backend.app.routers.auth import extract_authenticated_user_id, get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/journal", tags=["Trade Journal"])

StrategyType = Literal["LEARNING", "DIVERSIFICATION", "CHART_PRACTICE", "SIMULATION", "OTHER"]


def _clean_optional_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


class TradeJournalUpsertRequest(BaseModel):
    thesis: Optional[str] = Field(None, max_length=1000)
    strategy_type: Optional[StrategyType] = None
    confidence_level: Optional[int] = Field(None, ge=1, le=5)
    pre_trade_notes: Optional[str] = Field(None, max_length=2000)
    reflection: Optional[str] = Field(None, max_length=2000)

    @field_validator("thesis", "pre_trade_notes", "reflection", mode="before")
    @classmethod
    def normalize_text(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        if not isinstance(v, str):
            raise ValueError("must be a string")
        return _clean_optional_text(v)

    @model_validator(mode="after")
    def reject_empty_entry(self) -> "TradeJournalUpsertRequest":
        if (
            self.thesis is None
            and self.strategy_type is None
            and self.confidence_level is None
            and self.pre_trade_notes is None
            and self.reflection is None
        ):
            raise ValueError("At least one journal field must be provided")
        return self


def _serialize_entry(entry: TradeJournalEntry) -> dict:
    return {
        "id": entry.id,
        "order_id": entry.order_id,
        "thesis": entry.thesis,
        "strategy_type": entry.strategy_type,
        "confidence_level": entry.confidence_level,
        "pre_trade_notes": entry.pre_trade_notes,
        "reflection": entry.reflection,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
        "updated_at": entry.updated_at.isoformat() if entry.updated_at else None,
    }


async def _require_owned_order(db: AsyncSession, user_id: str, order_id: str) -> PaperOrder:
    stmt = select(PaperOrder).where(PaperOrder.id == order_id, PaperOrder.user_id == user_id)
    result = await db.execute(stmt)
    order = result.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.get("/entries")
async def list_my_journal_entries(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    total_stmt = select(func.count()).select_from(TradeJournalEntry).where(TradeJournalEntry.user_id == user_id)
    total = int((await db.execute(total_stmt)).scalar_one() or 0)

    stmt = (
        select(TradeJournalEntry)
        .where(TradeJournalEntry.user_id == user_id)
        .order_by(TradeJournalEntry.updated_at.desc())
        .limit(limit)
        .offset(offset)
    )
    entries = (await db.execute(stmt)).scalars().all()
    return create_response_envelope(
        data={"items": [_serialize_entry(e) for e in entries], "total": total, "limit": limit, "offset": offset},
        correlation_id=cid,
    )


@router.get("/entries/by-order/{order_id}")
async def get_journal_entry_by_order(
    request: Request,
    order_id: str,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    await _require_owned_order(db, user_id, order_id)

    stmt = select(TradeJournalEntry).where(
        TradeJournalEntry.user_id == user_id,
        TradeJournalEntry.order_id == order_id,
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=404, detail="Journal entry not found")
    return create_response_envelope(data=_serialize_entry(entry), correlation_id=cid)


@router.put("/entries/by-order/{order_id}")
async def upsert_journal_entry_by_order(
    request: Request,
    order_id: str,
    payload: TradeJournalUpsertRequest,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    await _require_owned_order(db, user_id, order_id)

    now = datetime.now(timezone.utc)
    stmt = select(TradeJournalEntry).where(
        TradeJournalEntry.user_id == user_id,
        TradeJournalEntry.order_id == order_id,
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        existing.thesis = payload.thesis
        existing.strategy_type = payload.strategy_type
        existing.confidence_level = payload.confidence_level
        existing.pre_trade_notes = payload.pre_trade_notes
        existing.reflection = payload.reflection
        existing.updated_at = now
        await db.commit()
        await db.refresh(existing)
        return create_response_envelope(data=_serialize_entry(existing), correlation_id=cid)

    entry = TradeJournalEntry(
        user_id=user_id,
        order_id=order_id,
        thesis=payload.thesis,
        strategy_type=payload.strategy_type,
        confidence_level=payload.confidence_level,
        pre_trade_notes=payload.pre_trade_notes,
        reflection=payload.reflection,
        created_at=now,
        updated_at=now,
    )
    db.add(entry)
    try:
        await db.commit()
        await db.refresh(entry)
        return create_response_envelope(data=_serialize_entry(entry), correlation_id=cid)
    except IntegrityError:
        await db.rollback()
        existing = (await db.execute(stmt)).scalar_one_or_none()
        if existing is None:
            raise
        existing.thesis = payload.thesis
        existing.strategy_type = payload.strategy_type
        existing.confidence_level = payload.confidence_level
        existing.pre_trade_notes = payload.pre_trade_notes
        existing.reflection = payload.reflection
        existing.updated_at = now
        await db.commit()
        await db.refresh(existing)
        return create_response_envelope(data=_serialize_entry(existing), correlation_id=cid)


@router.delete("/entries/by-order/{order_id}")
async def delete_journal_entry_by_order(
    request: Request,
    order_id: str,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    await _require_owned_order(db, user_id, order_id)

    stmt = select(TradeJournalEntry).where(
        TradeJournalEntry.user_id == user_id,
        TradeJournalEntry.order_id == order_id,
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=404, detail="Journal entry not found")

    await db.delete(entry)
    await db.commit()
    return create_response_envelope(data={"deleted": True, "order_id": order_id}, correlation_id=cid)
