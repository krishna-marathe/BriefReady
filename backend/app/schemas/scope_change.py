"""Typed contracts for Phase 5C Semantic Scope Change Intelligence & Baselines."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.analysis import AnalysisResult
from app.schemas.brief import Deliverable
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import Requirement
from app.schemas.source import PrivacyWarning, SourceDocument

ApprovalStatus = Literal[
    "proposed",
    "reviewed",
    "client_approval_recorded",
    "rejected",
    "needs_clarification",
]

ScopeChangeType = Literal[
    "added",
    "modified",
    "explicit_removal_requested",
    "unchanged",
    "duplicate",
    "conflicting",
    "unclear",
]

ImpactCategory = Literal[
    "development_effort",
    "deliverables",
    "project_timeline",
    "budget",
    "technical_complexity",
    "client_responsibilities",
    "acceptance_criteria",
    "dependencies",
]


class ImpactAssessmentItem(BaseModel):
    """Qualitative scope impact assessment (never invents prices, hours, or dates)."""

    category: ImpactCategory
    assessment: str = Field(..., min_length=1, max_length=120)
    reason: str = Field(..., min_length=1, max_length=300)


class ProjectBaseline(BaseModel):
    """User-reviewed project scope baseline (distinct from client approval)."""

    baseline_id: str = Field(..., min_length=1, max_length=64)
    project_id: str = Field(..., min_length=1, max_length=64)
    version_number: int = Field(..., ge=1)
    version_label: str = Field(..., min_length=1, max_length=120)
    created_at_iso: str = Field(..., min_length=1, max_length=64)
    is_user_reviewed: bool = True
    is_client_approved: bool = False
    source_document: SourceDocument
    requirements: list[Requirement] = Field(default_factory=list)
    deliverables: list[Deliverable] = Field(default_factory=list)
    constraints: list[Requirement] = Field(default_factory=list)
    exclusions: list[Requirement] = Field(default_factory=list)
    responsibilities: list[Requirement] = Field(default_factory=list)
    deadlines: list[Requirement] = Field(default_factory=list)
    unresolved_requirements: list[Requirement] = Field(default_factory=list)


class FollowUpMessage(BaseModel):
    """Immutable follow-up client message or change request."""

    id: str = Field(..., min_length=1, max_length=64)
    message_text: str = Field(..., min_length=1, max_length=20000)
    source_type: Literal["email", "chat", "meeting_notes", "other"] = "email"
    message_date: str = Field(..., min_length=1, max_length=64)
    related_version: int = Field(default=1, ge=1)
    source_document_id: str | None = Field(default=None, max_length=128)


class ScopeComparisonRequest(BaseModel):
    """Request payload for POST /api/v1/compare-scope."""

    baseline: ProjectBaseline
    follow_up: FollowUpMessage
    previous_analysis: AnalysisResult
    acknowledge_hosted_processing: bool = False


class ScopeChangeItem(BaseModel):
    """Single semantic change item comparing follow-up against baseline."""

    id: str = Field(..., min_length=1, max_length=64)
    requirement_id: str = Field(..., min_length=1, max_length=64)
    previous_statement: str | None = None
    proposed_statement: str = Field(..., min_length=1, max_length=600)
    change_type: ScopeChangeType
    baseline_evidence: list[EvidenceSpan] = Field(default_factory=list)
    follow_up_evidence: list[EvidenceSpan] = Field(default_factory=list)
    explanation: str = Field(..., min_length=1, max_length=500)
    impact_assessments: list[ImpactAssessmentItem] = Field(default_factory=list)
    approval_status: ApprovalStatus = "proposed"
    proposed_requirement: Requirement | None = None


class ScopeComparisonResponse(BaseModel):
    """Stateless semantic comparison response with regenerated analysis preview."""

    request_id: str = Field(..., min_length=1, max_length=128)
    comparison_token: str = Field(..., min_length=1, max_length=128)
    baseline_id: str = Field(..., min_length=1, max_length=64)
    follow_up_document: SourceDocument
    changes: list[ScopeChangeItem] = Field(default_factory=list)
    impact_summary: list[ImpactAssessmentItem] = Field(default_factory=list)
    proposed_analysis: AnalysisResult
    privacy_warnings: list[PrivacyWarning] = Field(default_factory=list)
    processing_notice: str = Field(
        default="Compared against baseline using deterministic evidence validation and hosted AI."
    )
