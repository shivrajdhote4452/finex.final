"""Tests for Module 3: Strategy Backtester V2 (EMA Crossover & RSI Mean-Reversion)."""

import math

import pytest
from backend.app.domain.backtester_service import run_strategy_backtest
from backend.app.factory import create_app
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient


def _sample_candles():
    prices = [
        100,
        98,
        95,
        92,
        90,
        93,
        97,
        102,
        108,
        112,
        115,
        110,
        105,
        101,
        104,
        109,
        114,
        118,
        120,
        116,
        112,
        108,
        113,
        119,
        125,
    ]
    return [
        {"timestamp": f"2026-01-{i + 1:02d}", "open": p, "high": p + 1, "low": p - 1, "close": p}
        for i, p in enumerate(prices)
    ]


def test_ema_and_rsi_backtest_metrics_are_finite():
    candles = _sample_candles()
    ema_res = run_strategy_backtest(
        symbol="RELIANCE", strategy="EMA_CROSSOVER", candles=candles, fast_period=3, slow_period=7
    )
    rsi_res = run_strategy_backtest(
        symbol="RELIANCE", strategy="RSI_MEAN_REVERSION", candles=candles, rsi_period=5, oversold=35, overbought=65
    )
    for res in (ema_res, rsi_res):
        assert len(res["equity_curve"]) == len(candles)
        for k in ("total_return_pct", "win_rate_pct", "max_drawdown_pct", "sharpe_ratio", "profit_factor"):
            assert math.isfinite(res[k])


def test_zero_trade_backtest_has_no_nan_or_infinity():
    flat = [
        {"timestamp": f"2026-01-{i + 1:02d}", "open": 100, "high": 100, "low": 100, "close": 100} for i in range(15)
    ]
    res = run_strategy_backtest(symbol="TCS", strategy="EMA_CROSSOVER", candles=flat, fast_period=3, slow_period=7)
    assert res["total_trades"] == 0
    assert res["sharpe_ratio"] == 0.0
    assert res["profit_factor"] == 0.0
    assert res["win_rate_pct"] == 0.0


@pytest.mark.asyncio
async def test_backtester_rejects_invalid_params_422():
    app = create_app()
    token = create_access_token("usr-bt-1", "bt@example.com", "Backtester")
    headers = {"Authorization": f"Bearer {token}"}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/backtester/run",
            json={
                "symbol": "RELIANCE",
                "strategy": "EMA_CROSSOVER",
                "initial_capital": -100,
                "fast_period": 20,
                "slow_period": 10,
                "candles": _sample_candles(),
            },
            headers=headers,
        )
        assert res.status_code == 422
