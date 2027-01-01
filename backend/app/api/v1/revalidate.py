"""Clarification revalidation API endpoint (POST /api/v1/revalidate)."""

from fastapi import APIRouter, Request

from app.core.config import Settings
from app.core.exceptions import BriefReadyError
from app.core.middleware import RateLimiter, resolve_client_ip
from app.schemas.analysis import RevalidationPreviewResponse, RevalidationRequest
from app.services.analysis_service import AnalysisService

router = APIRouter(tags=["analysis"])


@router.post(
    "/revalidate",
    response_model=RevalidationPreviewResponse,
    summary="Revalidate unresolved requirements using client replies (Phase 5B)",
)
async def revalidate_request(
    payload: RevalidationRequest, request: Request
) -> RevalidationPreviewResponse:
    """Re-evaluate requirements against client replies and return a preview diff."""
    settings: Settings = request.app.state.settings
    rate_limiter: RateLimiter = request.app.state.rate_limiter
    client_ip = resolve_client_ip(request, trusted_proxy_headers=settings.trusted_proxy_headers)

    if not await rate_limiter.check_allowed(client_ip):
        raise BriefReadyError(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many revalidation requests. Please wait a moment before retrying.",
            retryable=True,
        )

    service: AnalysisService = request.app.state.analysis_service
    request_id = getattr(request.state, "request_id", None)
    return await service.revalidate(payload, request_id=request_id)
