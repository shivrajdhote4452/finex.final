"""Deterministic, Educational Options Coach Service."""

from decimal import ROUND_HALF_UP, Decimal
from typing import List, Literal, Optional

from backend.app.domain.options_engine import OptionChainResponse, OptionContract, StrikeRow
from pydantic import BaseModel, Field, field_validator

DISCLAIMER = "Educational simulation only, not investment advice. Options can expire worthless."


class OptionsCoachRequest(BaseModel):
    underlying: Literal["NIFTY", "BANKNIFTY", "FINNIFTY"]
    view: Literal["BULLISH", "BEARISH", "NEUTRAL"]
    risk_appetite: Literal["CONSERVATIVE", "MODERATE", "AGGRESSIVE"]
    max_loss_budget_inr: Decimal = Field(..., gt=Decimal("0"), le=Decimal("10000000"))
    expiry_preference: Literal["NEAREST", "NEXT"] = "NEAREST"

    @field_validator("max_loss_budget_inr")
    @classmethod
    def _validate_finite(cls, v: Decimal) -> Decimal:
        if not v.is_finite():
            raise ValueError("max_loss_budget_inr must be finite.")
        return v


class CoachLeg(BaseModel):
    action: Literal["BUY", "SELL"]
    option_type: Literal["CE", "PE"]
    strike: float
    expiry: str
    premium: float
    lot_size: int
    delta: Optional[float] = None
    theta: Optional[float] = None
    vega: Optional[float] = None
    gamma: Optional[float] = None


class PayoffPoint(BaseModel):
    move_pct: float
    underlying_price: float
    pnl_inr: float


class OptionsCoachResponse(BaseModel):
    status: Literal["OK", "NEUTRAL_NO_TRADE", "BUDGET_TOO_LOW", "CHAIN_UNAVAILABLE"]
    underlying: str
    spot_price: Optional[float] = None
    strategy_name: Optional[str] = None
    lots: int = 0
    legs: List[CoachLeg] = Field(default_factory=list)
    net_premium_per_lot_inr: Optional[float] = None
    max_loss_inr: Optional[float] = None
    max_gain_inr: Optional[float] = None
    minimum_required_inr: Optional[float] = None
    breakevens: List[float] = Field(default_factory=list)
    payoff_table: List[PayoffPoint] = Field(default_factory=list)
    explanation: str
    learning_suggestion: Optional[str] = None
    data_label: str
    disclaimer: str = DISCLAIMER


def _q2(val: Decimal) -> float:
    return float(val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _leg_from_contract(
    action: Literal["BUY", "SELL"],
    option_type: Literal["CE", "PE"],
    strike: float,
    expiry: str,
    c: OptionContract,
) -> CoachLeg:
    return CoachLeg(
        action=action,
        option_type=option_type,
        strike=strike,
        expiry=expiry,
        premium=c.ltp,
        lot_size=c.lot_size,
        delta=c.greeks.delta if c.greeks else None,
        theta=c.greeks.theta if c.greeks else None,
        vega=c.greeks.vega if c.greeks else None,
        gamma=c.greeks.gamma if c.greeks else None,
    )


def _find_atm_index(strikes: List[StrikeRow], spot: float) -> int:
    best_idx = 0
    best_diff = abs(strikes[0].strike_price - spot)
    for i, row in enumerate(strikes):
        diff = abs(row.strike_price - spot)
        if diff < best_diff:
            best_diff = diff
            best_idx = i
    return best_idx


def _compute_payoff(
    *,
    spot: Decimal,
    legs: List[CoachLeg],
    lots: int,
) -> List[PayoffPoint]:
    moves = [-2, -1, 0, 1, 2]
    points: List[PayoffPoint] = []
    for m in moves:
        s_t = spot * (Decimal("1") + Decimal(m) / Decimal("100"))
        pnl = Decimal("0")
        for leg in legs:
            k = Decimal(str(leg.strike))
            prem = Decimal(str(leg.premium))
            intrinsic = max(Decimal("0"), s_t - k) if leg.option_type == "CE" else max(Decimal("0"), k - s_t)
            leg_pnl_per_unit = (intrinsic - prem) if leg.action == "BUY" else (prem - intrinsic)
            pnl += leg_pnl_per_unit * Decimal(leg.lot_size) * Decimal(lots)
        points.append(
            PayoffPoint(
                move_pct=float(m),
                underlying_price=_q2(s_t),
                pnl_inr=_q2(pnl),
            )
        )
    return points


def build_options_coach_plan(
    req: OptionsCoachRequest,
    chain: Optional[OptionChainResponse],
) -> OptionsCoachResponse:
    """Deterministically select and size an educational options strategy."""
    if req.view == "NEUTRAL":
        return OptionsCoachResponse(
            status="NEUTRAL_NO_TRADE",
            underlying=req.underlying,
            spot_price=chain.spot_price if chain else None,
            explanation=(
                "Your market view is NEUTRAL. This educational coach only covers directional defined-risk "
                "strategies (long calls/puts and vertical spreads), so no directional trade fits a neutral view."
            ),
            learning_suggestion="Explore the Guided Learning Path (Risk & Options basics) before taking directional views.",
            data_label="MODEL-ESTIMATED"
            if (chain and chain.chain_type == "MODEL_ESTIMATED")
            else (chain.source if chain else "UNAVAILABLE"),
        )

    if chain is None or not chain.strikes or chain.spot_price <= 0:
        return OptionsCoachResponse(
            status="CHAIN_UNAVAILABLE",
            underlying=req.underlying,
            explanation="Option chain data is currently unavailable or incomplete. No strikes or premiums were fabricated.",
            data_label="UNAVAILABLE",
        )

    data_label = "MODEL-ESTIMATED" if chain.chain_type == "MODEL_ESTIMATED" else chain.source
    strikes = sorted(chain.strikes, key=lambda r: r.strike_price)
    atm_idx = _find_atm_index(strikes, chain.spot_price)
    expiry = chain.selected_expiry
    lot_size = chain.lot_size

    legs: List[CoachLeg] = []
    strategy_name = ""
    net_prem_per_unit = Decimal("0")
    max_loss_per_lot = Decimal("0")
    max_gain_per_lot: Optional[Decimal] = None
    breakevens: List[float] = []
    explanation = ""

    if req.view == "BULLISH" and req.risk_appetite in ("CONSERVATIVE", "MODERATE"):
        short_idx = min(len(strikes) - 1, atm_idx + 1)
        if short_idx == atm_idx:
            return OptionsCoachResponse(
                status="CHAIN_UNAVAILABLE",
                underlying=req.underlying,
                spot_price=chain.spot_price,
                explanation="Insufficient strikes above ATM to construct a Bull Call Spread.",
                data_label=data_label,
            )
        long_row = strikes[atm_idx]
        short_row = strikes[short_idx]
        if long_row.call.ltp <= 0 or short_row.call.ltp <= 0:
            return OptionsCoachResponse(
                status="CHAIN_UNAVAILABLE",
                underlying=req.underlying,
                spot_price=chain.spot_price,
                explanation="Option premiums are unavailable for the selected Bull Call Spread strikes.",
                data_label=data_label,
            )
        strategy_name = "Bull Call Spread"
        legs = [
            _leg_from_contract("BUY", "CE", long_row.strike_price, expiry, long_row.call),
            _leg_from_contract("SELL", "CE", short_row.strike_price, expiry, short_row.call),
        ]
        net_prem_per_unit = Decimal(str(long_row.call.ltp)) - Decimal(str(short_row.call.ltp))
        if net_prem_per_unit <= 0:
            net_prem_per_unit = Decimal("0.05")
        width = Decimal(str(short_row.strike_price)) - Decimal(str(long_row.strike_price))
        max_loss_per_lot = net_prem_per_unit * Decimal(lot_size)
        max_gain_per_lot = max(Decimal("0"), width - net_prem_per_unit) * Decimal(lot_size)
        breakevens = [_q2(Decimal(str(long_row.strike_price)) + net_prem_per_unit)]
        explanation = (
            f"Bull Call Spread (Buy {long_row.strike_price} CE / Sell {short_row.strike_price} CE) caps both "
            "downside risk and upside gain, lowering net premium outlay compared to a naked long call. "
            "Profits if the underlying settles above breakeven at expiry; loses up to net debit paid if below. "
            "Watch theta (time decay), which erodes option value as expiry approaches."
        )

    elif req.view == "BULLISH" and req.risk_appetite == "AGGRESSIVE":
        long_row = strikes[atm_idx]
        if long_row.call.ltp <= 0:
            return OptionsCoachResponse(
                status="CHAIN_UNAVAILABLE",
                underlying=req.underlying,
                spot_price=chain.spot_price,
                explanation="Option premium is unavailable for the selected Long Call strike.",
                data_label=data_label,
            )
        strategy_name = "Long Call"
        legs = [_leg_from_contract("BUY", "CE", long_row.strike_price, expiry, long_row.call)]
        net_prem_per_unit = Decimal(str(long_row.call.ltp))
        max_loss_per_lot = net_prem_per_unit * Decimal(lot_size)
        max_gain_per_lot = None  # Unlimited upside
        breakevens = [_q2(Decimal(str(long_row.strike_price)) + net_prem_per_unit)]
        explanation = (
            f"Long Call (Buy {long_row.strike_price} CE) offers uncapped upside if the underlying rallies strongly "
            "above breakeven, with risk strictly limited to the premium paid. "
            "Theta decay accelerates near expiry if the underlying stays flat."
        )

    elif req.view == "BEARISH" and req.risk_appetite in ("CONSERVATIVE", "MODERATE"):
        short_idx = max(0, atm_idx - 1)
        if short_idx == atm_idx:
            return OptionsCoachResponse(
                status="CHAIN_UNAVAILABLE",
                underlying=req.underlying,
                spot_price=chain.spot_price,
                explanation="Insufficient strikes below ATM to construct a Bear Put Spread.",
                data_label=data_label,
            )
        long_row = strikes[atm_idx]
        short_row = strikes[short_idx]
        if long_row.put.ltp <= 0 or short_row.put.ltp <= 0:
            return OptionsCoachResponse(
                status="CHAIN_UNAVAILABLE",
                underlying=req.underlying,
                spot_price=chain.spot_price,
                explanation="Option premiums are unavailable for the selected Bear Put Spread strikes.",
                data_label=data_label,
            )
        strategy_name = "Bear Put Spread"
        legs = [
            _leg_from_contract("BUY", "PE", long_row.strike_price, expiry, long_row.put),
            _leg_from_contract("SELL", "PE", short_row.strike_price, expiry, short_row.put),
        ]
        net_prem_per_unit = Decimal(str(long_row.put.ltp)) - Decimal(str(short_row.put.ltp))
        if net_prem_per_unit <= 0:
            net_prem_per_unit = Decimal("0.05")
        width = Decimal(str(long_row.strike_price)) - Decimal(str(short_row.strike_price))
        max_loss_per_lot = net_prem_per_unit * Decimal(lot_size)
        max_gain_per_lot = max(Decimal("0"), width - net_prem_per_unit) * Decimal(lot_size)
        breakevens = [_q2(Decimal(str(long_row.strike_price)) - net_prem_per_unit)]
        explanation = (
            f"Bear Put Spread (Buy {long_row.strike_price} PE / Sell {short_row.strike_price} PE) defines both "
            "max loss and max gain while reducing premium cost. Profits if the underlying falls below breakeven; "
            "theta decay works against the position if the move is slow."
        )

    else:  # BEARISH + AGGRESSIVE
        long_row = strikes[atm_idx]
        if long_row.put.ltp <= 0:
            return OptionsCoachResponse(
                status="CHAIN_UNAVAILABLE",
                underlying=req.underlying,
                spot_price=chain.spot_price,
                explanation="Option premium is unavailable for the selected Long Put strike.",
                data_label=data_label,
            )
        strategy_name = "Long Put"
        legs = [_leg_from_contract("BUY", "PE", long_row.strike_price, expiry, long_row.put)]
        net_prem_per_unit = Decimal(str(long_row.put.ltp))
        max_loss_per_lot = net_prem_per_unit * Decimal(lot_size)
        max_gain_per_lot = max(Decimal("0"), Decimal(str(long_row.strike_price)) - net_prem_per_unit) * Decimal(
            lot_size
        )
        breakevens = [_q2(Decimal(str(long_row.strike_price)) - net_prem_per_unit)]
        explanation = (
            f"Long Put (Buy {long_row.strike_price} PE) profits when the underlying falls below breakeven, "
            "with maximum loss capped at the premium paid. Theta decay erodes value if the underlying stays flat."
        )

    if max_loss_per_lot > req.max_loss_budget_inr:
        return OptionsCoachResponse(
            status="BUDGET_TOO_LOW",
            underlying=req.underlying,
            spot_price=chain.spot_price,
            strategy_name=strategy_name,
            lots=0,
            legs=legs,
            net_premium_per_lot_inr=_q2(max_loss_per_lot),
            max_loss_inr=None,
            max_gain_inr=_q2(max_gain_per_lot) if max_gain_per_lot is not None else None,
            minimum_required_inr=_q2(max_loss_per_lot),
            breakevens=breakevens,
            explanation=(
                f"1 lot of {strategy_name} requires ₹{_q2(max_loss_per_lot):,.2f} max risk, which exceeds your "
                f"₹{_q2(req.max_loss_budget_inr):,.2f} budget. Increase budget or review smaller-lot concepts."
            ),
            data_label=data_label,
        )

    lots = int(req.max_loss_budget_inr // max_loss_per_lot)
    lots = max(1, lots)
    total_max_loss = max_loss_per_lot * Decimal(lots)
    total_max_gain = (max_gain_per_lot * Decimal(lots)) if max_gain_per_lot is not None else None
    payoff = _compute_payoff(spot=Decimal(str(chain.spot_price)), legs=legs, lots=lots)

    return OptionsCoachResponse(
        status="OK",
        underlying=req.underlying,
        spot_price=chain.spot_price,
        strategy_name=strategy_name,
        lots=lots,
        legs=legs,
        net_premium_per_lot_inr=_q2(max_loss_per_lot),
        max_loss_inr=_q2(total_max_loss),
        max_gain_inr=_q2(total_max_gain) if total_max_gain is not None else None,
        breakevens=breakevens,
        payoff_table=payoff,
        explanation=explanation,
        data_label=data_label,
    )
