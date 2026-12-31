"""Typed data contracts for BriefReady."""

from app.schemas.analysis import (
    AnalysisRequest,
    AnalysisResult,
    ReadinessAssessment,
    ReviewState,
    ValidationAudit,
)
from app.schemas.brief import BriefSection, Deliverable, ProjectBrief
from app.schemas.clarification import ClarificationAnswer, ClarificationQuestion
from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    HumanReviewStatus,
    IssueType,
    Modality,
    OwnerRole,
    PriorityLevel,
    ReadinessLevel,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.error import APIErrorDetail, ErrorResponse
from app.schemas.evidence import (
    EvidenceSpan,
    SourceEvidence,
    codepoint_to_utf16_offsets,
    utf16_to_codepoint_offsets,
)
from app.schemas.project import (
    DecisionField,
    ProfilesResponse,
    ProjectContext,
    ProjectProfile,
)
from app.schemas.requirement import (
    AmbiguityIssue,
    CandidateRequirement,
    Conflict,
    MissingDecision,
    Requirement,
)
from app.schemas.source import PrivacyWarning, SourceDocument, SourceSegment

__all__ = [
    "APIErrorDetail",
    "AmbiguityIssue",
    "AnalysisRequest",
    "AnalysisResult",
    "BriefSection",
    "CandidateRequirement",
    "ClarificationAnswer",
    "ClarificationQuestion",
    "Classification",
    "Conflict",
    "DecisionField",
    "Deliverable",
    "ErrorResponse",
    "EvidenceOrigin",
    "EvidenceSpan",
    "HumanReviewStatus",
    "IssueType",
    "MissingDecision",
    "Modality",
    "OwnerRole",
    "PriorityLevel",
    "PrivacyWarning",
    "ProfilesResponse",
    "ProjectBrief",
    "ProjectContext",
    "ProjectProfile",
    "ReadinessAssessment",
    "ReadinessLevel",
    "Requirement",
    "RequirementCategory",
    "ReviewState",
    "ScopeDirection",
    "SourceDocument",
    "SourceEvidence",
    "SourceSegment",
    "ValidationAudit",
    "codepoint_to_utf16_offsets",
    "utf16_to_codepoint_offsets",
]
