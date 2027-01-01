"""Unit tests for Phase 6A: intelligent input quality, custom checks, and readiness."""

from app.core.config import get_settings
from app.engines.gap_detection.detector import detect_missing_decisions
from app.engines.intake.validator import InputValidity, validate_input
from app.engines.questions.generator import generate_questions
from app.engines.readiness.scorer import evaluate_project_readiness
from app.profiles.loader import load_profiles_from_dir
from app.schemas.analysis import CustomCheckInput, ProjectCheckConfig
from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    HumanReviewStatus,
    Modality,
    OwnerRole,
    PriorityLevel,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import Requirement


def _profiles():
    return load_profiles_from_dir(get_settings().resolved_profiles_dir)


def _sample_confirmed_req() -> Requirement:
    return Requirement(
        id="req_001",
        category=RequirementCategory.DELIVERABLE,
        statement="Build a three-page website",
        classification=Classification.CONFIRMED,
        modality=Modality.MANDATORY,
        scope_direction=ScopeDirection.INCLUSION,
        owner=OwnerRole.BUILDER,
        evidence_spans=[
            EvidenceSpan(
                source_document_id="src_1",
                quote="Build a three-page website",
                start_offset=0,
                end_offset=26,
                segment_index=0,
                verified=True,
            )
        ],
        evidence_origin=EvidenceOrigin.ORIGINAL_REQUEST,
        priority=PriorityLevel.P1,
        human_review_status=HumanReviewStatus.PENDING_REVIEW,
    )


def test_input_quality_rejects_clearly_invalid_inputs() -> None:
    assert validate_input("   \n\t ").validity == InputValidity.INVALID
    assert validate_input("aaaaaaaaaaaaaaaaaaaa").validity == InputValidity.INVALID
    assert validate_input("ababababababab").validity == InputValidity.INVALID
    assert validate_input("asdfjkl; qwerty").validity == InputValidity.INVALID
    assert validate_input("zxcvbnm").validity == InputValidity.INVALID
    assert validate_input("hello").validity == InputValidity.INVALID
    assert validate_input("good morning sir").validity == InputValidity.INVALID
    assert validate_input("lorem ipsum dolor sit amet").validity == InputValidity.INVALID
    assert validate_input("testing 123").validity == InputValidity.INVALID


def test_input_quality_accepts_short_multilingual_tech_and_uncertain_inputs() -> None:
    short = validate_input("Build a website.")
    assert short.is_acceptable is True
    assert short.validity == InputValidity.VALID_INCOMPLETE

    marathi = validate_input("माझ्या रेस्टॉरंटसाठी वेबसाइट बनवायची आहे")
    assert marathi.is_acceptable is True

    hinglish = validate_input("ek ecommerce website chahiye with cart")
    assert hinglish.is_acceptable is True

    tech = validate_input("Build a REST API and SaaS MVP")
    assert tech.is_acceptable is True

    unfamiliar = validate_input("Construir una plataforma digital para reservas")
    assert unfamiliar.is_acceptable is True
    assert unfamiliar.validity == InputValidity.POSSIBLY_IRRELEVANT
    assert unfamiliar.requires_user_confirmation is True

    project_name = validate_input("Project Phoenix")
    assert project_name.is_acceptable is True


def test_customizable_checks_generate_gaps_questions_and_update_readiness() -> None:
    website = next(p for p in _profiles() if p.profile_id == "website")
    reqs = [_sample_confirmed_req()]
    raw = "Build a three-page website."

    cfg = ProjectCheckConfig(
        enabled_checks=[
            "budget",
            "accessibility",
            "maintenance_support",
            "deployment_responsibility",
        ],
        disabled_checks=["acceptance_criteria"],
        custom_checks=[
            CustomCheckInput(
                key="gdpr_compliance",
                label="GDPR cookie consent",
                description="Whether EU cookie consent banner is required.",
                priority=PriorityLevel.P1,
            )
        ],
    )

    gaps = detect_missing_decisions(
        profile=website,
        requirements=reqs,
        raw_text=raw,
        check_config=cfg,
    )
    gap_keys = {g.field_key for g in gaps}
    assert "budget" in gap_keys
    assert "accessibility" in gap_keys
    assert "maintenance_support" in gap_keys
    assert "deployment_responsibility" in gap_keys
    assert "gdpr_compliance" in gap_keys
    assert "acceptance_criteria" not in gap_keys
    # Essential timeline is preserved even if someone tried to disable it
    assert "timeline" in gap_keys

    qs = generate_questions(
        requirements=reqs,
        missing_decisions=gaps,
        profile_id=website.profile_id,
    )
    all_q_text = " ".join(
        q.question.lower() for q in [*qs.primary_questions, *qs.secondary_questions]
    )
    assert "accessibility" in all_q_text or "wcag" in all_q_text
    assert "maintenance" in all_q_text

    readiness = evaluate_project_readiness(
        profile=website,
        requirements=reqs,
        missing_decisions=gaps,
        questions=qs.primary_questions,
        raw_text=raw,
        check_config=cfg,
    )
    factor_map = {f.category: f for f in readiness.factors}
    assert factor_map["budget"].status == "missing"
    assert factor_map["budget"].weight == 15
    assert factor_map["acceptance_criteria"].status == "excluded_irrelevant"
    assert factor_map["acceptance_criteria"].weight == 0
