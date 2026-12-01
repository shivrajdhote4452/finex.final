import asyncio
import logging
from decimal import Decimal
from typing import Dict, Iterable, Optional

from backend.app.adapters.market_data_provider import RealMarketDataProvider
from backend.app.config import Environment, get_settings
from backend.app.database import get_db
from backend.app.ports.market_data import AbstractMarketDataProvider, Quote
from backend.app.services.angel_adapter import AngelOneMarketAdapter
from backend.app.services.market_hub import MarketHub, get_market_hub

logger = logging.getLogger(__name__)
_angel_adapter_instance = None
_shared_real_provider: Optional[RealMarketDataProvider] = None
_shared_real_provider_key: Optional[tuple] = None


def get_angel_adapter() -> AngelOneMarketAdapter:
    """FastAPI Dependency for AngelOneMarketAdapter singleton."""
    global _angel_adapter_instance
    if _angel_adapter_instance is None:
        _angel_adapter_instance = AngelOneMarketAdapter()
    return _angel_adapter_instance


def set_angel_adapter(adapter: AngelOneMarketAdapter) -> None:
    """Set global AngelOneMarketAdapter singleton."""
    global _angel_adapter_instance
    _angel_adapter_instance = adapter


_runtime_market_provider: Optional[str] = None


def get_runtime_market_provider() -> Optional[str]:
    """Return runtime market provider override ('angel_one', 'yfinance', or None)."""
    return _runtime_market_provider


def set_runtime_market_provider(provider: Optional[str]) -> Optional[str]:
    """Set runtime market provider override ('angel_one', 'yfinance', or None)."""
    global _runtime_market_provider
    if provider is not None and provider not in ("angel_one", "yfinance"):
        raise ValueError(f"Unsupported market provider: {provider}")
    _runtime_market_provider = provider
    return _runtime_market_provider


def get_market_data_provider() -> AbstractMarketDataProvider:
    """FastAPI Dependency for active AbstractMarketDataProvider based on runtime override or MARKET_DATA_MODE."""
    global _shared_real_provider, _shared_real_provider_key
    settings = get_settings()
    env = settings.ENVIRONMENT
    allow_fixtures = bool(getattr(settings, "MARKET_ALLOW_FIXTURES", False))
    mode = getattr(settings, "MARKET_DATA_MODE", "")

    if env == Environment.TESTING:
        key = ("testing", env, allow_fixtures, mode)
        if _shared_real_provider is None or _shared_real_provider_key != key:
            _shared_real_provider = RealMarketDataProvider(force_cache=True, allow_fixture_fallback=True)
            _shared_real_provider_key = key
        return _shared_real_provider

    use_angel = _runtime_market_provider == "angel_one" or (
        _runtime_market_provider is None and mode == "INDIAN_LIVE_DATA"
    )
    if use_angel:
        angel = get_angel_adapter()
        if angel.is_configured():
            return angel

    key = ("live", env, allow_fixtures, mode, _runtime_market_provider)
    if _shared_real_provider is None or _shared_real_provider_key != key:
        _shared_real_provider = RealMarketDataProvider(force_cache=False, allow_fixture_fallback=allow_fixtures)
        _shared_real_provider_key = key
    return _shared_real_provider


async def resolve_usable_quotes_async(
    symbols: Iterable[str],
    provider: Optional[AbstractMarketDataProvider] = None,
) -> Dict[str, Quote]:
    """Fetch fresh/delayed non-stale quotes concurrently for a collection of symbols."""
    active_provider = provider or get_market_data_provider()
    unique_syms = list(dict.fromkeys(str(s).upper().strip() for s in symbols if s))
    if not unique_syms:
        return {}

    async def _fetch_one(sym: str) -> Optional[Quote]:
        try:
            q = await active_provider.get_latest_quote(sym)
        except Exception as exc:
            logger.warning("Quote lookup failed for %s: %s", sym, exc)
            return None
        if (
            q
            and q.price is not None
            and Decimal(str(q.price)) > Decimal("0.00")
            and not q.is_stale
            and q.data_status != "stale"
        ):
            return q
        return None

    results = await asyncio.gather(*(_fetch_one(s) for s in unique_syms))
    return {sym: q for sym, q in zip(unique_syms, results, strict=True) if q is not None}


__all__ = [
    "get_db",
    "get_market_hub",
    "get_angel_adapter",
    "set_angel_adapter",
    "get_market_data_provider",
    "resolve_usable_quotes_async",
    "MarketHub",
    "AngelOneMarketAdapter",
    "AbstractMarketDataProvider",
]
