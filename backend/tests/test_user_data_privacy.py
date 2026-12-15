"""Tests for PR 20: User Data Export & Account Deletion (Privacy)."""

import uuid

import pytest
from backend.app.config import get_settings
from backend.app.database import AsyncSessionLocal
from backend.app.models.core import User
from backend.app.routers.auth import create_access_token
from backend.app.services.password_service import hash_password
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select


@pytest.mark.asyncio
async def test_data_export_and_account_deletion_lifecycle(app):
    uid_a = f"usr-priv-a-{uuid.uuid4().hex[:6]}"
    uid_b = f"usr-priv-b-{uuid.uuid4().hex[:6]}"
    email_a = f"{uid_a}@example.com"
    email_b = f"{uid_b}@example.com"

    async with AsyncSessionLocal() as session:
        session.add(
            User(
                id=uid_a,
                email=email_a,
                provider="email",
                provider_subject=f"sub-{uid_a}",
                password_hash=hash_password("StrongPass!123"),
                is_active=True,
                is_verified=True,
            )
        )
        session.add(
            User(
                id=uid_b,
                email=email_b,
                provider="email",
                provider_subject=f"sub-{uid_b}",
                password_hash=hash_password("StrongPass!123"),
                is_active=True,
                is_verified=True,
            )
        )
        await session.commit()

    tok_a = create_access_token(uid_a, email_a, "Privacy User A")
    headers_a = {"Authorization": f"Bearer {tok_a}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Unauthenticated export & delete blocked
        assert (await client.get("/api/v1/me/data-export")).status_code == 401
        assert (await client.request("DELETE", "/api/v1/me/account", json={"confirm": "DELETE"})).status_code == 401

        # 2. Export contains only own data and no password_hash / secrets
        exp_res = await client.get("/api/v1/me/data-export", headers=headers_a)
        assert exp_res.status_code == 200
        exp_data = exp_res.json()
        assert exp_data["user"]["id"] == uid_a
        assert exp_data["user"]["email"] == email_a
        assert "password_hash" not in exp_res.text
        assert email_b not in exp_res.text
        for section in (
            "truncated",
            "journal_entries",
            "learning_progress",
            "alert_events",
            "allocation_snapshots",
            "ask_finex_proposals",
        ):
            assert section in exp_data

        # 3. Wrong confirm rejected
        bad_del = await client.request("DELETE", "/api/v1/me/account", json={"confirm": "NOPE"}, headers=headers_a)
        assert bad_del.status_code == 422

        # 4. Valid delete removes user A, leaves user B untouched
        ok_del = await client.request("DELETE", "/api/v1/me/account", json={"confirm": "DELETE"}, headers=headers_a)
        assert ok_del.status_code == 200
        assert ok_del.json()["data"]["deleted"] is True

    async with AsyncSessionLocal() as session:
        assert (await session.execute(select(User).where(User.id == uid_a))).scalar_one_or_none() is None
        assert (await session.execute(select(User).where(User.id == uid_b))).scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_owner_cannot_self_delete(app):
    settings = get_settings()
    owner_uid = f"usr-owner-priv-{uuid.uuid4().hex[:6]}"
    async with AsyncSessionLocal() as session:
        existing = (await session.execute(select(User).where(User.email == settings.OWNER_EMAIL))).scalar_one_or_none()
        if existing:
            owner_uid = existing.id
        else:
            session.add(
                User(
                    id=owner_uid,
                    email=settings.OWNER_EMAIL,
                    provider="google",
                    provider_subject=f"sub-{owner_uid}",
                    is_active=True,
                    is_verified=True,
                )
            )
            await session.commit()

    tok_owner = create_access_token(owner_uid, settings.OWNER_EMAIL, "Owner")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.request(
            "DELETE",
            "/api/v1/me/account",
            json={"confirm": "DELETE"},
            headers={"Authorization": f"Bearer {tok_owner}"},
        )
        assert res.status_code == 403
