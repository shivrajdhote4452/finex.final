"""User Data Export & Account Deletion (Privacy) Router."""

import json
import logging
from datetime import datetime, timezone

from backend.app.config import get_settings
from backend.app.core.envelope import create_response_envelope
from backend.app.database import get_db
from backend.app.models.alerts import AlertEvent, AlertRule, Notification
from backend.app.models.allocation_snapshot import AllocationSnapshot
from backend.app.models.core import User, UserProfile
from backend.app.models.journal import TradeJournalEntry
from backend.app.models.learning import LearningProgress
from backend.app.models.paper_trading import PaperAccount, PaperCashLedger, PaperOrder, PaperPosition, PaperProposal
from backend.app.routers.auth import extract_authenticated_user_id, get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger("finex.privacy")

router = APIRouter(prefix="/me", tags=["User Privacy"])


class DeleteAccountRequest(BaseModel):
    confirm: str = Field(..., description="Must be exactly 'DELETE' to confirm permanent account erasure.")


@router.get("/data-export")
async def export_my_data(
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Export the authenticated user's own profile, paper-trading, alerts, and notifications as JSON."""
    user_id = extract_authenticated_user_id(current_user)
    user_row = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    profile_row = (await db.execute(select(UserProfile).where(UserProfile.user_id == user_id))).scalar_one_or_none()
    acct_row = (await db.execute(select(PaperAccount).where(PaperAccount.user_id == user_id))).scalar_one_or_none()

    orders_data = []
    positions_data = []
    ledger_data = []
    if acct_row:
        orders = (
            (
                await db.execute(
                    select(PaperOrder)
                    .where(PaperOrder.account_id == acct_row.id)
                    .order_by(PaperOrder.created_at.desc())
                    .limit(500)
                )
            )
            .scalars()
            .all()
        )
        orders_data = [
            {
                "id": o.id,
                "symbol": o.symbol,
                "side": o.side,
                "order_type": o.order_type,
                "quantity": float(o.quantity),
                "fill_price": float(o.fill_price) if o.fill_price is not None else None,
                "status": o.status,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in orders
        ]
        positions = (
            (await db.execute(select(PaperPosition).where(PaperPosition.account_id == acct_row.id).limit(200)))
            .scalars()
            .all()
        )
        positions_data = [
            {
                "symbol": p.symbol,
                "quantity": float(p.quantity),
                "avg_cost": float(p.average_cost),
            }
            for p in positions
        ]
        ledger = (
            (
                await db.execute(
                    select(PaperCashLedger)
                    .where(PaperCashLedger.account_id == acct_row.id)
                    .order_by(PaperCashLedger.created_at.desc())
                    .limit(500)
                )
            )
            .scalars()
            .all()
        )
        ledger_data = [
            {
                "id": entry.id,
                "entry_type": entry.entry_type,
                "amount": float(entry.amount),
                "balance_after": float(entry.balance_after),
                "created_at": entry.created_at.isoformat() if entry.created_at else None,
            }
            for entry in ledger
        ]

    alerts = (await db.execute(select(AlertRule).where(AlertRule.user_id == user_id).limit(200))).scalars().all()
    notifications = (
        (
            await db.execute(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .limit(200)
            )
        )
        .scalars()
        .all()
    )
    alert_events = (
        (await db.execute(select(AlertEvent).where(AlertEvent.user_id == user_id).limit(200))).scalars().all()
    )
    journal_entries = (
        (await db.execute(select(TradeJournalEntry).where(TradeJournalEntry.user_id == user_id).limit(200)))
        .scalars()
        .all()
    )
    learning_rows = (
        (await db.execute(select(LearningProgress).where(LearningProgress.user_id == user_id).limit(200)))
        .scalars()
        .all()
    )
    snapshots = (
        (await db.execute(select(AllocationSnapshot).where(AllocationSnapshot.user_id == user_id).limit(200)))
        .scalars()
        .all()
    )
    proposals = (
        (await db.execute(select(PaperProposal).where(PaperProposal.user_id == user_id).limit(200))).scalars().all()
    )

    payload = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "truncated": {
            "orders": len(orders_data) >= 500,
            "positions": len(positions_data) >= 200,
            "cash_ledger": len(ledger_data) >= 500,
            "alert_rules": len(alerts) >= 200,
            "alert_events": len(alert_events) >= 200,
            "notifications": len(notifications) >= 200,
            "journal_entries": len(journal_entries) >= 200,
            "learning_progress": len(learning_rows) >= 200,
            "allocation_snapshots": len(snapshots) >= 200,
            "ask_finex_proposals": len(proposals) >= 200,
        },
        "user": {
            "id": user_row.id,
            "email": user_row.email,
            "provider": user_row.provider,
            "is_verified": user_row.is_verified,
            "created_at": user_row.created_at.isoformat() if user_row.created_at else None,
        },
        "profile": {
            "display_name": getattr(profile_row, "display_name", None),
            "risk_tolerance": getattr(profile_row, "risk_tolerance", None),
        }
        if profile_row
        else None,
        "paper_account": {
            "account_number": acct_row.account_number,
            "current_cash": float(acct_row.current_cash),
            "orders": orders_data,
            "positions": positions_data,
            "cash_ledger": ledger_data,
        }
        if acct_row
        else None,
        "alert_rules": [
            {
                "id": str(a.id),
                "symbol": a.symbol,
                "rule_type": a.rule_type,
                "comparison_operator": a.comparison_operator,
                "threshold_value": float(a.threshold_value),
                "is_active": a.is_active,
            }
            for a in alerts
        ],
        "notifications": [
            {
                "id": str(n.id),
                "title": n.title,
                "body": getattr(n, "body", getattr(n, "message", None)),
                "category": n.category,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in notifications
        ],
        "alert_events": [
            {
                "id": str(ae.id),
                "symbol": ae.symbol,
                "triggered_at": ae.triggered_at.isoformat() if getattr(ae, "triggered_at", None) else None,
            }
            for ae in alert_events
        ],
        "journal_entries": [
            {
                "id": str(j.id),
                "order_id": getattr(j, "order_id", None),
                "strategy": getattr(j, "strategy", None),
                "notes": getattr(j, "notes", None),
            }
            for j in journal_entries
        ],
        "learning_progress": [
            {
                "id": str(lp.id),
                "module_id": getattr(lp, "module_id", None),
                "completed": getattr(lp, "completed", None),
            }
            for lp in learning_rows
        ],
        "allocation_snapshots": [
            {
                "id": str(s.id),
                "snapshot_date": s.snapshot_date.isoformat() if getattr(s, "snapshot_date", None) else None,
                "total_value": float(getattr(s, "total_value", 0) or 0),
            }
            for s in snapshots
        ],
        "ask_finex_proposals": [
            {
                "id": str(pr.id),
                "status": getattr(pr, "status", None),
                "created_at": pr.created_at.isoformat() if getattr(pr, "created_at", None) else None,
            }
            for pr in proposals
        ],
    }

    logger.info("USER_DATA_EXPORT user_id=%s", user_id)
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="finex_user_data_export.json"'},
    )


@router.delete("/account")
async def delete_my_account(
    body: DeleteAccountRequest,
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Permanently delete the authenticated user's account and all associated rows."""
    user_id = extract_authenticated_user_id(current_user)
    cid = getattr(request.state, "correlation_id", None)
    if body.confirm != "DELETE":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Confirmation must be exactly 'DELETE'.",
        )

    user_row = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    settings = get_settings()
    if user_row.email and user_row.email.lower() == settings.OWNER_EMAIL.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner account cannot be deleted via self-service.",
        )

    await db.execute(delete(TradeJournalEntry).where(TradeJournalEntry.user_id == user_id))
    await db.execute(delete(LearningProgress).where(LearningProgress.user_id == user_id))
    await db.execute(delete(AllocationSnapshot).where(AllocationSnapshot.user_id == user_id))
    await db.execute(delete(AlertEvent).where(AlertEvent.user_id == user_id))
    await db.execute(delete(Notification).where(Notification.user_id == user_id))
    await db.execute(delete(AlertRule).where(AlertRule.user_id == user_id))
    await db.execute(delete(PaperProposal).where(PaperProposal.user_id == user_id))
    await db.execute(delete(PaperAccount).where(PaperAccount.user_id == user_id))
    await db.execute(delete(UserProfile).where(UserProfile.user_id == user_id))
    await db.execute(delete(User).where(User.id == user_id))
    await db.commit()

    logger.info("USER_ACCOUNT_DELETED user_id=%s", user_id)
    return create_response_envelope(data={"deleted": True}, correlation_id=cid)
