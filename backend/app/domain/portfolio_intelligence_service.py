"""Portfolio Intelligence Service & Deterministic Scenario Stress Testing.

Task ID: S6-API-02
Author: Shivraj Dhote
Date: 16 October 2026

Coordinates:
1. Deterministic portfolio analytics: allocation, sector exposure, HHI concentration, diversification score.
2. Top contributors and detractors derived strictly from verified quotes and cost bases.
3. Scenario stress testing: hypothetical sector shock with clear disclosure.
4. Missing data defense: missing or stale quotes produce explicit PARTIAL_UNAVAILABLE status, never zero-valued totals.
"""

import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

# Verified Official NSE Sector Taxonomy Mapping
SECTOR_TAXONOMY: Dict[str, str] = {
    "RELIANCE": "Energy & Petrochemicals",
    "TCS": "Information Technology",
    "INFY": "Information Technology",
    "HDFCBANK": "Financial Services",
    "ICICIBANK": "Financial Services",
    "SBIN": "Financial Services",
    "BHARTIARTL": "Telecommunication",
    "ITC": "Fast Moving Consumer Goods",
    "KOTAKBANK": "Financial Services",
    "LT": "Construction & Infrastructure",
}

QuoteTrustLabel = Literal["LIVE", "CACHED", "HISTORICAL_REPLAY", "END_OF_DAY", "UNAVAILABLE"]
PortfolioDataStatus = Literal["COMPLETE", "EMPTY", "PARTIAL_UNAVAILABLE"]
RiskAlignmentStatus = Literal["ALIGNED", "REVIEW", "NO_ASSESSMENT", "UNAVAILABLE"]


class RiskAlignmentResult(BaseModel):
    risk_band: Optional[str] = None
    status: RiskAlignmentStatus
    reasons: List[str] = Field(default_factory=list)


# Illustrative educational heuristics for portfolio-vs-risk-band alignment.
# These are learning indicators only, not suitability verdicts or buy/sell instructions.
_RISK_BAND_THRESHOLDS: Dict[str, Dict[str, float]] = {
    "Conservative": {"equity_max": 60.0, "top_holding_max": 25.0, "sector_max": 40.0},
    "Moderate": {"equity_max": 85.0, "top_holding_max": 35.0, "sector_max": 50.0},
    "Aggressive": {"top_holding_max": 50.0, "sector_max": 65.0},
}


def compute_risk_alignment(
    risk_band: Optional[str],
    data_status: PortfolioDataStatus,
    equity_weight_pct: Optional[float] = None,
    top_holding_symbol: Optional[str] = None,
    top_holding_pct: Optional[float] = None,
    sector_exposures: Optional[List["SectorExposure"]] = None,
) -> RiskAlignmentResult:
    """Compute illustrative educational risk-band alignment from portfolio metrics."""
    normalized_band = risk_band.strip().title() if isinstance(risk_band, str) and risk_band.strip() else None
    if not normalized_band or normalized_band not in _RISK_BAND_THRESHOLDS:
        return RiskAlignmentResult(risk_band=None, status="NO_ASSESSMENT", reasons=[])

    if data_status in ("EMPTY", "PARTIAL_UNAVAILABLE"):
        return RiskAlignmentResult(risk_band=normalized_band, status="UNAVAILABLE", reasons=[])

    limits = _RISK_BAND_THRESHOLDS[normalized_band]
    reasons: List[str] = []

    if "equity_max" in limits and equity_weight_pct is not None and equity_weight_pct > limits["equity_max"]:
        reasons.append(
            f"Equity allocation is {equity_weight_pct:.1f}% (above {limits['equity_max']:.0f}% illustrative "
            f"threshold for {normalized_band} — worth reviewing while learning)."
        )

    if top_holding_pct is not None and top_holding_pct > limits["top_holding_max"]:
        sym_label = top_holding_symbol or "Top holding"
        reasons.append(
            f"{sym_label} is {top_holding_pct:.1f}% of the portfolio (above {limits['top_holding_max']:.0f}% "
            f"illustrative threshold for {normalized_band} — worth reviewing while learning)."
        )

    for sec in sector_exposures or []:
        if sec.weight_pct > limits["sector_max"]:
            reasons.append(
                f"{sec.sector} exposure is {sec.weight_pct:.1f}% (above {limits['sector_max']:.0f}% "
                f"illustrative threshold for {normalized_band} — worth reviewing while learning)."
            )

    if reasons:
        return RiskAlignmentResult(risk_band=normalized_band, status="REVIEW", reasons=reasons)
    return RiskAlignmentResult(risk_band=normalized_band, status="ALIGNED", reasons=[])


def derive_quote_trust_label(
    quote: Optional[Dict[str, Any]],
    market_data_mode: str = "",
) -> QuoteTrustLabel:
    """Derive a conservative quote trust label from quote metadata and MARKET_DATA_MODE.

    Precedence:
    1. Missing quote, missing/non-positive/non-finite price, is_stale=True, or
       data_status='stale' (case-insensitive) -> UNAVAILABLE
    2. HISTORICAL_REPLAY (mode or source indicates replay/historical/baseline_snapshot)
       -> HISTORICAL_REPLAY (even when served_from_cache=True)
    3. END_OF_DAY (source or data_status indicates eod/end_of_day)
       -> END_OF_DAY (even when served_from_cache=True)
    4. served_from_cache=True -> CACHED (never labeled LIVE)
    5. Non-delayed, data_status in {'fresh', 'live'}, mode in {'INDIAN_LIVE_DATA', 'US_ALPACA_PAPER'},
       and non-fixture source -> LIVE
    6. Otherwise -> UNAVAILABLE
    """
    if not quote or quote.get("price") is None:
        return "UNAVAILABLE"
    try:
        price_val = float(quote["price"])
    except (TypeError, ValueError):
        return "UNAVAILABLE"
    if not math.isfinite(price_val) or price_val <= 0.0:
        return "UNAVAILABLE"

    status_lower = str(quote.get("data_status") or "").strip().lower()
    if quote.get("is_stale") or status_lower == "stale":
        return "UNAVAILABLE"

    mode_upper = (market_data_mode or "").strip().upper()
    source_lower = str(quote.get("source") or "").strip().lower()

    if "HISTORICAL_REPLAY" in mode_upper or "REPLAY" in mode_upper:
        return "HISTORICAL_REPLAY"
    if "replay" in source_lower or "historical" in source_lower or "baseline_snapshot" in source_lower:
        return "HISTORICAL_REPLAY"
    if "eod" in source_lower or "end_of_day" in source_lower or status_lower == "eod":
        return "END_OF_DAY"
    if quote.get("served_from_cache"):
        return "CACHED"
    if (
        not quote.get("is_delayed")
        and status_lower in {"fresh", "live"}
        and mode_upper in {"INDIAN_LIVE_DATA", "US_ALPACA_PAPER"}
        and source_lower
        and "fixture" not in source_lower
    ):
        return "LIVE"
    return "UNAVAILABLE"


class QuoteMetadataItem(BaseModel):
    source: Optional[str] = None
    observed_at: Optional[str] = None
    sector: Optional[str] = None
    trust_label: QuoteTrustLabel


class SectorExposure(BaseModel):
    sector: str
    market_value: float
    weight_pct: float
    securities_count: int


class ContributorItem(BaseModel):
    symbol: str
    unrealized_pnl: float
    unrealized_pnl_pct: float
    contribution_weight_pct: float


class ScenarioShockResult(BaseModel):
    scenario_name: str
    target_sector: str
    shock_pct: float
    baseline_portfolio_value: float
    estimated_rupee_impact: float
    post_shock_portfolio_value: float
    is_hypothetical: bool = True
    disclaimer: str


class PortfolioIntelligenceReport(BaseModel):
    snapshot_date: str
    generated_at: datetime
    data_status: PortfolioDataStatus
    active_positions_count: int
    priced_positions_count: int
    unpriced_symbols: List[str] = Field(default_factory=list)
    quote_metadata: Dict[str, QuoteMetadataItem] = Field(default_factory=dict)
    total_portfolio_value: Optional[float] = None
    cash_balance: float
    equity_market_value: Optional[float] = None
    cash_weight_pct: Optional[float] = None
    equity_weight_pct: Optional[float] = None
    sector_exposures: Optional[List[SectorExposure]] = None
    sector_data_complete: bool = True
    hhi_concentration_score: Optional[float] = None
    top_holding_symbol: Optional[str] = None
    top_holding_pct: Optional[float] = None
    top_3_concentration_pct: Optional[float] = None
    diversification_score: Optional[float] = None
    top_contributors: List[ContributorItem] = Field(default_factory=list)
    top_detractors: List[ContributorItem] = Field(default_factory=list)
    scenario_shock_15pct_it: Optional[ScenarioShockResult] = None
    risk_alignment: Optional[RiskAlignmentResult] = None
    is_complete: bool = True
    missing_data_fields: List[str] = Field(default_factory=list)
    statutory_disclaimer: str


STATUTORY_INTELLIGENCE_DISCLAIMER = (
    "STATUTORY DISCLAIMER: Portfolio intelligence metrics are generated through deterministic mathematical "
    "computation on verified exchange records. All scenario models (including sector shocks) are hypothetical stress tests "
    "for educational evaluation only and do not constitute trading advice, projections, or buy/sell recommendations."
)


class PortfolioIntelligenceService:
    """Calculates deterministic portfolio metrics and runs educational stress tests."""

    def compute_intelligence(
        self,
        holdings: List[Dict[str, Any]],
        cash_balance: float,
        current_quotes: Dict[str, Dict[str, Any]],
        snapshot_date: Optional[str] = None,
        simulated_sector_shock: str = "Information Technology",
        shock_percentage: float = -15.0,
        market_data_mode: str = "",
        risk_band: Optional[str] = None,
    ) -> PortfolioIntelligenceReport:
        now_utc = datetime.now(timezone.utc)
        resolved_snapshot_date = snapshot_date or now_utc.date().isoformat()
        real_cash = round(float(cash_balance), 2)

        if not math.isfinite(shock_percentage) or shock_percentage < -50.0 or shock_percentage > 0.0:
            raise ValueError("shock_percentage must be finite and between -50.0 and 0.0 inclusive")

        # Empty portfolio: no holdings
        if not holdings:
            cash_wt = 100.0 if real_cash > 0 else 0.0
            equity_wt = 0.0
            return PortfolioIntelligenceReport(
                snapshot_date=resolved_snapshot_date,
                generated_at=now_utc,
                data_status="EMPTY",
                active_positions_count=0,
                priced_positions_count=0,
                unpriced_symbols=[],
                quote_metadata={},
                total_portfolio_value=real_cash,
                cash_balance=real_cash,
                equity_market_value=0.0,
                cash_weight_pct=cash_wt,
                equity_weight_pct=equity_wt,
                sector_exposures=[],
                sector_data_complete=True,
                hhi_concentration_score=None,
                top_holding_symbol=None,
                top_holding_pct=None,
                top_3_concentration_pct=None,
                diversification_score=None,
                top_contributors=[],
                top_detractors=[],
                scenario_shock_15pct_it=None,
                risk_alignment=compute_risk_alignment(risk_band=risk_band, data_status="EMPTY"),
                is_complete=True,
                missing_data_fields=[],
                statutory_disclaimer=STATUTORY_INTELLIGENCE_DISCLAIMER,
            )

        missing_data: List[str] = []
        unpriced_symbols: List[str] = []
        quote_metadata: Dict[str, QuoteMetadataItem] = {}
        equity_value = 0.0
        enriched_holdings: List[Dict[str, Any]] = []
        sector_data_complete = True

        for h in holdings:
            sym = h["symbol"].upper()
            qty = float(h["quantity"])
            avg_price = float(h.get("average_buy_price", h.get("avg_price", 0.0)))
            quote = current_quotes.get(sym)
            trust_label = derive_quote_trust_label(quote, market_data_mode=market_data_mode)
            sector = SECTOR_TAXONOMY.get(sym)
            if sector is None:
                sector_data_complete = False

            observed_at_val = None
            if quote:
                raw_obs = quote.get("observed_at") or quote.get("observation_date")
                observed_at_val = str(raw_obs) if raw_obs is not None else None

            quote_metadata[sym] = QuoteMetadataItem(
                source=quote.get("source") if quote else None,
                observed_at=observed_at_val,
                sector=sector,
                trust_label=trust_label,
            )

            raw_price = quote.get("price") if quote else None
            parsed_price: Optional[float] = None
            if raw_price is not None:
                try:
                    candidate = float(raw_price)
                    if math.isfinite(candidate) and candidate > 0.0:
                        parsed_price = candidate
                except (TypeError, ValueError):
                    parsed_price = None

            status_lower = str(quote.get("data_status") or "").strip().lower() if quote else ""

            if not quote or parsed_price is None:
                missing_data.append(f"Missing quote for {sym}")
                unpriced_symbols.append(sym)
                cur_price = None
                mkt_val = None
                pnl = None
                pnl_pct = None
            elif quote.get("is_stale") or status_lower == "stale":
                missing_data.append(f"Stale quote for {sym}")
                unpriced_symbols.append(sym)
                cur_price = None
                mkt_val = None
                pnl = None
                pnl_pct = None
            else:
                cur_price = parsed_price
                mkt_val = cur_price * qty
                cost = avg_price * qty
                pnl = mkt_val - cost
                pnl_pct = ((cur_price - avg_price) / avg_price * 100.0) if avg_price > 0 else 0.0
                equity_value += mkt_val

            enriched_holdings.append(
                {
                    "symbol": sym,
                    "quantity": qty,
                    "avg_price": avg_price,
                    "current_price": cur_price,
                    "market_value": mkt_val,
                    "unrealized_pnl": pnl,
                    "unrealized_pnl_pct": pnl_pct,
                    "sector": sector,
                }
            )

        active_count = len(holdings)
        priced_count = active_count - len(unpriced_symbols)

        # Partial unavailable: do not value unpriced holdings at 0 or emit dependent totals
        if unpriced_symbols:
            return PortfolioIntelligenceReport(
                snapshot_date=resolved_snapshot_date,
                generated_at=now_utc,
                data_status="PARTIAL_UNAVAILABLE",
                active_positions_count=active_count,
                priced_positions_count=priced_count,
                unpriced_symbols=unpriced_symbols,
                quote_metadata=quote_metadata,
                total_portfolio_value=None,
                cash_balance=real_cash,
                equity_market_value=None,
                cash_weight_pct=None,
                equity_weight_pct=None,
                sector_exposures=None,
                sector_data_complete=sector_data_complete,
                hhi_concentration_score=None,
                top_holding_symbol=None,
                top_holding_pct=None,
                top_3_concentration_pct=None,
                diversification_score=None,
                top_contributors=[],
                top_detractors=[],
                scenario_shock_15pct_it=None,
                risk_alignment=compute_risk_alignment(risk_band=risk_band, data_status="PARTIAL_UNAVAILABLE"),
                is_complete=False,
                missing_data_fields=missing_data,
                statutory_disclaimer=STATUTORY_INTELLIGENCE_DISCLAIMER,
            )

        total_val = equity_value + real_cash
        cash_pct = round((real_cash / total_val * 100.0), 2) if total_val > 0 else 0.0
        equity_pct = round((equity_value / total_val * 100.0), 2) if total_val > 0 else 0.0

        # Sector Exposure (only known sectors)
        sector_totals: Dict[str, Dict[str, Any]] = {}
        for eh in enriched_holdings:
            sec = eh["sector"]
            if sec is None:
                continue
            mv = eh["market_value"]
            if sec not in sector_totals:
                sector_totals[sec] = {"market_value": 0.0, "count": 0}
            sector_totals[sec]["market_value"] += mv
            sector_totals[sec]["count"] += 1

        sector_exposures = []
        for sec, dat in sorted(sector_totals.items(), key=lambda x: x[1]["market_value"], reverse=True):
            wt = round((dat["market_value"] / total_val * 100.0), 2) if total_val > 0 else 0.0
            sector_exposures.append(
                SectorExposure(
                    sector=sec,
                    market_value=round(dat["market_value"], 2),
                    weight_pct=wt,
                    securities_count=dat["count"],
                )
            )

        # Concentration & HHI
        weights = []
        if total_val > 0:
            for eh in enriched_holdings:
                weights.append((eh["market_value"] / total_val) * 100.0)
            weights.append(cash_pct)

        hhi = sum(w**2 for w in weights)
        sorted_holdings = sorted(enriched_holdings, key=lambda x: x["market_value"], reverse=True)
        top_sym = sorted_holdings[0]["symbol"] if sorted_holdings else None
        top_pct = (
            round((sorted_holdings[0]["market_value"] / total_val * 100.0), 2)
            if sorted_holdings and total_val > 0
            else 0.0
        )
        top_3_pct = (
            round((sum(h["market_value"] for h in sorted_holdings[:3]) / total_val * 100.0), 2)
            if total_val > 0
            else 0.0
        )

        # Diversification Score (1.0 to 10.0 scale, where lower HHI gives higher score)
        raw_div = 10.0 - (hhi / 1000.0)
        div_score = round(max(1.0, min(10.0, raw_div)), 1)

        # Top Contributors & Detractors
        holdings_by_pnl = sorted(enriched_holdings, key=lambda x: x["unrealized_pnl"], reverse=True)
        top_contributors = [
            ContributorItem(
                symbol=h["symbol"],
                unrealized_pnl=round(h["unrealized_pnl"], 2),
                unrealized_pnl_pct=round(h["unrealized_pnl_pct"], 2),
                contribution_weight_pct=round((h["market_value"] / total_val * 100.0), 2) if total_val > 0 else 0.0,
            )
            for h in holdings_by_pnl
            if h["unrealized_pnl"] > 0
        ][:3]

        top_detractors = [
            ContributorItem(
                symbol=h["symbol"],
                unrealized_pnl=round(h["unrealized_pnl"], 2),
                unrealized_pnl_pct=round(h["unrealized_pnl_pct"], 2),
                contribution_weight_pct=round((h["market_value"] / total_val * 100.0), 2) if total_val > 0 else 0.0,
            )
            for h in reversed(holdings_by_pnl)
            if h["unrealized_pnl"] < 0
        ][:3]

        # Hypothetical Sector Decline Scenario
        target_sector_exposure = next((s for s in sector_exposures if s.sector == simulated_sector_shock), None)
        if target_sector_exposure is not None:
            target_sector_mv = target_sector_exposure.market_value
            shock_fraction = abs(shock_percentage) / 100.0
            rupee_shock = round(target_sector_mv * shock_fraction, 2)
            post_shock_val = round(total_val - rupee_shock, 2)
            abs_pct = abs(shock_percentage)
            scenario: Optional[ScenarioShockResult] = ScenarioShockResult(
                scenario_name=f"Hypothetical {abs_pct:g}% Drawdown in {simulated_sector_shock}",
                target_sector=simulated_sector_shock,
                shock_pct=shock_percentage,
                baseline_portfolio_value=round(total_val, 2),
                estimated_rupee_impact=-rupee_shock,
                post_shock_portfolio_value=post_shock_val,
                is_hypothetical=True,
                disclaimer=(
                    f"HYPOTHETICAL SIMULATION ONLY: Tests an instantaneous {abs_pct:g}% drop in {simulated_sector_shock} holdings. "
                    "Assumes zero correlated movement in other assets and does not forecast future price action."
                ),
            )
        else:
            scenario = None

        return PortfolioIntelligenceReport(
            snapshot_date=resolved_snapshot_date,
            generated_at=now_utc,
            data_status="COMPLETE",
            active_positions_count=active_count,
            priced_positions_count=priced_count,
            unpriced_symbols=[],
            quote_metadata=quote_metadata,
            total_portfolio_value=round(total_val, 2),
            cash_balance=real_cash,
            equity_market_value=round(equity_value, 2),
            cash_weight_pct=cash_pct,
            equity_weight_pct=equity_pct,
            sector_exposures=sector_exposures,
            sector_data_complete=sector_data_complete,
            hhi_concentration_score=round(hhi, 2),
            top_holding_symbol=top_sym,
            top_holding_pct=top_pct,
            top_3_concentration_pct=top_3_pct,
            diversification_score=div_score,
            top_contributors=top_contributors,
            top_detractors=top_detractors,
            scenario_shock_15pct_it=scenario,
            risk_alignment=compute_risk_alignment(
                risk_band=risk_band,
                data_status="COMPLETE",
                equity_weight_pct=equity_pct,
                top_holding_symbol=top_sym,
                top_holding_pct=top_pct,
                sector_exposures=sector_exposures,
            ),
            is_complete=True,
            missing_data_fields=[],
            statutory_disclaimer=STATUTORY_INTELLIGENCE_DISCLAIMER,
        )
