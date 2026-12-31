"""Deterministic controlled ProjectBrief, Deliverables checklist, and Readiness builder.

Strictly uses validated Confirmed requirements for client facts.
Never invents technologies, budgets, dates, or page counts.
Marks unresolved fields as 'To be confirmed'.
"""

from app.schemas.analysis import ReadinessAssessment
from app.schemas.brief import BriefSection, Deliverable, ProjectBrief
from app.schemas.clarification import ClarificationQuestion
from app.schemas.common import (
    Classification,
    EvidenceOrigin,
    Modality,
    ReadinessLevel,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.requirement import MissingDecision, Requirement

_TBC = "To be confirmed"


def _format_bullets(items: list[Requirement]) -> str:
    lines: list[str] = []
    for req in items:
        suffix = ""
        if req.modality == Modality.CONDITIONAL and req.condition:
            suffix = f" [Conditional: {req.condition}]"
        elif req.modality == Modality.OPTIONAL:
            suffix = " [Optional]"
        lines.append(f"- {req.statement}{suffix}")
    return "\n".join(lines)


def _section_from_reqs(
    key: str,
    title: str,
    reqs: list[Requirement],
    *,
    fallback_text: str = _TBC,
) -> BriefSection:
    if not reqs:
        return BriefSection(
            key=key,
            title=title,
            content=fallback_text,
            is_to_be_confirmed=True,
            source_requirement_ids=[],
            origin=EvidenceOrigin.ORIGINAL_REQUEST,
        )
    return BriefSection(
        key=key,
        title=title,
        content=_format_bullets(reqs),
        is_to_be_confirmed=False,
        source_requirement_ids=[r.id for r in reqs],
        origin=EvidenceOrigin.ORIGINAL_REQUEST,
    )


def build_project_brief(
    *,
    requirements: list[Requirement],
    missing_decisions: list[MissingDecision],
    profile_name: str,
) -> ProjectBrief:
    """Assemble an editable ProjectBrief exclusively from validated records."""
    confirmed = [
        r
        for r in requirements
        if r.classification == Classification.CONFIRMED
        and r.scope_direction != ScopeDirection.EXCLUSION
    ]
    mandatory_confirmed = [
        r for r in confirmed if r.modality not in {Modality.OPTIONAL, Modality.CONDITIONAL}
    ]
    conditional_or_optional = [
        r for r in confirmed if r.modality in {Modality.OPTIONAL, Modality.CONDITIONAL}
    ]
    exclusions = [
        r
        for r in requirements
        if r.scope_direction == ScopeDirection.EXCLUSION
        or r.category == RequirementCategory.EXCLUSION
    ]
    unclear = [r for r in requirements if r.classification == Classification.UNCLEAR]

    deliverables = [r for r in mandatory_confirmed if r.category == RequirementCategory.DELIVERABLE]
    functional = [r for r in mandatory_confirmed if r.category == RequirementCategory.FEATURE]
    constraints = [r for r in mandatory_confirmed if r.category == RequirementCategory.CONSTRAINT]
    timeline = [r for r in mandatory_confirmed if r.category == RequirementCategory.DEADLINE]
    responsibilities = [
        r for r in mandatory_confirmed if r.category == RequirementCategory.RESPONSIBILITY
    ]

    if deliverables or functional:
        overview_parts = [r.statement for r in (deliverables + functional)[:3]]
        overview = f"[{profile_name}] Confirmed scope: " + " ".join(overview_parts)
    else:
        overview = f"[{profile_name}] Project scope: {_TBC}"

    unresolved_lines = [f"- [Unclear] {r.statement}" for r in unclear] + [
        f"- [Missing - {g.priority.value}] {g.label}: {g.relevance}" for g in missing_decisions
    ]
    unresolved_section = BriefSection(
        key="unresolved_decisions",
        title="Unresolved Decisions",
        content="\n".join(unresolved_lines) if unresolved_lines else "None",
        is_to_be_confirmed=bool(unresolved_lines),
        source_requirement_ids=[r.id for r in unclear],
        origin=EvidenceOrigin.ORIGINAL_REQUEST,
    )

    sections = [
        _section_from_reqs("confirmed_scope", "Confirmed Scope", mandatory_confirmed),
        _section_from_reqs("deliverables", "Deliverables", deliverables),
        _section_from_reqs("functional_requirements", "Functional Requirements", functional),
        _section_from_reqs("constraints", "Constraints", constraints),
        _section_from_reqs("timeline", "Timeline", timeline),
        _section_from_reqs("responsibilities", "Responsibilities", responsibilities),
        _section_from_reqs("acceptance_criteria", "Acceptance Criteria", []),
        _section_from_reqs(
            "explicit_exclusions", "Explicit Exclusions", exclusions, fallback_text="None stated"
        ),
        _section_from_reqs(
            "conditional_optional_scope",
            "Conditional & Optional Scope",
            conditional_or_optional,
            fallback_text="None stated",
        ),
        unresolved_section,
    ]

    return ProjectBrief(overview=overview[:2000], sections=sections)


def build_deliverables_checklist(requirements: list[Requirement]) -> list[Deliverable]:
    """Build checklist strictly from Confirmed deliverables and features (never exclusions)."""
    checklist: list[Deliverable] = []
    counter = 1
    for req in requirements:
        if req.classification != Classification.CONFIRMED:
            continue
        if req.scope_direction == ScopeDirection.EXCLUSION:
            continue
        if req.category not in {RequirementCategory.DELIVERABLE, RequirementCategory.FEATURE}:
            continue

        label = req.statement
        if req.modality == Modality.CONDITIONAL and req.condition:
            label = f"{label} (Conditional: {req.condition})"
        elif req.modality == Modality.OPTIONAL:
            label = f"{label} (Optional)"

        checklist.append(
            Deliverable(
                id=f"del_{counter:03d}",
                label=label[:300],
                classification=Classification.CONFIRMED,
                scope_direction=ScopeDirection.INCLUSION,
                source_requirement_id=req.id,
                origin=req.evidence_origin,
                human_review_status=req.human_review_status,
                checked=False,
            )
        )
        counter += 1
    return checklist


def build_readiness_assessment(
    *,
    requirements: list[Requirement],
    missing_decisions: list[MissingDecision],
    questions: list[ClarificationQuestion],
) -> ReadinessAssessment:
    """Compute an explainable readiness indicator without arbitrary percentage scores."""
    confirmed_count = sum(1 for r in requirements if r.classification == Classification.CONFIRMED)
    unclear_count = sum(1 for r in requirements if r.classification == Classification.UNCLEAR)
    missing_count = len(missing_decisions)
    p1_blocker_count = sum(1 for q in questions if q.priority.value == "P1")

    if p1_blocker_count > 0 or confirmed_count == 0:
        level = ReadinessLevel.NOT_READY
        summary = (
            f"{p1_blocker_count} critical (P1) clarification(s) and {unclear_count} unclear "
            f"item(s) must be resolved before estimation."
        )
    elif unclear_count > 0 or missing_count > 0:
        level = ReadinessLevel.NEEDS_CLARIFICATION
        summary = (
            f"{confirmed_count} confirmed item(s), with {unclear_count} unclear and "
            f"{missing_count} missing decision(s) for human review."
        )
    else:
        level = ReadinessLevel.READY_FOR_ESTIMATE
        summary = f"All {confirmed_count} extracted requirement(s) are confirmed for human review."

    return ReadinessAssessment(
        level=level,
        confirmed_count=confirmed_count,
        unclear_count=unclear_count,
        missing_count=missing_count,
        p1_blocker_count=p1_blocker_count,
        summary=summary,
    )
