"""Tests for Phase 2 Context Classifier, Deterministic NLP, and Ambiguity Detection."""

from app.core.config import get_settings
from app.engines.ambiguity import AmbiguityCategory, detect_ambiguities
from app.engines.context import classify_project_context
from app.engines.nlp import SignalCategory, scan_nlp_signals
from app.engines.nlp.entities import PrecisionKind, extract_entities
from app.engines.nlp.modality import detect_modality_signals
from app.engines.nlp.scope import detect_scope_clauses
from app.profiles.loader import load_profiles_from_dir
from app.schemas.common import Modality, ScopeDirection


def test_project_context_classifier_and_fallback() -> None:
    profiles = load_profiles_from_dir(get_settings().resolved_profiles_dir)

    ecom = classify_project_context(
        "Need an online store with product catalogue, shopping cart, and checkout.",
        profiles,
    )
    assert ecom.selected_profile_id == "ecommerce"
    assert len(ecom.matched_signals) >= 3

    mobile = classify_project_context("Build an iOS and Android mobile app.", profiles)
    assert mobile.selected_profile_id == "mobile_app"

    design = classify_project_context("Need brand identity, logo, and Figma wireframes.", profiles)
    assert design.selected_profile_id == "ui_ux_design"

    fallback = classify_project_context(
        "Please help us organize our quarterly initiative.", profiles
    )
    assert fallback.selected_profile_id == "general"
    assert fallback.manual_selection_recommended is True

    override = classify_project_context("Build a website.", profiles, manual_profile_id="web_app")
    assert override.selected_profile_id == "web_app"
    assert override.context.selection_source == "user_selected"


def test_ambiguity_detector_contextual_allowlist_and_taxonomy() -> None:
    # "Use FastAPI" must NOT trigger vague "fast"
    fastapi_findings = detect_ambiguities("Build a REST API. Use FastAPI.")
    assert not any(f.phrase.lower() == "fast" for f in fastapi_findings)

    findings = detect_ambiguities(
        "Build a modern, fast website with several pages like the existing website ASAP."
    )
    cats = {f.category for f in findings}
    assert AmbiguityCategory.SUBJECTIVE_WORDING in cats
    assert AmbiguityCategory.VAGUE_PERFORMANCE in cats
    assert AmbiguityCategory.VAGUE_QUANTITY in cats
    assert AmbiguityCategory.UNCLEAR_REFERENCE in cats
    assert AmbiguityCategory.VAGUE_TIMELINE in cats


def test_dates_and_quantities_preserve_upper_bounds_and_uncertainty() -> None:
    text = "Up to 5 pages, 2-3 revisions, budget $2,500, deadline 03/04/2027, launch ASAP."
    entities = extract_entities(text)

    upper = next(e for e in entities if "Up to 5 pages" in e.phrase)
    assert upper.precision == PrecisionKind.UPPER_BOUND
    assert upper.max_value == 5.0

    rng = next(e for e in entities if "2-3 revisions" in e.phrase)
    assert rng.precision == PrecisionKind.RANGE
    assert rng.numeric_value == 2.0 and rng.max_value == 3.0

    budget = next(e for e in entities if e.entity_type == "budget")
    assert budget.numeric_value == 2500.0
    assert budget.currency == "$"

    amb_date = next(e for e in entities if e.phrase == "03/04/2027")
    assert amb_date.precision == PrecisionKind.AMBIGUOUS_FORMAT

    vague = next(e for e in entities if e.phrase == "ASAP")
    assert vague.precision == PrecisionKind.VAGUE


def test_modality_and_scope_inclusion_exclusion_preservation() -> None:
    cond_sigs = detect_modality_signals("Add booking if budget allows. Blog is optional.")
    assert any(
        s.modality == Modality.CONDITIONAL and s.condition_text == "if budget allows"
        for s in cond_sigs
    )
    assert any(s.modality == Modality.OPTIONAL for s in cond_sigs)

    soft_sigs = detect_modality_signals("Site should have search.")
    assert any(s.is_ambiguous_modality and s.modality == Modality.UNSPECIFIED for s in soft_sigs)

    scope_sigs = detect_scope_clauses("No payment gateway, but include a product catalogue.")
    assert len(scope_sigs) == 2
    assert scope_sigs[0].scope_direction == ScopeDirection.EXCLUSION
    assert "payment gateway" in scope_sigs[0].target_text.lower()
    assert scope_sigs[1].scope_direction == ScopeDirection.INCLUSION
    assert "product catalogue" in scope_sigs[1].target_text.lower()


def test_responsibility_signals_flag_uncertain_we() -> None:
    sigs = scan_nlp_signals("Client will provide the logo. We will supply product photos.")
    resp = [s for s in sigs if s.category == SignalCategory.RESPONSIBILITY]
    assert len(resp) == 2
    assert resp[0].extracted_value is not None
    assert resp[0].extracted_value["uncertain_party"] is False
    assert resp[1].extracted_value is not None
    assert resp[1].extracted_value["uncertain_party"] is True
