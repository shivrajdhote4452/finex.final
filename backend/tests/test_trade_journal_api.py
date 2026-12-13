"""Integration tests for Trade Journal API (owner-scoped, plain-text, IDOR-safe)."""

import asyncio
import uuid

import pytest
from backend.app.database import engine
from backend.app.factory import create_app
from backend.app.models.journal import TradeJournalEntry
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient


@pytest.fixture(autouse=True)
async def ensure_journal_table():
    async with engine.begin() as conn:
        await conn.run_sync(lambda sync_conn: TradeJournalEntry.__table__.create(sync_conn, checkfirst=True))


@pytest.fixture
def app():
    return create_app()


def _headers(user_id: str, email: str, name: str) -> dict:
    token = create_access_token(user_id, email, name)
    return {"Authorization": f"Bearer {token}"}


async def _place_order(client: AsyncClient, headers: dict, symbol: str = "RELIANCE", qty: int = 2) -> str:
    await client.get("/api/v1/risk/assessments/me", headers=headers)
    res = await client.post(
        "/api/v1/paper-trading/orders",
        json={
            "symbol": symbol,
            "side": "BUY",
            "quantity": qty,
            "order_type": "MARKET",
            "idempotency_key": f"journal-test-{uuid.uuid4().hex}",
        },
        headers=headers,
    )
    assert res.status_code in (200, 201)
    data = res.json()["data"]
    return data.get("order_id") or data["id"]


@pytest.mark.asyncio
async def test_journal_crud_happy_path_and_non_mutation(app):
    headers = _headers("usr-jrn-1", "jrn1@finex.internal", "Journal User 1")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        order_id = await _place_order(client, headers)
        acct_before = (await client.get("/api/v1/paper-trading/account", headers=headers)).json()["data"]

        # Upsert (create)
        put_res = await client.put(
            f"/api/v1/journal/entries/by-order/{order_id}",
            json={
                "thesis": "Testing breakout volume",
                "strategy_type": "LEARNING",
                "confidence_level": 4,
                "pre_trade_notes": "Entered on 15m candle close",
                "reflection": "Followed stop discipline",
            },
            headers=headers,
        )
        assert put_res.status_code == 200, put_res.text
        entry = put_res.json()["data"]
        assert entry["order_id"] == order_id
        assert entry["thesis"] == "Testing breakout volume"
        assert entry["strategy_type"] == "LEARNING"
        assert entry["confidence_level"] == 4

        # Read by order
        get_res = await client.get(f"/api/v1/journal/entries/by-order/{order_id}", headers=headers)
        assert get_res.status_code == 200
        assert get_res.json()["data"]["id"] == entry["id"]

        # List mine
        list_res = await client.get("/api/v1/journal/entries", headers=headers)
        assert list_res.status_code == 200
        assert list_res.json()["data"]["total"] >= 1
        assert any(i["id"] == entry["id"] for i in list_res.json()["data"]["items"])

        # Update
        upd_res = await client.put(
            f"/api/v1/journal/entries/by-order/{order_id}",
            json={"thesis": "Updated thesis", "confidence_level": 5},
            headers=headers,
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["data"]["thesis"] == "Updated thesis"
        assert upd_res.json()["data"]["confidence_level"] == 5

        # Account cash & positions remain byte-identical
        acct_after = (await client.get("/api/v1/paper-trading/account", headers=headers)).json()["data"]
        assert acct_after["cash_balance"] == acct_before["cash_balance"]
        assert acct_after["positions"] == acct_before["positions"]

        # Delete
        del_res = await client.delete(f"/api/v1/journal/entries/by-order/{order_id}", headers=headers)
        assert del_res.status_code == 200
        assert del_res.json()["data"]["deleted"] is True

        # Deleting non-existent entry returns 404
        del_again = await client.delete(f"/api/v1/journal/entries/by-order/{order_id}", headers=headers)
        assert del_again.status_code == 404


@pytest.mark.asyncio
async def test_journal_cross_user_idor_returns_404(app):
    headers_a = _headers("usr-jrn-a", "jrna@finex.internal", "User A")
    headers_b = _headers("usr-jrn-b", "jrnb@finex.internal", "User B")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        order_a = await _place_order(client, headers_a)
        await client.put(
            f"/api/v1/journal/entries/by-order/{order_a}",
            json={"thesis": "Private note A", "strategy_type": "SIMULATION"},
            headers=headers_a,
        )

        # User B gets 404 (not 403) on GET, PUT, DELETE
        assert (await client.get(f"/api/v1/journal/entries/by-order/{order_a}", headers=headers_b)).status_code == 404
        assert (
            await client.put(
                f"/api/v1/journal/entries/by-order/{order_a}",
                json={"thesis": "Overwrite attempt"},
                headers=headers_b,
            )
        ).status_code == 404
        assert (
            await client.delete(f"/api/v1/journal/entries/by-order/{order_a}", headers=headers_b)
        ).status_code == 404


@pytest.mark.asyncio
async def test_journal_validation_and_concurrent_upsert(app):
    headers = _headers("usr-jrn-val", "jrnval@finex.internal", "Validation User")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        order_id = await _place_order(client, headers)

        # Empty entry rejected with 422
        assert (
            await client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"thesis": "   ", "pre_trade_notes": ""},
                headers=headers,
            )
        ).status_code == 422

        # Confidence out of bounds
        assert (
            await client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"confidence_level": 0},
                headers=headers,
            )
        ).status_code == 422
        assert (
            await client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"confidence_level": 6},
                headers=headers,
            )
        ).status_code == 422

        # Invalid strategy enum
        assert (
            await client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"strategy_type": "YOLO"},
                headers=headers,
            )
        ).status_code == 422

        # Oversized thesis (>1000)
        assert (
            await client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"thesis": "x" * 1001},
                headers=headers,
            )
        ).status_code == 422

        # Concurrent upserts: no 500, single row
        r1, r2 = await asyncio.gather(
            client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"thesis": "Concurrent 1", "confidence_level": 3},
                headers=headers,
            ),
            client.put(
                f"/api/v1/journal/entries/by-order/{order_id}",
                json={"thesis": "Concurrent 2", "confidence_level": 4},
                headers=headers,
            ),
        )
        assert r1.status_code == 200
        assert r2.status_code == 200
        list_res = await client.get("/api/v1/journal/entries", headers=headers)
        matching = [i for i in list_res.json()["data"]["items"] if i["order_id"] == order_id]
        assert len(matching) == 1
