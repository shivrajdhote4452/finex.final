import asyncio
from contextlib import asynccontextmanager
from typing import Optional

from backend.app.config import Environment, Settings, get_settings
from backend.app.core.errors import (
    FinExException,
    finex_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)
from backend.app.core.middleware import (
    CorrelationIdMiddleware,
    RateLimiterMiddleware,
    RequestSizeLimitMiddleware,
    SecurityHeadersMiddleware,
)
from backend.app.routers.admin import router as admin_router
from backend.app.routers.ai_assistant import router as ai_assistant_router
from backend.app.routers.ai_chat import router as ai_chat_router
from backend.app.routers.ai_portfolio import router as ai_portfolio_router
from backend.app.routers.alerts import router as alerts_router
from backend.app.routers.auth import router as auth_router
from backend.app.routers.auth import users_router
from backend.app.routers.backtester import router as backtester_router
from backend.app.routers.charts import router as charts_router
from backend.app.routers.goals import router as goals_router
from backend.app.routers.health import router as health_router
from backend.app.routers.journal import router as journal_router
from backend.app.routers.learning import router as learning_router
from backend.app.routers.market import router as market_router
from backend.app.routers.notifications import router as notifications_router
from backend.app.routers.options_coach import router as options_coach_router
from backend.app.routers.paper_trading import router as paper_trading_router
from backend.app.routers.portfolio import router as portfolio_router
from backend.app.routers.portfolio_intelligence import router as portfolio_intelligence_router
from backend.app.routers.risk import router as risk_router
from backend.app.routers.sample import router as sample_router
from backend.app.routers.spending import router as spending_router
from backend.app.routers.tax_statement import router as tax_statement_router
from backend.app.routers.user_privacy import router as user_privacy_router
from backend.app.routers.watchlists import router as watchlists_router
from fastapi import FastAPI
from fastapi.exceptions import HTTPException as FastAPIHTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


def create_app(settings: Optional[Settings] = None) -> FastAPI:
    """
    FastAPI Application Factory.
    Initializes configuration, registers middlewares, exception handlers, and API routers.
    """
    app_settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = app_settings

        # Startup phase 0: Ensure all database tables exist in PostgreSQL
        try:
            from backend.app.database import engine as db_engine
            from backend.app.models.core import Base

            async with db_engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
        except Exception as e:
            import logging

            logging.getLogger("startup").warning(f"Database schema auto-creation skipped or failed: {e}")

        # Startup phase: Ensure seed identities exist in PostgreSQL
        try:
            from backend.app.domain.user_store import user_store

            await user_store.ensure_seed_users_db()
        except Exception:
            # Continue if DB is offline during unit testing
            pass
        try:
            from ai.rag.ingestion import ensure_documents_indexed_db

            await ensure_documents_indexed_db()
        except Exception:
            pass
        try:
            from backend.app.adapters.market_data_provider import ensure_market_quotes_seeded_db

            await ensure_market_quotes_seeded_db()
        except Exception:
            pass

        # Angel One SmartAPI live market data initialization
        if app_settings.MARKET_DATA_MODE == "INDIAN_LIVE_DATA":
            import logging

            startup_logger = logging.getLogger("startup")
            try:
                from backend.app.dependencies import get_angel_adapter
                from backend.app.services.market_hub import get_market_hub

                angel = get_angel_adapter()
                status = angel.get_configuration_status()
                if not status["is_configured"]:
                    startup_logger.warning(
                        f"INDIAN_LIVE_DATA mode active but Angel One credentials incomplete. "
                        f"Missing: {status['missing_fields']}. Fallback provider active."
                    )
                else:
                    auth_ok = angel.authenticate()
                    if auth_ok:
                        app.state.angel_adapter = angel
                        hub = get_market_hub()
                        hub.provider = angel
                        startup_logger.info("Angel One live provider registered successfully.")
                    else:
                        startup_logger.warning(
                            "Angel One authentication incomplete at startup. Fallback provider active."
                        )
            except Exception as exc:
                startup_logger.warning(f"Angel One startup initialization failed: {exc}. Fallback provider active.")

        # Error storage bounded retention: initial cleanup + background periodic maintenance loop
        prune_task = None
        try:
            from backend.app.services.error_recorder import prune_bounded_storage

            # 1. Run initial cleanup upon startup / restart
            await prune_bounded_storage()

            # 2. Start a single controlled background maintenance task for periodic pruning
            async def _periodic_prune_loop():
                while True:
                    try:
                        await asyncio.sleep(300)  # 5 minutes
                        await prune_bounded_storage()
                    except asyncio.CancelledError:
                        break
                    except Exception as loop_err:
                        import logging

                        logging.getLogger("startup").debug(f"Periodic error prune notice: {loop_err}")

            prune_task = asyncio.create_task(_periodic_prune_loop())
        except Exception as prune_init_err:
            import logging

            logging.getLogger("startup").warning(f"Error retention initial pruning skipped: {prune_init_err}")

        yield

        # Shutdown: cleanly cancel the periodic maintenance task
        if prune_task is not None:
            prune_task.cancel()
            try:
                await prune_task
            except asyncio.CancelledError:
                pass

    is_production = getattr(app_settings.ENVIRONMENT, "value", str(app_settings.ENVIRONMENT)) == "production"
    app = FastAPI(
        title=app_settings.APP_NAME,
        version="0.1.0",
        description="FinEx - Educational Financial Platform API",
        openapi_url=None if is_production else f"{app_settings.API_V1_PREFIX}/openapi.json",
        docs_url=None if is_production else f"{app_settings.API_V1_PREFIX}/docs",
        redoc_url=None if is_production else f"{app_settings.API_V1_PREFIX}/redoc",
        lifespan=lifespan,
    )

    app.state.settings = app_settings

    # 1. Custom Security & Observability Middlewares (Outer to Inner)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestSizeLimitMiddleware)
    is_testing = app_settings.ENVIRONMENT == Environment.TESTING
    rate_limit_default = 5000 if is_testing else 150
    rate_limit_auth = 1000 if is_testing else 40
    app.add_middleware(RateLimiterMiddleware, default_limit=rate_limit_default, auth_limit=rate_limit_auth)
    app.add_middleware(CorrelationIdMiddleware)

    # 2. CORS Middleware (Exact explicitly configured trusted origins only; no wildcard domain regex)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Correlation-ID",
            "X-Request-ID",
            "X-Idempotency-Key",
            "Accept",
            "Origin",
        ],
        expose_headers=[
            "X-Correlation-ID",
            "X-Request-ID",
            "X-Response-Time-Ms",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
        ],
    )

    # 3. Exception Handlers
    app.add_exception_handler(FinExException, finex_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(StarletteHTTPException, unhandled_exception_handler)
    app.add_exception_handler(FastAPIHTTPException, unhandled_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    # 4. Mount API v1 Routers
    v1_prefix = app_settings.API_V1_PREFIX
    app.include_router(health_router, prefix=v1_prefix)
    app.include_router(auth_router, prefix=v1_prefix)
    app.include_router(users_router, prefix=v1_prefix)
    app.include_router(user_privacy_router, prefix=v1_prefix)
    app.include_router(risk_router, prefix=v1_prefix)
    app.include_router(market_router, prefix=v1_prefix)
    app.include_router(backtester_router, prefix=v1_prefix)
    app.include_router(watchlists_router, prefix=v1_prefix)
    app.include_router(portfolio_router, prefix=v1_prefix)
    app.include_router(tax_statement_router, prefix=v1_prefix)
    app.include_router(options_coach_router, prefix=v1_prefix)
    app.include_router(paper_trading_router, prefix=v1_prefix)
    app.include_router(ai_portfolio_router, prefix=v1_prefix)
    app.include_router(ai_chat_router, prefix=v1_prefix)
    app.include_router(ai_assistant_router, prefix=v1_prefix)
    app.include_router(alerts_router, prefix=v1_prefix)
    app.include_router(notifications_router, prefix=v1_prefix)
    app.include_router(portfolio_intelligence_router, prefix=v1_prefix)
    app.include_router(journal_router, prefix=v1_prefix)
    app.include_router(learning_router, prefix=v1_prefix)
    app.include_router(goals_router, prefix=v1_prefix)
    app.include_router(charts_router, prefix=v1_prefix)
    app.include_router(spending_router, prefix=v1_prefix)
    if not is_production:
        app.include_router(sample_router, prefix=v1_prefix)
    app.include_router(admin_router, prefix=v1_prefix)

    if not is_production:

        @app.get("/", include_in_schema=False)
        async def root_redirect():
            return RedirectResponse(url=f"{app_settings.API_V1_PREFIX}/docs")

        @app.get("/docs", include_in_schema=False)
        async def docs_redirect():
            return RedirectResponse(url=f"{app_settings.API_V1_PREFIX}/docs")

    return app
