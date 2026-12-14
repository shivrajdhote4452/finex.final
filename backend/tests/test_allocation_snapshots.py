"""Tests for daily portfolio allocation snapshots and analytics history."""

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from backend.app.domain.allocation_snapshots_service import (
    capture_daily_snapshot_if_missing,
    get_allocation_history,
    ist_today,
)
from backend.app.models.core import Base, User
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine


def test_ist_today_boundary():
    # 2026-12-14 18:29 UTC == 2026-12-14 23:59 IST
    assert ist_today(datetime(2026, 12, 14, 18, 29, tzinfo=timezone.utc)) == date(2026, 12, 14)
    # 2026-12-14 18:30 UTC == 2026-12-15 00:00 IST
    assert ist_today(datetime(2026, 12, 14, 18, 30, tzinfo=timezone.utc)) == date(2026, 12, 15)


@pytest.mark.asyncio
async def test_allocation_snapshot_capture_idempotency_and_history():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    user_a = f"usr-snap-a-{uuid.uuid4().hex[:8]}"
    user_b = f"usr-snap-b-{uuid.uuid4().hex[:8]}"

    async with session_factory() as db:
        db.add(
            User(id=user_a, email=f"{user_a}@example.com", provider_subject=user_a, password_hash="x", is_active=True)
        )
        db.add(
            User(id=user_b, email=f"{user_b}@example.com", provider_subject=user_b, password_hash="x", is_active=True)
        )
        await db.commit()

        # Empty portfolio snapshot (all cash) on day 1
        created1 = await capture_daily_snapshot_if_missing(
            db,
            user_a,
            cash_balance=Decimal("100000"),
            holdings=[],
            quotes={},
            snapshot_date=date(2026, 12, 13),
        )
        assert created1 is True

        # Second load same day -> idempotent, no duplicate
        dup = await capture_daily_snapshot_if_missing(
            db,
            user_a,
            cash_balance=Decimal("100000"),
            holdings=[],
            quotes={},
            snapshot_date=date(2026, 12, 13),
        )
        assert dup is False

        # Fewer than 2 snapshots -> None
        assert await get_allocation_history(db, user_a) is None

        # Day 2 with holdings
        created2 = await capture_daily_snapshot_if_missing(
            db,
            user_a,
            cash_balance=Decimal("50000"),
            holdings=[{"symbol": "RELIANCE", "quantity": 20}],
            quotes={"RELIANCE": {"price": 2500}},
            snapshot_date=date(2026, 12, 14),
        )
        assert created2 is True

        history_a = await get_allocation_history(db, user_a)
        assert history_a is not None
        assert len(history_a) == 2
        assert history_a[0]["date"] == "2026-12-13"
        assert history_a[0]["cash_weight_pct"] == 100.0
        assert history_a[1]["date"] == "2026-12-14"
        assert history_a[1]["equity_weight_pct"] == 50.0
        assert history_a[1]["cash_weight_pct"] == 50.0
        assert history_a[1]["total_value"] == 100000.0

        # Unpriced holding -> skip capture, return False
        unpriced = await capture_daily_snapshot_if_missing(
            db,
            user_a,
            cash_balance=Decimal("50000"),
            holdings=[{"symbol": "TCS", "quantity": 5}],
            quotes={},
            snapshot_date=date(2026, 12, 15),
        )
        assert unpriced is False

        # Cross-user isolation
        assert await get_allocation_history(db, user_b) is None

    await engine.dispose()
