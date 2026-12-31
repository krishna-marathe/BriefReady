"""Project brief, deliverables checklist, and section contracts."""

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    HumanReviewStatus,
    ScopeDirection,
)


class Deliverable(BaseModel):
    """Confirmed deliverable item for the project checklist."""

    id: str = Field(..., min_length=1, max_length=64)
    label: str = Field(..., min_length=1, max_length=300)
    classification: Classification = Classification.CONFIRMED
    scope_direction: ScopeDirection = ScopeDirection.INCLUSION
    source_requirement_id: str = Field(..., min_length=1, max_length=64)
    origin: EvidenceOrigin = EvidenceOrigin.ORIGINAL_REQUEST
    human_review_status: HumanReviewStatus = HumanReviewStatus.PENDING_REVIEW
    checked: bool = False

    @model_validator(mode="after")
    def _enforce_deliverable_invariants(self) -> "Deliverable":
        if self.scope_direction == ScopeDirection.EXCLUSION:
            raise ValueError("A stated exclusion cannot become an included deliverable.")
        if self.classification != Classification.CONFIRMED:
            raise ValueError("Deliverables checklist items must be 'confirmed'.")
        return self


class BriefSection(BaseModel):
    """Single editable section of the generated ProjectBrief."""

    key: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=120)
    content: str = Field(..., min_length=1, max_length=10000)
    is_to_be_confirmed: bool = True
    source_requirement_ids: list[str] = Field(default_factory=list)
    origin: EvidenceOrigin = EvidenceOrigin.ORIGINAL_REQUEST


class ProjectBrief(BaseModel):
    """Editable project brief assembled strictly from confirmed facts."""

    overview: str = Field(..., min_length=1, max_length=2000)
    sections: list[BriefSection] = Field(default_factory=list)
