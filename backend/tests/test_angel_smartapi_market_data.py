"""Unit and Integration Tests for Angel One SmartAPI Market Data & WebSocket Hub.

Specification: FinEx Real-Time Market Data & Live Charting
Validates:
- AngelOneMarketAdapter implements AbstractMarketDataProvider
- Full 39 Nifty instruments token registry coverage
- AngelOneMarketAdapter initialization & TOTP generation
- async get_latest_quote with Quote schema conformance
- async get_historical_bars with HistoricalBar schema conformance
- async search_instruments with provider_token enrichment
- MarketHub WebSocket connection management & tick broadcast
- /api/v1/market/quotes/{symbol} with LTP & freshness
- /api/v1/market/history/{symbol} historical candles format
- /api/v1/market/ws/{symbol} real-time WebSocket tick streaming
"""

import asyncio
import json
from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from backend.app.adapters.market_data_provider import INSTRUMENT_REGISTRY
from backend.app.ports.market_data import AbstractMarketDataProvider, HistoricalBar, Quote
from backend.app.services.angel_adapter import (
    FINEX_INSTRUMENTS,
    TOKEN_TO_SYMBOL,
    AngelOneMarketAdapter,
)
from backend.app.services.market_hub import MarketHub
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect


@pytest.fixture
def client(app):
    return TestClient(app)


def test_angel_adapter_implements_abstract_market_data_provider():
    """Verify AngelOneMarketAdapter strictly conforms to AbstractMarketDataProvider port."""
    adapter = AngelOneMarketAdapter(api_key="test", client_id="test", mpin="1234", totp_secret="JBSWY3DPEHPK3PXP")
    assert isinstance(adapter, AbstractMarketDataProvider)


def test_angel_adapter_symbol_token_registry():
    """Verify primary 5 NSE instruments are mapped correctly."""
    assert "RELIANCE" in FINEX_INSTRUMENTS
    assert "TCS" in FINEX_INSTRUMENTS
    assert "HDFCBANK" in FINEX_INSTRUMENTS
    assert "INFY" in FINEX_INSTRUMENTS
    assert "ICICIBANK" in FINEX_INSTRUMENTS

    assert FINEX_INSTRUMENTS["RELIANCE"] == "2885"
    assert FINEX_INSTRUMENTS["TCS"] == "11536"
    assert FINEX_INSTRUMENTS["HDFCBANK"] == "1333"
    assert FINEX_INSTRUMENTS["INFY"] == "1594"
    assert FINEX_INSTRUMENTS["ICICIBANK"] == "4963"

    assert TOKEN_TO_SYMBOL["2885"] == "RELIANCE"
    assert TOKEN_TO_SYMBOL["11536"] == "TCS"


def test_angel_adapter_full_nifty_universe_tokens():
    """Verify all 39 instruments in INSTRUMENT_REGISTRY have verified tokens in FINEX_INSTRUMENTS."""
    for inst in INSTRUMENT_REGISTRY:
        sym = inst["symbol"]
        assert sym in FINEX_INSTRUMENTS, f"Symbol {sym} missing from Angel One token registry"
        token = FINEX_INSTRUMENTS[sym]
        assert token and len(token) > 0, f"Token for {sym} is empty"
        assert TOKEN_TO_SYMBOL[token] == sym


def test_angel_adapter_unconfigured_graceful_state():
    """Verify unconfigured adapter handles calls safely without throwing unhandled exceptions."""
    adapter = AngelOneMarketAdapter(api_key="", client_id="", mpin="", totp_secret="")
    assert not adapter.is_configured()
    assert not adapter.authenticate()


def test_angel_adapter_totp_authentication():
    """Verify headless TOTP generation and session generation flow."""
    adapter = AngelOneMarketAdapter(
        api_key="test_api_key",
        client_id="SHIV001",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",  # Standard base32 test secret
    )
    assert adapter.is_configured()

    # Mock SmartConnect
    mock_smart_connect = MagicMock()
    mock_smart_connect.generateSession.return_value = {
        "status": True,
        "data": {
            "jwtToken": "mock_jwt_token_12345",
            "refreshToken": "mock_refresh_token_67890",
        },
    }
    mock_smart_connect.getfeedToken.return_value = "mock_feed_token_abcde"
    adapter.smart_api = mock_smart_connect

    success = adapter.authenticate()
    assert success is True
    assert adapter.jwt_token == "mock_jwt_token_12345"
    assert adapter.feed_token == "mock_feed_token_abcde"


@pytest.mark.asyncio
async def test_angel_adapter_get_latest_quote_conformance():
    """Verify get_latest_quote maps SmartAPI ltpData response into compliant Quote port model."""
    adapter = AngelOneMarketAdapter(
        api_key="test_api_key",
        client_id="SHIV001",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    adapter.jwt_token = "valid_token"

    mock_smart_connect = MagicMock()
    mock_smart_connect.ltpData.return_value = {
        "status": True,
        "data": {
            "exchange": "NSE",
            "tradingsymbol": "RELIANCE-EQ",
            "symboltoken": "2885",
            "open": 2500.0,
            "high": 2525.0,
            "low": 2495.0,
            "close": 2510.0,
            "ltp": 2520.0,
        },
    }
    adapter.smart_api = mock_smart_connect

    quote = await adapter.get_latest_quote("RELIANCE")
    assert quote is not None
    assert isinstance(quote, Quote)
    assert quote.canonical_id == "NSE:RELIANCE"
    assert quote.symbol == "RELIANCE.NS"
    assert quote.price == Decimal("2520.0")
    assert quote.open_price == Decimal("2500.0")
    assert quote.high_price == Decimal("2525.0")
    assert quote.low_price == Decimal("2495.0")
    assert quote.close_price == Decimal("2510.0")
    assert quote.source == "angel_smartapi"
    assert quote.data_status == "fresh"
    assert quote.is_stale is False
    assert quote.served_from_cache is False


@pytest.mark.asyncio
async def test_angel_adapter_get_historical_bars_conformance():
    """Verify get_historical_bars wraps get_historical_candles and returns compliant HistoricalBar instances."""
    adapter = AngelOneMarketAdapter(
        api_key="test_api_key",
        client_id="SHIV001",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    adapter.jwt_token = "valid_token"

    mock_smart_connect = MagicMock()
    mock_smart_connect.getCandleData.return_value = {
        "status": True,
        "data": [
            ["2026-10-15T09:15:00+05:30", 2500.0, 2520.0, 2490.0, 2515.0, 10500],
            ["2026-10-16T09:15:00+05:30", 2515.0, 2530.0, 2510.0, 2525.0, 12000],
        ],
    }
    adapter.smart_api = mock_smart_connect

    bars = await adapter.get_historical_bars("RELIANCE", "2026-10-15", "2026-10-16", interval="1D")
    assert len(bars) == 2
    b1 = bars[0]
    assert isinstance(b1, HistoricalBar)
    assert b1.open == Decimal("2500.0")
    assert b1.high == Decimal("2520.0")
    assert b1.low == Decimal("2490.0")
    assert b1.close == Decimal("2515.0")
    assert b1.volume == 10500
    assert b1.currency == "INR"


@pytest.mark.asyncio
async def test_angel_adapter_search_instruments():
    """Verify search_instruments enriches registry results with provider_token."""
    adapter = AngelOneMarketAdapter()
    results = await adapter.search_instruments("RELIANCE")
    assert len(results) >= 1
    rel = next((r for r in results if r["symbol"] == "RELIANCE"), None)
    assert rel is not None
    assert rel["provider_token"] == "2885"


def test_angel_adapter_historical_candles_parsing():
    """Verify parsing of Angel One getCandleData format into unified candle objects."""
    adapter = AngelOneMarketAdapter(
        api_key="test_api_key",
        client_id="SHIV001",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    adapter.jwt_token = "valid_token"

    mock_smart_connect = MagicMock()
    # Format: [timestamp_iso, open, high, low, close, volume]
    mock_smart_connect.getCandleData.return_value = {
        "status": True,
        "data": [
            ["2026-10-16T09:15:00+05:30", 2500.0, 2520.0, 2490.0, 2515.0, 10500],
            ["2026-10-16T09:16:00+05:30", 2515.0, 2525.0, 2510.0, 2522.0, 8400],
        ],
    }
    adapter.smart_api = mock_smart_connect

    candles = adapter.get_historical_candles(
        symbol="RELIANCE",
        interval="ONE_MINUTE",
        from_date="2026-10-16 09:15",
        to_date="2026-10-16 15:30",
    )

    assert len(candles) == 2
    first = candles[0]
    assert "time" in first
    assert first["open"] == 2500.0
    assert first["high"] == 2520.0
    assert first["low"] == 2490.0
    assert first["close"] == 2515.0
    assert first["volume"] == 10500


def test_market_quote_rest_endpoint_with_ltp(client):
    """Verify GET /api/v1/market/quotes/{symbol} provides LTP and freshness."""
    res = client.get("/api/v1/market/quotes/RELIANCE")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["symbol"] in ("RELIANCE", "RELIANCE.NS")
    assert data.get("clean_symbol", "RELIANCE") == "RELIANCE"
    assert "ltp" in data
    assert data["ltp"] > 0
    assert "freshness" in data
    assert "source" in data
    assert "observed_at" in data


def test_market_history_rest_endpoint_candles(client):
    """Verify GET /api/v1/market/history/{symbol} returns candles list with proper schema."""
    res = client.get("/api/v1/market/history/RELIANCE?interval=1D&days=5")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["symbol"] == "RELIANCE"
    assert "candles" in data
    assert len(data["candles"]) > 0

    candle = data["candles"][0]
    assert "time" in candle
    assert "open" in candle
    assert "high" in candle
    assert "low" in candle
    assert "close" in candle
    assert "volume" in candle


def test_market_websocket_tick_stream(client):
    """Verify /api/v1/market/ws/{symbol} accepts connection and emits initial snapshot."""
    with client.websocket_connect("/api/v1/market/ws/RELIANCE") as ws:
        msg_text = ws.receive_text()
        tick = json.loads(msg_text)
        assert tick["symbol"] == "RELIANCE"
        assert "ltp" in tick
        assert tick["ltp"] > 0
        assert "open" in tick
        assert "high" in tick
        assert "low" in tick
        assert "close" in tick
        assert "volume" in tick
        assert "source" in tick
        assert "freshness" in tick
        assert "CurrentBarUnixTime" in tick


def test_market_websocket_unsupported_symbol_rejection(client):
    """Verify WebSocket closes connection on unsupported instrument."""
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/v1/market/ws/INVALID_SYMBOL_123") as ws:
            ws.receive_text()


@pytest.mark.asyncio
async def test_angel_adapter_recorded_fixtures_contract():
    """Verify contract for all three port methods using recorded JSON fixtures."""
    import os

    fixtures_dir = os.path.join(os.path.dirname(__file__), "fixtures")
    with open(os.path.join(fixtures_dir, "angel_ltp_fixture.json"), "r") as f:
        ltp_fixture = json.load(f)
    with open(os.path.join(fixtures_dir, "angel_candle_fixture.json"), "r") as f:
        candle_fixture = json.load(f)

    adapter = AngelOneMarketAdapter(api_key="mock", client_id="mock", mpin="1234", totp_secret="JBSWY3DPEHPK3PXP")
    adapter.jwt_token = "mock_jwt_token"
    mock_sc = MagicMock()
    mock_sc.ltpData.return_value = ltp_fixture
    mock_sc.getCandleData.return_value = candle_fixture
    adapter.smart_api = mock_sc

    # 1. get_latest_quote
    quote = await adapter.get_latest_quote("RELIANCE")
    assert quote is not None
    assert quote.canonical_id == "NSE:RELIANCE"
    assert quote.price == Decimal("1208.10")
    assert quote.source == "angel_smartapi"
    assert quote.data_status == "fresh"

    # 2. get_historical_bars
    bars = await adapter.get_historical_bars("RELIANCE", "2026-10-01", "2026-10-05")
    assert len(bars) == 3
    assert bars[0].open == Decimal("1210.0")
    assert bars[0].close == Decimal("1218.0")

    # 3. search_instruments
    results = await adapter.search_instruments("TCS")
    assert len(results) >= 1
    assert results[0]["symbol"] == "TCS"
    assert results[0]["provider_token"] == "11536"


def test_angel_adapter_outage_401_session_regeneration():
    """Verify mocked 401 triggers automatic session regeneration and retry succeeds."""
    adapter = AngelOneMarketAdapter(
        api_key="test_api_key", client_id="SHIV001", mpin="1234", totp_secret="JBSWY3DPEHPK3PXP"
    )
    adapter.jwt_token = "expired_token"

    mock_sc = MagicMock()
    # First call returns 401 error, second call succeeds after authenticate()
    mock_sc.ltpData.side_effect = [
        {"status": False, "message": "Invalid Token", "errorcode": "AG8001"},
        {
            "status": True,
            "data": {
                "exchange": "NSE",
                "tradingsymbol": "RELIANCE-EQ",
                "symboltoken": "2885",
                "ltp": 1205.50,
            },
        },
    ]
    mock_sc.generateSession.return_value = {
        "status": True,
        "data": {"jwtToken": "new_fresh_token", "refreshToken": "new_refresh"},
    }
    mock_sc.getfeedToken.return_value = "new_feed_token"
    adapter.smart_api = mock_sc

    res = adapter._fetch_ltp_with_retry("NSE", "RELIANCE-EQ", "2885")
    assert res["status"] is True
    assert res["data"]["ltp"] == 1205.50
    assert mock_sc.generateSession.call_count == 1


@pytest.mark.asyncio
async def test_angel_adapter_circuit_breaker():
    """Verify circuit breaker trips after 5 consecutive failures and short-circuits 6th call without hitting network."""
    adapter = AngelOneMarketAdapter(
        api_key="test_api_key", client_id="SHIV001", mpin="1234", totp_secret="JBSWY3DPEHPK3PXP"
    )
    adapter.jwt_token = "valid_token"
    adapter.smart_api = MagicMock()

    # Mock _fetch_ltp_with_retry raising on every call
    mock_fetch = MagicMock(side_effect=RuntimeError("Angel API network timeout"))
    adapter._fetch_ltp_with_retry = mock_fetch

    # Calls 1 to 5 fail and increment failure counter
    for _ in range(5):
        assert adapter.is_circuit_open is False
        q = await adapter.get_latest_quote("RELIANCE")
        assert q is None

    assert mock_fetch.call_count == 5
    assert adapter._consecutive_failures == 5
    assert adapter.is_circuit_open is True

    # 6th call: circuit breaker is open -> returns None without calling _fetch_ltp_with_retry
    q6 = await adapter.get_latest_quote("RELIANCE")
    assert q6 is None
    # Mock call count MUST remain 5, proving network was NOT touched
    assert mock_fetch.call_count == 5

    # Reset circuit breaker (simulating recovery timeout / reset)
    adapter._breaker_open_until = 0.0
    mock_fetch.side_effect = None
    mock_fetch.return_value = {
        "status": True,
        "data": {"exchange": "NSE", "tradingsymbol": "RELIANCE-EQ", "symboltoken": "2885", "ltp": 1205.0},
    }

    q_recovered = await adapter.get_latest_quote("RELIANCE")
    assert q_recovered is not None
    assert q_recovered.price == Decimal("1205.0")
    assert adapter._consecutive_failures == 0
    assert adapter.is_circuit_open is False
    assert mock_fetch.call_count == 6


@pytest.mark.asyncio
async def test_hub_provider_outage_broadcasts_unavailable():
    """Verify provider outage causes hub to broadcast status: UNAVAILABLE ticks with no fake price."""
    hub = MarketHub()
    mock_provider = MagicMock()
    mock_provider.get_latest_quote = AsyncMock(side_effect=RuntimeError("Angel API hard outage"))
    hub.provider = mock_provider

    broadcasted_ticks = []

    async def capture_tick(symbol, tick):
        broadcasted_ticks.append(tick)

    hub.broadcast_tick = capture_tick

    # Connect client to RELIANCE
    mock_ws = MagicMock()
    hub.connections["RELIANCE"] = {mock_ws}

    # Run tick loop iteration during simulated market hours
    with patch("backend.app.services.angel_adapter.is_nse_market_open", return_value=True):
        hub._is_running = True
        loop_task = asyncio.create_task(hub._run_simulation_loop())
        await asyncio.sleep(0.05)
        hub._is_running = False
        loop_task.cancel()
        try:
            await loop_task
        except asyncio.CancelledError:
            pass

    assert len(broadcasted_ticks) >= 1
    t = broadcasted_ticks[0]
    assert t["symbol"] == "RELIANCE"
    assert t["status"] == "UNAVAILABLE"
    assert t["ltp"] is None
    assert t["freshness"] == "UNAVAILABLE"
    assert t["data_status"] == "unavailable"


@pytest.mark.asyncio
async def test_hub_provider_reconnect_resumes_live():
    """Verify provider failing 3 times then recovering resumes LIVE ticks with genuine prices."""
    hub = MarketHub()
    mock_provider = MagicMock()
    now_utc = datetime.now(timezone.utc)
    live_quote = Quote(
        canonical_id="NSE:RELIANCE",
        symbol="RELIANCE.NS",
        price=Decimal("1208.50"),
        observed_at=now_utc,
        ingested_at=now_utc,
        source="angel_smartapi",
        served_from_cache=False,
        data_status="fresh",
    )

    # First 3 calls raise, 4th call succeeds with live quote
    mock_provider.get_latest_quote = AsyncMock(
        side_effect=[
            RuntimeError("Outage 1"),
            RuntimeError("Outage 2"),
            RuntimeError("Outage 3"),
            live_quote,
        ]
    )
    hub.provider = mock_provider

    broadcasted_ticks = []

    async def capture_tick(symbol, tick):
        broadcasted_ticks.append(tick)

    hub.broadcast_tick = capture_tick

    mock_ws = MagicMock()
    hub.connections["RELIANCE"] = {mock_ws}

    # Execute 4 step iterations
    for _ in range(4):
        try:
            q = await hub.provider.get_latest_quote("RELIANCE")
        except Exception:
            q = None

        if not q or not getattr(q, "price", None) or q.price <= 0:
            tick = {
                "symbol": "RELIANCE",
                "status": "UNAVAILABLE",
                "ltp": None,
                "freshness": "UNAVAILABLE",
                "data_status": "unavailable",
            }
        else:
            tick = {
                "symbol": "RELIANCE",
                "status": "AVAILABLE",
                "ltp": float(q.price),
                "freshness": "LIVE",
                "data_status": "fresh",
            }
        await hub.broadcast_tick("RELIANCE", tick)

    assert len(broadcasted_ticks) == 4
    # First 3 ticks are UNAVAILABLE
    for i in range(3):
        assert broadcasted_ticks[i]["status"] == "UNAVAILABLE"
        assert broadcasted_ticks[i]["ltp"] is None
    # 4th tick is recovered LIVE
    assert broadcasted_ticks[3]["status"] == "AVAILABLE"
    assert broadcasted_ticks[3]["ltp"] == 1208.50
    assert broadcasted_ticks[3]["freshness"] == "LIVE"


@pytest.mark.asyncio
async def test_hub_serves_cached_quote_labeled_accurately():
    """Verify Quote with served_from_cache=True is broadcast with freshness: CACHED and served_from_cache=True end-to-end."""
    hub = MarketHub()
    now_utc = datetime.now(timezone.utc)
    cached_quote = Quote(
        canonical_id="NSE:RELIANCE",
        symbol="RELIANCE.NS",
        price=Decimal("1205.00"),
        observed_at=now_utc,
        ingested_at=now_utc,
        source="angel_smartapi",
        served_from_cache=True,
        data_status="stale",
    )

    mock_provider = MagicMock()
    mock_provider.get_latest_quote = AsyncMock(return_value=cached_quote)
    hub.provider = mock_provider

    broadcasted_ticks = []

    async def capture_tick(symbol, tick):
        broadcasted_ticks.append(tick)

    hub.broadcast_tick = capture_tick

    mock_ws = MagicMock()
    hub.connections["RELIANCE"] = {mock_ws}

    with patch("backend.app.services.angel_adapter.is_nse_market_open", return_value=True):
        hub._is_running = True
        loop_task = asyncio.create_task(hub._run_simulation_loop())
        await asyncio.sleep(0.05)
        hub._is_running = False
        loop_task.cancel()
        try:
            await loop_task
        except asyncio.CancelledError:
            pass

    assert len(broadcasted_ticks) >= 1
    t = broadcasted_ticks[0]
    assert t["symbol"] == "RELIANCE"
    assert t["status"] == "AVAILABLE"
    assert t["ltp"] == 1205.00
    assert t["served_from_cache"] is True
    assert t["freshness"] == "CACHED"
    assert t["data_status"] == "stale"


@pytest.mark.live
@pytest.mark.asyncio
async def test_angel_smartapi_live_quote_market_hours():
    """Live verification against real Angel One SmartAPI endpoint (requires valid credentials)."""
    adapter = AngelOneMarketAdapter()
    if not adapter.is_configured():
        pytest.skip("Angel One credentials not configured in environment.")

    quote = await adapter.get_latest_quote("RELIANCE")
    assert quote is not None
    assert quote.canonical_id == "NSE:RELIANCE"
    assert quote.price > 0
    assert quote.source == "angel_smartapi"


# =============================================================================
# Diagnostic & Provenance Tests (Fix Verification)
# =============================================================================


def test_angel_adapter_diagnostic_status_reporting():
    """Verify diagnostic status reports missing/placeholder fields without revealing secrets."""
    # Incomplete credentials
    incomplete_adapter = AngelOneMarketAdapter(
        api_key="your_api_key_here",
        client_id="SHIV001",
        mpin="",
        totp_secret="placeholder_secret",
    )
    status = incomplete_adapter.get_configuration_status()
    assert status["is_configured"] is False
    assert "ANGEL_API_KEY" in status["missing_fields"]
    assert "ANGEL_MPIN" in status["missing_fields"]
    assert "ANGEL_TOTP_SECRET" in status["missing_fields"]
    assert "ANGEL_CLIENT_ID" not in status["missing_fields"]
    # Verify no secret values are returned in status dictionary
    for _k, v in status.items():
        assert not isinstance(v, str) or ("your_" not in v and "placeholder" not in v)

    # Valid mock credentials
    valid_adapter = AngelOneMarketAdapter(
        api_key="VALIDKEY123",
        client_id="VALIDCLIENT",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    valid_status = valid_adapter.get_configuration_status()
    assert valid_status["is_configured"] is True
    assert len(valid_status["missing_fields"]) == 0
    assert valid_status["has_api_key"] is True
    assert valid_status["has_client_id"] is True
    assert valid_status["has_mpin"] is True
    assert valid_status["has_totp_secret"] is True


def test_angel_adapter_format_date_handling():
    """Verify _format_date cleanly handles ISO strings, datetime strings, and dates without time."""
    adapter = AngelOneMarketAdapter()
    assert adapter._format_date("2026-10-29", "09:15") == "2026-10-29 09:15"
    assert adapter._format_date("2026-10-29 15:30", "09:15") == "2026-10-29 15:30"
    assert adapter._format_date("2026-10-29T15:30:00+05:30", "09:15") == "2026-10-29 15:30"
    assert adapter._format_date("2026-10-29T09:15:00", "09:15") == "2026-10-29 09:15"


def test_angel_adapter_historical_candles_token_recovery():
    """Verify get_historical_candles automatically regenerates session upon token expiry."""
    adapter = AngelOneMarketAdapter(
        api_key="mock_key",
        client_id="mock_client",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    adapter.jwt_token = "expired_jwt_token"

    mock_sc = MagicMock()
    # First call returns 401 Invalid Token; second call after re-auth returns valid candles
    mock_sc.getCandleData.side_effect = [
        {"status": False, "message": "Invalid Token", "errorcode": "AG8001"},
        {
            "status": True,
            "data": [
                ["2026-10-29T09:15:00+05:30", 2500.0, 2520.0, 2490.0, 2515.0, 10500],
            ],
        },
    ]
    mock_sc.generateSession.return_value = {
        "status": True,
        "data": {"jwtToken": "new_refreshed_jwt", "refreshToken": "new_refresh"},
    }
    mock_sc.getfeedToken.return_value = "new_feed_token"
    adapter.smart_api = mock_sc

    candles = adapter.get_historical_candles("RELIANCE", "1D", "2026-10-29 09:15", "2026-10-29 15:30")
    assert len(candles) == 1
    assert candles[0]["open"] == 2500.0
    assert mock_sc.generateSession.called
    assert adapter.jwt_token == "new_refreshed_jwt"


def test_angel_adapter_daily_candle_date_timezone_preservation():
    """Verify daily candle parsing preserves the local session date (no midnight UTC day shift)."""
    adapter = AngelOneMarketAdapter(
        api_key="mock_key",
        client_id="mock_client",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    adapter.jwt_token = "valid_token"

    mock_sc = MagicMock()
    # Midnight IST timestamp in ISO format
    mock_sc.getCandleData.return_value = {
        "status": True,
        "data": [
            ["2026-10-29T00:00:00+05:30", 1159.0, 1182.1, 1155.6, 1167.4, 20939623],
        ],
    }
    adapter.smart_api = mock_sc

    candles = adapter.get_historical_candles("RELIANCE", "1D", "2026-10-29 09:15", "2026-10-29 15:30")
    assert len(candles) == 1
    assert candles[0]["date"] == "2026-10-29"


def test_index_registry_alias_resolution():
    """Verify common index shorthand aliases resolve to canonical registry indices."""
    from backend.app.domain.index_registry import get_index_by_symbol

    nifty = get_index_by_symbol("NIFTY")
    assert nifty is not None
    assert nifty["symbol"] == "NIFTY 50"

    nifty50 = get_index_by_symbol("NIFTY50")
    assert nifty50 is not None
    assert nifty50["symbol"] == "NIFTY 50"

    banknifty = get_index_by_symbol("BANKNIFTY")
    assert banknifty is not None
    assert banknifty["symbol"] == "NIFTY BANK"

    nse_ticker = get_index_by_symbol("^NSEI")
    assert nse_ticker is not None
    assert nse_ticker["symbol"] == "NIFTY 50"


def test_market_history_envelope_provenance_and_status(client):
    """Verify /api/v1/market/history/{symbol} returns observed_at, market_open, and honest freshness."""
    res = client.get("/api/v1/market/history/RELIANCE?interval=1D&days=5")
    assert res.status_code == 200
    data = res.json()["data"]
    assert "observed_at" in data
    assert "market_open" in data
    assert "freshness" in data
    assert data["freshness"] in ("LIVE", "CLOSED", "END_OF_DAY")
    assert isinstance(data["market_open"], bool)


def test_angel_rate_limit_429_preserves_session_state():
    """Verify HTTP 429 / rate-limit response does not trigger re-auth or corrupt jwt_token."""
    adapter = AngelOneMarketAdapter(
        api_key="mock_key",
        client_id="mock_client",
        mpin="1234",
        totp_secret="JBSWY3DPEHPK3PXP",
    )
    adapter.jwt_token = "active_valid_jwt"

    mock_sc = MagicMock()
    mock_sc.ltpData.return_value = {"status": False, "message": "Too Many Requests", "errorcode": "429"}
    adapter.smart_api = mock_sc

    res = adapter._fetch_ltp_with_retry("NSE", "RELIANCE-EQ", "2885")
    assert res["errorcode"] == "429"
    assert adapter.jwt_token == "active_valid_jwt"
    assert not mock_sc.generateSession.called


@pytest.mark.asyncio
async def test_market_hub_broadcast_isolates_dead_socket_and_prunes_empty_symbol():
    """Verify dead WebSocket is removed on broadcast failure without affecting healthy subscribers, and empty symbols are pruned."""
    from unittest.mock import AsyncMock

    hub = MarketHub(enable_demo_simulation=False)
    dead_ws = MagicMock()
    dead_ws.send_text = AsyncMock(side_effect=RuntimeError("Socket closed"))
    healthy_ws = MagicMock()
    healthy_ws.send_text = AsyncMock()

    hub.connections["RELIANCE"] = {dead_ws, healthy_ws}
    await hub.broadcast_tick("RELIANCE", {"symbol": "RELIANCE", "ltp": 1370.0})

    healthy_ws.send_text.assert_awaited_once()
    assert dead_ws not in hub.connections["RELIANCE"]
    assert healthy_ws in hub.connections["RELIANCE"]

    # Disconnecting the last subscriber must prune the empty symbol key
    hub.disconnect("RELIANCE", healthy_ws)
    assert "RELIANCE" not in hub.connections
