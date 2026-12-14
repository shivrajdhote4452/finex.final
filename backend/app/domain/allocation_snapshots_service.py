"""Daily Portfolio Allocation Snapshot Capture & History Reader."""

import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

from backend.app.models.allocation_snapshot import AllocationSnapshot
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

IST_TZ = timezone(timedelta(hours=5, minutes=30))


def ist_today(now: Optional[datetime] = None) -> date:
    """Return the current calendar date in Asia/Kolkata (IST)."""
    ref = now or datetime.now(timezone.utc)
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=timezone.utc)
    return ref.astimezone(IST_TZ).date()


async def capture_daily_snapshot_if_missing(
    db: AsyncSession,
    user_id: str,
    *,
    cash_balance: Decimal,
    holdings: List[Dict[str, Any]],
    quotes: Dict[str, Any],
    snapshot_date: Optional[date] = None,
) -> bool:
    """Opportunistically capture one allocation snapshot per user per IST day.

    Returns True if a new snapshot was inserted, False if one already existed.
    """
    target_date = snapshot_date or ist_today()

    existing = (
        await db.execute(
            select(AllocationSnapshot.id).where(
                AllocationSnapshot.user_id == user_id,
                AllocationSnapshot.snapshot_date == target_date,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        return False

    equity_value = Decimal("0.00")
    max_holding_val = Decimal("0.00")
    holdings_count = 0

    for h in holdings:
        qty = Decimal(str(h.get("quantity", 0)))
        if qty <= 0:
            continue
        holdings_count += 1
        sym = str(h.get("symbol", "")).upper()
        q = quotes.get(sym)
        price_val = None
        if isinstance(q, dict):
            price_val = q.get("price")
        elif q is not None and hasattr(q, "price"):
            price_val = q.price
        if price_val is None:
            return False
        price_dec = Decimal(str(price_val))
        if price_dec <= Decimal("0"):
            return False
        val = qty * price_dec
        equity_value += val
        if val > max_holding_val:
            max_holding_val = val

    total_value = cash_balance + equity_value
    if total_value > Decimal("0"):
        equity_weight_pct = float((equity_value / total_value) * Decimal("100"))
        cash_weight_pct = float((cash_balance / total_value) * Decimal("100"))
    else:
        equity_weight_pct = 0.0
        cash_weight_pct = 100.0 if cash_balance > Decimal("0") else 0.0

    top_holding_pct = float((max_holding_val / equity_value) * Decimal("100")) if equity_value > Decimal("0") else None

    row = AllocationSnapshot(
        id=f"snap-{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        snapshot_date=target_date,
        cash_balance=cash_balance,
        equity_value=equity_value,
        total_value=total_value,
        equity_weight_pct=round(equity_weight_pct, 2),
        cash_weight_pct=round(cash_weight_pct, 2),
        top_holding_pct=round(top_holding_pct, 2) if top_holding_pct is not None else None,
        holdings_count=holdings_count,
        created_at=datetime.now(timezone.utc),
    )
    try:
        async with db.begin_nested():
            db.add(row)
            await db.flush()
        await db.commit()
        return True
    except IntegrityError:
        return False


async def get_allocation_history(
    db: AsyncSession,
    user_id: str,
    limit: int = 90,
) -> Optional[List[Dict[str, Any]]]:
    """Return the user's last `limit` snapshots ascending, or None if fewer than 2 exist."""
    stmt = (
        select(AllocationSnapshot)
        .where(AllocationSnapshot.user_id == user_id)
        .order_by(AllocationSnapshot.snapshot_date.desc())
        .limit(max(1, min(limit, 365)))
    )
    rows = list((await db.execute(stmt)).scalars().all())
    if len(rows) < 2:
        return None
    rows.reverse()
    return [
        {
            "date": r.snapshot_date.isoformat(),
            "cash_weight_pct": round(float(r.cash_weight_pct), 2),
            "equity_weight_pct": round(float(r.equity_weight_pct), 2),
            "total_value": float(r.total_value),
        }
        for r in rows
    ]
