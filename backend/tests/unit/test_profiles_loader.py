"""Unit tests for the YAML domain profile loader."""

from pathlib import Path

import pytest
from app.core.config import get_settings
from app.profiles.loader import ProfileLoadError, load_profiles_from_dir


def test_bundled_profiles_load_successfully() -> None:
    settings = get_settings()
    profiles = load_profiles_from_dir(settings.resolved_profiles_dir)
    ids = {p.profile_id for p in profiles}
    assert len(profiles) == 8
    assert ids == {
        "website",
        "web_app",
        "ecommerce",
        "mobile_app",
        "ui_ux_design",
        "general_software",
        "marketing_creative",
        "general",
    }
    fallbacks = [p for p in profiles if p.is_fallback]
    assert len(fallbacks) == 1
    assert fallbacks[0].profile_id == "general"


def test_duplicate_profile_id_rejected(tmp_path: Path) -> None:
    profile_yaml = """
profile_id: website
name: Website
description: Website project
is_fallback: true
relevant_categories: [deliverable]
decision_fields:
  - key: timeline
    label: Timeline
    description: Target launch date
    priority: P1
"""
    (tmp_path / "a.yaml").write_text(profile_yaml, encoding="utf-8")
    (tmp_path / "b.yaml").write_text(profile_yaml, encoding="utf-8")

    with pytest.raises(ProfileLoadError, match="Duplicate profile_id"):
        load_profiles_from_dir(tmp_path)


def test_invalid_profile_schema_rejected(tmp_path: Path) -> None:
    (tmp_path / "bad.yaml").write_text("profile_id: Bad-ID!\nname: Bad\n", encoding="utf-8")
    with pytest.raises(ProfileLoadError, match="failed schema validation"):
        load_profiles_from_dir(tmp_path)


def test_missing_fallback_profile_rejected(tmp_path: Path) -> None:
    profile_yaml = """
profile_id: website
name: Website
description: Website project
is_fallback: false
relevant_categories: [deliverable]
decision_fields:
  - key: timeline
    label: Timeline
    description: Target launch date
    priority: P1
"""
    (tmp_path / "website.yaml").write_text(profile_yaml, encoding="utf-8")
    with pytest.raises(ProfileLoadError, match="Exactly one fallback profile"):
        load_profiles_from_dir(tmp_path)
