"""Integration tests for Guided Learning Path API."""

import json
import uuid

import pytest
from backend.app.database import AsyncSessionLocal, engine
from backend.app.factory import create_app
from backend.app.models.core import User
from backend.app.models.learning import LearningProgress
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select


@pytest.fixture(autouse=True)
async def ensure_learning_table():
    suffix = uuid.uuid4().hex[:8]
    uid_a = f"usr-lrn-a-{suffix}"
    uid_b = f"usr-lrn-b-{suffix}"
    async with engine.begin() as conn:
        await conn.run_sync(lambda sc: LearningProgress.__table__.create(sc, checkfirst=True))
    async with AsyncSessionLocal() as db:
        for uid in (uid_a, uid_b):
            existing = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
            if existing is None:
                db.add(User(id=uid, email=f"{uid}@finex.internal", provider_subject=uid))
        await db.commit()
    return uid_a, uid_b


def _headers(uid: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(uid, f'{uid}@finex.internal', uid)}"}


@pytest.mark.asyncio
async def test_learning_path_quiz_scoring_and_isolation(ensure_learning_table):
    uid_a, uid_b = ensure_learning_table
    app = create_app()
    h_a = _headers(uid_a)
    h_b = _headers(uid_b)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        await client.get("/api/v1/risk/assessments/me", headers=h_a)
        await client.get("/api/v1/risk/assessments/me", headers=h_b)
        # 1. GET /path has 4 modules, 12 lessons, no quiz answers
        path_res = await client.get("/api/v1/learning/path", headers=h_a)
        assert path_res.status_code == 200
        path_data = path_res.json()["data"]
        assert len(path_data["modules"]) == 4
        assert path_data["total_count"] == 12
        assert path_data["next_recommended_lesson_id"] == "what-is-a-share"
        assert "correct_index" not in json.dumps(path_data)

        # 2. GET /lessons/{id} omits correct_index and explanation
        les_res = await client.get("/api/v1/learning/lessons/what-is-a-share", headers=h_a)
        assert les_res.status_code == 200
        les_raw = json.dumps(les_res.json()["data"])
        assert "correct_index" not in les_raw
        assert "explanation" not in les_raw

        # 3. Start lesson -> IN_PROGRESS (idempotent)
        st_res = await client.post("/api/v1/learning/lessons/what-is-a-share/start", headers=h_a)
        assert st_res.status_code == 200
        assert st_res.json()["data"]["status"] == "IN_PROGRESS"

        # 4. 404 on unknown lesson, 422 on bad quiz answers
        assert (await client.get("/api/v1/learning/lessons/nonexistent", headers=h_a)).status_code == 404
        assert (
            await client.post("/api/v1/learning/lessons/what-is-a-share/quiz", json={"answers": [0]}, headers=h_a)
        ).status_code == 422
        assert (
            await client.post("/api/v1/learning/lessons/what-is-a-share/quiz", json={"answers": [0, 1, 9]}, headers=h_a)
        ).status_code == 422

        # 5. Failing quiz (0/3 = 0%) -> stays IN_PROGRESS, attempts=1
        fail_res = await client.post(
            "/api/v1/learning/lessons/what-is-a-share/quiz",
            json={"answers": [0, 0, 0]},
            headers=h_a,
        )
        assert fail_res.status_code == 200
        assert fail_res.json()["data"]["passed"] is False
        assert fail_res.json()["data"]["status"] == "IN_PROGRESS"
        assert fail_res.json()["data"]["quiz_attempts"] == 1

        # 6. Passing quiz (3/3 = 100%, correct_index [1, 1, 2]) -> COMPLETED, best=100, attempts=2
        pass_res = await client.post(
            "/api/v1/learning/lessons/what-is-a-share/quiz",
            json={"answers": [1, 1, 2]},
            headers=h_a,
        )
        assert pass_res.status_code == 200
        assert pass_res.json()["data"]["passed"] is True
        assert pass_res.json()["data"]["status"] == "COMPLETED"
        assert pass_res.json()["data"]["quiz_best_score_pct"] == 100.0
        assert pass_res.json()["data"]["quiz_attempts"] == 2

        # 7. Start never downgrades COMPLETED
        st_again = await client.post("/api/v1/learning/lessons/what-is-a-share/start", headers=h_a)
        assert st_again.json()["data"]["status"] == "COMPLETED"

        # 8. Cross-user isolation: User B still has 0% progress
        path_b = (await client.get("/api/v1/learning/path", headers=h_b)).json()["data"]
        assert path_b["completed_count"] == 0
        assert path_b["next_recommended_lesson_id"] == "what-is-a-share"


@pytest.mark.asyncio
async def test_learning_sequential_unlock_and_403_gating(ensure_learning_table):
    uid_a, uid_b = ensure_learning_table
    app = create_app()
    h_a = _headers(uid_a)
    h_b = _headers(uid_b)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Fresh user: lesson 1 unlocked, lessons 2-12 locked
        path_res = await client.get("/api/v1/learning/path", headers=h_a)
        assert path_res.status_code == 200
        flat_lessons = [les for mod in path_res.json()["data"]["modules"] for les in mod["lessons"]]
        assert flat_lessons[0]["id"] == "what-is-a-share"
        assert flat_lessons[0]["locked"] is False
        assert flat_lessons[0]["unlock_requires_lesson_id"] is None
        for i in range(1, len(flat_lessons)):
            assert flat_lessons[i]["locked"] is True
            assert flat_lessons[i]["unlock_requires_lesson_id"] == flat_lessons[i - 1]["id"]

        # GET / start / quiz on locked lesson 2 -> 403
        g2 = await client.get("/api/v1/learning/lessons/nse-bse-demat-broker", headers=h_a)
        assert g2.status_code == 403
        s2 = await client.post("/api/v1/learning/lessons/nse-bse-demat-broker/start", headers=h_a)
        assert s2.status_code == 403
        q2 = await client.post(
            "/api/v1/learning/lessons/nse-bse-demat-broker/quiz", json={"answers": [0, 1, 0]}, headers=h_a
        )
        assert q2.status_code == 403

        # Failing quiz on lesson 1 keeps lesson 2 locked
        fail_1 = await client.post(
            "/api/v1/learning/lessons/what-is-a-share/quiz", json={"answers": [0, 0, 0]}, headers=h_a
        )
        assert fail_1.json()["data"]["passed"] is False
        assert (await client.get("/api/v1/learning/lessons/nse-bse-demat-broker", headers=h_a)).status_code == 403

        # Passing quiz on lesson 1 unlocks lesson 2 (and keeps lesson 3 locked)
        pass_1 = await client.post(
            "/api/v1/learning/lessons/what-is-a-share/quiz", json={"answers": [1, 1, 2]}, headers=h_a
        )
        assert pass_1.json()["data"]["passed"] is True
        assert (await client.get("/api/v1/learning/lessons/nse-bse-demat-broker", headers=h_a)).status_code == 200
        assert (await client.get("/api/v1/learning/lessons/order-types-and-charges", headers=h_a)).status_code == 403

        # Completed lesson 1 stays accessible for revision
        assert (await client.get("/api/v1/learning/lessons/what-is-a-share", headers=h_a)).status_code == 200

        # Cross-user isolation: user B still has lesson 2 locked
        assert (await client.get("/api/v1/learning/lessons/nse-bse-demat-broker", headers=h_b)).status_code == 403
