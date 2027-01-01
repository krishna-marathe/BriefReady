"""Unit tests for Phase 5A explainable readiness scoring and project risk analysis."""

from pathlib import Path

from app.engines.readiness.scorer import evaluate_project_readiness
from app.engines.risk.detector import detect_project_risks
from app.profiles.loader import load_profiles_from_dir
from app.schemas.clarification import ClarificationQuestion
from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    IssueType,
    Modality,
    OwnerRole,
    PriorityLevel,
    ReadinessLevel,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import AmbiguityIssue, Conflict, MissingDecision, Requirement

PROFILES = {
    p.profile_id: p
    for p in load_profiles_from_dir(
        Path(__file__).resolve().parents[2] / "app" / "profiles" / "bundled"
    )
}


def _span(quote: str, start: int = 0) -> EvidenceSpan:
    return EvidenceSpan(
        source_document_id="doc_1",
        quote=quote,
        start_offset=start,
        end_offset=start + len(quote),
        verified=True,
    )


def test_readiness_unclear_and_missing_do_not_earn_points() -> None:
    profile = PROFILES["website"]
    reqs = [
        Requirement(
            id="req_001",
            category=RequirementCategory.DELIVERABLE,
            statement="Build a website.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("website", 8)],
        ),
        Requirement(
            id="req_002",
            category=RequirementCategory.DEADLINE,
            statement="Need it ASAP.",
            classification=Classification.UNCLEAR,
            modality=Modality.UNSPECIFIED,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("ASAP", 20)],
        ),
    ]
    missing = [
        MissingDecision(
            id="gap_001",
            profile_id="website",
            field_key="acceptance_criteria",
            label="Acceptance criteria",
            relevance="Required for sign-off.",
            priority=PriorityLevel.P2,
        )
    ]
    questions = [
        ClarificationQuestion(
            id="q_001",
            question="What is the target launch date?",
            priority=PriorityLevel.P1,
            reason="ASAP is ambiguous.",
            linked_item_ids=["req_002"],
        )
    ]

    readiness = evaluate_project_readiness(
        profile=profile,
        requirements=reqs,
        missing_decisions=missing,
        questions=questions,
        raw_text="Build a website. Need it ASAP.",
    )

    assert readiness.level == ReadinessLevel.NOT_READY
    assert readiness.score < 50
    by_cat = {f.category: f for f in readiness.factors}
    assert by_cat["deliverables"].earned_points == 25
    assert by_cat["timeline"].status == "unclear"
    assert by_cat["timeline"].earned_points == 0
    assert by_cat["acceptance_criteria"].status == "missing"
    assert by_cat["acceptance_criteria"].earned_points == 0
    assert "not AI model confidence" in readiness.confidence_disclaimer


def test_readiness_excludes_irrelevant_profile_categories() -> None:
    design_profile = PROFILES["ui_ux_design"]
    reqs = [
        Requirement(
            id="req_001",
            category=RequirementCategory.DELIVERABLE,
            statement="Design a minimalist logo.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("logo", 20)],
        )
    ]

    readiness = evaluate_project_readiness(
        profile=design_profile,
        requirements=reqs,
        missing_decisions=[],
        questions=[],
        raw_text="Design a minimalist logo.",
    )

    by_cat = {f.category: f for f in readiness.factors}
    assert by_cat["budget"].status == "excluded_irrelevant"
    assert "Budget & Commercial Constraints" in readiness.excluded_categories
    assert by_cat["budget"].weight == 0


def test_risk_detector_covers_all_eight_risk_categories() -> None:
    reqs = [
        Requirement(
            id="req_001",
            category=RequirementCategory.DELIVERABLE,
            statement="Build a modern website.",
            classification=Classification.UNCLEAR,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("modern website", 8)],
        ),
        Requirement(
            id="req_002",
            category=RequirementCategory.DEADLINE,
            statement="Need it ASAP.",
            classification=Classification.UNCLEAR,
            modality=Modality.UNSPECIFIED,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("ASAP", 30)],
        ),
        Requirement(
            id="req_003",
            category=RequirementCategory.FEATURE,
            statement="Add booking if budget allows.",
            classification=Classification.CONFIRMED,
            modality=Modality.CONDITIONAL,
            condition="if budget allows",
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("booking", 40)],
        ),
        Requirement(
            id="req_004",
            category=RequirementCategory.RESPONSIBILITY,
            statement="We will supply photos.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            owner=OwnerRole.UNSPECIFIED,
            evidence_spans=[_span("We will supply photos", 60)],
        ),
        Requirement(
            id="req_005",
            category=RequirementCategory.FEATURE,
            statement="Sync with third-party CRM.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            related_ids=["req_001"],
            evidence_spans=[_span("third-party CRM", 90)],
        ),
        Requirement(
            id="req_006",
            category=RequirementCategory.CONSTRAINT,
            statement="Budget is flexible.",
            classification=Classification.UNCLEAR,
            modality=Modality.UNSPECIFIED,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("Budget is flexible", 110)],
        ),
    ]
    conflicts = [
        Conflict(
            id="conf_001",
            summary="Conflicting payment gateway scope",
            explanation="Both included and excluded.",
            related_requirement_ids=["req_001", "req_002"],
            evidence_spans=[
                _span("payment gateway", 130),
                _span("no payment", 150),
            ],
        )
    ]
    missing = [
        MissingDecision(
            id="gap_001",
            profile_id="website",
            field_key="acceptance_criteria",
            label="Acceptance criteria",
            relevance="Required for sign-off.",
            priority=PriorityLevel.P2,
        )
    ]
    ambiguities = [
        AmbiguityIssue(
            id="amb_001",
            issue_type=IssueType.VAGUE_TERM,
            phrase="modern",
            summary="Subjective adjective 'modern' needs clarification.",
            explanation="Subjective adjective.",
            evidence_span=_span("modern", 8),
        )
    ]

    risks = detect_project_risks(
        requirements=reqs,
        ambiguities=ambiguities,
        conflicts=conflicts,
        missing_decisions=missing,
    )

    found_types = {r.risk_type for r in risks}
    assert found_types == {
        "scope_contradiction",
        "missing_deadline",
        "undefined_budget",
        "vague_requirements",
        "unassigned_responsibility",
        "missing_acceptance_criteria",
        "conditional_feature",
        "unresolved_dependency",
    }
    contradiction_risk = next(r for r in risks if r.risk_type == "scope_contradiction")
    assert contradiction_risk.priority == PriorityLevel.P1
    assert contradiction_risk.severity == "high"
    assert len(contradiction_risk.supporting_evidence) == 2
    assert EvidenceOrigin.ORIGINAL_REQUEST.value == "original_request"
