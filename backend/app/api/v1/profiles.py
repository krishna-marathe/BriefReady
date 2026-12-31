"""Domain profiles endpoint."""

from fastapi import APIRouter, Request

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
