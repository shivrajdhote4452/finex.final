"""Tests for Module 2: Live WebSocket Price-Alert One-Shot Idempotency."""

import uuid
from decimal import Decimal

import pytest
from backend.app.database import AsyncSessionLocal
from backend.app.domain.alerts_service import _LIVE_EVAL_THROTTLE, evaluate_live_price_tick
from backend.app.models.alerts import AlertRule
from backend.app.models.core import User
from backend.app.routers.auth import hash_password


@pytest.mark.asyncio
async def test_live_tick_triggers_alert_exactly_once():
    uid = f"usr-live-alert-{uuid.uuid4().hex[:6]}"
    rule_id = str(uuid.uuid4())
    _LIVE_EVAL_THROTTLE.clear()

    async with AsyncSessionLocal() as session:
        session.add(
            User(
                id=uid,
                email=f"{uid}@example.com",
                provider="email",
                provider_subject=f"sub-{uid}",
                password_hash=hash_password("StrongPass!123"),
                is_active=True,
                is_verified=True,
            )
        )
        session.add(
            AlertRule(
                id=rule_id,
                user_id=uid,
                rule_type="PRICE_ABOVE",
                symbol="RELIANCE",
                comparison_operator=">=",
                threshold_value=Decimal("1350.00"),
                threshold_unit="INR",
                cooldown_minutes=60,
                is_active=True,
            )
        )
        await session.commit()

        # First tick crossing threshold -> fires once for our rule
        events_1 = await evaluate_live_price_tick("RELIANCE", 1360.0, session, throttle_seconds=0.0)
        my_events_1 = [e for e in events_1 if str(e["alert_id"]) == rule_id]
        assert len(my_events_1) == 1
        assert my_events_1[0]["type"] == "alert_triggered"

        # Repeated ticks -> must NOT fire duplicate notifications
        events_2 = await evaluate_live_price_tick("RELIANCE", 1375.0, session, throttle_seconds=0.0)
        assert [e for e in events_2 if str(e["alert_id"]) == rule_id] == []
