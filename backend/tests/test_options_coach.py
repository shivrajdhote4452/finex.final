"""Tests for Deterministic, Educational Options Coach."""

from decimal import Decimal

import pytest
from backend.app.domain.options_coach_service import (
    DISCLAIMER,
    OptionsCoachRequest,
    build_options_coach_plan,
)
from backend.app.domain.options_engine import generate_deterministic_option_chain
from backend.app.factory import create_app
from backend.app.routers.auth import create_access_token
from httpx import ASGITransport, AsyncClient


def _sample_chain():
    return generate_deterministic_option_chain("NIFTY", 24000.0)


@pytest.mark.parametrize(
    "view,risk,expected_status,expected_strategy",
    [
        ("BULLISH", "CONSERVATIVE", "OK", "Bull Call Spread"),
        ("BULLISH", "MODERATE", "OK", "Bull Call Spread"),
        ("BULLISH", "AGGRESSIVE", "OK", "Long Call"),
        ("BEARISH", "CONSERVATIVE", "OK", "Bear Put Spread"),
        ("BEARISH", "MODERATE", "OK", "Bear Put Spread"),
        ("BEARISH", "AGGRESSIVE", "OK", "Long Put"),
        ("NEUTRAL", "CONSERVATIVE", "NEUTRAL_NO_TRADE", None),
        ("NEUTRAL", "MODERATE", "NEUTRAL_NO_TRADE", None),
        ("NEUTRAL", "AGGRESSIVE", "NEUTRAL_NO_TRADE", None),
    ],
)
def test_strategy_selection_matrix(view, risk, expected_status, expected_strategy):
    chain = _sample_chain()
    req = OptionsCoachRequest(
        underlying="NIFTY",
        view=view,
        risk_appetite=risk,
        max_loss_budget_inr=Decimal("100000"),
    )
    res = build_options_coach_plan(req, chain)
    assert res.status == expected_status
    assert res.strategy_name == expected_strategy
    assert res.disclaimer == DISCLAIMER
    if expected_status == "OK":
        assert res.data_label == "MODEL-ESTIMATED"
        assert res.lots >= 1
        assert len(res.payoff_table) == 5


def test_economics_and_budget_too_low():
    chain = _sample_chain()
    # Long Call max_gain is None (unlimited); Long Put max_gain is capped
    lc = build_options_coach_plan(
        OptionsCoachRequest(
            underlying="NIFTY",
            view="BULLISH",
            risk_appetite="AGGRESSIVE",
            max_loss_budget_inr=Decimal("100000"),
        ),
        chain,
    )
    assert lc.max_gain_inr is None
    assert lc.payoff_table[-1].pnl_inr > lc.payoff_table[0].pnl_inr

    lp = build_options_coach_plan(
        OptionsCoachRequest(
            underlying="NIFTY",
            view="BEARISH",
            risk_appetite="AGGRESSIVE",
            max_loss_budget_inr=Decimal("100000"),
        ),
        chain,
    )
    assert lp.max_gain_inr is not None and lp.max_gain_inr > 0
    assert lp.payoff_table[0].pnl_inr > lp.payoff_table[-1].pnl_inr

    # Budget too low -> BUDGET_TOO_LOW, never exceed budget
    low = build_options_coach_plan(
        OptionsCoachRequest(
            underlying="NIFTY",
            view="BULLISH",
            risk_appetite="AGGRESSIVE",
            max_loss_budget_inr=Decimal("1"),
        ),
        chain,
    )
    assert low.status == "BUDGET_TOO_LOW"
    assert low.lots == 0
    assert low.minimum_required_inr is not None and low.minimum_required_inr > 1


def test_chain_unavailable():
    req = OptionsCoachRequest(
        underlying="NIFTY",
        view="BULLISH",
        risk_appetite="MODERATE",
        max_loss_budget_inr=Decimal("50000"),
    )
    res = build_options_coach_plan(req, None)
    assert res.status == "CHAIN_UNAVAILABLE"
    assert res.legs == []
    assert res.data_label == "UNAVAILABLE"
    assert res.disclaimer == DISCLAIMER


@pytest.mark.asyncio
async def test_options_coach_api_auth_and_validation():
    app = create_app()
    token = create_access_token("usr-coach-1", "coach@example.com", "Coach User")
    headers = {"Authorization": f"Bearer {token}"}
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        unauth = await client.post(
            "/api/v1/options/coach",
            json={"underlying": "NIFTY", "view": "BULLISH", "risk_appetite": "MODERATE", "max_loss_budget_inr": 50000},
        )
        assert unauth.status_code == 401

        bad = await client.post(
            "/api/v1/options/coach",
            json={"underlying": "NIFTY", "view": "BULLISH", "risk_appetite": "MODERATE", "max_loss_budget_inr": 0},
            headers=headers,
        )
        assert bad.status_code == 422

        ok = await client.post(
            "/api/v1/options/coach",
            json={"underlying": "NIFTY", "view": "BULLISH", "risk_appetite": "MODERATE", "max_loss_budget_inr": 100000},
            headers=headers,
        )
        assert ok.status_code == 200
        data = ok.json()["data"]
        assert data["status"] in ("OK", "CHAIN_UNAVAILABLE")
        assert data["disclaimer"] == DISCLAIMER
