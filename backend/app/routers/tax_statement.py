"""Portfolio P&L and Indian Tax Statement Router."""

from decimal import Decimal
from typing import Optional

from backend.app.core.envelope import create_response_envelope
from backend.app.database import get_db
from backend.app.domain.tax_statement_service import compute_fifo_tax_statement, render_tax_statement_csv
from backend.app.models.paper_trading import PaperAccount, PaperPosition, PaperTrade
from backend.app.routers.auth import get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/portfolio", tags=["Portfolio Tax & P&L"])


async def _load_user_statement(user_id: str, db: AsyncSession, fy: Optional[str]):
    acct_res = await db.execute(select(PaperAccount).where(PaperAccount.user_id == user_id))
    acct = acct_res.scalar_one_or_none()
    if not acct:
        return compute_fifo_tax_statement([], unrealized_pnl=Decimal("0.00"), fy=fy)

    trades_res = await db.execute(
        select(PaperTrade).where(PaperTrade.account_id == acct.id).order_by(PaperTrade.execution_time.asc())
    )
    trades = trades_res.scalars().all()

    pos_res = await db.execute(select(PaperPosition).where(PaperPosition.account_id == acct.id))
    positions = pos_res.scalars().all()
    unrealized = sum((Decimal(str(getattr(p, "unrealized_pnl", 0) or 0)) for p in positions), Decimal("0.00"))

    return compute_fifo_tax_statement(trades, unrealized_pnl=unrealized, fy=fy)


@router.get("/tax-statement")
async def get_tax_statement(
    request: Request,
    fy: Optional[str] = Query(None, description="Financial year, e.g. '2026-27'"),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Return FIFO P&L and Indian STCG/LTCG tax statement JSON."""
    cid = getattr(request.state, "correlation_id", None)
    try:
        data = await _load_user_statement(user_id, db, fy)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    return create_response_envelope(data=data, correlation_id=cid)


@router.get("/tax-statement/export")
async def export_tax_statement_csv(
    fy: Optional[str] = Query(None, description="Financial year, e.g. '2026-27'"),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Download FIFO P&L and Indian STCG/LTCG tax statement as CSV."""
    try:
        data = await _load_user_statement(user_id, db, fy)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    csv_content = render_tax_statement_csv(data["rows"])
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="finex_pnl_tax_statement.csv"'},
    )
