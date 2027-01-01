"""Domain profiles endpoint."""

from fastapi import APIRouter, Request

from app.schemas.analysis import ProfileSwitchPreviewRequest, ProfileSwitchPreviewResponse
from app.schemas.project import ProfilesResponse
from app.services.profile_service import ProfileService

router = APIRouter(tags=["profiles"])


def _get_profile_service(request: Request) -> ProfileService:
    return request.app.state.profile_service


@router.get("/profiles", response_model=ProfilesResponse, summary="List domain profiles")
async def list_profiles(request: Request) -> ProfilesResponse:
    """Return all validated project domain profiles."""
    service = _get_profile_service(request)
    return ProfilesResponse(profiles=service.list_profiles())


@router.post(
    "/profiles/preview-switch",
    response_model=ProfileSwitchPreviewResponse,
    summary="Preview post-analysis profile or check customization changes",
)
async def preview_profile_switch(
    request: Request,
    payload: ProfileSwitchPreviewRequest,
) -> ProfileSwitchPreviewResponse:
    """Preview how switching profiles or checks affects gaps, risks, and readiness."""
    service = request.app.state.analysis_service
    return service.preview_profile_switch(payload)
