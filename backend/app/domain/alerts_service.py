"""Alerts Service and Deterministic Rule Evaluation Engine.

Task ID: S6-API-01, S6-DAT-03
Author: Shivraj Dhote
Date: 16 October 2026

Coordinates:
1. Alert Rule CRUD (Create, Read, Update, Deactivate, Delete).
2. Rule types: PRICE_ABOVE, PRICE_BELOW, PERCENT_CHANGE_UP, PERCENT_CHANGE_DOWN, CONCENTRATION_EXCEEDED, RISK_CHANGE.
3. Strict deterministic rule evaluation against market observations.
4. Cooldown enforcement and duplicate event suppression.
5. Emits AlertEvents and auto-creates in-app Notifications.
"""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

# In-memory operational store for isolated testing/development baseline
_ALERT_RULES_STORE: Dict[str, Dict[str, Any]] = {}  # rule_id -> rule_dict
_ALERT_EVENTS_STORE: Dict[str, Dict[str, Any]] = {}  # event_id -> event_dict
_NOTIFICATIONS_STORE: Dict[str, Dict[str, Any]] = {}  # notif_id -> notif_dict
_DELIVERY_ATTEMPTS_STORE: Dict[str, List[Dict[str, Any]]] = {}  # notif_id -> list of attempts


class AlertRuleCreate(BaseModel):
    rule_type: str = Field(
        ...,
        description="'PRICE_ABOVE', 'PRICE_BELOW', 'PERCENT_CHANGE_UP', 'PERCENT_CHANGE_DOWN', 'CONCENTRATION_EXCEEDED', 'RISK_CHANGE'",
    )
    symbol: Optional[str] = Field(None, description="Security symbol for price alerts")
    comparison_operator: str = Field(..., description="'>=', '<=', '>', '<', '='")
    threshold_value: Decimal = Field(
        ..., ge=Decimal("-1000000000"), le=Decimal("1000000000"), description="Threshold value in specified unit"
    )
    threshold_unit: str = Field(..., description="'INR', 'PERCENT', 'RATIO'")
    cooldown_minutes: int = Field(60, ge=5, le=1440, description="Minimum minutes between repeated triggers")

    @field_validator("threshold_value")
    @classmethod
    def _validate_threshold_finite(cls, v: Decimal) -> Decimal:
        if not v.is_finite():
            raise ValueError("threshold_value must be finite.")
        return v


class AlertRuleUpdate(BaseModel):
    threshold_value: Optional[Decimal] = Field(None, ge=Decimal("-1000000000"), le=Decimal("1000000000"))
    comparison_operator: Optional[str] = None
    cooldown_minutes: Optional[int] = Field(None, ge=5, le=1440)
    is_active: Optional[bool] = None

    @field_validator("threshold_value")
    @classmethod
    def _validate_threshold_finite(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and not v.is_finite():
            raise ValueError("threshold_value must be finite.")
        return v


class AlertsService:
    """Manages alert rules and executes deterministic evaluations."""

    def create_rule(self, user_id: str, payload: AlertRuleCreate) -> Dict[str, Any]:
        valid_types = {
            "PRICE_ABOVE",
            "PRICE_BELOW",
            "PERCENT_CHANGE_UP",
            "PERCENT_CHANGE_DOWN",
            "CONCENTRATION_EXCEEDED",
            "RISK_CHANGE",
            "RISK_MISMATCH",
            "STALE_DATA",
            "ORDER_EVENTS",
        }
        if payload.rule_type not in valid_types:
            raise ValueError(f"Unsupported rule type: {payload.rule_type}. Must be one of {valid_types}")

        if payload.rule_type == "STALE_DATA" and (
            payload.threshold_value < Decimal("1") or payload.threshold_value > Decimal("1440")
        ):
            raise ValueError("STALE_DATA threshold_value must be between 1 and 1440 minutes.")

        if payload.rule_type.startswith("PRICE_") and not payload.symbol:
            raise ValueError(f"Rule type {payload.rule_type} requires a target security symbol.")

        if payload.comparison_operator not in {">=", "<=", ">", "<", "="}:
            raise ValueError(f"Invalid comparison operator: {payload.comparison_operator}")

        rule_id = f"rule-{uuid.uuid4().hex[:12]}"
        now = datetime.now(timezone.utc)
        rule = {
            "id": rule_id,
            "user_id": user_id,
            "rule_type": payload.rule_type,
            "symbol": payload.symbol.upper() if payload.symbol else None,
            "comparison_operator": payload.comparison_operator,
            "threshold_value": payload.threshold_value,
            "threshold_unit": payload.threshold_unit,
            "cooldown_minutes": payload.cooldown_minutes,
            "is_active": True,
            "last_triggered_at": None,
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
        }
        _ALERT_RULES_STORE[rule_id] = rule
        return rule

    def get_user_rules(self, user_id: str, active_only: bool = False) -> List[Dict[str, Any]]:
        rules = [
            r for r in _ALERT_RULES_STORE.values() if r["user_id"] == user_id and (not active_only or r["is_active"])
        ]
        return sorted(rules, key=lambda x: x["created_at"], reverse=True)

    def get_rule_by_id(self, user_id: str, rule_id: str) -> Optional[Dict[str, Any]]:
        rule = _ALERT_RULES_STORE.get(rule_id)
        if not rule or rule["user_id"] != user_id:
            return None
        return rule

    def update_rule(self, user_id: str, rule_id: str, payload: AlertRuleUpdate) -> Dict[str, Any]:
        rule = self.get_rule_by_id(user_id, rule_id)
        if not rule:
            raise KeyError(f"Rule {rule_id} not found or unauthorized.")

        if payload.threshold_value is not None:
            rule["threshold_value"] = payload.threshold_value
        if payload.comparison_operator is not None:
            if payload.comparison_operator not in {">=", "<=", ">", "<", "="}:
                raise ValueError(f"Invalid comparison operator: {payload.comparison_operator}")
            rule["comparison_operator"] = payload.comparison_operator
        if payload.cooldown_minutes is not None:
            rule["cooldown_minutes"] = payload.cooldown_minutes
        if payload.is_active is not None:
            rule["is_active"] = payload.is_active

        rule["updated_at"] = datetime.now(timezone.utc).isoformat()
        _ALERT_RULES_STORE[rule_id] = rule
        return rule

    def deactivate_rule(self, user_id: str, rule_id: str) -> Dict[str, Any]:
        return self.update_rule(user_id, rule_id, AlertRuleUpdate(is_active=False))

    def delete_rule(self, user_id: str, rule_id: str) -> bool:
        rule = self.get_rule_by_id(user_id, rule_id)
        if not rule:
            return False
        del _ALERT_RULES_STORE[rule_id]
        return True

    def evaluate_rules(
        self,
        user_id: str,
        current_quotes: Dict[str, Dict[str, Any]],
        portfolio_metrics: Optional[Dict[str, Any]] = None,
    ) -> List[Dict[str, Any]]:
        """Evaluates all active rules for the user against current market observations and portfolio."""
        rules = self.get_user_rules(user_id, active_only=True)
        triggered_events = []
        now = datetime.now(timezone.utc)

        for rule in rules:
            cooldown_min = rule.get("cooldown_minutes", 60)
            last_trig = rule.get("last_triggered_at")
            if last_trig:
                last_dt = datetime.fromisoformat(last_trig)
                if now - last_dt < timedelta(minutes=cooldown_min):
                    # In cooldown; suppress duplicate event
                    continue

            triggered = False
            current_val = Decimal("0.00")
            title = ""
            msg = ""

            rtype = rule["rule_type"]
            sym = rule.get("symbol")
            thresh = rule["threshold_value"]
            op = rule["comparison_operator"]

            if rtype in ("PRICE_ABOVE", "PRICE_BELOW", "PERCENT_CHANGE_UP", "PERCENT_CHANGE_DOWN"):
                quote = current_quotes.get(sym) if sym else None
                if not quote:
                    continue

                price = Decimal(str(quote["price"]))
                change_pct = Decimal(str(quote.get("change_percent", "0.0")))

                if rtype == "PRICE_ABOVE":
                    current_val = price
                    triggered = (price >= thresh) if op in (">=", ">") else (price == thresh)
                    title = f"Price Alert: {sym} exceeded ₹{thresh:,.2f}"
                    msg = f"{sym} is currently trading at ₹{price:,.2f}, surpassing your target threshold of ₹{thresh:,.2f}."
                elif rtype == "PRICE_BELOW":
                    current_val = price
                    triggered = (price <= thresh) if op in ("<=", "<") else (price == thresh)
                    title = f"Price Alert: {sym} fell below ₹{thresh:,.2f}"
                    msg = f"{sym} is currently trading at ₹{price:,.2f}, below your limit threshold of ₹{thresh:,.2f}."
                elif rtype == "PERCENT_CHANGE_UP":
                    current_val = change_pct
                    triggered = change_pct >= thresh
                    title = f"Movement Alert: {sym} gained +{change_pct:.2f}%"
                    msg = f"{sym} has surged by {change_pct:+.2f}%, triggering your upper volatility rule."
                elif rtype == "PERCENT_CHANGE_DOWN":
                    current_val = change_pct
                    triggered = change_pct <= thresh
                    title = f"Movement Alert: {sym} declined {change_pct:.2f}%"
                    msg = f"{sym} dropped by {change_pct:.2f}%, reaching your downside notification floor."

            elif rtype == "CONCENTRATION_EXCEEDED" and portfolio_metrics:
                # Top holding concentration percentage check
                top_conc = Decimal(str(portfolio_metrics.get("top_holding_pct", "0.0")))
                current_val = top_conc
                triggered = top_conc >= thresh
                title = f"Portfolio Risk: Concentration at {top_conc:.1f}%"
                msg = f"Your highest holding exceeds {thresh:.1f}% of total portfolio equity. Consider reviewing diversification."

            elif rtype == "RISK_CHANGE" and portfolio_metrics:
                hhi = Decimal(str(portfolio_metrics.get("hhi_score", "0.0")))
                current_val = hhi
                triggered = hhi >= thresh
                title = f"Portfolio Concentration Shift: HHI {hhi:.0f}"
                msg = f"Portfolio concentration score reached {hhi:.0f}, indicating an asset concentration shift."

            elif rtype == "RISK_MISMATCH" and portfolio_metrics:
                ra = portfolio_metrics.get("risk_alignment")
                if isinstance(ra, dict) and ra.get("status") == "REVIEW":
                    reasons = ra.get("reasons") or []
                    band = ra.get("risk_band") or "saved"
                    triggered = True
                    current_val = Decimal(str(len(reasons)))
                    title = f"Risk-Profile Alignment Review ({band})"
                    msg = (
                        "; ".join(str(r) for r in reasons)
                        if reasons
                        else f"Portfolio metrics exceed {band} thresholds."
                    )

            elif rtype == "STALE_DATA" and portfolio_metrics:
                held_quotes = portfolio_metrics.get("held_quotes_status") or []
                if held_quotes:
                    stale_items: List[str] = []
                    max_age_min = int(thresh)
                    for hq in held_quotes:
                        hsym = hq.get("symbol", "UNKNOWN")
                        tlabel = hq.get("trust_label", "UNAVAILABLE")
                        obs_raw = hq.get("observed_at")
                        is_old = False
                        if obs_raw:
                            try:
                                obs_dt = datetime.fromisoformat(str(obs_raw).replace("Z", "+00:00"))
                                if obs_dt.tzinfo is None:
                                    obs_dt = obs_dt.replace(tzinfo=timezone.utc)
                                if now - obs_dt > timedelta(minutes=max_age_min):
                                    is_old = True
                            except ValueError:
                                is_old = True
                        if tlabel == "UNAVAILABLE" or hq.get("is_stale") or is_old:
                            stale_items.append(f"{hsym} ({tlabel})")
                    if stale_items:
                        triggered = True
                        current_val = Decimal(str(len(stale_items)))
                        title = f"Market Data Freshness Alert ({len(stale_items)} symbol(s))"
                        msg = (
                            f"Non-live or stale quote data detected for: {', '.join(stale_items)} "
                            f"(threshold: {max_age_min} min)."
                        )

            if triggered:
                # Dedupe key: rule_id + date + 4-hour window
                window_bucket = now.strftime("%Y-%m-%d-%H")
                dedupe_key = f"{rule['id']}:{sym or 'ALL'}:{window_bucket}"

                if dedupe_key in [e["dedupe_key"] for e in _ALERT_EVENTS_STORE.values()]:
                    continue

                event_id = f"evt-{uuid.uuid4().hex[:12]}"
                event = {
                    "id": event_id,
                    "rule_id": rule["id"],
                    "user_id": user_id,
                    "event_type": rtype,
                    "symbol": sym,
                    "triggered_value": current_val,
                    "threshold_value": thresh,
                    "title": title,
                    "message": msg,
                    "dedupe_key": dedupe_key,
                    "created_at": now.isoformat(),
                }
                _ALERT_EVENTS_STORE[event_id] = event
                rule["last_triggered_at"] = now.isoformat()
                rule["updated_at"] = now.isoformat()
                _ALERT_RULES_STORE[rule["id"]] = rule
                triggered_events.append(event)

                # Auto-generate in-app notification
                notif_id = f"notif-{uuid.uuid4().hex[:12]}"
                category = "PRICE_ALERT" if rtype.startswith("PRICE_") or "PERCENT" in rtype else "PORTFOLIO_RISK"
                notif = {
                    "id": notif_id,
                    "user_id": user_id,
                    "alert_event_id": event_id,
                    "category": category,
                    "title": title,
                    "body": msg,
                    "is_read": False,
                    "read_at": None,
                    "created_at": now.isoformat(),
                }
                _NOTIFICATIONS_STORE[notif_id] = notif

                # Record delivery attempt (IN_APP guaranteed, PUSH_FCM mock)
                attempt_id = f"att-{uuid.uuid4().hex[:12]}"
                attempt = {
                    "id": attempt_id,
                    "notification_id": notif_id,
                    "channel": "IN_APP",
                    "attempt_status": "SUCCESS",
                    "attempt_number": 1,
                    "error_message": None,
                    "attempted_at": now.isoformat(),
                }
                _DELIVERY_ATTEMPTS_STORE.setdefault(notif_id, []).append(attempt)

        return triggered_events

    def emit_order_event_notification(
        self,
        user_id: str,
        order_data: Dict[str, Any],
    ) -> Optional[Dict[str, Any]]:
        """Emit exactly one in-app notification for a FILLED or REJECTED order when ORDER_EVENTS is enabled."""
        status = str(order_data.get("status") or "").upper()
        if status not in ("FILLED", "REJECTED"):
            return None

        order_id = str(order_data.get("order_id") or order_data.get("id") or "")
        if not order_id:
            return None

        active_rules = [
            r for r in self.get_user_rules(user_id, active_only=True) if r.get("rule_type") == "ORDER_EVENTS"
        ]
        if not active_rules:
            return None

        dedupe_key = f"order_event:{user_id}:{order_id}"
        if any(n.get("dedupe_key") == dedupe_key for n in _NOTIFICATIONS_STORE.values()):
            return None

        symbol = str(order_data.get("symbol") or "").upper()
        side = str(order_data.get("side") or "").upper()
        qty = order_data.get("quantity")
        if status == "FILLED":
            fill_price = order_data.get("fill_price")
            price_str = f" at ₹{float(fill_price):,.2f}" if fill_price is not None else ""
            title = f"Order Filled: {side} {qty} {symbol}"
            body = f"Simulated order {order_id}: {side} {qty} {symbol} — FILLED{price_str}."
        else:
            reason = order_data.get("rejection_reason") or order_data.get("reason") or "Order rejected"
            title = f"Order Rejected: {side} {qty} {symbol}"
            body = f"Simulated order {order_id}: {side} {qty} {symbol} — REJECTED ({reason})."

        now = datetime.now(timezone.utc)
        notif_id = f"notif-{uuid.uuid4().hex[:12]}"
        notif = {
            "id": notif_id,
            "user_id": user_id,
            "alert_event_id": None,
            "category": "ORDER_EVENT",
            "title": title,
            "body": body,
            "dedupe_key": dedupe_key,
            "is_read": False,
            "read_at": None,
            "created_at": now.isoformat(),
        }
        _NOTIFICATIONS_STORE[notif_id] = notif
        return notif

    def get_user_notifications(self, user_id: str, unread_only: bool = False) -> List[Dict[str, Any]]:
        """CH-09: Retrieve in-app notifications for authenticated user."""
        notifs = [n for n in _NOTIFICATIONS_STORE.values() if n["user_id"] == user_id]
        if unread_only:
            notifs = [n for n in notifs if not n["is_read"]]
        notifs.sort(key=lambda x: x["created_at"], reverse=True)
        return notifs

    def mark_notification_read(self, user_id: str, notif_id: str) -> bool:
        """Mark single notification as read."""
        n = _NOTIFICATIONS_STORE.get(notif_id)
        if n and n["user_id"] == user_id:
            n["is_read"] = True
            n["read_at"] = datetime.now(timezone.utc).isoformat()
            return True
        return False

    def mark_all_notifications_read(self, user_id: str) -> int:
        """Mark all notifications as read for user."""
        count = 0
        now_str = datetime.now(timezone.utc).isoformat()
        for n in _NOTIFICATIONS_STORE.values():
            if n["user_id"] == user_id and not n["is_read"]:
                n["is_read"] = True
                n["read_at"] = now_str
                count += 1
        return count


_LIVE_EVAL_THROTTLE: Dict[str, float] = {}


async def evaluate_live_price_tick(
    symbol: str,
    ltp: float,
    db: Any,
    throttle_seconds: float = 1.0,
) -> List[Dict[str, Any]]:
    """Evaluate active DB alert rules for a live price tick with per-symbol throttling and one-shot idempotency."""
    import time
    from decimal import Decimal

    from backend.app.models.alerts import AlertRule, Notification
    from sqlalchemy import select

    clean_sym = symbol.upper().replace(".NS", "").replace("NSE:", "").strip()
    if not clean_sym or ltp <= 0:
        return []

    now_mono = time.monotonic()
    last_eval = _LIVE_EVAL_THROTTLE.get(clean_sym, 0.0)
    if throttle_seconds > 0 and (now_mono - last_eval) < throttle_seconds:
        return []
    _LIVE_EVAL_THROTTLE[clean_sym] = now_mono

    ltp_dec = Decimal(str(ltp))
    stmt = select(AlertRule).where(AlertRule.symbol == clean_sym, AlertRule.is_active.is_(True)).with_for_update()
    res = await db.execute(stmt)
    rules = res.scalars().all()
    if not rules:
        return []

    now_utc = datetime.now(timezone.utc)
    triggered_events: List[Dict[str, Any]] = []

    for rule in rules:
        op = str(getattr(rule, "comparison_operator", ">=") or ">=").strip()
        target = Decimal(str(rule.threshold_value))
        matched = (
            (op == ">=" and ltp_dec >= target)
            or (op == ">" and ltp_dec > target)
            or (op == "<=" and ltp_dec <= target)
            or (op == "<" and ltp_dec < target)
        )
        if not matched:
            continue

        # One-shot atomic deactivation so repeated ticks never fire duplicate notifications
        rule.is_active = False
        rule.last_triggered_at = now_utc

        title = f"Price Alert Triggered: {clean_sym}"
        body = f"{clean_sym} reached ₹{float(ltp_dec):,.2f} ({op} ₹{float(target):,.2f})"
        notif = Notification(
            id=str(uuid.uuid4()),
            user_id=rule.user_id,
            title=title,
            body=body,
            category="PRICE_ALERT",
            is_read=False,
            created_at=now_utc,
        )
        db.add(notif)
        triggered_events.append(
            {
                "type": "alert_triggered",
                "alert_id": rule.id,
                "user_id": rule.user_id,
                "symbol": clean_sym,
                "condition": op,
                "target_price": float(target),
                "triggered_ltp": float(ltp_dec),
                "triggered_at": now_utc.isoformat(),
            }
        )

    if triggered_events:
        await db.commit()

    return triggered_events
