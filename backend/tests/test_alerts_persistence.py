"""Database persistence and restart-simulation tests for AlertsService."""

import uuid
from decimal import Decimal

import pytest
from backend.app.domain.alerts_service import AlertRuleCreate, AlertsService
from backend.app.models.core import Base, User
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine


@pytest.mark.asyncio
async def test_alerts_restart_simulation_and_dedupe():
    """Create rule, trigger event + notification, open fresh service/session, verify persistence & ORDER_EVENTS dedupe."""
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    user_a = f"usr-a-{uuid.uuid4().hex[:8]}"
    user_b = f"usr-b-{uuid.uuid4().hex[:8]}"

    async with session_factory() as db:
        db.add(
            User(id=user_a, email=f"{user_a}@example.com", provider_subject=user_a, password_hash="x", is_active=True)
        )
        db.add(
            User(id=user_b, email=f"{user_b}@example.com", provider_subject=user_b, password_hash="x", is_active=True)
        )
        await db.commit()

        svc1 = AlertsService()
        rule = await svc1.create_rule(
            db,
            user_a,
            AlertRuleCreate(
                rule_type="PRICE_ABOVE",
                symbol="RELIANCE",
                comparison_operator=">=",
                threshold_value=Decimal("2500"),
                threshold_unit="INR",
                cooldown_minutes=60,
            ),
        )
        await svc1.create_rule(
            db,
            user_a,
            AlertRuleCreate(
                rule_type="ORDER_EVENTS",
                symbol=None,
                comparison_operator=">=",
                threshold_value=Decimal("0"),
                threshold_unit="RATIO",
                cooldown_minutes=60,
            ),
        )
        events = await svc1.evaluate_rules(db, user_a, {"RELIANCE": {"price": 2600, "change_percent": 1.5}})
        assert len(events) == 1

        notif1 = await svc1.emit_order_event_notification(
            db,
            user_a,
            {
                "order_id": "ord-123",
                "symbol": "RELIANCE",
                "side": "BUY",
                "quantity": 5,
                "status": "FILLED",
                "executed_price": 2600,
            },
        )
        assert notif1 is not None

    # Simulate process restart: brand new AlertsService + brand new AsyncSession
    async with session_factory() as db2:
        svc2 = AlertsService()
        rules_a = await svc2.get_user_rules(db2, user_a)
        assert len(rules_a) == 2
        assert any(r["id"] == rule["id"] for r in rules_a)

        # Cross-user isolation: user_b sees nothing
        assert await svc2.get_user_rules(db2, user_b) == []
        assert await svc2.get_user_notifications(db2, user_b) == []

        notifs_a = await svc2.get_user_notifications(db2, user_a)
        assert len(notifs_a) == 2

        # ORDER_EVENTS dedupe persists across restart
        dup = await svc2.emit_order_event_notification(
            db2,
            user_a,
            {
                "order_id": "ord-123",
                "symbol": "RELIANCE",
                "side": "BUY",
                "quantity": 5,
                "status": "FILLED",
                "executed_price": 2600,
            },
        )
        assert dup is None

        # Mark read persists
        ok = await svc2.mark_notification_read(db2, user_a, notifs_a[0]["id"])
        assert ok is True
        unread = await svc2.get_user_notifications(db2, user_a, unread_only=True)
        assert len(unread) == 1

    await engine.dispose()
