"""Educational Trading Analytics Service (FIFO lot matching, Decimal money math)."""

from collections import deque
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Deque, Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, Field

AnalyticsDataStatus = Literal["COMPLETE", "NO_TRADES", "NO_CLOSED_POSITIONS"]

ALLOCATION_HISTORY_NOTE = "Not enough data yet — historical allocation snapshots are not recorded."
ANALYTICS_DISCLAIMER = (
    "SIMULATION DISCLAIMER: Analytics are computed strictly from your simulated paper-trading "
    "equity orders for educational review only and do not represent real-world performance or investment advice."
)


class MostTradedItem(BaseModel):
    symbol: str
    order_count: int
    total_quantity: float
    total_value: float


class TradingAnalyticsDataQuality(BaseModel):
    unmatched_sell_quantity_by_symbol: Dict[str, float] = Field(default_factory=dict)


class TradingAnalyticsReport(BaseModel):
    data_status: AnalyticsDataStatus
    realised_pnl_total: Optional[float] = None
    unrealised_pnl: Optional[float] = None
    closed_lots_count: int
    win_count: int
    loss_count: int
    breakeven_count: int
    win_rate_pct: Optional[float] = None
    avg_holding_days: Optional[float] = None
    quantity_weighted_avg_holding_days: Optional[float] = None
    most_traded: List[MostTradedItem] = Field(default_factory=list)
    filled_orders_count: int
    first_trade_at: Optional[datetime] = None
    last_trade_at: Optional[datetime] = None
    allocation_history: Optional[List[Dict[str, Any]]] = None
    allocation_history_note: str = ALLOCATION_HISTORY_NOTE
    data_quality: TradingAnalyticsDataQuality = Field(default_factory=TradingAnalyticsDataQuality)
    disclaimer: str = ANALYTICS_DISCLAIMER


def _to_utc_datetime(val: Any) -> datetime:
    if isinstance(val, datetime):
        return val.replace(tzinfo=timezone.utc) if val.tzinfo is None else val.astimezone(timezone.utc)
    if isinstance(val, str):
        parsed = datetime.fromisoformat(val.replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    return datetime.now(timezone.utc)


def compute_trading_analytics(
    orders: List[Dict[str, Any]],
    unrealised_pnl: Optional[float] = None,
) -> TradingAnalyticsReport:
    """Compute deterministic FIFO trading analytics from FILLED equity orders."""
    filled_equity: List[Dict[str, Any]] = []
    for o in orders:
        status = str(o.get("status") or "").upper()
        instrument_type = str(o.get("instrument_type") or "EQUITY").upper()
        if status != "FILLED" or instrument_type != "EQUITY":
            continue
        ts = _to_utc_datetime(o.get("created_at"))
        filled_equity.append({**o, "_ts": ts})

    filled_equity.sort(key=lambda x: x["_ts"])
    filled_count = len(filled_equity)

    if filled_count == 0:
        return TradingAnalyticsReport(
            data_status="NO_TRADES",
            realised_pnl_total=None,
            unrealised_pnl=unrealised_pnl,
            closed_lots_count=0,
            win_count=0,
            loss_count=0,
            breakeven_count=0,
            win_rate_pct=None,
            avg_holding_days=None,
            quantity_weighted_avg_holding_days=None,
            most_traded=[],
            filled_orders_count=0,
            first_trade_at=None,
            last_trade_at=None,
            allocation_history=None,
            allocation_history_note=ALLOCATION_HISTORY_NOTE,
            data_quality=TradingAnalyticsDataQuality(),
            disclaimer=ANALYTICS_DISCLAIMER,
        )

    buy_queues: Dict[str, Deque[Tuple[Decimal, Decimal, datetime]]] = {}
    unmatched_sells: Dict[str, Decimal] = {}
    symbol_stats: Dict[str, Dict[str, Any]] = {}

    realised_total = Decimal("0")
    closed_lots = 0
    win_count = 0
    loss_count = 0
    breakeven_count = 0
    holding_days_sum = 0.0
    weighted_days_sum = 0.0
    weighted_qty_sum = Decimal("0")

    for o in filled_equity:
        sym = str(o.get("symbol") or "").upper()
        side = str(o.get("side") or "").upper()
        qty = Decimal(str(o.get("quantity") or 0))
        price = Decimal(str(o.get("fill_price") or o.get("price") or 0))
        ts: datetime = o["_ts"]

        if sym not in symbol_stats:
            symbol_stats[sym] = {"order_count": 0, "total_quantity": Decimal("0"), "total_value": Decimal("0")}
        symbol_stats[sym]["order_count"] += 1
        symbol_stats[sym]["total_quantity"] += qty
        symbol_stats[sym]["total_value"] += qty * price

        if side == "BUY":
            buy_queues.setdefault(sym, deque()).append((qty, price, ts))
        elif side == "SELL":
            remaining = qty
            queue = buy_queues.setdefault(sym, deque())
            while remaining > Decimal("0") and queue:
                lot_qty, lot_price, lot_ts = queue[0]
                matched = min(remaining, lot_qty)
                lot_pnl = (price - lot_price) * matched
                realised_total += lot_pnl
                closed_lots += 1

                if lot_pnl > Decimal("0"):
                    win_count += 1
                elif lot_pnl < Decimal("0"):
                    loss_count += 1
                else:
                    breakeven_count += 1

                days = max(0.0, (ts - lot_ts).total_seconds() / 86400.0)
                holding_days_sum += days
                weighted_days_sum += days * float(matched)
                weighted_qty_sum += matched

                remaining -= matched
                if lot_qty > matched:
                    queue[0] = (lot_qty - matched, lot_price, lot_ts)
                else:
                    queue.popleft()

            if remaining > Decimal("0"):
                unmatched_sells[sym] = unmatched_sells.get(sym, Decimal("0")) + remaining

    most_traded = [
        MostTradedItem(
            symbol=sym,
            order_count=dat["order_count"],
            total_quantity=float(round(dat["total_quantity"], 4)),
            total_value=float(round(dat["total_value"], 2)),
        )
        for sym, dat in sorted(
            symbol_stats.items(),
            key=lambda kv: (-kv[1]["order_count"], -float(kv[1]["total_value"]), kv[0]),
        )[:5]
    ]

    data_status: AnalyticsDataStatus = "COMPLETE" if closed_lots > 0 else "NO_CLOSED_POSITIONS"
    win_rate = round((win_count / closed_lots) * 100.0, 2) if closed_lots > 0 else None
    avg_days = round(holding_days_sum / closed_lots, 2) if closed_lots > 0 else None
    weighted_avg_days = (
        round(weighted_days_sum / float(weighted_qty_sum), 2)
        if closed_lots > 0 and weighted_qty_sum > Decimal("0")
        else None
    )

    return TradingAnalyticsReport(
        data_status=data_status,
        realised_pnl_total=float(round(realised_total, 2)) if closed_lots > 0 else None,
        unrealised_pnl=round(float(unrealised_pnl), 2) if unrealised_pnl is not None else None,
        closed_lots_count=closed_lots,
        win_count=win_count,
        loss_count=loss_count,
        breakeven_count=breakeven_count,
        win_rate_pct=win_rate,
        avg_holding_days=avg_days,
        quantity_weighted_avg_holding_days=weighted_avg_days,
        most_traded=most_traded,
        filled_orders_count=filled_count,
        first_trade_at=filled_equity[0]["_ts"],
        last_trade_at=filled_equity[-1]["_ts"],
        allocation_history=None,
        allocation_history_note=ALLOCATION_HISTORY_NOTE,
        data_quality=TradingAnalyticsDataQuality(
            unmatched_sell_quantity_by_symbol={k: float(v) for k, v in unmatched_sells.items()},
        ),
        disclaimer=ANALYTICS_DISCLAIMER,
    )
