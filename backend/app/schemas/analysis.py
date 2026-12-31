"""Top-level analysis request, result, readiness, and human review state contracts."""

from pydantic import BaseModel, Field

from app.schemas.brief import Deliverable, ProjectBrief
from app.schemas.clarification import ClarificationAnswer, ClarificationQuestion
from app.schemas.common import ReadinessLevel
from app.schemas.project import ProjectContext
from app.schemas.requirement import (
    AmbiguityIssue,
    Conflict,
    MissingDecision,
    Requirement,
)
from app.schemas.source import SourceDocument


class AnalysisRequest(BaseModel):
    """Request payload for POST /api/v1/analyze."""

    raw_text: str = Field(..., min_length=1, max_length=20000)
    profile_id: str | None = Field(default=None, min_length=1, max_length=64)
    acknowledge_hosted_processing: bool = False
    confirm_relevance: bool = False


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
