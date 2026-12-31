"""Requirement, ambiguity, conflict, and missing decision contracts."""

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    HumanReviewStatus,
    IssueType,
    Modality,
    OwnerRole,
    PriorityLevel,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.evidence import EvidenceSpan


class CandidateRequirement(BaseModel):
    """Untrusted AI-extracted candidate before deterministic evidence validation."""

    temp_id: str = Field(..., min_length=1, max_length=64)
    category: RequirementCategory
    statement: str = Field(..., min_length=1, max_length=1000)
    proposed_classification: Classification
    modality: Modality = Modality.UNSPECIFIED
    scope_direction: ScopeDirection = ScopeDirection.UNSPECIFIED
    condition: str | None = Field(default=None, max_length=500)
    owner: OwnerRole = OwnerRole.UNSPECIFIED
    proposed_quote: str | None = Field(default=None, max_length=2000)
    ambiguity_note: str | None = Field(default=None, max_length=500)


class Requirement(BaseModel):
    """Validated requirement record with strict evidence & nuance invariants."""

    id: str = Field(..., min_length=1, max_length=64)
    category: RequirementCategory
    statement: str = Field(..., min_length=1, max_length=1000)
    classification: Classification
    modality: Modality = Modality.UNSPECIFIED
    scope_direction: ScopeDirection = ScopeDirection.UNSPECIFIED
    condition: str | None = Field(default=None, max_length=500)
    owner: OwnerRole = OwnerRole.UNSPECIFIED
    evidence_spans: list[EvidenceSpan] = Field(default_factory=list)
    evidence_origin: EvidenceOrigin = EvidenceOrigin.ORIGINAL_REQUEST
    issue_type: IssueType | None = None
    priority: PriorityLevel = PriorityLevel.P2
    human_review_status: HumanReviewStatus = HumanReviewStatus.PENDING_REVIEW
    related_ids: list[str] = Field(default_factory=list)
    ambiguity_reason: str | None = Field(default=None, max_length=500)
    vague_terms: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _enforce_requirement_invariants(self) -> "Requirement":
        if self.classification == Classification.MISSING and self.evidence_spans:
            raise ValueError(
                "A requirement classified as 'missing' cannot contain fabricated source evidence."
            )

        if (
            self.classification in {Classification.CONFIRMED, Classification.UNCLEAR}
            and self.evidence_origin != EvidenceOrigin.USER_EDIT
            and not self.evidence_spans
        ):
            raise ValueError(
                f"A '{self.classification.value}' requirement from client input must include "
                "at least one EvidenceSpan."
            )

        if self.modality == Modality.CONDITIONAL and (
            not self.condition or not self.condition.strip()
        ):
            raise ValueError("A 'conditional' requirement must preserve a non-empty condition.")

        return self

    @property
    def is_client_fact(self) -> bool:
        """True only when backed by verified client evidence (never user edits alone)."""
        return (
            self.classification == Classification.CONFIRMED
            and self.evidence_origin
            in {EvidenceOrigin.ORIGINAL_REQUEST, EvidenceOrigin.CLIENT_CLARIFICATION}
            and bool(self.evidence_spans)
            and all(span.verified for span in self.evidence_spans)
        )


class AmbiguityIssue(BaseModel):
    """Detailed ambiguity or vagueness finding linked to a requirement or span."""

    id: str = Field(..., min_length=1, max_length=64)
    issue_type: IssueType
    summary: str = Field(..., min_length=1, max_length=300)
    explanation: str = Field(..., min_length=1, max_length=800)
    flagged_terms: list[str] = Field(default_factory=list)
    evidence_spans: list[EvidenceSpan] = Field(default_factory=list)
    related_requirement_ids: list[str] = Field(default_factory=list)


class Conflict(BaseModel):
    """Contradictory statements detected within the same request (Tier C)."""

    id: str = Field(..., min_length=1, max_length=64)
    summary: str = Field(..., min_length=1, max_length=300)
    explanation: str = Field(..., min_length=1, max_length=800)
    related_requirement_ids: list[str] = Field(..., min_length=2)
    evidence_spans: list[EvidenceSpan] = Field(..., min_length=2)


class MissingDecision(BaseModel):
    """Unaddressed decision field surfaced by the active ProjectProfile."""

    id: str = Field(..., min_length=1, max_length=64)
    field_key: str = Field(..., min_length=1, max_length=64)
    label: str = Field(..., min_length=1, max_length=120)
    classification: Classification = Classification.MISSING
    priority: PriorityLevel
    relevance: str = Field(..., min_length=1, max_length=400)
    profile_id: str = Field(..., min_length=1, max_length=64)
    human_review_status: HumanReviewStatus = HumanReviewStatus.PENDING_REVIEW

    @model_validator(mode="after")
    def _must_stay_missing(self) -> "MissingDecision":
        if self.classification != Classification.MISSING:
            raise ValueError("MissingDecision must have classification='missing'.")
        return self
