"""Regression tests for PR 18: Admin privacy enforcement and OpenAPI schema sync."""

import json
from pathlib import Path

import pytest
from backend.app.factory import create_app
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient

ADMIN_GET_ENDPOINTS = [
    "/api/v1/admin/overview",
    "/api/v1/admin/users",
    "/api/v1/admin/orders",
    "/api/v1/admin/system-health",
    "/api/v1/admin/me",
    "/api/v1/admin/errors",
    "/api/v1/admin/errors/summary",
    "/api/v1/admin/analytics",
    "/api/v1/admin/market-provider",
]


@pytest.mark.asyncio
async def test_admin_endpoints_block_unauthenticated_and_non_owner():
    app = create_app()
    non_owner_token = create_access_token("usr-non-owner-1", "nonowner@example.com", "Non Owner")
    non_owner_headers = {"Authorization": f"Bearer {non_owner_token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        for ep in ADMIN_GET_ENDPOINTS:
            r_unauth = await client.get(ep)
            assert r_unauth.status_code == 401, f"Expected 401 on {ep}, got {r_unauth.status_code}"

            r_non_owner = await client.get(ep, headers=non_owner_headers)
            assert r_non_owner.status_code == 403, f"Expected 403 on {ep}, got {r_non_owner.status_code}"

        r_post_unauth = await client.post("/api/v1/admin/market-provider", json={"provider": "angel_one"})
        assert r_post_unauth.status_code == 401
        r_post_non_owner = await client.post(
            "/api/v1/admin/market-provider", json={"provider": "angel_one"}, headers=non_owner_headers
        )
        assert r_post_non_owner.status_code == 403


def test_openapi_json_is_synced_and_contains_new_endpoints():
    repo_root = Path(__file__).resolve().parents[2]
    disk_spec = json.loads((repo_root / "docs" / "openapi.json").read_text(encoding="utf-8"))
    live_spec = create_app().openapi()
    assert disk_spec == live_spec

    paths = set(disk_spec.get("paths", {}).keys())
    for required_fragment in ("journal", "learning", "analytics", "options/coach", "alerts", "notifications"):
        assert any(required_fragment in p for p in paths), f"Missing {required_fragment} in docs/openapi.json"
