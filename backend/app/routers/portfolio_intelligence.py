"""Portfolio Intelligence API Router.

Task ID: S6-API-02
Author: Shivraj Dhote
Date: 16 October 2026

Exposes:
- GET /portfolio-intelligence: Return deterministic allocation, sector exposure, HHI, and 15% sector shock
- POST /portfolio-intelligence/scenario: Run customized hypothetical sector drawdown stress test
"""

import math
from typing import Any, Dict

from backend.app.config import get_settings
from backend.app.core.envelope import create_response_envelope
from backend.app.database import get_db
from backend.app.dependencies import resolve_usable_quotes_async
from backend.app.domain.paper_trading_service import PaperTradingEngine
from backend.app.domain.portfolio_intelligence_service import (
    SECTOR_TAXONOMY,
    PortfolioIntelligenceService,
)
from backend.app.domain.user_store import user_store
from backend.app.routers.auth import extract_authenticated_user_id, get_current_user_id
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/portfolio-intelligence", tags=["Portfolio Intelligence & Scenarios"])
intelligence_service = PortfolioIntelligenceService()
paper_engine = PaperTradingEngine()
KNOWN_SECTORS = set(SECTOR_TAXONOMY.values())


class ScenarioRequest(BaseModel):
    target_sector: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Target sector (e.g. 'Information Technology', 'Energy & Petrochemicals')",
    )
    shock_percentage: float = Field(
        -15.0,
        ge=-50.0,
        le=0.0,
        description="Hypothetical percentage shock between -50.0 and 0.0 inclusive (e.g. -15.0)",
    )

    @field_validator("target_sector")
    @classmethod
    def validate_target_sector(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("target_sector must not be blank")
        return stripped

    @field_validator("shock_percentage")
    @classmethod
    def validate_shock_percentage(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("shock_percentage must be finite")
        return v


def _build_quotes_payload(resolved_quotes: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    return {
        sym: {
            "price": float(q.price),
            "change_percent": float(q.change_pct) if q.change_pct is not None else 0.0,
            "observation_date": q.observed_at.isoformat() if q.observed_at else None,
            "source": q.source,
            "served_from_cache": q.served_from_cache,
            "is_delayed": q.is_delayed,
            "is_stale": q.is_stale,
            "data_status": q.data_status,
        }
        for sym, q in resolved_quotes.items()
    }


@router.get("")
async def get_portfolio_intelligence(
    request: Request,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve full deterministic intelligence report on current holdings."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    summary = await paper_engine.get_portfolio_summary_db(user_id, db=db)
    holdings = summary.get("positions", [])
    cash = float(summary.get("cash_balance", 0.0))

    holding_symbols = [h["symbol"] for h in holdings]
    resolved_quotes = await resolve_usable_quotes_async(holding_symbols) if holding_symbols else {}
    quotes = _build_quotes_payload(resolved_quotes)
    market_data_mode = get_settings().MARKET_DATA_MODE

    profile = await user_store.get_profile_db(user_id, db=db)
    saved_assessment = profile.risk_assessment or user_store.get_risk_assessment(user_id)
    risk_band = (saved_assessment.get("risk_band") if isinstance(saved_assessment, dict) else None) or profile.risk_band

    report = intelligence_service.compute_intelligence(
        holdings=holdings,
        cash_balance=cash,
        current_quotes=quotes,
        simulated_sector_shock="Information Technology",
        market_data_mode=market_data_mode,
        risk_band=risk_band,
    )

    return create_response_envelope(data=report.model_dump(mode="json"), correlation_id=cid)


@router.post("/scenario")
async def run_scenario_stress_test(
    request: Request,
    payload: ScenarioRequest,
    current_user: dict = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Run a custom hypothetical sector stress test."""
    cid = getattr(request.state, "correlation_id", None)
    user_id = extract_authenticated_user_id(current_user)

    summary = await paper_engine.get_portfolio_summary_db(user_id, db=db)
    holdings = summary.get("positions", [])
    cash = float(summary.get("cash_balance", 0.0))

    holding_symbols = [h["symbol"] for h in holdings]
    resolved_quotes = await resolve_usable_quotes_async(holding_symbols) if holding_symbols else {}
    quotes = _build_quotes_payload(resolved_quotes)
    market_data_mode = get_settings().MARKET_DATA_MODE

    report = intelligence_service.compute_intelligence(
        holdings=holdings,
        cash_balance=cash,
        current_quotes=quotes,
        simulated_sector_shock=payload.target_sector,
        shock_percentage=payload.shock_percentage,
        market_data_mode=market_data_mode,
    )

    if report.data_status in ("EMPTY", "PARTIAL_UNAVAILABLE"):
        reason = (
            "Portfolio has no active holdings."
            if report.data_status == "EMPTY"
            else f"Portfolio has unpriced holdings: {', '.join(report.unpriced_symbols)}."
        )
        return create_response_envelope(
            data={
                "scenario": None,
                "scenario_available": False,
                "data_status": report.data_status,
                "unavailable_reason": reason,
                "baseline_portfolio_value": report.total_portfolio_value,
                "statutory_disclaimer": report.statutory_disclaimer,
            },
            correlation_id=cid,
        )

    if payload.target_sector not in KNOWN_SECTORS:
        raise HTTPException(
            status_code=422,
            detail=f"Unknown target_sector '{payload.target_sector}'.",
        )

    present_sectors = {s.sector for s in (report.sector_exposures or [])}
    if payload.target_sector not in present_sectors:
        raise HTTPException(
            status_code=422,
            detail=f"Target sector '{payload.target_sector}' is not present in your priced holdings.",
        )

    return create_response_envelope(
        data={
            "scenario": report.scenario_shock_15pct_it.model_dump(mode="json")
            if report.scenario_shock_15pct_it
            else None,
            "scenario_available": report.scenario_shock_15pct_it is not None,
            "data_status": report.data_status,
            "baseline_portfolio_value": report.total_portfolio_value,
            "statutory_disclaimer": report.statutory_disclaimer,
        },
        correlation_id=cid,
    )
