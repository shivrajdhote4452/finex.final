"""Tests for Module 1: FIFO P&L and Indian Tax Statement Export."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from backend.app.domain.tax_statement_service import compute_fifo_tax_statement, render_tax_statement_csv
from backend.app.factory import create_app
from httpx import ASGITransport, AsyncClient


def test_fifo_partial_buys_sells_and_stcg_ltcg():
    now = datetime(2026, 10, 15, tzinfo=timezone.utc)
    trades = [
        {
            "symbol": "RELIANCE",
            "side": "BUY",
            "quantity": Decimal("10"),
            "price": Decimal("1000.00"),
            "execution_time": now - timedelta(days=400),
        },
        {
            "symbol": "RELIANCE",
            "side": "BUY",
            "quantity": Decimal("5"),
            "price": Decimal("1200.00"),
            "execution_time": now - timedelta(days=30),
        },
        {
            "symbol": "RELIANCE",
            "side": "SELL",
            "quantity": Decimal("12"),
            "price": Decimal("1500.00"),
            "execution_time": now,
        },
    ]
    res = compute_fifo_tax_statement(trades, unrealized_pnl=Decimal("300.00"))
    assert res["summary"]["trade_count"] == 2
    # Lot 1: 10 * (1500 - 1000) = 5000 (LTCG, 400 days)
    # Lot 2: 2 * (1500 - 1200) = 600 (STCG, 30 days)
    assert res["summary"]["ltcg_pnl"] == 5000.0
    assert res["summary"]["stcg_pnl"] == 600.0
    assert res["summary"]["total_realized_pnl"] == 5600.0
    assert res["summary"]["total_unrealized_pnl"] == 300.0
    assert res["rows"][0]["tax_category"] == "LTCG"
    assert res["rows"][1]["tax_category"] == "STCG"

    csv_text = render_tax_statement_csv(res["rows"])
    assert "Symbol,Buy Date,Sell Date,Holding Days,Tax Category,Quantity,Buy Price,Sell Price,Realized P&L" in csv_text
    assert "RELIANCE" in csv_text


def test_empty_portfolio_returns_zero_totals():
    res = compute_fifo_tax_statement([], unrealized_pnl=Decimal("0.00"))
    assert res["summary"]["total_realized_pnl"] == 0.0
    assert res["summary"]["stcg_pnl"] == 0.0
    assert res["summary"]["ltcg_pnl"] == 0.0
    assert res["summary"]["trade_count"] == 0
    assert res["rows"] == []


@pytest.mark.asyncio
async def test_tax_statement_requires_authentication():
    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r1 = await client.get("/api/v1/portfolio/tax-statement")
        r2 = await client.get("/api/v1/portfolio/tax-statement/export")
        assert r1.status_code == 401
        assert r2.status_code == 401
