"""Notifications Service (DB-persisted via AlertsService / Notification model)."""

from typing import Any, Dict, List

from backend.app.domain.alerts_service import AlertsService, _to_uuid
from backend.app.models.alerts import Notification
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

_alerts_svc = AlertsService()


class NotificationsService:
    """Manages user notifications with strict ownership verification."""

    async def list_notifications(
        self,
        db: AsyncSession,
        user_id: str,
        unread_only: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> Dict[str, Any]:
        items = await _alerts_svc.get_user_notifications(
            db, user_id, unread_only=unread_only, limit=limit, offset=offset
        )
        unread_count = await self.get_unread_count(db, user_id)
        return {
            "notifications": items,
            "total": len(items),
            "unread_count": unread_count,
            "limit": limit,
            "offset": offset,
        }

    async def get_unread_count(self, db: AsyncSession, user_id: str) -> int:
        stmt = (
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        )
        return int((await db.execute(stmt)).scalar_one() or 0)

    async def mark_as_read(self, db: AsyncSession, user_id: str, notification_id: str) -> Dict[str, Any]:
        ok = await _alerts_svc.mark_notification_read(db, user_id, notification_id)
        if not ok:
            raise ValueError(f"Notification {notification_id} not found or access denied.")
        return {"id": notification_id, "is_read": True}

    async def mark_all_as_read(self, db: AsyncSession, user_id: str) -> int:
        return await _alerts_svc.mark_all_notifications_read(db, user_id)

    async def get_delivery_attempts(self, db: AsyncSession, user_id: str, notification_id: str) -> List[Dict[str, Any]]:
        uid = _to_uuid(notification_id)
        if uid is None:
            raise KeyError(f"Notification {notification_id} not found or access denied.")
        stmt = select(Notification).where(Notification.id == uid, Notification.user_id == user_id)
        row = (await db.execute(stmt)).scalar_one_or_none()
        if row is None:
            raise KeyError(f"Notification {notification_id} not found or access denied.")
        return [
            {
                "id": f"att-{row.id}",
                "notification_id": str(row.id),
                "channel": "IN_APP",
                "attempt_status": "SUCCESS",
                "attempt_number": 1,
                "error_message": None,
                "attempted_at": row.created_at.isoformat(),
            }
        ]
