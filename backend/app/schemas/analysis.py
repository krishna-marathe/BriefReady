"""Top-level analysis request, result, readiness, and human review state contracts."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.brief import Deliverable, ProjectBrief
from app.schemas.clarification import (
    ClarificationAnswer,
    ClarificationQuestion,
    ClientReplyRecord,
)
from app.schemas.common import Classification, PriorityLevel, ReadinessLevel
from app.schemas.evidence import EvidenceSpan
from app.schemas.project import ProjectContext
from app.schemas.requirement import (
    AmbiguityIssue,
    Conflict,
    MissingDecision,
    Requirement,
)
from app.schemas.source import PrivacyWarning, SourceDocument


class ReadinessFactor(BaseModel):
    """Single weighted decision category contributing to explainable project readiness."""

    category: str = Field(..., min_length=1, max_length=64)
    label: str = Field(..., min_length=1, max_length=120)
    weight: int = Field(..., ge=0, le=100)
    earned_points: int = Field(..., ge=0, le=100)
    status: Literal["confirmed", "unclear", "missing", "excluded_irrelevant"]
    reason: str = Field(..., min_length=1, max_length=300)


class ProjectRisk(BaseModel):
    """Rule-derived project risk with explainable priority, severity, and evidence."""

    id: str = Field(..., min_length=1, max_length=64)
    risk_type: Literal[
        "missing_deadline",
        "undefined_budget",
        "vague_requirements",
        "scope_contradiction",
        "unassigned_responsibility",
        "missing_acceptance_criteria",
        "conditional_feature",
        "unresolved_dependency",
    ]
    title: str = Field(..., min_length=1, max_length=160)
    reason: str = Field(..., min_length=1, max_length=500)
    severity: Literal["high", "medium", "low"]
    priority: PriorityLevel
    supporting_evidence: list[EvidenceSpan] = Field(default_factory=list)
    related_requirement_ids: list[str] = Field(default_factory=list)
    recommended_action: str = Field(..., min_length=1, max_length=300)


class CustomCheckInput(BaseModel):
    """Project-specific custom decision check defined by the user (Phase 6A)."""

    key: str = Field(..., min_length=1, max_length=64, pattern=r"^[a-z][a-z0-9_]*$")
    label: str = Field(..., min_length=1, max_length=120)
    description: str = Field(..., min_length=1, max_length=400)
    priority: PriorityLevel = PriorityLevel.P2


class ProjectCheckConfig(BaseModel):
    """Customizable project check configuration for gap detection and readiness (Phase 6A)."""

    enabled_checks: list[str] = Field(default_factory=list, max_length=32)
    disabled_checks: list[str] = Field(default_factory=list, max_length=32)
    custom_checks: list[CustomCheckInput] = Field(default_factory=list, max_length=20)


class AnalysisRequest(BaseModel):
    """Request payload for POST /api/v1/analyze."""

    raw_text: str = Field(..., min_length=1, max_length=20000)
    profile_id: str | None = Field(default=None, min_length=1, max_length=64)
    acknowledge_hosted_processing: bool = False
    confirm_relevance: bool = False
    check_config: ProjectCheckConfig | None = None


class ValidationAudit(BaseModel):
    """Transparency metrics from the deterministic + semantic evidence validation gate."""

    candidates_extracted: int = Field(default=0, ge=0)
    candidates_rejected: int = Field(default=0, ge=0)
    candidates_downgraded: int = Field(default=0, ge=0)
    duplicates_reconciled: int = Field(default=0, ge=0)
    provider_calls: int = Field(default=0, ge=0)
    warnings: list[str] = Field(default_factory=list)


class ReadinessAssessment(BaseModel):
    """Explainable readiness summary derived from confirmed vs. open items."""

    level: ReadinessLevel
    confirmed_count: int = Field(..., ge=0)
    unclear_count: int = Field(..., ge=0)
    missing_count: int = Field(..., ge=0)
    p1_blocker_count: int = Field(..., ge=0)
    summary: str = Field(..., min_length=1, max_length=500)
    score: int = Field(default=0, ge=0, le=100)
    max_score: int = Field(default=100, ge=1, le=100)
    factors: list[ReadinessFactor] = Field(default_factory=list)
    excluded_categories: list[str] = Field(default_factory=list)
    blocking_decisions: list[str] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    confidence_disclaimer: str = Field(
        default=(
            "Readiness measures deterministic specification completeness, "
            "not AI model confidence."
        ),
        min_length=1,
        max_length=300,
    )


class AnalysisResult(BaseModel):
    """Complete evidence-grounded review response."""

    request_id: str = Field(..., min_length=1, max_length=128)
    source_document: SourceDocument
    project_context: ProjectContext
    requirements: list[Requirement] = Field(default_factory=list)
    ambiguities: list[AmbiguityIssue] = Field(default_factory=list)
    conflicts: list[Conflict] = Field(default_factory=list)
    missing_decisions: list[MissingDecision] = Field(default_factory=list)
    questions: list[ClarificationQuestion] = Field(default_factory=list)
    secondary_questions: list[ClarificationQuestion] = Field(default_factory=list)
    deliverables_checklist: list[Deliverable] = Field(default_factory=list)
    brief: ProjectBrief
    readiness: ReadinessAssessment
    risks: list[ProjectRisk] = Field(default_factory=list)
    validation_audit: ValidationAudit = Field(default_factory=ValidationAudit)
    processing_notice: str = Field(
        default="Processed using deterministic validation and configured hosted AI."
    )


class ReviewState(BaseModel):
    """Client-side editable review state (persisted optionally in browser storage)."""

    analysis: AnalysisResult
    clarification_answers: list[ClarificationAnswer] = Field(default_factory=list)
    has_unsaved_edits: bool = False
    last_updated_iso: str | None = None


class RevalidationRequest(BaseModel):
    """Request payload for POST /api/v1/revalidate (Phase 5B)."""

    previous_analysis: AnalysisResult
    client_replies: list[ClientReplyRecord] = Field(..., min_length=1, max_length=20)
    acknowledge_hosted_processing: bool = False
    check_config: ProjectCheckConfig | None = None


class RequirementTransition(BaseModel):
    """Preview of a proposed requirement or gap change before user applies it."""

    id: str = Field(..., min_length=1, max_length=64)
    change_type: Literal[
        "resolved", "new_requirement", "contradiction", "downgraded", "unchanged"
    ]
    requirement_id: str = Field(..., min_length=1, max_length=64)
    previous_statement: str | None = None
    proposed_statement: str = Field(..., min_length=1, max_length=600)
    previous_classification: Classification | None = None
    proposed_classification: Classification
    supporting_evidence: list[EvidenceSpan] = Field(default_factory=list)
    reply_id: str | None = None
    explanation: str = Field(..., min_length=1, max_length=500)


class RevalidationPreviewResponse(BaseModel):
    """Stateless preview of proposed changes from client replies before applying."""

    request_id: str = Field(..., min_length=1, max_length=128)
    revalidation_token: str = Field(..., min_length=1, max_length=128)
    transitions: list[RequirementTransition] = Field(default_factory=list)
    proposed_analysis: AnalysisResult
    privacy_warnings: list[PrivacyWarning] = Field(default_factory=list)
    processing_notice: str = Field(
        default="Revalidated using deterministic evidence checks and configured hosted AI."
    )


class ProfileSwitchPreviewRequest(BaseModel):
    """Request payload for deterministic post-analysis profile/check preview (Phase 6A)."""

    previous_analysis: AnalysisResult
    target_profile_id: str = Field(..., min_length=1, max_length=64)
    check_config: ProjectCheckConfig | None = None


class ProfileSwitchPreviewResponse(BaseModel):
    """Deterministic preview of profile/check impact on gaps, risks, and readiness."""

    request_id: str = Field(..., min_length=1, max_length=128)
    previous_profile_id: str
    target_profile_id: str
    target_profile_name: str
    added_missing_decisions: list[MissingDecision] = Field(default_factory=list)
    removed_missing_decisions: list[MissingDecision] = Field(default_factory=list)
    added_questions: list[ClarificationQuestion] = Field(default_factory=list)
    removed_questions: list[ClarificationQuestion] = Field(default_factory=list)
    previous_readiness_score: int = Field(..., ge=0, le=100)
    proposed_readiness_score: int = Field(..., ge=0, le=100)
    previous_risk_count: int = Field(..., ge=0)
    proposed_risk_count: int = Field(..., ge=0)
    confirmed_requirements_preserved: int = Field(..., ge=0)
    proposed_analysis: AnalysisResult
