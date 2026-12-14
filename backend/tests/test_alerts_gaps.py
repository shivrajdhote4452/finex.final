"""Tests for Educational Alerts: RISK_MISMATCH, STALE_DATA, and ORDER_EVENTS."""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from backend.app.domain.alerts_service import (
    AlertRuleCreate,
    AlertsService,
)
from backend.app.factory import create_app
from backend.app.models.core import Base, User
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine


async def _make_db(user_id: str) -> AsyncSession:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    db = session_factory()
    db.add(
        User(id=user_id, email=f"{user_id}@example.com", provider_subject=user_id, password_hash="x", is_active=True)
    )
    await db.commit()
    return db


@pytest.fixture(autouse=True)
def clear_alert_stores():
    yield


@pytest.mark.asyncio
async def test_risk_mismatch_rule_positive_negative_and_cooldown():
    db = await _make_db("u-risk")
    svc = AlertsService()
    await svc.create_rule(
        db,
        "u-risk",
        AlertRuleCreate(
            rule_type="RISK_MISMATCH",
            comparison_operator=">=",
            threshold_value=Decimal("1"),
            threshold_unit="RATIO",
            cooldown_minutes=60,
        ),
    )

    # Negative cases: ALIGNED, NO_ASSESSMENT, UNAVAILABLE
    for status in ("ALIGNED", "NO_ASSESSMENT", "UNAVAILABLE"):
        evs = await svc.evaluate_rules(
            db, "u-risk", {}, {"risk_alignment": {"status": status, "risk_band": "Conservative", "reasons": []}}
        )
        assert evs == []

    # Positive case: REVIEW
    evs = await svc.evaluate_rules(
        db,
        "u-risk",
        {},
        {
            "risk_alignment": {
                "status": "REVIEW",
                "risk_band": "Conservative",
                "reasons": ["Equity allocation is 80.0% (above 60% threshold)."],
            }
        },
    )
    assert len(evs) == 1
    assert "Equity allocation is 80.0%" in evs[0]["message"]

    # Cooldown suppresses immediate repeat
    evs_repeat = await svc.evaluate_rules(
        db,
        "u-risk",
        {},
        {"risk_alignment": {"status": "REVIEW", "risk_band": "Conservative", "reasons": ["Still high"]}},
    )
    assert evs_repeat == []


@pytest.mark.asyncio
async def test_stale_data_rule_validation_and_evaluation():
    db = await _make_db("u-stale")
    svc = AlertsService()
    with pytest.raises(ValueError):
        await svc.create_rule(
            db,
            "u-stale",
            AlertRuleCreate(
                rule_type="STALE_DATA",
                comparison_operator=">=",
                threshold_value=Decimal("0"),
                threshold_unit="RATIO",
            ),
        )
    with pytest.raises(ValueError):
        await svc.create_rule(
            db,
            "u-stale",
            AlertRuleCreate(
                rule_type="STALE_DATA",
                comparison_operator=">=",
                threshold_value=Decimal("1441"),
                threshold_unit="RATIO",
            ),
        )

    await svc.create_rule(
        db,
        "u-stale",
        AlertRuleCreate(
            rule_type="STALE_DATA",
            comparison_operator=">=",
            threshold_value=Decimal("30"),
            threshold_unit="RATIO",
            cooldown_minutes=60,
        ),
    )

    # No holdings -> no alert
    assert await svc.evaluate_rules(db, "u-stale", {}, {"held_quotes_status": []}) == []

    # Fresh quote -> no alert
    fresh_ts = datetime.now(timezone.utc).isoformat()
    assert (
        await svc.evaluate_rules(
            db,
            "u-stale",
            {},
            {
                "held_quotes_status": [
                    {"symbol": "RELIANCE", "trust_label": "LIVE", "observed_at": fresh_ts, "is_stale": False}
                ]
            },
        )
        == []
    )

    # Old/unavailable quote -> fires, names symbol and trust label, never calls data live
    old_ts = (datetime.now(timezone.utc) - timedelta(minutes=45)).isoformat()
    evs = await svc.evaluate_rules(
        db,
        "u-stale",
        {},
        {"held_quotes_status": [{"symbol": "TCS", "trust_label": "CACHED", "observed_at": old_ts, "is_stale": False}]},
    )
    assert len(evs) == 1
    assert "TCS (CACHED)" in evs[0]["message"]


@pytest.mark.asyncio
async def test_order_events_exactly_once_and_disabled():
    db = await _make_db("u-ord")
    svc = AlertsService()
    order_data = {
        "order_id": "ord-123",
        "symbol": "RELIANCE",
        "side": "BUY",
        "quantity": 2,
        "status": "FILLED",
        "fill_price": 2500.0,
    }

    # Disabled/absent -> no notification
    assert await svc.emit_order_event_notification(db, "u-ord", order_data) is None

    # Enable rule -> emits once
    await svc.create_rule(
        db,
        "u-ord",
        AlertRuleCreate(
            rule_type="ORDER_EVENTS",
            comparison_operator=">=",
            threshold_value=Decimal("1"),
            threshold_unit="RATIO",
        ),
    )
    n1 = await svc.emit_order_event_notification(db, "u-ord", order_data)
    assert n1 is not None
    assert "RELIANCE" in n1["body"]
    assert "FILLED" in n1["body"]

    # Idempotent retry -> no duplicate
    n2 = await svc.emit_order_event_notification(db, "u-ord", order_data)
    assert n2 is None


@pytest.mark.asyncio
async def test_alerts_cross_user_isolation():
    app = create_app()
    headers_a = {"Authorization": f"Bearer {create_access_token('usr-al-a', 'ala@finex.internal', 'User A')}"}
    headers_b = {"Authorization": f"Bearer {create_access_token('usr-al-b', 'alb@finex.internal', 'User B')}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res_a = await client.post(
            "/api/v1/alerts/rules",
            json={
                "rule_type": "ORDER_EVENTS",
                "comparison_operator": ">=",
                "threshold_value": 1.0,
                "threshold_unit": "RATIO",
                "cooldown_minutes": 60,
            },
            headers=headers_a,
        )
        assert res_a.status_code == 201
        rule_a_id = res_a.json()["data"]["id"]

        # User B cannot see or delete User A's rule
        list_b = await client.get("/api/v1/alerts/rules", headers=headers_b)
        assert list_b.status_code == 200
        assert all(r["id"] != rule_a_id for r in list_b.json()["data"]["rules"])
        del_b = await client.delete(f"/api/v1/alerts/rules/{rule_a_id}", headers=headers_b)
        assert del_b.status_code in (403, 404)

        # User A places order -> User B has no notifications
        ord_a = await client.post(
            "/api/v1/paper-trading/orders",
            json={
                "symbol": "RELIANCE",
                "side": "BUY",
                "quantity": 1,
                "order_type": "MARKET",
                "idempotency_key": f"al-iso-{uuid.uuid4().hex}",
            },
            headers=headers_a,
        )
        assert ord_a.status_code in (200, 201)
        notifs_b = await client.get("/api/v1/notifications", headers=headers_b)
        assert notifs_b.status_code == 200
        assert notifs_b.json()["data"]["total"] == 0
