"""Domain profile and project context contracts."""

from pydantic import BaseModel, Field

from app.schemas.common import PriorityLevel, RequirementCategory


class DecisionField(BaseModel):
    """Expected project decision criteria defined by a domain profile."""

    key: str = Field(..., min_length=1, max_length=64, pattern=r"^[a-z][a-z0-9_]*$")
    label: str = Field(..., min_length=1, max_length=120)
    description: str = Field(..., min_length=1, max_length=400)
    priority: PriorityLevel
    applicable_by_default: bool = True
    required_when: str | None = Field(default=None, max_length=200)


class ProjectProfile(BaseModel):
    """Configurable domain profile guiding gap detection and question prioritisation."""

    profile_id: str = Field(..., min_length=1, max_length=64, pattern=r"^[a-z][a-z0-9_]*$")
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(..., min_length=1, max_length=500)
    is_fallback: bool = False
    relevant_categories: list[RequirementCategory] = Field(..., min_length=1)
    decision_fields: list[DecisionField] = Field(..., min_length=1)
    default_question_priorities: dict[str, PriorityLevel] = Field(default_factory=dict)
    relevance_conditions: list[str] = Field(default_factory=list)
    contextual_rules: list[str] = Field(default_factory=list)


class ProfilesResponse(BaseModel):
    """Response payload for GET /api/v1/profiles."""

    profiles: list[ProjectProfile]


class ProjectContext(BaseModel):
    """Detected or user-selected project context for an analysis session."""

    profile_id: str = Field(..., min_length=1, max_length=64)
    profile_name: str = Field(..., min_length=1, max_length=120)
    selection_source: str = Field(..., pattern=r"^(auto_detected|user_selected|fallback)$")
    confidence_note: str | None = Field(default=None, max_length=300)
