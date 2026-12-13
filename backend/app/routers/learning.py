"""Guided Learning Path API Router (authenticated, owner-scoped)."""

from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from backend.app.core.envelope import create_response_envelope
from backend.app.database import get_db
from backend.app.domain.learning_curriculum import (
    CURRICULUM_VERSION,
    LESSONS,
    MODULES,
    get_lesson,
)
from backend.app.models.learning import LearningProgress
from backend.app.routers.auth import extract_authenticated_user_id, get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/learning", tags=["Guided Learning Path"])


class QuizSubmissionRequest(BaseModel):
    answers: List[int] = Field(..., min_length=1, max_length=20)


async def _get_user_progress_map(db: AsyncSession, user_id: str) -> Dict[str, LearningProgress]:
    stmt = select(LearningProgress).where(LearningProgress.user_id == user_id)
    rows = (await db.execute(stmt)).scalars().all()
    return {row.lesson_id: row for row in rows}


def _lesson_unlock_state(
    lesson_id: str,
    progress_map: Dict[str, LearningProgress],
) -> Tuple[bool, Optional[str]]:
    """Return (is_unlocked, unlock_requires_lesson_id) for a lesson in curriculum order."""
    idx = next((i for i, les in enumerate(LESSONS) if les.id == lesson_id), 0)
    if idx == 0:
        return True, None
    own_prog = progress_map.get(lesson_id)
    if own_prog and own_prog.status == "COMPLETED":
        return True, None
    prev_lesson = LESSONS[idx - 1]
    prev_prog = progress_map.get(prev_lesson.id)
    if prev_prog and prev_prog.status == "COMPLETED":
        return True, None
    return False, prev_lesson.id


async def _require_unlocked_lesson(
    db: AsyncSession,
    user_id: str,
    lesson_id: str,
) -> Dict[str, LearningProgress]:
    progress_map = await _get_user_progress_map(db, user_id)
    unlocked, _ = _lesson_unlock_state(lesson_id, progress_map)
    if not unlocked:
        raise HTTPException(
            status_code=403,
            detail="Complete the previous lesson's quiz to unlock this lesson.",
        )
    return progress_map


@router.get("/path")
async def get_learning_path(
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Return the full curriculum structure with the authenticated user's progress (no quiz answers)."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    progress_map = await _get_user_progress_map(db, user_id)

    completed_count = 0
    next_recommended: str | None = None
    lessons_by_module: Dict[str, List[dict]] = {m.id: [] for m in MODULES}

    for lesson in LESSONS:
        prog = progress_map.get(lesson.id)
        status = prog.status if prog else "NOT_STARTED"
        unlocked, req_id = _lesson_unlock_state(lesson.id, progress_map)
        if status == "COMPLETED":
            completed_count += 1
        elif unlocked and next_recommended is None:
            next_recommended = lesson.id

        lessons_by_module[lesson.module_id].append(
            {
                "id": lesson.id,
                "module_id": lesson.module_id,
                "title": lesson.title,
                "summary": lesson.summary,
                "estimated_minutes": lesson.estimated_minutes,
                "status": status,
                "locked": not unlocked,
                "unlock_requires_lesson_id": req_id,
                "quiz_best_score_pct": prog.quiz_best_score_pct if prog else None,
                "quiz_attempts": prog.quiz_attempts if prog else 0,
            }
        )

    total_count = len(LESSONS)
    progress_pct = round((completed_count / total_count) * 100.0, 1) if total_count > 0 else 0.0

    modules_out = [
        {
            "id": m.id,
            "title": m.title,
            "description": m.description,
            "order": m.order,
            "lessons": lessons_by_module.get(m.id, []),
        }
        for m in sorted(MODULES, key=lambda x: x.order)
    ]

    return create_response_envelope(
        data={
            "curriculum_version": CURRICULUM_VERSION,
            "modules": modules_out,
            "completed_count": completed_count,
            "total_count": total_count,
            "progress_pct": progress_pct,
            "next_recommended_lesson_id": next_recommended,
        },
        correlation_id=cid,
    )


@router.get("/lessons/{lesson_id}")
async def get_lesson_detail(
    request: Request,
    lesson_id: str,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Return lesson body and quiz questions/options WITHOUT correct_index or explanation."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    lesson = get_lesson(lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")

    progress_map = await _require_unlocked_lesson(db, user_id, lesson_id)
    prog = progress_map.get(lesson_id)

    return create_response_envelope(
        data={
            "id": lesson.id,
            "module_id": lesson.module_id,
            "title": lesson.title,
            "summary": lesson.summary,
            "body": lesson.body,
            "estimated_minutes": lesson.estimated_minutes,
            "status": prog.status if prog else "NOT_STARTED",
            "quiz_best_score_pct": prog.quiz_best_score_pct if prog else None,
            "quiz_attempts": prog.quiz_attempts if prog else 0,
            "quiz": [{"question": q.question, "options": q.options} for q in lesson.quiz],
        },
        correlation_id=cid,
    )


@router.post("/lessons/{lesson_id}/start")
async def start_lesson(
    request: Request,
    lesson_id: str,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Mark a lesson IN_PROGRESS (idempotent; never downgrades COMPLETED)."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    lesson = get_lesson(lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")

    await _require_unlocked_lesson(db, user_id, lesson_id)
    now = datetime.now(timezone.utc)
    stmt = select(LearningProgress).where(
        LearningProgress.user_id == user_id,
        LearningProgress.lesson_id == lesson_id,
    )
    prog = (await db.execute(stmt)).scalar_one_or_none()
    if prog is None:
        prog = LearningProgress(
            user_id=user_id,
            lesson_id=lesson_id,
            status="IN_PROGRESS",
            quiz_attempts=0,
            created_at=now,
            updated_at=now,
        )
        db.add(prog)
        await db.commit()
        await db.refresh(prog)
    elif prog.status == "NOT_STARTED":
        prog.status = "IN_PROGRESS"
        prog.updated_at = now
        await db.commit()
        await db.refresh(prog)

    return create_response_envelope(
        data={"lesson_id": lesson_id, "status": prog.status},
        correlation_id=cid,
    )


@router.post("/lessons/{lesson_id}/quiz")
async def submit_lesson_quiz(
    request: Request,
    lesson_id: str,
    payload: QuizSubmissionRequest,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Score a lesson quiz server-side, update attempts/best score, and mark COMPLETED if score >= 67."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)
    lesson = get_lesson(lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found")

    await _require_unlocked_lesson(db, user_id, lesson_id)

    if len(payload.answers) != len(lesson.quiz):
        raise HTTPException(
            status_code=422,
            detail=f"Expected {len(lesson.quiz)} answers, got {len(payload.answers)}.",
        )
    for idx, ans in enumerate(payload.answers):
        if ans < 0 or ans >= len(lesson.quiz[idx].options):
            raise HTTPException(status_code=422, detail=f"Answer index out of range for question {idx + 1}.")

    correct_count = 0
    results = []
    for idx, q in enumerate(lesson.quiz):
        is_correct = payload.answers[idx] == q.correct_index
        if is_correct:
            correct_count += 1
        results.append({"question_index": idx, "correct": is_correct, "explanation": q.explanation})

    score_pct = round((correct_count / len(lesson.quiz)) * 100.0, 1)
    passed = score_pct >= 67.0
    now = datetime.now(timezone.utc)

    stmt = select(LearningProgress).where(
        LearningProgress.user_id == user_id,
        LearningProgress.lesson_id == lesson_id,
    )
    prog = (await db.execute(stmt)).scalar_one_or_none()
    if prog is None:
        prog = LearningProgress(
            user_id=user_id,
            lesson_id=lesson_id,
            status="COMPLETED" if passed else "IN_PROGRESS",
            quiz_best_score_pct=score_pct,
            quiz_attempts=1,
            completed_at=now if passed else None,
            created_at=now,
            updated_at=now,
        )
        db.add(prog)
    else:
        prog.quiz_attempts = (prog.quiz_attempts or 0) + 1
        prog.quiz_best_score_pct = max(prog.quiz_best_score_pct or 0.0, score_pct)
        if passed and prog.status != "COMPLETED":
            prog.status = "COMPLETED"
            if prog.completed_at is None:
                prog.completed_at = now
        elif prog.status == "NOT_STARTED":
            prog.status = "IN_PROGRESS"
        prog.updated_at = now

    await db.commit()
    await db.refresh(prog)

    return create_response_envelope(
        data={
            "lesson_id": lesson_id,
            "score_pct": score_pct,
            "passed": passed,
            "status": prog.status,
            "quiz_best_score_pct": prog.quiz_best_score_pct,
            "quiz_attempts": prog.quiz_attempts,
            "results": results,
        },
        correlation_id=cid,
    )
