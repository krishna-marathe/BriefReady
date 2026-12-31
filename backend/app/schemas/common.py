"""Shared domain enums and bounded scalar types."""

from enum import StrEnum


class Classification(StrEnum):
    """Evidence-backed classification of a requirement or decision."""

    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class RequirementCategory(StrEnum):
    """Domain category of an extracted or evaluated item."""

    DELIVERABLE = "deliverable"
    FEATURE = "feature"
    CONSTRAINT = "constraint"
    DEADLINE = "deadline"
    RESPONSIBILITY = "responsibility"
    EXCLUSION = "exclusion"


class Modality(StrEnum):
    """Strength or conditionality of a requirement."""

    MANDATORY = "mandatory"
    OPTIONAL = "optional"
    CONDITIONAL = "conditional"
    UNSPECIFIED = "unspecified"


class ScopeDirection(StrEnum):
    """Whether the statement includes or explicitly excludes a capability."""

    INCLUSION = "inclusion"
    EXCLUSION = "exclusion"
    UNSPECIFIED = "unspecified"


class PriorityLevel(StrEnum):
    """Impact priority for missing decisions and clarification questions."""

    P1 = "P1"
    P2 = "P2"
    P3 = "P3"


class EvidenceOrigin(StrEnum):
    """Attribution source for a requirement or edit."""

    ORIGINAL_REQUEST = "original_request"
    CLIENT_CLARIFICATION = "client_clarification"
    USER_EDIT = "user_edit"


class HumanReviewStatus(StrEnum):
    """Human reviewer disposition, kept strictly separate from evidence classification."""

    PENDING_REVIEW = "pending_review"
    ACCEPTED = "accepted"
    EDITED = "edited"
    REJECTED = "rejected"
    NOT_APPLICABLE = "not_applicable"


class OwnerRole(StrEnum):
    """Responsibility attribution."""

    CLIENT = "client"
    BUILDER = "builder"
    SHARED = "shared"
    UNSPECIFIED = "unspecified"


class IssueType(StrEnum):
    """Type of ambiguity or scope defect."""

    VAGUE_TERM = "vague_term"
    UNDERSPECIFIED_WORKFLOW = "underspecified_workflow"
    CONFLICT = "conflict"
    MISSING_DECISION = "missing_decision"
    UNVERIFIED_CLAIM = "unverified_claim"


class ReadinessLevel(StrEnum):
    """Explainable readiness assessment for estimation and kickoff."""

    NOT_READY = "Not Ready"
    NEEDS_CLARIFICATION = "Needs Clarification"
    READY_FOR_ESTIMATE = "Ready for Estimate"
