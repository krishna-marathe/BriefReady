"""Unit tests for context-aware gap detection, questions, brief builder, and checklist."""

from app.core.config import get_settings
from app.engines.brief_builder import (
    build_deliverables_checklist,
    build_project_brief,
    build_readiness_assessment,
)
from app.engines.gap_detection import detect_missing_decisions
from app.engines.questions import generate_questions
from app.profiles.loader import load_profiles_from_dir
from app.schemas.common import (
    Classification,
    Modality,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import Requirement


def _get_profile(pid: str):
    profiles = load_profiles_from_dir(get_settings().resolved_profiles_dir)
    return next(p for p in profiles if p.profile_id == pid)


def test_gap_detection_suppresses_irrelevant_and_excluded_fields() -> None:
    website_profile = _get_profile("website")
    reqs = [
        Requirement(
            id="req_001",
            category=RequirementCategory.DELIVERABLE,
            statement="Informational portfolio website with 4 pages.",
            classification=Classification.CONFIRMED,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="d1",
                    quote="portfolio website with 4 pages",
                    start_offset=0,
                    end_offset=30,
                    verified=True,
                )
            ],
        ),
        Requirement(
            id="req_002",
            category=RequirementCategory.EXCLUSION,
            statement="No payment gateway.",
            classification=Classification.CONFIRMED,
            scope_direction=ScopeDirection.EXCLUSION,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="d1",
                    quote="No payment gateway",
                    start_offset=32,
                    end_offset=50,
                    verified=True,
                )
            ],
        ),
    ]

    gaps = detect_missing_decisions(
        profile=website_profile,
        requirements=reqs,
        raw_text="portfolio website with 4 pages. No payment gateway.",
    )
    gap_keys = {g.field_key for g in gaps}
    assert "required_pages" not in gap_keys  # already covered by "4 pages"
    assert "payment_requirements" not in gap_keys
    assert "checkout_workflow" not in gap_keys
    assert "timeline" in gap_keys


def test_questions_prioritised_and_deduplicated() -> None:
    website_profile = _get_profile("website")
    reqs = [
        Requirement(
            id="req_u1",
            category=RequirementCategory.DEADLINE,
            statement="Timeline reference: ASAP.",
            classification=Classification.UNCLEAR,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="d1",
                    quote="ASAP",
                    start_offset=0,
                    end_offset=4,
                    verified=True,
                )
            ],
        )
    ]
    gaps = detect_missing_decisions(
        profile=website_profile,
        requirements=reqs,
        raw_text="Build a website ASAP.",
    )
    q_res = generate_questions(
        requirements=reqs,
        missing_decisions=gaps,
        profile_id="website",
    )
    assert len(q_res.primary_questions) <= 7
    assert q_res.primary_questions[0].priority.value == "P1"
    # No duplicate questions
    texts = [q.question.lower() for q in q_res.primary_questions + q_res.secondary_questions]
    assert len(texts) == len(set(texts))


def test_brief_and_checklist_use_confirmed_only_and_exclude_exclusions() -> None:
    reqs = [
        Requirement(
            id="r1",
            category=RequirementCategory.DELIVERABLE,
            statement="Three-page website.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="d1",
                    quote="Three-page website",
                    start_offset=0,
                    end_offset=18,
                    verified=True,
                )
            ],
        ),
        Requirement(
            id="r2",
            category=RequirementCategory.FEATURE,
            statement="Online booking.",
            classification=Classification.CONFIRMED,
            modality=Modality.CONDITIONAL,
            condition="if the budget allows",
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="d1",
                    quote="booking",
                    start_offset=20,
                    end_offset=27,
                    verified=True,
                )
            ],
        ),
        Requirement(
            id="r3",
            category=RequirementCategory.EXCLUSION,
            statement="No payment gateway.",
            classification=Classification.CONFIRMED,
            scope_direction=ScopeDirection.EXCLUSION,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="d1",
                    quote="No payment gateway",
                    start_offset=29,
                    end_offset=47,
                    verified=True,
                )
            ],
        ),
    ]

    brief = build_project_brief(requirements=reqs, missing_decisions=[], profile_name="Website")
    timeline_sec = next(s for s in brief.sections if s.key == "timeline")
    assert timeline_sec.content == "To be confirmed"
    assert timeline_sec.is_to_be_confirmed is True

    excl_sec = next(s for s in brief.sections if s.key == "explicit_exclusions")
    assert "No payment gateway." in excl_sec.content

    checklist = build_deliverables_checklist(reqs)
    labels = [c.label for c in checklist]
    assert len(checklist) == 2
    assert any("Three-page website." in lbl for lbl in labels)
    assert any("Conditional: if the budget allows" in lbl for lbl in labels)
    assert not any("payment gateway" in lbl.lower() for lbl in labels)

    readiness = build_readiness_assessment(requirements=reqs, missing_decisions=[], questions=[])
    assert readiness.confirmed_count == 3
