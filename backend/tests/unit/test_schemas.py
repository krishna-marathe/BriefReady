"""Unit tests for Pydantic schemas, requirement invariants, and Unicode offsets."""

import pytest
from app.schemas.brief import Deliverable
from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    Modality,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.evidence import (
    EvidenceSpan,
    codepoint_to_utf16_offsets,
    utf16_to_codepoint_offsets,
)
from app.schemas.requirement import MissingDecision, Requirement
from pydantic import ValidationError


def test_valid_confirmed_requirement_accepted() -> None:
    req = Requirement(
        id="req_01",
        category=RequirementCategory.FEATURE,
        statement="Website must include booking functionality.",
        classification=Classification.CONFIRMED,
        modality=Modality.MANDATORY,
        scope_direction=ScopeDirection.INCLUSION,
        evidence_spans=[
            EvidenceSpan(
                source_document_id="doc_1",
                quote="booking functionality",
                start_offset=26,
                end_offset=47,
                verified=True,
            )
        ],
    )
    assert req.classification == Classification.CONFIRMED
    assert len(req.evidence_spans) == 1


def test_invalid_classification_and_modality_rejected() -> None:
    with pytest.raises(ValidationError):
        Requirement(
            id="req_bad",
            category=RequirementCategory.FEATURE,
            statement="Something",
            classification="assumed",  # type: ignore[arg-type]
        )

    with pytest.raises(ValidationError):
        Requirement(
            id="req_bad2",
            category=RequirementCategory.FEATURE,
            statement="Something",
            classification=Classification.UNCLEAR,
            modality="maybe",  # type: ignore[arg-type]
        )


def test_unsupported_evidence_structure_rejected() -> None:
    with pytest.raises(ValidationError):
        EvidenceSpan(
            source_document_id="doc_1",
            quote="abc",
            start_offset=5,
            end_offset=5,
        )

    span = EvidenceSpan(
        source_document_id="doc_1",
        quote="booking",
        start_offset=0,
        end_offset=7,
    )
    assert span.verify_against_text("website only") is False


def test_missing_requirement_cannot_contain_fabricated_evidence() -> None:
    with pytest.raises(ValidationError, match="missing"):
        Requirement(
            id="req_missing",
            category=RequirementCategory.DEADLINE,
            statement="Target launch date",
            classification=Classification.MISSING,
            evidence_spans=[
                EvidenceSpan(
                    source_document_id="doc_1",
                    quote="ASAP",
                    start_offset=0,
                    end_offset=4,
                )
            ],
        )

    gap = MissingDecision(
        id="gap_01",
        field_key="timeline",
        label="Timeline",
        priority="P1",  # type: ignore[arg-type]
        relevance="Needed for scheduling.",
        profile_id="website",
    )
    assert gap.classification == Classification.MISSING


def test_confirmed_client_requirement_requires_evidence() -> None:
    with pytest.raises(ValidationError, match="EvidenceSpan"):
        Requirement(
            id="req_no_ev",
            category=RequirementCategory.DELIVERABLE,
            statement="5-page website",
            classification=Classification.CONFIRMED,
            evidence_origin=EvidenceOrigin.ORIGINAL_REQUEST,
            evidence_spans=[],
        )


def test_conditional_requirement_preserves_condition() -> None:
    with pytest.raises(ValidationError, match="condition"):
        Requirement(
            id="req_cond_bad",
            category=RequirementCategory.FEATURE,
            statement="Add blog",
            classification=Classification.UNCLEAR,
            modality=Modality.CONDITIONAL,
            condition="   ",
        )

    req = Requirement(
        id="req_cond_ok",
        category=RequirementCategory.FEATURE,
        statement="Add blog if budget allows",
        classification=Classification.CONFIRMED,
        modality=Modality.CONDITIONAL,
        condition="if budget allows",
        evidence_spans=[
            EvidenceSpan(
                source_document_id="doc_1",
                quote="Add blog if budget allows",
                start_offset=0,
                end_offset=25,
                verified=True,
            )
        ],
    )
    assert req.condition == "if budget allows"


def test_exclusion_cannot_become_deliverable() -> None:
    with pytest.raises(ValidationError, match="exclusion"):
        Deliverable(
            id="del_bad",
            label="E-commerce checkout",
            scope_direction=ScopeDirection.EXCLUSION,
            source_requirement_id="req_excl",
        )


@pytest.mark.parametrize(
    ("raw_text", "target_quote"),
    [
        ("Build a modern website with booking.", "booking"),
        ("Line 1: Website\nLine 2: Booking flow\nLine 3: ASAP", "Booking flow"),
        ("Need booking now. Also booking must sync.", "booking must sync"),
        ("Café menu & naïve résumé page", "résumé"),
        ("Launch 🚀 website with 📅 booking!", "📅 booking"),
    ],
)
def test_source_offset_contract_handles_unicode_and_multiline(
    raw_text: str, target_quote: str
) -> None:
    start_cp = raw_text.index(target_quote)
    end_cp = start_cp + len(target_quote)
    span = EvidenceSpan(
        source_document_id="doc_unicode",
        quote=target_quote,
        start_offset=start_cp,
        end_offset=end_cp,
        verified=True,
    )
    assert span.verify_against_text(raw_text) is True

    start_u16, end_u16 = span.to_utf16_offsets(raw_text)
    roundtrip_cp = utf16_to_codepoint_offsets(raw_text, start_u16, end_u16)
    assert roundtrip_cp == (start_cp, end_cp)

    # Verify emoji surrogate pair expands UTF-16 length by 1 compared to code points
    if "🚀" in raw_text:
        assert codepoint_to_utf16_offsets(raw_text, start_cp, end_cp)[0] == start_cp + 1
