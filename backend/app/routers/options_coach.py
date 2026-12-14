"""Deterministic, Educational Options Coach API Router."""

from typing import Optional

from backend.app.core.envelope import create_response_envelope
from backend.app.dependencies import get_angel_adapter
from backend.app.domain.options_coach_service import (
    OptionsCoachRequest,
    build_options_coach_plan,
)
from backend.app.domain.options_engine import OptionChainResponse, get_upcoming_nse_expiries
from backend.app.routers.auth import extract_authenticated_user_id, get_current_user_id
from backend.app.routers.market import get_option_chain
from fastapi import APIRouter, Depends, Request

router = APIRouter(prefix="/options", tags=["Options Coach"])


@router.post("/coach")
async def get_options_coach_plan(
    payload: OptionsCoachRequest,
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    angel_adapter=Depends(get_angel_adapter),
):
    """Return a deterministic, educational defined-risk options strategy plan."""
    cid = getattr(request.state, "correlation_id", None)
    _ = extract_authenticated_user_id(current_user)

    expiries = get_upcoming_nse_expiries(count=2)
    target_expiry: Optional[str] = None
    if payload.expiry_preference == "NEXT" and len(expiries) > 1:
        target_expiry = expiries[1].isoformat()
    elif expiries:
        target_expiry = expiries[0].isoformat()

    chain: Optional[OptionChainResponse] = None
    try:
        envelope = await get_option_chain(
            symbol=payload.underlying,
            expiry=target_expiry,
            request=request,
            angel_adapter=angel_adapter,
        )
        raw_data = envelope.get("data") if isinstance(envelope, dict) else None
        if isinstance(raw_data, dict):
            chain = OptionChainResponse.model_validate(raw_data)
    except Exception:
        chain = None

    plan = build_options_coach_plan(payload, chain)
    return create_response_envelope(data=plan.model_dump(mode="json"), correlation_id=cid)
