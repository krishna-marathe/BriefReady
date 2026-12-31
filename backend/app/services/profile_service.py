"""Domain profile registry and lookup service."""

from pathlib import Path

from app.core.exceptions import BriefReadyError
from app.profiles.loader import load_profiles_from_dir
from app.schemas.project import ProjectProfile


class ProfileService:
    """Manages validated domain profiles in memory."""

    def __init__(self, profiles: list[ProjectProfile]) -> None:
        self._profiles = profiles
        self._by_id = {p.profile_id: p for p in profiles}
        self._fallback = next(p for p in profiles if p.is_fallback)

    @classmethod
    def from_directory(cls, profiles_dir: Path) -> "ProfileService":
        """Load and validate profiles from disk."""
        return cls(load_profiles_from_dir(profiles_dir))

    def list_profiles(self) -> list[ProjectProfile]:
        """Return all loaded domain profiles."""
        return list(self._profiles)

    def get_profile(self, profile_id: str) -> ProjectProfile:
        """Return a specific profile or raise a standardized 404 error."""
        profile = self._by_id.get(profile_id)
        if profile is None:
            raise BriefReadyError(
                status_code=404,
                code="PROFILE_NOT_FOUND",
                message=f"Project profile '{profile_id}' was not found.",
            )
        return profile

    def get_fallback_profile(self) -> ProjectProfile:
        """Return the general fallback profile."""
        return self._fallback
