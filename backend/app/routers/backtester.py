"""Strategy Backtester Router (EMA Crossover & RSI Mean-Reversion)."""

from typing import Any, Dict, List, Literal, Optional

from backend.app.core.envelope import create_response_envelope
from backend.app.dependencies import get_market_data_provider
from backend.app.domain.backtester_service import run_strategy_backtest
from backend.app.ports.market_data import AbstractMarketDataProvider
from backend.app.routers.auth import get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

router = APIRouter(prefix="/backtester", tags=["Strategy Backtester"])


class BacktestRunRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20)
    strategy: Literal["EMA_CROSSOVER", "RSI_MEAN_REVERSION"] = "EMA_CROSSOVER"
    initial_capital: float = Field(100000.0)
    days: int = Field(90, ge=10, le=365)
    fast_period: int = Field(9)
    slow_period: int = Field(21)
    rsi_period: int = Field(14)
    oversold: float = Field(30.0)
    overbought: float = Field(70.0)
    candles: Optional[List[Dict[str, Any]]] = None


@router.post("/run")
async def run_backtest_endpoint(
    payload: BacktestRunRequest,
    request: Request,
    _user_id: str = Depends(get_current_user_id),
    provider: AbstractMarketDataProvider = Depends(get_market_data_provider),
):
    """Run deterministic EMA Crossover or RSI Mean-Reversion backtest."""
    cid = getattr(request.state, "correlation_id", None)
    candles = payload.candles
    if candles is None:
        bars = await provider.get_historical_bars(payload.symbol, interval="1D", days=payload.days)
        candles = [
            {
                "timestamp": str(getattr(b, "date", None) or getattr(b, "timestamp", "")),
                "open": float(b.open),
                "high": float(b.high),
                "low": float(b.low),
                "close": float(b.close),
            }
            for b in (bars or [])
        ]

    try:
        result = run_strategy_backtest(
            symbol=payload.symbol,
            strategy=payload.strategy,
            candles=candles,
            initial_capital=payload.initial_capital,
            fast_period=payload.fast_period,
            slow_period=payload.slow_period,
            rsi_period=payload.rsi_period,
            oversold=payload.oversold,
            overbought=payload.overbought,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    return create_response_envelope(data=result, correlation_id=cid)
