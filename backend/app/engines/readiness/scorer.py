"""Deterministic, profile-weighted project readiness scorer (Phase 5A)."""

import re

from app.schemas.analysis import ProjectCheckConfig, ReadinessAssessment, ReadinessFactor
from app.schemas.clarification import ClarificationQuestion
from app.schemas.common import Classification, ReadinessLevel, RequirementCategory, ScopeDirection
from app.schemas.project import ProjectProfile
from app.schemas.requirement import Conflict, MissingDecision, Requirement

CATEGORY_WEIGHTS: dict[str, tuple[str, int]] = {
    "deliverables": ("Deliverables", 25),
    "features": ("Functional Features", 20),
    "timeline": ("Timeline & Deadlines", 20),
    "budget": ("Budget & Commercial Constraints", 15),
    "responsibilities": ("Responsibilities & Ownership", 10),
    "acceptance_criteria": ("Acceptance Criteria", 10),
}

_BUDGET_RE = re.compile(r"\b(budget|cost|price|pricing|usd|inr|eur|\$|₹|€)\b", re.IGNORECASE)
_ACCEPTANCE_RE = re.compile(
    r"\b(acceptance|sign-?off|criteria|definition of done|qa|approval)\b", re.IGNORECASE
)


def _has_budget_requirement(requirements: list[Requirement]) -> tuple[bool, bool]:
    """Return (has_confirmed_budget, has_unclear_budget)."""
    confirmed = False
    unclear = False
    for r in requirements:
        if r.category == RequirementCategory.CONSTRAINT and _BUDGET_RE.search(r.statement):
            if r.classification == Classification.CONFIRMED:
                confirmed = True
            elif r.classification == Classification.UNCLEAR:
                unclear = True
    return confirmed, unclear


def _has_acceptance_requirement(requirements: list[Requirement]) -> tuple[bool, bool]:
    """Return (has_confirmed_acceptance, has_unclear_acceptance)."""
    confirmed = False
    unclear = False
    for r in requirements:
        if _ACCEPTANCE_RE.search(r.statement):
            if r.classification == Classification.CONFIRMED:
                confirmed = True
            elif r.classification == Classification.UNCLEAR:
                unclear = True
    return confirmed, unclear


def evaluate_project_readiness(
    *,
    profile: ProjectProfile,
    requirements: list[Requirement],
    missing_decisions: list[MissingDecision],
    questions: list[ClarificationQuestion],
    conflicts: list[Conflict] | None = None,
    raw_text: str = "",
    check_config: ProjectCheckConfig | None = None,
) -> ReadinessAssessment:
    """Compute explainable readiness score from profile-weighted decision categories.

    Unclear or missing decisions never earn confirmed points. Genuinely irrelevant
    categories for the selected profile are excluded from the score denominator.
    """
    conflicts = conflicts or []
    enabled_checks = set(check_config.enabled_checks) if check_config else set()
    disabled_checks = set(check_config.disabled_checks) if check_config else set()
    confirmed_count = sum(1 for r in requirements if r.classification == Classification.CONFIRMED)
    unclear_count = sum(1 for r in requirements if r.classification == Classification.UNCLEAR)
    missing_count = len(missing_decisions)
    p1_blocker_count = sum(1 for q in questions if q.priority.value == "P1")

    missing_keys = {m.field_key.lower() for m in missing_decisions}
    profile_field_map = {f.key.lower(): f for f in profile.decision_fields}
    relevant_cats = set(profile.relevant_categories)

    factors: list[ReadinessFactor] = []
    excluded_categories: list[str] = []

    # 1. Deliverables (weight 25)
    deliv_reqs = [
        r
        for r in requirements
        if r.category == RequirementCategory.DELIVERABLE
        and r.scope_direction != ScopeDirection.EXCLUSION
    ]
    deliv_conf = [r for r in deliv_reqs if r.classification == Classification.CONFIRMED]
    deliv_unc = [r for r in deliv_reqs if r.classification == Classification.UNCLEAR]
    if deliv_conf and not deliv_unc:
        factors.append(
            ReadinessFactor(
                category="deliverables",
                label="Deliverables",
                weight=25,
                earned_points=25,
                status="confirmed",
                reason=f"{len(deliv_conf)} confirmed deliverable(s) with verified source evidence.",
            )
        )
    elif deliv_unc:
        factors.append(
            ReadinessFactor(
                category="deliverables",
                label="Deliverables",
                weight=25,
                earned_points=0,
                status="unclear",
                reason=(
                    f"{len(deliv_unc)} deliverable(s) remain unclear and do not count as confirmed."
                ),
            )
        )
    else:
        factors.append(
            ReadinessFactor(
                category="deliverables",
                label="Deliverables",
                weight=25,
                earned_points=0,
                status="missing",
                reason="No confirmed project deliverables identified.",
            )
        )

    # 2. Functional Features (weight 20)
    feat_reqs = [
        r
        for r in requirements
        if r.category == RequirementCategory.FEATURE
        and r.scope_direction != ScopeDirection.EXCLUSION
    ]
    feat_conf = [r for r in feat_reqs if r.classification == Classification.CONFIRMED]
    feat_unc = [r for r in feat_reqs if r.classification == Classification.UNCLEAR]
    features_relevant = (
        RequirementCategory.FEATURE in relevant_cats
        or bool(feat_reqs)
        or any("feature" in k for k in missing_keys)
    )
    if not features_relevant:
        excluded_categories.append("Functional Features")
        factors.append(
            ReadinessFactor(
                category="features",
                label="Functional Features",
                weight=0,
                earned_points=0,
                status="excluded_irrelevant",
                reason=f"Not required by the {profile.name} profile and not mentioned in scope.",
            )
        )
    elif feat_conf and not feat_unc:
        factors.append(
            ReadinessFactor(
                category="features",
                label="Functional Features",
                weight=20,
                earned_points=20,
                status="confirmed",
                reason=(
                    f"{len(feat_conf)} confirmed feature(s) with no unresolved feature ambiguity."
                ),
            )
        )
    elif feat_unc:
        factors.append(
            ReadinessFactor(
                category="features",
                label="Functional Features",
                weight=20,
                earned_points=0,
                status="unclear",
                reason=(
                    f"{len(feat_unc)} feature(s) are unclear or conditional; "
                    "excluded from confirmed points."
                ),
            )
        )
    else:
        factors.append(
            ReadinessFactor(
                category="features",
                label="Functional Features",
                weight=20,
                earned_points=0,
                status="missing",
                reason="Core functional feature scope has not been confirmed.",
            )
        )

    # 3. Timeline & Deadlines (weight 20)
    time_reqs = [r for r in requirements if r.category == RequirementCategory.DEADLINE]
    time_conf = [r for r in time_reqs if r.classification == Classification.CONFIRMED]
    time_unc = [r for r in time_reqs if r.classification == Classification.UNCLEAR]
    time_missing = any(k in {"timeline", "deadline", "launch_date"} for k in missing_keys)
    if time_conf and not time_unc and not time_missing:
        factors.append(
            ReadinessFactor(
                category="timeline",
                label="Timeline & Deadlines",
                weight=20,
                earned_points=20,
                status="confirmed",
                reason="Explicit timeline or delivery date confirmed in source.",
            )
        )
    elif time_unc:
        factors.append(
            ReadinessFactor(
                category="timeline",
                label="Timeline & Deadlines",
                weight=20,
                earned_points=0,
                status="unclear",
                reason=(
                    "Timeline wording is vague (e.g., 'ASAP' or 'quickly') "
                    "and counts for 0 points."
                ),
            )
        )
    else:
        factors.append(
            ReadinessFactor(
                category="timeline",
                label="Timeline & Deadlines",
                weight=20,
                earned_points=0,
                status="missing",
                reason="No delivery timeline or deadline specified.",
            )
        )

    # 4. Budget (weight 15, excluded if genuinely irrelevant to profile and unmentioned)
    budget_field = profile_field_map.get("budget")
    budget_conf, budget_unc = _has_budget_requirement(requirements)
    budget_mentioned = bool(_BUDGET_RE.search(raw_text)) or budget_conf or budget_unc
    budget_missing = "budget" in missing_keys
    budget_applicable = (
        (
            "budget" in enabled_checks
            or (budget_field is not None and budget_field.applicable_by_default)
            or budget_mentioned
            or budget_missing
        )
        and ("budget" not in disabled_checks or budget_mentioned)
    )
    if not budget_applicable:
        excluded_categories.append("Budget & Commercial Constraints")
        factors.append(
            ReadinessFactor(
                category="budget",
                label="Budget & Commercial Constraints",
                weight=0,
                earned_points=0,
                status="excluded_irrelevant",
                reason=(
                    f"Budget is optional/conditional in the {profile.name} profile "
                    "and not triggered."
                ),
            )
        )
    elif budget_conf and not budget_unc:
        factors.append(
            ReadinessFactor(
                category="budget",
                label="Budget & Commercial Constraints",
                weight=15,
                earned_points=15,
                status="confirmed",
                reason="Explicit budget constraint confirmed in source.",
            )
        )
    elif budget_unc:
        factors.append(
            ReadinessFactor(
                category="budget",
                label="Budget & Commercial Constraints",
                weight=15,
                earned_points=0,
                status="unclear",
                reason="Budget is referenced ambiguously or conditionally.",
            )
        )
    else:
        factors.append(
            ReadinessFactor(
                category="budget",
                label="Budget & Commercial Constraints",
                weight=15,
                earned_points=0,
                status="missing",
                reason="Applicable budget parameters have not been specified.",
            )
        )

    # 5. Responsibilities & Ownership (weight 10)
    resp_reqs = [r for r in requirements if r.category == RequirementCategory.RESPONSIBILITY]
    resp_conf = [r for r in resp_reqs if r.classification == Classification.CONFIRMED]
    resp_unc = [r for r in resp_reqs if r.classification == Classification.UNCLEAR]
    resp_missing = any(
        k in {"content_ownership", "hosting", "responsibilities", "brand_assets"}
        for k in missing_keys
    )
    if resp_conf and not resp_unc and not resp_missing:
        factors.append(
            ReadinessFactor(
                category="responsibilities",
                label="Responsibilities & Ownership",
                weight=10,
                earned_points=10,
                status="confirmed",
                reason=f"{len(resp_conf)} ownership/responsibility statement(s) confirmed.",
            )
        )
    elif resp_unc:
        factors.append(
            ReadinessFactor(
                category="responsibilities",
                label="Responsibilities & Ownership",
                weight=10,
                earned_points=0,
                status="unclear",
                reason="Responsibility or asset ownership wording is ambiguous.",
            )
        )
    else:
        factors.append(
            ReadinessFactor(
                category="responsibilities",
                label="Responsibilities & Ownership",
                weight=10,
                earned_points=0,
                status="missing",
                reason=(
                    "Client vs. builder responsibilities (e.g., content or hosting) "
                    "are incomplete."
                ),
            )
        )

    # 6. Acceptance Criteria (weight 10, excluded if not in profile and unmentioned)
    acc_field = profile_field_map.get("acceptance_criteria")
    acc_conf, acc_unc = _has_acceptance_requirement(requirements)
    acc_missing = "acceptance_criteria" in missing_keys
    acc_applicable = (
        "acceptance_criteria" in enabled_checks
        or acc_field is not None
        or acc_conf
        or acc_unc
        or acc_missing
    ) and ("acceptance_criteria" not in disabled_checks or acc_conf or acc_unc)
    if not acc_applicable:
        excluded_categories.append("Acceptance Criteria")
        factors.append(
            ReadinessFactor(
                category="acceptance_criteria",
                label="Acceptance Criteria",
                weight=0,
                earned_points=0,
                status="excluded_irrelevant",
                reason=f"Acceptance criteria field is not defined as required in {profile.name}.",
            )
        )
    elif acc_conf and not acc_unc:
        factors.append(
            ReadinessFactor(
                category="acceptance_criteria",
                label="Acceptance Criteria",
                weight=10,
                earned_points=10,
                status="confirmed",
                reason="Explicit acceptance or sign-off criteria confirmed.",
            )
        )
    elif acc_unc:
        factors.append(
            ReadinessFactor(
                category="acceptance_criteria",
                label="Acceptance Criteria",
                weight=10,
                earned_points=0,
                status="unclear",
                reason="Acceptance expectations remain unclear.",
            )
        )
    else:
        factors.append(
            ReadinessFactor(
                category="acceptance_criteria",
                label="Acceptance Criteria",
                weight=10,
                earned_points=0,
                status="missing",
                reason="No acceptance or sign-off criteria specified.",
            )
        )

    total_weight = sum(f.weight for f in factors if f.status != "excluded_irrelevant")
    total_earned = sum(f.earned_points for f in factors if f.status != "excluded_irrelevant")
    score = round((total_earned / total_weight) * 100) if total_weight > 0 else 0

    blocking_decisions: list[str] = [
        m.label for m in missing_decisions if m.priority.value == "P1"
    ]
    for conf in conflicts:
        blocking_decisions.append(f"Resolve conflict: {conf.summary}")

    recommended_actions: list[str] = []
    if conflicts:
        recommended_actions.append(
            "Resolve contradictory scope statements with the client before quoting."
        )
    if p1_blocker_count > 0:
        recommended_actions.append(
            f"Send the {p1_blocker_count} critical (P1) clarification question(s) to the client."
        )
    if unclear_count > 0:
        recommended_actions.append(
            f"Clarify {unclear_count} ambiguous requirement(s) so they move into confirmed scope."
        )
    if not recommended_actions:
        recommended_actions.append("Review the confirmed brief and proceed to estimation.")

    if p1_blocker_count > 0 or confirmed_count == 0 or conflicts:
        level = ReadinessLevel.NOT_READY
        summary = (
            f"Readiness score {score}/100: {p1_blocker_count} critical (P1) clarification(s) "
            f"and {unclear_count} unclear item(s) must be resolved before estimation."
        )
    elif unclear_count > 0 or missing_count > 0:
        level = ReadinessLevel.NEEDS_CLARIFICATION
        summary = (
            f"Readiness score {score}/100: {confirmed_count} confirmed item(s), with "
            f"{unclear_count} unclear and {missing_count} missing decision(s) for human review."
        )
    else:
        level = ReadinessLevel.READY_FOR_ESTIMATE
        summary = (
            f"Readiness score {score}/100: All {confirmed_count} extracted requirement(s) "
            "are confirmed for human review."
        )

    return ReadinessAssessment(
        level=level,
        confirmed_count=confirmed_count,
        unclear_count=unclear_count,
        missing_count=missing_count,
        p1_blocker_count=p1_blocker_count,
        summary=summary,
        score=score,
        max_score=100,
        factors=factors,
        excluded_categories=excluded_categories,
        blocking_decisions=blocking_decisions[:8],
        recommended_actions=recommended_actions[:5],
    )
