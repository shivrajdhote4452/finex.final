"""Deterministic Strategy Backtester Engine (EMA Crossover & RSI Mean-Reversion)."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Literal, Optional


def _compute_ema(prices: List[float], period: int) -> List[float]:
    if not prices:
        return []
    k = 2.0 / (period + 1)
    ema_vals = [prices[0]]
    for p in prices[1:]:
        ema_vals.append(p * k + ema_vals[-1] * (1.0 - k))
    return ema_vals


def _compute_rsi(prices: List[float], period: int) -> List[Optional[float]]:
    n = len(prices)
    rsi: List[Optional[float]] = [None] * n
    if n <= period:
        return rsi

    gains: List[float] = []
    losses: List[float] = []
    for i in range(1, period + 1):
        diff = prices[i] - prices[i - 1]
        gains.append(max(diff, 0.0))
        losses.append(max(-diff, 0.0))

    avg_gain = sum(gains) / period
    avg_loss = sum(losses) / period

    def _to_rsi(ag: float, al: float) -> float:
        if al == 0.0:
            return 100.0 if ag > 0.0 else 50.0
        rs = ag / al
        return 100.0 - (100.0 / (1.0 + rs))

    rsi[period] = _to_rsi(avg_gain, avg_loss)
    for i in range(period + 1, n):
        diff = prices[i] - prices[i - 1]
        g = max(diff, 0.0)
        loss_val = max(-diff, 0.0)
        avg_gain = (avg_gain * (period - 1) + g) / period
        avg_loss = (avg_loss * (period - 1) + loss_val) / period
        rsi[i] = _to_rsi(avg_gain, avg_loss)
    return rsi


def run_strategy_backtest(
    *,
    symbol: str,
    strategy: Literal["EMA_CROSSOVER", "RSI_MEAN_REVERSION"],
    candles: List[Dict[str, Any]],
    initial_capital: float = 100000.0,
    fast_period: int = 9,
    slow_period: int = 21,
    rsi_period: int = 14,
    oversold: float = 30.0,
    overbought: float = 70.0,
) -> Dict[str, Any]:
    """Run a deterministic long-only backtest and return finite risk/performance metrics."""
    clean_sym = symbol.upper().replace(".NS", "").replace("NSE:", "").strip()
    if not clean_sym:
        raise ValueError("Symbol is required.")
    if not math.isfinite(initial_capital) or initial_capital <= 0:
        raise ValueError("initial_capital must be greater than zero.")

    if strategy == "EMA_CROSSOVER":
        if fast_period < 2 or slow_period < 2 or fast_period >= slow_period:
            raise ValueError("EMA_CROSSOVER requires fast_period >= 2 and fast_period < slow_period.")
    elif strategy == "RSI_MEAN_REVERSION":
        if rsi_period < 2:
            raise ValueError("RSI_MEAN_REVERSION requires rsi_period >= 2.")
        if oversold <= 0 or overbought >= 100 or oversold >= overbought:
            raise ValueError("RSI_MEAN_REVERSION requires 0 < oversold < overbought < 100.")
    else:
        raise ValueError(f"Unsupported strategy: {strategy}")

    closes = [float(c["close"]) for c in candles if float(c.get("close", 0)) > 0]
    timestamps = [
        str(c.get("timestamp") or c.get("date") or idx) for idx, c in enumerate(candles) if float(c.get("close", 0)) > 0
    ]

    if len(closes) < 2:
        return {
            "symbol": clean_sym,
            "strategy": strategy,
            "initial_capital": round(initial_capital, 2),
            "final_equity": round(initial_capital, 2),
            "total_return_pct": 0.0,
            "net_pnl": 0.0,
            "total_trades": 0,
            "win_rate_pct": 0.0,
            "max_drawdown_pct": 0.0,
            "sharpe_ratio": 0.0,
            "profit_factor": 0.0,
            "trades": [],
            "equity_curve": [{"timestamp": timestamps[0], "equity": round(initial_capital, 2), "drawdown_pct": 0.0}]
            if timestamps
            else [],
        }

    ema_fast = _compute_ema(closes, fast_period) if strategy == "EMA_CROSSOVER" else []
    ema_slow = _compute_ema(closes, slow_period) if strategy == "EMA_CROSSOVER" else []
    rsi_vals = _compute_rsi(closes, rsi_period) if strategy == "RSI_MEAN_REVERSION" else []

    cash = initial_capital
    shares = 0.0
    entry_price = 0.0
    entry_ts = ""
    trades: List[Dict[str, Any]] = []
    equity_curve: List[Dict[str, Any]] = []
    peak_equity = initial_capital
    max_drawdown_pct = 0.0
    period_returns: List[float] = []
    prev_equity = initial_capital

    for i, price in enumerate(closes):
        ts = timestamps[i]
        buy_signal = False
        sell_signal = False

        if strategy == "EMA_CROSSOVER" and i > 0:
            prev_diff = ema_fast[i - 1] - ema_slow[i - 1]
            curr_diff = ema_fast[i] - ema_slow[i]
            if prev_diff <= 0 and curr_diff > 0:
                buy_signal = True
            elif prev_diff >= 0 and curr_diff < 0:
                sell_signal = True
        elif strategy == "RSI_MEAN_REVERSION":
            r = rsi_vals[i]
            if r is not None:
                if r <= oversold:
                    buy_signal = True
                elif r >= overbought:
                    sell_signal = True

        if buy_signal and shares == 0.0 and cash >= price:
            shares = math.floor(cash / price)
            if shares > 0:
                cash -= shares * price
                entry_price = price
                entry_ts = ts
        elif sell_signal and shares > 0.0:
            proceeds = shares * price
            pnl = (price - entry_price) * shares
            cash += proceeds
            trades.append(
                {
                    "entry_timestamp": entry_ts,
                    "exit_timestamp": ts,
                    "entry_price": round(entry_price, 2),
                    "exit_price": round(price, 2),
                    "quantity": int(shares),
                    "pnl": round(pnl, 2),
                }
            )
            shares = 0.0
            entry_price = 0.0
            entry_ts = ""

        equity = cash + shares * price
        if equity > peak_equity:
            peak_equity = equity
        dd_pct = ((peak_equity - equity) / peak_equity) * 100.0 if peak_equity > 0 else 0.0
        if dd_pct > max_drawdown_pct:
            max_drawdown_pct = dd_pct

        if prev_equity > 0:
            period_returns.append((equity - prev_equity) / prev_equity)
        prev_equity = equity

        equity_curve.append(
            {
                "timestamp": ts,
                "equity": round(equity, 2),
                "drawdown_pct": round(dd_pct, 2),
            }
        )

    final_equity = cash + shares * closes[-1]
    net_pnl = final_equity - initial_capital
    total_return_pct = (net_pnl / initial_capital) * 100.0 if initial_capital > 0 else 0.0

    total_trades = len(trades)
    wins = [t["pnl"] for t in trades if t["pnl"] > 0]
    losses = [abs(t["pnl"]) for t in trades if t["pnl"] < 0]
    win_rate_pct = (len(wins) / total_trades) * 100.0 if total_trades > 0 else 0.0

    gross_profit = sum(wins)
    gross_loss = sum(losses)
    if gross_loss > 0:
        profit_factor = gross_profit / gross_loss
    elif gross_profit > 0:
        profit_factor = round(gross_profit, 2)
    else:
        profit_factor = 0.0

    sharpe_ratio = 0.0
    if len(period_returns) >= 2:
        mean_r = sum(period_returns) / len(period_returns)
        var_r = sum((r - mean_r) ** 2 for r in period_returns) / (len(period_returns) - 1)
        std_r = math.sqrt(var_r)
        if std_r > 1e-12:
            sharpe_ratio = (mean_r / std_r) * math.sqrt(252.0)

    return {
        "symbol": clean_sym,
        "strategy": strategy,
        "initial_capital": round(initial_capital, 2),
        "final_equity": round(final_equity, 2),
        "total_return_pct": round(total_return_pct, 2),
        "net_pnl": round(net_pnl, 2),
        "total_trades": total_trades,
        "win_rate_pct": round(win_rate_pct, 2),
        "max_drawdown_pct": round(max_drawdown_pct, 2),
        "sharpe_ratio": round(sharpe_ratio, 2),
        "profit_factor": round(profit_factor, 2),
        "trades": trades,
        "equity_curve": equity_curve,
    }
