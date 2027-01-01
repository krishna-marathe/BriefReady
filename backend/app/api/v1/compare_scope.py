"""Semantic scope comparison API endpoint (POST /api/v1/compare-scope)."""

from fastapi import APIRouter, Request

from app.core.config import Settings
from app.core.exceptions import BriefReadyError
from app.core.middleware import RateLimiter, resolve_client_ip
from app.schemas.scope_change import ScopeComparisonRequest, ScopeComparisonResponse
from app.services.analysis_service import AnalysisService

router = APIRouter(tags=["scope_change"])


@router.post(
    "/compare-scope",
    response_model=ScopeComparisonResponse,
    summary="Compare a follow-up request against a project scope baseline (Phase 5C)",
)
async def compare_scope_request(
    payload: ScopeComparisonRequest, request: Request
) -> ScopeComparisonResponse:
    """Compare a follow-up message semantically against a baseline without mutating state."""
    settings: Settings = request.app.state.settings
    rate_limiter: RateLimiter = request.app.state.rate_limiter
    client_ip = resolve_client_ip(request, trusted_proxy_headers=settings.trusted_proxy_headers)

    if not await rate_limiter.check_allowed(client_ip):
        raise BriefReadyError(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many scope comparison requests. Please wait a moment before retrying.",
            retryable=True,
        )

    service: AnalysisService = request.app.state.analysis_service
    request_id = getattr(request.state, "request_id", None)
    return await service.compare_scope(payload, request_id=request_id)
