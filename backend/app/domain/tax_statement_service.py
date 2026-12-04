"""FIFO P&L and Indian Tax Statement Service (STCG / LTCG)."""

from __future__ import annotations

import csv
import io
from collections import defaultdict, deque
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any, Dict, Iterable, List, Optional, Tuple


def _parse_fy_range(fy: Optional[str]) -> Optional[Tuple[date, date]]:
    """Parse Indian Financial Year string like '2026-27' into (Apr 1 2026, Mar 31 2027)."""
    if not fy or not fy.strip() or fy.strip().lower() in ("all", "all time"):
        return None
    cleaned = fy.strip().upper().replace("FY", "").strip()
    parts = cleaned.split("-")
    if len(parts) != 2 or not parts[0].isdigit():
        raise ValueError(f"Invalid financial year format '{fy}'. Expected 'YYYY-YY' (e.g. '2026-27').")
    start_year = int(parts[0])
    return date(start_year, 4, 1), date(start_year + 1, 3, 31)


def _to_utc_dt(dt: Any) -> datetime:
    if isinstance(dt, datetime):
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    if isinstance(dt, str):
        parsed = datetime.fromisoformat(dt.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc)


def compute_fifo_tax_statement(
    trades: Iterable[Any],
    unrealized_pnl: Decimal = Decimal("0.00"),
    fy: Optional[str] = None,
) -> Dict[str, Any]:
    """Compute FIFO matched realized P&L rows and STCG/LTCG summary using Decimal arithmetic."""
    fy_range = _parse_fy_range(fy)

    sorted_trades = sorted(
        trades,
        key=lambda t: _to_utc_dt(getattr(t, "execution_time", None) or t.get("execution_time")),
    )

    buy_queues: Dict[str, deque[List[Any]]] = defaultdict(deque)
    matched_rows: List[Dict[str, Any]] = []
    total_turnover = Decimal("0.00")

    for t in sorted_trades:
        sym = str(getattr(t, "symbol", None) or t["symbol"]).upper().strip()
        side = str(getattr(t, "side", None) or t["side"]).upper().strip()
        qty = Decimal(str(getattr(t, "quantity", None) or t["quantity"]))
        price = Decimal(str(getattr(t, "price", None) or t["price"]))
        exec_dt = _to_utc_dt(getattr(t, "execution_time", None) or t.get("execution_time"))

        if qty <= Decimal("0"):
            continue

        if side == "BUY":
            buy_queues[sym].append([exec_dt, qty, price])
        elif side == "SELL":
            remaining_sell = qty
            while remaining_sell > Decimal("0") and buy_queues[sym]:
                lot = buy_queues[sym][0]
                lot_dt, lot_qty, lot_price = lot[0], lot[1], lot[2]
                matched_qty = min(remaining_sell, lot_qty)

                holding_days = max(0, (exec_dt.date() - lot_dt.date()).days)
                tax_category = "STCG" if holding_days < 365 else "LTCG"
                realized = ((price - lot_price) * matched_qty).quantize(Decimal("0.01"))

                in_fy = fy_range is None or (fy_range[0] <= exec_dt.date() <= fy_range[1])
                if in_fy:
                    total_turnover += (price * matched_qty).quantize(Decimal("0.01"))
                    matched_rows.append(
                        {
                            "symbol": sym,
                            "buy_date": lot_dt.date().isoformat(),
                            "sell_date": exec_dt.date().isoformat(),
                            "holding_days": holding_days,
                            "tax_category": tax_category,
                            "quantity": float(matched_qty),
                            "buy_price": float(lot_price.quantize(Decimal("0.01"))),
                            "sell_price": float(price.quantize(Decimal("0.01"))),
                            "realized_pnl": float(realized),
                            "_realized_dec": realized,
                        }
                    )

                lot[1] = lot_qty - matched_qty
                remaining_sell -= matched_qty
                if lot[1] <= Decimal("0"):
                    buy_queues[sym].popleft()

    stcg_pnl = sum((r["_realized_dec"] for r in matched_rows if r["tax_category"] == "STCG"), Decimal("0.00"))
    ltcg_pnl = sum((r["_realized_dec"] for r in matched_rows if r["tax_category"] == "LTCG"), Decimal("0.00"))
    total_realized = (stcg_pnl + ltcg_pnl).quantize(Decimal("0.01"))

    clean_rows = [{k: v for k, v in r.items() if k != "_realized_dec"} for r in matched_rows]

    return {
        "fy": fy or "ALL",
        "summary": {
            "total_realized_pnl": float(total_realized),
            "stcg_pnl": float(stcg_pnl.quantize(Decimal("0.01"))),
            "ltcg_pnl": float(ltcg_pnl.quantize(Decimal("0.01"))),
            "total_unrealized_pnl": float(Decimal(str(unrealized_pnl)).quantize(Decimal("0.01"))),
            "total_turnover": float(total_turnover.quantize(Decimal("0.01"))),
            "trade_count": len(clean_rows),
        },
        "rows": clean_rows,
    }


def render_tax_statement_csv(rows: List[Dict[str, Any]]) -> str:
    """Render matched FIFO tax statement rows as a clean CSV attachment."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Symbol",
            "Buy Date",
            "Sell Date",
            "Holding Days",
            "Tax Category",
            "Quantity",
            "Buy Price",
            "Sell Price",
            "Realized P&L",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["symbol"],
                r["buy_date"],
                r["sell_date"],
                r["holding_days"],
                r["tax_category"],
                r["quantity"],
                f"{r['buy_price']:.2f}",
                f"{r['sell_price']:.2f}",
                f"{r['realized_pnl']:.2f}",
            ]
        )
    return buf.getvalue()
