"""Structural evidence validation for requirements and spans."""

from pydantic import BaseModel, Field

from app.schemas.common import Classification, EvidenceOrigin
from app.schemas.evidence import EvidenceSpan
from app.schemas.source import SourceDocument


class StructuralValidationResult(BaseModel):
    """Result of structural evidence checks."""

    is_valid: bool
    reason_codes: list[str] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)


def validate_structural_evidence(
    *,
    source_doc: SourceDocument,
    classification: Classification,
    evidence_origin: EvidenceOrigin,
    evidence_spans: list[EvidenceSpan],
) -> StructuralValidationResult:
    """Enforce structural evidence rules for Confirmed, Unclear, and Missing classifications."""
    codes: list[str] = []
    reasons: list[str] = []

    if classification == Classification.MISSING:
        if evidence_spans:
            codes.append("MISSING_WITH_FABRICATED_EVIDENCE")
            reasons.append("A 'missing' record must not contain source evidence spans.")
        return StructuralValidationResult(
            is_valid=len(codes) == 0,
            reason_codes=codes,
            reasons=reasons,
        )

    # Confirmed & Unclear from client input require at least one verified span
    if evidence_origin != EvidenceOrigin.USER_EDIT and not evidence_spans:
        codes.append("MISSING_REQUIRED_EVIDENCE")
        reasons.append(
            f"A '{classification.value}' record from client input requires verified evidence."
        )
        return StructuralValidationResult(is_valid=False, reason_codes=codes, reasons=reasons)

    for idx, span in enumerate(evidence_spans):
        if span.source_document_id != source_doc.id:
            codes.append("SOURCE_DOCUMENT_MISMATCH")
            reasons.append(
                f"Evidence span {idx} references unknown document '{span.source_document_id}'."
            )
        elif not span.verify_against_text(source_doc.raw_text):
            codes.append("QUOTE_SUBSTRING_MISMATCH")
            reasons.append(
                f"Evidence span {idx} does not match source text "
                f"at [{span.start_offset}, {span.end_offset})."
            )

    return StructuralValidationResult(
        is_valid=len(codes) == 0,
        reason_codes=codes,
        reasons=reasons,
    )
