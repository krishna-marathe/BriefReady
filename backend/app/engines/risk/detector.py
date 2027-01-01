"""Rule-based project risk detector (Phase 5A)."""

import re

from app.schemas.analysis import ProjectRisk
from app.schemas.common import (
    Classification,
    Modality,
    OwnerRole,
    PriorityLevel,
    RequirementCategory,
)
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import AmbiguityIssue, Conflict, MissingDecision, Requirement

_BUDGET_RE = re.compile(r"\b(budget|cost|price|pricing|usd|inr|eur|\$|₹|€)\b", re.IGNORECASE)
_DEPENDENCY_RE = re.compile(
    r"\b(depend(?:s|ing)? on|waiting on|once .+ provides?|provided later|"
    r"existing website|previous design|same as discussed|third[- ]party)\b",
    re.IGNORECASE,
)


def _dedupe_spans(spans: list[EvidenceSpan]) -> list[EvidenceSpan]:
    seen: set[tuple[int, int]] = set()
    unique: list[EvidenceSpan] = []
    for sp in spans:
        key = (sp.start_offset, sp.end_offset)
        if key not in seen:
            seen.add(key)
            unique.append(sp)
    return unique[:4]


def detect_project_risks(
    *,
    requirements: list[Requirement],
    ambiguities: list[AmbiguityIssue],
    conflicts: list[Conflict],
    missing_decisions: list[MissingDecision],
) -> list[ProjectRisk]:
    """Detect explainable project delivery risks using deterministic rules only."""
    risks: list[ProjectRisk] = []
    counter = 1

    def add_risk(
        *,
        risk_type: str,
        title: str,
        reason: str,
        severity: str,
        priority: PriorityLevel,
        supporting_evidence: list[EvidenceSpan] | None = None,
        related_requirement_ids: list[str] | None = None,
        recommended_action: str,
    ) -> None:
        nonlocal counter
        risks.append(
            ProjectRisk(
                id=f"risk_{counter:03d}",
                risk_type=risk_type,  # type: ignore[arg-type]
                title=title,
                reason=reason,
                severity=severity,  # type: ignore[arg-type]
                priority=priority,
                supporting_evidence=_dedupe_spans(supporting_evidence or []),
                related_requirement_ids=related_requirement_ids or [],
                recommended_action=recommended_action,
            )
        )
        counter += 1

    # 1. Scope contradictions
    if conflicts:
        conf_spans: list[EvidenceSpan] = []
        conf_ids: list[str] = []
        for conf in conflicts:
            conf_spans.extend(conf.evidence_spans)
            conf_ids.extend(conf.related_requirement_ids)
        add_risk(
            risk_type="scope_contradiction",
            title="Contradictory Scope Statements",
            reason=(
                f"{len(conflicts)} conflict(s) detected between competing "
                "requirements or exclusions."
            ),
            severity="high",
            priority=PriorityLevel.P1,
            supporting_evidence=conf_spans,
            related_requirement_ids=conf_ids,
            recommended_action=(
                "Confirm with the client which statement reflects the intended scope "
                "before estimating."
            ),
        )

    # 2. Missing or vague deadline
    time_unclear = [
        r
        for r in requirements
        if r.category == RequirementCategory.DEADLINE and r.classification == Classification.UNCLEAR
    ]
    time_missing = any(
        m.field_key.lower() in {"timeline", "deadline", "launch_date"} for m in missing_decisions
    )
    if time_unclear or time_missing:
        spans = [sp for r in time_unclear for sp in r.evidence_spans]
        ids = [r.id for r in time_unclear]
        add_risk(
            risk_type="missing_deadline",
            title="Unconfirmed or Vague Delivery Deadline",
            reason=(
                "Timeline uses vague wording (e.g., ASAP/quickly) without a concrete target date."
                if time_unclear
                else "No target delivery date or timeline milestone was provided."
            ),
            severity="high",
            priority=PriorityLevel.P1,
            supporting_evidence=spans,
            related_requirement_ids=ids,
            recommended_action=(
                "Ask the client for a concrete target launch date and any hard "
                "external milestones."
            ),
        )

    # 3. Undefined budget
    budget_unclear = [
        r
        for r in requirements
        if r.category == RequirementCategory.CONSTRAINT
        and _BUDGET_RE.search(r.statement)
        and r.classification == Classification.UNCLEAR
    ]
    budget_missing = any(m.field_key.lower() == "budget" for m in missing_decisions)
    if budget_unclear or budget_missing:
        spans = [sp for r in budget_unclear for sp in r.evidence_spans]
        add_risk(
            risk_type="undefined_budget",
            title="Undefined or Conditional Budget",
            reason="Budget bounds or commercial constraints are missing or phrased conditionally.",
            severity="medium",
            priority=PriorityLevel.P2,
            supporting_evidence=spans,
            related_requirement_ids=[r.id for r in budget_unclear],
            recommended_action=(
                "Confirm whether a target budget range applies to optional "
                "or conditional scope."
            ),
        )

    # 4. Vague requirements
    unclear_reqs = [r for r in requirements if r.classification == Classification.UNCLEAR]
    if unclear_reqs or ambiguities:
        spans = [sp for r in unclear_reqs for sp in r.evidence_spans]
        if not spans:
            spans = [a.evidence_span for a in ambiguities if a.evidence_span is not None]
        is_high = len(unclear_reqs) >= 3 or any(
            r.category == RequirementCategory.DELIVERABLE for r in unclear_reqs
        )
        add_risk(
            risk_type="vague_requirements",
            title="Ambiguous or Subjective Requirements",
            reason=(
                f"{len(unclear_reqs)} requirement(s) and {len(ambiguities)} phrase(s) "
                "lack measurable detail."
            ),
            severity="high" if is_high else "medium",
            priority=PriorityLevel.P1 if is_high else PriorityLevel.P2,
            supporting_evidence=spans,
            related_requirement_ids=[r.id for r in unclear_reqs],
            recommended_action=(
                "Replace subjective terms and unspecified workflows with concrete "
                "acceptance examples."
            ),
        )

    # 5. Unassigned responsibilities
    resp_missing = any(
        m.field_key.lower()
        in {"content_ownership", "hosting", "responsibilities", "brand_assets"}
        for m in missing_decisions
    )
    unspecified_owner_reqs = [
        r
        for r in requirements
        if r.category == RequirementCategory.RESPONSIBILITY
        and r.owner == OwnerRole.UNSPECIFIED
    ]
    if resp_missing or unspecified_owner_reqs:
        spans = [sp for r in unspecified_owner_reqs for sp in r.evidence_spans]
        add_risk(
            risk_type="unassigned_responsibility",
            title="Unassigned Client vs. Builder Responsibilities",
            reason=(
                "Ownership for key assets, content, or hosting is missing "
                "or uses an unclear party ('we')."
            ),
            severity="medium",
            priority=PriorityLevel.P2,
            supporting_evidence=spans,
            related_requirement_ids=[r.id for r in unspecified_owner_reqs],
            recommended_action="Clarify who provides copy, brand assets, domain, and hosting.",
        )

    # 6. Missing acceptance criteria
    if any(m.field_key.lower() == "acceptance_criteria" for m in missing_decisions):
        add_risk(
            risk_type="missing_acceptance_criteria",
            title="Missing Acceptance Criteria",
            reason=(
                "No definition of done, browser/device targets, or sign-off "
                "criteria was stated."
            ),
            severity="medium",
            priority=PriorityLevel.P2,
            recommended_action="Define objective sign-off criteria before starting implementation.",
        )

    # 7. Conditional features
    cond_reqs = [r for r in requirements if r.modality == Modality.CONDITIONAL]
    if cond_reqs:
        spans = [sp for r in cond_reqs for sp in r.evidence_spans]
        add_risk(
            risk_type="conditional_feature",
            title="Conditional Features May Shift Scope",
            reason=(
                f"{len(cond_reqs)} requirement(s) depend on unresolved conditions "
                "(e.g., budget or approval)."
            ),
            severity="medium",
            priority=PriorityLevel.P2,
            supporting_evidence=spans,
            related_requirement_ids=[r.id for r in cond_reqs],
            recommended_action=(
                "Quote conditional items separately so baseline scope stays unambiguous."
            ),
        )

    # 8. Unresolved client dependencies
    dep_reqs = [
        r
        for r in requirements
        if r.related_ids
        or _DEPENDENCY_RE.search(r.statement)
        or (r.condition and _DEPENDENCY_RE.search(r.condition))
        or any(_DEPENDENCY_RE.search(sp.quote) for sp in r.evidence_spans)
    ]
    if dep_reqs:
        spans = [sp for r in dep_reqs for sp in r.evidence_spans]
        add_risk(
            risk_type="unresolved_dependency",
            title="Unresolved External or Client Dependencies",
            reason=(
                f"{len(dep_reqs)} requirement(s) reference external or client "
                "dependencies that could block delivery."
            ),
            severity="medium",
            priority=PriorityLevel.P2,
            supporting_evidence=spans,
            related_requirement_ids=[r.id for r in dep_reqs],
            recommended_action=(
                "Confirm availability and lead time for referenced third-party "
                "or client dependencies."
            ),
        )

    return risks
