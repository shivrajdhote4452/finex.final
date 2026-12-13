"""Truthfulness tests for Portfolio Intelligence API & Service."""

import json
from datetime import datetime, timezone

import pytest
from backend.app.domain.portfolio_intelligence_service import (
    PortfolioIntelligenceService,
    derive_quote_trust_label,
)
from backend.app.factory import create_app
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient


@pytest.fixture
def app():
    return create_app()


def _headers_for(user_id: str, email: str, name: str) -> dict:
    token = create_access_token(user_id, email, name)
    return {"Authorization": f"Bearer {token}"}


def test_derive_quote_trust_label_mappings():
    assert derive_quote_trust_label(None, "LIVE") == "UNAVAILABLE"
    assert derive_quote_trust_label({"price": None}, "LIVE") == "UNAVAILABLE"
    assert derive_quote_trust_label({"price": 100.0, "is_stale": True}, "LIVE") == "UNAVAILABLE"
    assert derive_quote_trust_label({"price": 100.0, "data_status": "stale"}, "LIVE") == "UNAVAILABLE"
    assert (
        derive_quote_trust_label(
            {"price": 100.0, "served_from_cache": True, "data_status": "live", "source": "angel_one"},
            "LIVE",
        )
        == "CACHED"
    )
    assert (
        derive_quote_trust_label(
            {"price": 100.0, "served_from_cache": False, "source": "yahoo_finance_public_v8"},
            "INDIA_HISTORICAL_REPLAY",
        )
        == "HISTORICAL_REPLAY"
    )
    assert (
        derive_quote_trust_label(
            {"price": 100.0, "served_from_cache": False, "source": "nse_eod_feed", "data_status": "eod"},
            "LIVE",
        )
        == "END_OF_DAY"
    )
    assert (
        derive_quote_trust_label(
            {
                "price": 100.0,
                "served_from_cache": False,
                "is_delayed": False,
                "is_stale": False,
                "data_status": "live",
                "source": "angel_one_ws",
            },
            "INDIA_LIVE",
        )
        == "LIVE"
    )
    # Delayed quote cannot be proven LIVE
    assert (
        derive_quote_trust_label(
            {
                "price": 100.0,
                "served_from_cache": False,
                "is_delayed": True,
                "is_stale": False,
                "data_status": "delayed",
                "source": "yahoo_finance_public_v8",
            },
            "LIVE",
        )
        == "UNAVAILABLE"
    )


def test_service_unknown_sector_and_actual_date():
    svc = PortfolioIntelligenceService()
    report = svc.compute_intelligence(
        holdings=[{"symbol": "ZOMATO", "quantity": 10, "avg_price": 100.0}],
        cash_balance=5000.0,
        current_quotes={
            "ZOMATO": {
                "price": 120.0,
                "source": "test_feed",
                "observation_date": "2026-12-13T10:00:00+00:00",
                "served_from_cache": False,
                "is_delayed": False,
                "is_stale": False,
                "data_status": "live",
            }
        },
        market_data_mode="INDIA_LIVE",
    )
    today_str = datetime.now(timezone.utc).date().isoformat()
    assert report.snapshot_date == today_str
    assert report.snapshot_date != "2026-10-16" or today_str == "2026-10-16"
    assert report.generated_at.tzinfo is not None
    assert report.sector_data_complete is False
    assert report.sector_exposures == []
    assert report.quote_metadata["ZOMATO"].trust_label == "LIVE"


def test_service_partial_unavailable_makes_dependent_totals_null():
    svc = PortfolioIntelligenceService()
    report = svc.compute_intelligence(
        holdings=[
            {"symbol": "RELIANCE", "quantity": 10, "avg_price": 2400.0},
            {"symbol": "TCS", "quantity": 5, "avg_price": 3400.0},
        ],
        cash_balance=12345.67,
        current_quotes={
            "RELIANCE": {
                "price": 2500.0,
                "source": "test_feed",
                "observation_date": "2026-12-13T10:00:00+00:00",
                "served_from_cache": True,
                "is_delayed": False,
                "is_stale": False,
                "data_status": "cached",
            }
            # TCS missing
        },
    )
    assert report.data_status == "PARTIAL_UNAVAILABLE"
    assert report.is_complete is False
    assert report.active_positions_count == 2
    assert report.priced_positions_count == 1
    assert report.unpriced_symbols == ["TCS"]
    assert report.cash_balance == 12345.67
    assert report.equity_market_value is None
    assert report.total_portfolio_value is None
    assert report.cash_weight_pct is None
    assert report.equity_weight_pct is None
    assert report.sector_exposures is None
    assert report.hhi_concentration_score is None
    assert report.top_holding_symbol is None
    assert report.diversification_score is None
    assert report.scenario_shock_15pct_it is None
    assert report.quote_metadata["RELIANCE"].trust_label == "CACHED"
    assert report.quote_metadata["TCS"].trust_label == "UNAVAILABLE"


@pytest.mark.asyncio
async def test_empty_user_portfolio_no_benchmark_fallback(app):
    headers = _headers_for("usr-empty-truth-001", "empty@finex.internal", "Empty User")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/portfolio-intelligence", headers=headers)
        assert res.status_code == 200
        report = res.json()["data"]
        assert report["data_status"] == "EMPTY"
        assert report["active_positions_count"] == 0
        assert report["priced_positions_count"] == 0
        assert report["equity_market_value"] == 0.0
        assert report["top_holding_symbol"] is None
        assert report["diversification_score"] is None
        assert report["hhi_concentration_score"] is None
        assert report["scenario_shock_15pct_it"] is None

        # Ensure no benchmark symbols appear anywhere in the response
        raw_text = json.dumps(report)
        for bench in ("RELIANCE", "TCS", "INFY", "HDFCBANK"):
            assert bench not in raw_text

        # Empty portfolio scenario returns explicit unavailable
        sc_res = await client.post(
            "/api/v1/portfolio-intelligence/scenario",
            json={"target_sector": "Information Technology", "shock_percentage": -10.0},
            headers=headers,
        )
        assert sc_res.status_code == 200
        sc_data = sc_res.json()["data"]
        assert sc_data["scenario_available"] is False
        assert sc_data["scenario"] is None
        assert sc_data["data_status"] == "EMPTY"


@pytest.mark.asyncio
async def test_scenario_validation_and_cross_user_isolation(app):
    headers_a = _headers_for("usr-iso-a", "a@finex.internal", "User A")
    headers_b = _headers_for("usr-iso-b", "b@finex.internal", "User B")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # User A buys RELIANCE
        order_res = await client.post(
            "/api/v1/paper-trading/orders",
            json={
                "symbol": "RELIANCE",
                "side": "BUY",
                "quantity": 4,
                "order_type": "MARKET",
                "idempotency_key": "test-pi-iso-rel-4",
            },
            headers=headers_a,
        )
        assert order_res.status_code in (200, 201)

        # User B still sees EMPTY
        res_b = await client.get("/api/v1/portfolio-intelligence", headers=headers_b)
        assert res_b.status_code == 200
        assert res_b.json()["data"]["data_status"] == "EMPTY"
        assert res_b.json()["data"]["active_positions_count"] == 0

        # User A: -10% shock is honoured (not -15%)
        sc_10 = await client.post(
            "/api/v1/portfolio-intelligence/scenario",
            json={"target_sector": "Energy & Petrochemicals", "shock_percentage": -10.0},
            headers=headers_a,
        )
        assert sc_10.status_code == 200
        assert sc_10.json()["data"]["scenario"]["shock_pct"] == -10.0

        # Out-of-bounds shock rejected
        sc_bad = await client.post(
            "/api/v1/portfolio-intelligence/scenario",
            json={"target_sector": "Energy & Petrochemicals", "shock_percentage": -60.0},
            headers=headers_a,
        )
        assert sc_bad.status_code == 422

        # Unknown sector rejected
        sc_unk = await client.post(
            "/api/v1/portfolio-intelligence/scenario",
            json={"target_sector": "Space Mining", "shock_percentage": -10.0},
            headers=headers_a,
        )
        assert sc_unk.status_code == 422

        # Known sector absent from user's holdings rejected
        sc_absent = await client.post(
            "/api/v1/portfolio-intelligence/scenario",
            json={"target_sector": "Information Technology", "shock_percentage": -10.0},
            headers=headers_a,
        )
        assert sc_absent.status_code == 422
