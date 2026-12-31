"""FastAPI application entrypoint."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import InMemoryRateLimiter, RequestContextMiddleware
from app.providers.base import LLMProvider
from app.providers.exceptions import ProviderNotConfiguredError
from app.providers.factory import create_llm_provider
from app.services.analysis_service import AnalysisService
from app.services.profile_service import ProfileService


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Validate bundled domain profiles and wire stateless services during startup."""
    settings: Settings = app.state.settings
    profile_service = ProfileService.from_directory(settings.resolved_profiles_dir)
    app.state.profile_service = profile_service

    if not hasattr(app.state, "rate_limiter"):
        app.state.rate_limiter = InMemoryRateLimiter(
            max_requests=settings.analysis_rate_limit_per_minute,
            window_seconds=60,
        )

    provider: LLMProvider | None = getattr(app.state, "llm_provider", None)
    if provider is None:
        try:
            provider = create_llm_provider(settings)
        except ProviderNotConfiguredError:
            provider = None

    app.state.analysis_service = AnalysisService(
        settings=settings,
        profile_service=profile_service,
        provider=provider,
    )
    yield


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings or get_settings()
    configure_logging(resolved_settings.log_level)

    app = FastAPI(
        title=resolved_settings.app_name,
        version=resolved_settings.app_version,
        docs_url="/docs" if resolved_settings.docs_enabled else None,
        redoc_url="/redoc" if resolved_settings.docs_enabled else None,
        openapi_url="/openapi.json" if resolved_settings.docs_enabled else None,
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-Request-ID"],
    )
    app.add_middleware(
        RequestContextMiddleware,
        max_body_bytes=resolved_settings.max_request_body_bytes,
    )

    register_exception_handlers(app, resolved_settings)
    app.include_router(api_router)
    return app


app = create_app()
