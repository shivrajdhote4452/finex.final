"""Unit and integration tests for Educational Trading Analytics."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from backend.app.domain.trading_analytics_service import compute_trading_analytics
from backend.app.factory import create_app
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient


def test_analytics_empty_and_buys_only():
    empty = compute_trading_analytics(orders=[], unrealised_pnl=0.0)
    assert empty.data_status == "NO_TRADES"
    assert empty.realised_pnl_total is None
    assert empty.win_rate_pct is None
    assert empty.avg_holding_days is None
    assert empty.allocation_history is None
    assert "Not enough data yet" in empty.allocation_history_note

    t0 = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    buys_only = compute_trading_analytics(
        orders=[
            {
                "symbol": "RELIANCE",
                "side": "BUY",
                "quantity": 5,
                "fill_price": 2500.0,
                "status": "FILLED",
                "created_at": t0,
            },
            # Rejected/pending/options must be excluded
            {
                "symbol": "TCS",
                "side": "SELL",
                "quantity": 2,
                "fill_price": 3500.0,
                "status": "REJECTED",
                "created_at": t0,
            },
            {
                "symbol": "NIFTY",
                "side": "SELL",
                "quantity": 1,
                "fill_price": 100.0,
                "status": "FILLED",
                "instrument_type": "OPTION",
                "created_at": t0,
            },
        ],
        unrealised_pnl=150.0,
    )
    assert buys_only.data_status == "NO_CLOSED_POSITIONS"
    assert buys_only.filled_orders_count == 1
    assert buys_only.closed_lots_count == 0
    assert buys_only.win_rate_pct is None
    assert buys_only.realised_pnl_total is None
    assert buys_only.unrealised_pnl == 150.0


def test_analytics_fifo_partial_sell_win_loss_breakeven_and_duration():
    t0 = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    t2 = t0 + timedelta(days=2)
    t5 = t0 + timedelta(days=5)
    t10 = t0 + timedelta(days=10)

    orders = [
        # Lot 1: BUY 10 RELIANCE @ 100 on day 0
        {
            "symbol": "RELIANCE",
            "side": "BUY",
            "quantity": 10,
            "fill_price": 100.0,
            "status": "FILLED",
            "created_at": t0,
        },
        # Lot 2: BUY 5 RELIANCE @ 120 on day 2
        {"symbol": "RELIANCE", "side": "BUY", "quantity": 5, "fill_price": 120.0, "status": "FILLED", "created_at": t2},
        # Partial SELL 12 RELIANCE @ 110 on day 5 -> matches 10 @ 100 (+100 win, 5d) and 2 @ 120 (-20 loss, 3d)
        {
            "symbol": "RELIANCE",
            "side": "SELL",
            "quantity": 12,
            "fill_price": 110.0,
            "status": "FILLED",
            "created_at": t5,
        },
        # Breakeven trade on TCS: BUY 2 @ 500 on day 0, SELL 2 @ 500 on day 10 (0 PnL, 10d)
        {"symbol": "TCS", "side": "BUY", "quantity": 2, "fill_price": 500.0, "status": "FILLED", "created_at": t0},
        {"symbol": "TCS", "side": "SELL", "quantity": 2, "fill_price": 500.0, "status": "FILLED", "created_at": t10},
    ]

    rep = compute_trading_analytics(orders=orders, unrealised_pnl=-30.0)
    assert rep.data_status == "COMPLETE"
    assert rep.closed_lots_count == 3
    assert rep.win_count == 1
    assert rep.loss_count == 1
    assert rep.breakeven_count == 1
    assert rep.win_rate_pct == pytest.approx(33.33, abs=0.01)
    assert rep.realised_pnl_total == pytest.approx(80.0, abs=0.01)
    assert rep.avg_holding_days == pytest.approx((5.0 + 3.0 + 10.0) / 3.0, abs=0.01)
    # Qty-weighted: (5*10 + 3*2 + 10*2) / (10 + 2 + 2) = 76 / 14 = 5.43
    assert rep.quantity_weighted_avg_holding_days == pytest.approx(76.0 / 14.0, abs=0.01)
    assert rep.most_traded[0].symbol == "RELIANCE"
    assert rep.most_traded[0].order_count == 3


def test_analytics_unmatched_sell_never_crashes():
    t0 = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    rep = compute_trading_analytics(
        orders=[
            {
                "symbol": "INFY",
                "side": "SELL",
                "quantity": 3,
                "fill_price": 1500.0,
                "status": "FILLED",
                "created_at": t0,
            }
        ],
    )
    assert rep.data_quality.unmatched_sell_quantity_by_symbol == {"INFY": 3.0}
    assert rep.closed_lots_count == 0


@pytest.mark.asyncio
async def test_analytics_api_cross_user_isolation():
    app = create_app()
    headers_a = {"Authorization": f"Bearer {create_access_token('usr-ana-a', 'ana_a@finex.internal', 'User A')}"}
    headers_b = {"Authorization": f"Bearer {create_access_token('usr-ana-b', 'ana_b@finex.internal', 'User B')}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        order_res = await client.post(
            "/api/v1/paper-trading/orders",
            json={
                "symbol": "RELIANCE",
                "side": "BUY",
                "quantity": 2,
                "order_type": "MARKET",
                "idempotency_key": f"ana-test-{uuid.uuid4().hex}",
            },
            headers=headers_a,
        )
        assert order_res.status_code in (200, 201)

        res_a = await client.get("/api/v1/paper-trading/analytics", headers=headers_a)
        assert res_a.status_code == 200
        assert res_a.json()["data"]["filled_orders_count"] >= 1

        res_b = await client.get("/api/v1/paper-trading/analytics", headers=headers_b)
        assert res_b.status_code == 200
        assert res_b.json()["data"]["data_status"] == "NO_TRADES"
        assert res_b.json()["data"]["filled_orders_count"] == 0
