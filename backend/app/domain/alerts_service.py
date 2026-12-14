"""Alerts Service and Deterministic Rule Evaluation Engine (DB-persisted).

Coordinates:
1. Alert Rule CRUD (Create, Read, Update, Deactivate, Delete).
2. Rule types: PRICE_ABOVE, PRICE_BELOW, PERCENT_CHANGE_UP, PERCENT_CHANGE_DOWN,
   CONCENTRATION_EXCEEDED, RISK_CHANGE, RISK_MISMATCH, STALE_DATA, ORDER_EVENTS.
3. Strict deterministic rule evaluation against market observations.
4. Cooldown enforcement and DB-backed duplicate event suppression.
5. Emits AlertEvents and auto-creates in-app Notifications.
"""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

from backend.app.models.alerts import AlertEvent, AlertRule, Notification
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession


class AlertRuleCreate(BaseModel):
    rule_type: str = Field(
        ...,
        description="'PRICE_ABOVE', 'PRICE_BELOW', 'PERCENT_CHANGE_UP', 'PERCENT_CHANGE_DOWN', 'CONCENTRATION_EXCEEDED', 'RISK_CHANGE', 'RISK_MISMATCH', 'STALE_DATA', 'ORDER_EVENTS'",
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


def _to_uuid(val: str) -> Optional[uuid.UUID]:
    try:
        return uuid.UUID(str(val))
    except (ValueError, TypeError):
        return None


def _rule_to_dict(row: AlertRule) -> Dict[str, Any]:
    return {
        "id": str(row.id),
        "user_id": row.user_id,
        "rule_type": row.rule_type,
        "symbol": row.symbol,
        "comparison_operator": row.comparison_operator,
        "threshold_value": Decimal(str(row.threshold_value)),
        "threshold_unit": row.threshold_unit,
        "cooldown_minutes": row.cooldown_minutes,
        "is_active": row.is_active,
        "last_triggered_at": row.last_triggered_at.isoformat() if row.last_triggered_at else None,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


def _event_to_dict(
    row: AlertEvent,
    *,
    event_type: str,
    symbol: Optional[str],
    threshold_value: Decimal,
) -> Dict[str, Any]:
    return {
        "id": str(row.id),
        "rule_id": str(row.rule_id) if row.rule_id else None,
        "user_id": row.user_id,
        "event_type": event_type,
        "symbol": symbol,
        "triggered_value": Decimal(str(row.triggered_value)) if row.triggered_value is not None else Decimal("0.00"),
        "threshold_value": threshold_value,
        "title": row.title,
        "message": row.message,
        "dedupe_key": row.dedupe_key,
        "created_at": row.created_at.isoformat(),
    }


def _notif_to_dict(row: Notification) -> Dict[str, Any]:
    return {
        "id": str(row.id),
        "user_id": row.user_id,
        "alert_event_id": str(row.alert_event_id) if row.alert_event_id else None,
        "category": row.category,
        "title": row.title,
        "body": row.body,
        "dedupe_key": row.dedupe_key,
        "is_read": row.is_read,
        "read_at": row.read_at.isoformat() if row.read_at else None,
        "created_at": row.created_at.isoformat(),
    }


class AlertsService:
    """Manages alert rules and executes deterministic evaluations backed by SQLAlchemy."""

    async def create_rule(self, db: AsyncSession, user_id: str, payload: AlertRuleCreate) -> Dict[str, Any]:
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

        rule_id = uuid.uuid4()
        now = datetime.now(timezone.utc)
        row = AlertRule(
            id=rule_id,
            user_id=user_id,
            rule_type=payload.rule_type,
            symbol=payload.symbol.upper() if payload.symbol else None,
            comparison_operator=payload.comparison_operator,
            threshold_value=payload.threshold_value,
            threshold_unit=payload.threshold_unit,
            cooldown_minutes=payload.cooldown_minutes,
            is_active=True,
            last_triggered_at=None,
            created_at=now,
            updated_at=now,
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
        return _rule_to_dict(row)

    async def get_user_rules(self, db: AsyncSession, user_id: str, active_only: bool = False) -> List[Dict[str, Any]]:
        stmt = select(AlertRule).where(AlertRule.user_id == user_id)
        if active_only:
            stmt = stmt.where(AlertRule.is_active.is_(True))
        stmt = stmt.order_by(AlertRule.created_at.desc())
        rows = (await db.execute(stmt)).scalars().all()
        return [_rule_to_dict(r) for r in rows]

    async def get_rule_by_id(self, db: AsyncSession, user_id: str, rule_id: str) -> Optional[Dict[str, Any]]:
        uid = _to_uuid(rule_id)
        if uid is None:
            return None
        stmt = select(AlertRule).where(AlertRule.id == uid, AlertRule.user_id == user_id)
        row = (await db.execute(stmt)).scalar_one_or_none()
        return _rule_to_dict(row) if row else None

    async def update_rule(
        self, db: AsyncSession, user_id: str, rule_id: str, payload: AlertRuleUpdate
    ) -> Dict[str, Any]:
        uid = _to_uuid(rule_id)
        if uid is None:
            raise ValueError(f"Alert rule {rule_id} not found or access denied.")
        stmt = select(AlertRule).where(AlertRule.id == uid, AlertRule.user_id == user_id)
        row = (await db.execute(stmt)).scalar_one_or_none()
        if not row:
            raise ValueError(f"Alert rule {rule_id} not found or access denied.")

        if payload.threshold_value is not None:
            if row.rule_type == "STALE_DATA" and (
                payload.threshold_value < Decimal("1") or payload.threshold_value > Decimal("1440")
            ):
                raise ValueError("STALE_DATA threshold_value must be between 1 and 1440 minutes.")
            row.threshold_value = payload.threshold_value
        if payload.comparison_operator is not None:
            if payload.comparison_operator not in {">=", "<=", ">", "<", "="}:
                raise ValueError(f"Invalid comparison operator: {payload.comparison_operator}")
            row.comparison_operator = payload.comparison_operator
        if payload.cooldown_minutes is not None:
            row.cooldown_minutes = payload.cooldown_minutes
        if payload.is_active is not None:
            row.is_active = payload.is_active

        row.updated_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(row)
        return _rule_to_dict(row)

    async def deactivate_rule(self, db: AsyncSession, user_id: str, rule_id: str) -> Dict[str, Any]:
        return await self.update_rule(db, user_id, rule_id, AlertRuleUpdate(is_active=False))

    async def delete_rule(self, db: AsyncSession, user_id: str, rule_id: str) -> bool:
        uid = _to_uuid(rule_id)
        if uid is None:
            return False
        stmt = delete(AlertRule).where(AlertRule.id == uid, AlertRule.user_id == user_id)
        res = await db.execute(stmt)
        await db.commit()
        return (res.rowcount or 0) > 0

    async def evaluate_rules(
        self,
        db: AsyncSession,
        user_id: str,
        current_quotes: Dict[str, Dict[str, Any]],
        portfolio_metrics: Optional[Dict[str, Any]] = None,
    ) -> List[Dict[str, Any]]:
        """Evaluates all active rules for the user against current market observations and portfolio."""
        stmt = select(AlertRule).where(AlertRule.user_id == user_id, AlertRule.is_active.is_(True))
        rules = (await db.execute(stmt)).scalars().all()
        triggered_events: List[Dict[str, Any]] = []
        now = datetime.now(timezone.utc)

        for rule in rules:
            cooldown_min = rule.cooldown_minutes or 60
            if rule.last_triggered_at:
                last_dt = rule.last_triggered_at
                if last_dt.tzinfo is None:
                    last_dt = last_dt.replace(tzinfo=timezone.utc)
                if now - last_dt < timedelta(minutes=cooldown_min):
                    continue

            triggered = False
            current_val = Decimal("0.00")
            title = ""
            msg = ""

            rtype = rule.rule_type
            sym = rule.symbol
            thresh = Decimal(str(rule.threshold_value))
            op = rule.comparison_operator

            if rtype in ("PRICE_ABOVE", "PRICE_BELOW", "PERCENT_CHANGE_UP", "PERCENT_CHANGE_DOWN"):
                quote = current_quotes.get(sym) if sym else None
                if not quote:
                    continue

                price = Decimal(str(quote["price"]))
                raw_change = quote.get("change_percent")
                change_pct = Decimal(str(raw_change if raw_change is not None else "0.0"))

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
                window_bucket = now.strftime("%Y-%m-%d-%H")
                dedupe_key = f"{rule.id}:{sym or 'ALL'}:{window_bucket}"

                event_id = uuid.uuid4()
                event_row = AlertEvent(
                    id=event_id,
                    user_id=user_id,
                    rule_id=rule.id,
                    event_type=rtype,
                    dedupe_key=dedupe_key,
                    title=title,
                    message=msg,
                    triggered_value=current_val,
                    threshold_value=thresh,
                    created_at=now,
                )
                try:
                    async with db.begin_nested():
                        db.add(event_row)
                        await db.flush()
                except IntegrityError:
                    # Dedupe constraint hit; treat as already-exists
                    continue

                rule.last_triggered_at = now
                rule.updated_at = now

                notif_id = uuid.uuid4()
                category = "PRICE_ALERT" if rtype.startswith("PRICE_") or "PERCENT" in rtype else "PORTFOLIO_RISK"
                notif_row = Notification(
                    id=notif_id,
                    user_id=user_id,
                    alert_event_id=event_id,
                    category=category,
                    title=title,
                    body=msg,
                    dedupe_key=None,
                    is_read=False,
                    read_at=None,
                    created_at=now,
                )
                db.add(notif_row)
                triggered_events.append(_event_to_dict(event_row, event_type=rtype, symbol=sym, threshold_value=thresh))

        await db.commit()
        return triggered_events

    async def emit_order_event_notification(
        self,
        db: AsyncSession,
        user_id: str,
        order_data: Dict[str, Any],
    ) -> Optional[Dict[str, Any]]:
        """Create exactly one in-app notification for a filled/rejected order when ORDER_EVENTS is enabled."""
        status = str(order_data.get("status", "")).upper()
        if status not in ("FILLED", "REJECTED"):
            return None

        order_id = str(order_data.get("order_id") or order_data.get("id") or "").strip()
        if not order_id:
            return None

        stmt = select(AlertRule).where(
            AlertRule.user_id == user_id,
            AlertRule.rule_type == "ORDER_EVENTS",
            AlertRule.is_active.is_(True),
        )
        enabled = (await db.execute(stmt)).scalar_one_or_none()
        if not enabled:
            return None

        dedupe_key = f"order_event:{user_id}:{order_id}:{status}"
        symbol = str(order_data.get("symbol", "")).upper()
        side = str(order_data.get("side", "")).upper()
        qty = order_data.get("quantity", 0)
        if status == "FILLED":
            fill_price = order_data.get("executed_price") or order_data.get("price") or "N/A"
            title = f"Paper Order Filled: {side} {qty} {symbol}"
            body = f"Simulated {side} order for {qty} {symbol} was FILLED at ₹{fill_price}."
        else:
            reason = order_data.get("rejection_reason") or "Order rejected"
            title = f"Paper Order Rejected: {side} {qty} {symbol}"
            body = f"Simulated {side} order for {qty} {symbol} was REJECTED: {reason}."

        now = datetime.now(timezone.utc)
        notif_id = uuid.uuid4()
        notif_row = Notification(
            id=notif_id,
            user_id=user_id,
            alert_event_id=None,
            category="ORDER_EVENT",
            title=title,
            body=body,
            dedupe_key=dedupe_key,
            is_read=False,
            read_at=None,
            created_at=now,
        )
        try:
            async with db.begin_nested():
                db.add(notif_row)
                await db.flush()
            await db.commit()
        except IntegrityError:
            return None

        return _notif_to_dict(notif_row)

    async def get_user_notifications(
        self,
        db: AsyncSession,
        user_id: str,
        unread_only: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> List[Dict[str, Any]]:
        safe_limit = max(1, min(limit, 200))
        safe_offset = max(0, offset)
        stmt = select(Notification).where(Notification.user_id == user_id)
        if unread_only:
            stmt = stmt.where(Notification.is_read.is_(False))
        stmt = stmt.order_by(Notification.created_at.desc()).limit(safe_limit).offset(safe_offset)
        rows = (await db.execute(stmt)).scalars().all()
        return [_notif_to_dict(n) for n in rows]

    async def mark_notification_read(self, db: AsyncSession, user_id: str, notif_id: str) -> bool:
        uid = _to_uuid(notif_id)
        if uid is None:
            return False
        now = datetime.now(timezone.utc)
        stmt = (
            update(Notification)
            .where(Notification.id == uid, Notification.user_id == user_id)
            .values(is_read=True, read_at=now)
        )
        res = await db.execute(stmt)
        await db.commit()
        return (res.rowcount or 0) > 0

    async def mark_all_notifications_read(self, db: AsyncSession, user_id: str) -> int:
        now = datetime.now(timezone.utc)
        stmt = (
            update(Notification)
            .where(Notification.user_id == user_id, Notification.is_read.is_(False))
            .values(is_read=True, read_at=now)
        )
        res = await db.execute(stmt)
        await db.commit()
        return res.rowcount or 0


_LIVE_EVAL_THROTTLE: Dict[str, datetime] = {}


async def evaluate_live_price_tick(
    symbol: str,
    price: float,
    db: Optional[AsyncSession] = None,
    throttle_seconds: float = 30.0,
    change_percent: float = 0.0,
) -> List[Dict[str, Any]]:
    """Evaluate active alert rules for a live price tick across all users with matching rules."""
    from backend.app.database import AsyncSessionLocal

    sym = symbol.upper()
    quotes = {
        sym: {
            "price": price,
            "change_percent": change_percent,
        }
    }

    async def _run(session: AsyncSession) -> List[Dict[str, Any]]:
        stmt = select(AlertRule.user_id).where(AlertRule.symbol == sym, AlertRule.is_active.is_(True)).distinct()
        user_ids = (await session.execute(stmt)).scalars().all()
        svc = AlertsService()
        all_events: List[Dict[str, Any]] = []
        for uid in user_ids:
            events = await svc.evaluate_rules(session, uid, quotes)
            for ev in events:
                ev["alert_id"] = ev.get("rule_id")
                ev["type"] = "alert_triggered"
            all_events.extend(events)
        return all_events

    if db is not None:
        return await _run(db)
    async with AsyncSessionLocal() as session:
        return await _run(session)
