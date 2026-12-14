"""Notifications API Router.

Task ID: S6-API-03
Author: Shivraj Dhote
Date: 16 October 2026

Exposes:
- GET /notifications: List notifications with pagination and unread counts
- GET /notifications/unread-count: Return count of unread notifications
- PATCH /notifications/{notification_id}/read: Mark single notification read
- POST /notifications/mark-all-read: Mark all unread notifications read
- GET /notifications/{notification_id}/delivery: View delivery attempt audit records
"""

from backend.app.core.envelope import create_response_envelope
from backend.app.database import get_db
from backend.app.domain.notifications_service import NotificationsService
from backend.app.routers.auth import extract_authenticated_user_id, get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/notifications", tags=["Notification Center"])
notifications_service = NotificationsService()


@router.get("")
async def list_notifications(
    request: Request,
    unread_only: bool = Query(False, description="Filter for unread messages only"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve owner-scoped notifications."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    result = await notifications_service.list_notifications(
        db, user_id, unread_only=unread_only, limit=limit, offset=offset
    )
    return create_response_envelope(data=result, correlation_id=cid)


@router.get("/unread-count")
async def get_unread_notification_count(
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get fast badge unread counter for notification bell."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    count = await notifications_service.get_unread_count(db, user_id)
    return create_response_envelope(data={"unread_count": count}, correlation_id=cid)


@router.patch("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Mark a notification as read with ownership enforcement."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    try:
        updated = await notifications_service.mark_as_read(db, user_id, notification_id)
        return create_response_envelope(data=updated, correlation_id=cid)
    except (KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Notification {notification_id} not found or access denied.",
        )


@router.post("/mark-all-read")
async def mark_all_notifications_read(
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Mark all unread notifications for current user as read."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    count = await notifications_service.mark_all_as_read(db, user_id)
    return create_response_envelope(data={"marked_read_count": count}, correlation_id=cid)


@router.get("/{notification_id}/delivery")
async def get_notification_delivery_attempts(
    notification_id: str,
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Audit delivery attempts across channels for a specific notification."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    try:
        attempts = await notifications_service.get_delivery_attempts(db, user_id, notification_id)
        return create_response_envelope(
            data={"notification_id": notification_id, "attempts": attempts},
            correlation_id=cid,
        )
    except KeyError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Notification {notification_id} not found or access denied.",
        )
