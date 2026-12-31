"""Safe YAML domain profile loader with startup validation."""

from pathlib import Path

import yaml
from pydantic import ValidationError

from app.schemas.project import ProjectProfile


class ProfileLoadError(RuntimeError):
    """Raised when bundled or configured domain profiles fail validation."""


def load_profiles_from_dir(profiles_dir: Path) -> list[ProjectProfile]:
    """Load and validate all YAML domain profiles from the given directory."""
    if not profiles_dir.exists() or not profiles_dir.is_dir():
        raise ProfileLoadError(f"Profiles directory does not exist: {profiles_dir}")

    yaml_files = sorted(
        list(profiles_dir.glob("*.yaml")) + list(profiles_dir.glob("*.yml"))
    )
    if not yaml_files:
        raise ProfileLoadError(f"No YAML profile files found in: {profiles_dir}")

    profiles: list[ProjectProfile] = []
    seen_ids: set[str] = set()
    fallback_count = 0

    for file_path in yaml_files:
        try:
            raw_content = file_path.read_text(encoding="utf-8")
            parsed = yaml.safe_load(raw_content)
        except (OSError, yaml.YAMLError) as exc:
            raise ProfileLoadError(
                f"Failed to parse YAML profile '{file_path.name}': {exc}"
            ) from exc

        if not isinstance(parsed, dict):
            raise ProfileLoadError(
                f"Profile '{file_path.name}' must be a YAML mapping/object."
            )

        try:
            profile = ProjectProfile.model_validate(parsed)
        except ValidationError as exc:
            raise ProfileLoadError(
                f"Profile '{file_path.name}' failed schema validation: {exc}"
            ) from exc

        if profile.profile_id in seen_ids:
            raise ProfileLoadError(
                f"Duplicate profile_id '{profile.profile_id}' found in '{file_path.name}'."
            )
        seen_ids.add(profile.profile_id)

        if profile.is_fallback:
            fallback_count += 1

        profiles.append(profile)

    if fallback_count != 1:
        raise ProfileLoadError(
            f"Exactly one fallback profile is required, found {fallback_count}."
        )

    # Sort deterministic order: non-fallback alphabetically by name, fallback last
    profiles.sort(key=lambda p: (p.is_fallback, p.name.lower()))
    return profiles
