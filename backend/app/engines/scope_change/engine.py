"""Deterministic + semantic scope comparison and qualitative impact engine (Phase 5C)."""

import re

from app.schemas.common import Classification, RequirementCategory, ScopeDirection
from app.schemas.requirement import Conflict, Requirement
from app.schemas.scope_change import (
    ImpactAssessmentItem,
    ProjectBaseline,
    ScopeChangeItem,
)

_STOPWORDS = {
    "a",
    "an",
    "the",
    "to",
    "of",
    "for",
    "and",
    "or",
    "with",
    "will",
    "be",
    "is",
    "are",
    "must",
    "should",
    "need",
    "needs",
    "include",
    "included",
    "requested",
    "explicitly",
    "excluded",
    "from",
    "scope",
    "client",
    "builder",
    "developer",
    "project",
    "website",
    "add",
    "build",
    "create",
    "remove",
    "drop",
    "change",
    "update",
}

_SYNONYM_GROUPS: list[set[str]] = [
    {"contact", "inquiry", "enquiry", "message"},
    {"booking", "appointment", "reservation", "scheduling"},
    {"payment", "checkout", "billing", "stripe", "paypal"},
    {"login", "auth", "authentication", "signin", "account"},
    {"mobile", "ios", "android", "smartphone"},
    {"fast", "speed", "performance", "latency"},
    {"logo", "branding", "brand"},
]


def _canonical_tokens(text: str) -> set[str]:
    raw = set(re.findall(r"[a-z0-9]+", text.lower()))
    tokens = {t for t in raw if len(t) > 2 and t not in _STOPWORDS}
    expanded = set(tokens)
    for grp in _SYNONYM_GROUPS:
        if tokens & grp:
            expanded.update(grp)
    return expanded


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def validate_baseline_evidence(baseline: ProjectBaseline) -> list[Requirement]:
    """Recheck baseline requirement evidence against baseline.source_document.raw_text.

    Any confirmed requirement whose evidence spans fail verbatim verification against
    the baseline's immutable source_document (or clarification origin) is downgraded to
    `unclear` so tampered client-supplied baselines cannot smuggle ungrounded claims.
    """
    raw = baseline.source_document.raw_text
    validated: list[Requirement] = []
    for req in baseline.requirements:
        if (
            req.classification == Classification.CONFIRMED
            and req.evidence_origin.value == "original_request"
        ):
            all_valid = bool(req.evidence_spans) and all(
                sp.verified and sp.verify_against_text(raw) for sp in req.evidence_spans
            )
            if not all_valid:
                validated.append(
                    req.model_copy(
                        update={
                            "classification": Classification.UNCLEAR,
                            "ambiguity_reason": (
                                "Baseline evidence could not be verified against "
                                "baseline source document."
                            ),
                        }
                    )
                )
                continue
        validated.append(req.model_copy(deep=True))
    return validated


def _assess_impacts(
    *,
    change_type: str,
    req: Requirement,
) -> list[ImpactAssessmentItem]:
    """Produce qualitative impact assessments without inventing hours, prices, or dates."""
    if change_type in {"unchanged", "duplicate"}:
        return [
            ImpactAssessmentItem(
                category="development_effort",
                assessment="No identified change",
                reason="Requirement matches existing baseline scope.",
            )
        ]

    if change_type == "unclear":
        return [
            ImpactAssessmentItem(
                category="deliverables",
                assessment="Insufficient information",
                reason="Follow-up wording is vague; scope impact cannot be determined yet.",
            )
        ]

    impacts: list[ImpactAssessmentItem] = []
    if change_type in {"added", "modified", "conflicting"}:
        impacts.append(
            ImpactAssessmentItem(
                category="development_effort",
                assessment="Potential additional effort",
                reason=f"{change_type.capitalize()} requirement may alter implementation scope.",
            )
        )
        impacts.append(
            ImpactAssessmentItem(
                category="deliverables",
                assessment="Deliverables review required",
                reason="Confirmed deliverables checklist may need updating if approved.",
            )
        )
        if req.category == RequirementCategory.DEADLINE or change_type == "modified":
            impacts.append(
                ImpactAssessmentItem(
                    category="project_timeline",
                    assessment="Timeline review required",
                    reason="Scope or deadline change requires schedule reassessment.",
                )
            )
        impacts.append(
            ImpactAssessmentItem(
                category="budget",
                assessment="Budget reassessment required",
                reason="Scope additions or modifications may affect commercial terms.",
            )
        )
    elif change_type == "explicit_removal_requested":
        impacts.append(
            ImpactAssessmentItem(
                category="deliverables",
                assessment="Potential scope reduction",
                reason="Explicit removal requested; confirm impact on dependent features.",
            )
        )
        impacts.append(
            ImpactAssessmentItem(
                category="acceptance_criteria",
                assessment="Acceptance criteria review required",
                reason="Removed capability must be excluded from final sign-off criteria.",
            )
        )

    if req.category == RequirementCategory.RESPONSIBILITY:
        impacts.append(
            ImpactAssessmentItem(
                category="client_responsibilities",
                assessment="Responsibility review required",
                reason="Client vs. builder ownership allocation is affected.",
            )
        )
    return impacts


def compare_follow_up_to_baseline(
    *,
    baseline: ProjectBaseline,
    follow_up_reqs: list[Requirement],
) -> tuple[list[ScopeChangeItem], list[Requirement], list[Conflict], list[ImpactAssessmentItem]]:
    """Compare verified follow-up requirements against validated baseline requirements.

    Critical invariants:
    - Omitted baseline requirements are NEVER removed; they remain `unchanged`.
    - Semantic paraphrases are classified as `unchanged`/`duplicate`, not `added`.
    - Unclear follow-up items remain `unclear` and never enter confirmed scope.
    - Explicit removals become `explicit_removal_requested` (not silently deleted).
    """
    validated_baseline = validate_baseline_evidence(baseline)
    merged_reqs: list[Requirement] = [r.model_copy(deep=True) for r in validated_baseline]
    conflicts: list[Conflict] = []
    changes: list[ScopeChangeItem] = []

    matched_baseline_ids: set[str] = set()
    next_req_num = len(merged_reqs) + 1
    change_num = 1

    def next_req_id() -> str:
        nonlocal next_req_num
        val = f"req_{next_req_num:03d}"
        next_req_num += 1
        return val

    def next_change_id() -> str:
        nonlocal change_num
        val = f"chg_{change_num:03d}"
        change_num += 1
        return val

    for fu in follow_up_reqs:
        fu_tokens = _canonical_tokens(fu.statement)

        # Find best semantic match in baseline
        best_idx = -1
        best_score = 0.0
        for idx, base in enumerate(validated_baseline):
            base_tokens = _canonical_tokens(base.statement)
            score = _jaccard(fu_tokens, base_tokens)
            if base.category == fu.category:
                score += 0.15
            if score > best_score:
                best_score = score
                best_idx = idx

        # Unclear follow-up: check for semantic paraphrase of an unclear baseline item
        if fu.classification == Classification.UNCLEAR:
            matched_base = (
                validated_baseline[best_idx] if best_idx >= 0 and best_score >= 0.55 else None
            )
            if (
                matched_base is not None
                and matched_base.classification == Classification.UNCLEAR
                and re.findall(r"\d+(?:\.\d+)?", matched_base.statement)
                == re.findall(r"\d+(?:\.\d+)?", fu.statement)
                and matched_base.modality == fu.modality
            ):
                matched_baseline_ids.add(matched_base.id)
                changes.append(
                    ScopeChangeItem(
                        id=next_change_id(),
                        requirement_id=matched_base.id,
                        previous_statement=matched_base.statement,
                        proposed_statement=fu.statement,
                        change_type="duplicate",
                        baseline_evidence=matched_base.evidence_spans,
                        follow_up_evidence=fu.evidence_spans,
                        explanation=(
                            "Semantically matches existing unclear baseline requirement; "
                            "kept unresolved without duplicating."
                        ),
                        impact_assessments=_assess_impacts(change_type="duplicate", req=fu),
                        approval_status="needs_clarification",
                    )
                )
                continue

            new_id = next_req_id()
            unclear_rec = fu.model_copy(update={"id": new_id})
            merged_reqs.append(unclear_rec)
            impacts = _assess_impacts(change_type="unclear", req=unclear_rec)
            changes.append(
                ScopeChangeItem(
                    id=next_change_id(),
                    requirement_id=new_id,
                    previous_statement=(
                        validated_baseline[best_idx].statement
                        if best_idx >= 0 and best_score >= 0.35
                        else None
                    ),
                    proposed_statement=unclear_rec.statement,
                    change_type="unclear",
                    baseline_evidence=(
                        validated_baseline[best_idx].evidence_spans
                        if best_idx >= 0 and best_score >= 0.35
                        else []
                    ),
                    follow_up_evidence=unclear_rec.evidence_spans,
                    explanation="Follow-up request is ambiguous and requires clarification.",
                    impact_assessments=impacts,
                    approval_status="needs_clarification",
                    proposed_requirement=unclear_rec,
                )
            )
            continue

        if best_idx >= 0 and best_score >= 0.35:
            base = validated_baseline[best_idx]
            matched_baseline_ids.add(base.id)

            # Explicit removal or scope reversal
            if (
                fu.scope_direction == ScopeDirection.EXCLUSION
                and base.scope_direction != ScopeDirection.EXCLUSION
            ):
                is_removal = any(
                    w in fu.statement.lower()
                    or any(w in sp.quote.lower() for sp in fu.evidence_spans)
                    for w in ("remove", "drop", "no longer", "cancel", "exclude")
                )
                change_type = "explicit_removal_requested" if is_removal else "conflicting"
                if change_type == "conflicting":
                    merged_reqs[best_idx] = base.model_copy(
                        update={
                            "classification": Classification.UNCLEAR,
                            "ambiguity_reason": f"Conflicting follow-up request: {fu.statement}",
                        }
                    )
                    ev_spans = [*base.evidence_spans[:1], *fu.evidence_spans[:1]]
                    if len(ev_spans) >= 2:
                        conflicts.append(
                            Conflict(
                                id=f"conf_{len(conflicts) + 1:03d}",
                                summary=f"Follow-up conflicts with {base.id}",
                                explanation=(
                                    f"Baseline '{base.statement}' vs follow-up "
                                    f"'{fu.statement}'."
                                ),
                                related_requirement_ids=[base.id, fu.id],
                                evidence_spans=ev_spans,
                            )
                        )
                else:
                    # Keep baseline until user reviews; add exclusion candidate
                    merged_reqs.append(fu.model_copy(update={"id": next_req_id()}))

                impacts = _assess_impacts(change_type=change_type, req=fu)
                changes.append(
                    ScopeChangeItem(
                        id=next_change_id(),
                        requirement_id=base.id,
                        previous_statement=base.statement,
                        proposed_statement=fu.statement,
                        change_type=change_type,
                        baseline_evidence=base.evidence_spans,
                        follow_up_evidence=fu.evidence_spans,
                        explanation=(
                            "Client explicitly requested removing this baseline item."
                            if change_type == "explicit_removal_requested"
                            else "Follow-up contradicts existing baseline requirement."
                        ),
                        impact_assessments=impacts,
                        approval_status="proposed",
                        proposed_requirement=fu,
                    )
                )
                continue

            # Exact or semantic paraphrase (same numbers/modality) -> duplicate / unchanged
            base_nums = re.findall(r"\d+(?:\.\d+)?", base.statement)
            fu_nums = re.findall(r"\d+(?:\.\d+)?", fu.statement)
            is_exact_or_paraphrase = (
                base.statement.lower() == fu.statement.lower()
                or (best_score >= 0.55 and base_nums == fu_nums and base.modality == fu.modality)
            )
            if is_exact_or_paraphrase:
                changes.append(
                    ScopeChangeItem(
                        id=next_change_id(),
                        requirement_id=base.id,
                        previous_statement=base.statement,
                        proposed_statement=fu.statement,
                        change_type="duplicate",
                        baseline_evidence=base.evidence_spans,
                        follow_up_evidence=fu.evidence_spans,
                        explanation=(
                            "Semantically matches existing baseline requirement; "
                            "not added as duplicate scope."
                        ),
                        impact_assessments=_assess_impacts(change_type="duplicate", req=fu),
                        approval_status="proposed",
                    )
                )
                continue

            # Modified requirement (e.g. changed quantity/date/modality)
            merged_reqs[best_idx] = base.model_copy(
                update={
                    "statement": fu.statement,
                    "modality": fu.modality,
                    "condition": fu.condition,
                    "evidence_spans": [*base.evidence_spans, *fu.evidence_spans],
                }
            )
            changes.append(
                ScopeChangeItem(
                    id=next_change_id(),
                    requirement_id=base.id,
                    previous_statement=base.statement,
                    proposed_statement=fu.statement,
                    change_type="modified",
                    baseline_evidence=base.evidence_spans,
                    follow_up_evidence=fu.evidence_spans,
                    explanation="Modifies an existing baseline requirement.",
                    impact_assessments=_assess_impacts(change_type="modified", req=fu),
                    approval_status="proposed",
                    proposed_requirement=merged_reqs[best_idx],
                )
            )
            continue

        # New added requirement
        new_id = next_req_id()
        added_req = fu.model_copy(update={"id": new_id})
        merged_reqs.append(added_req)
        changes.append(
            ScopeChangeItem(
                id=next_change_id(),
                requirement_id=new_id,
                previous_statement=None,
                proposed_statement=added_req.statement,
                change_type="added",
                baseline_evidence=[],
                follow_up_evidence=added_req.evidence_spans,
                explanation="New requirement introduced in follow-up message.",
                impact_assessments=_assess_impacts(change_type="added", req=added_req),
                approval_status="proposed",
                proposed_requirement=added_req,
            )
        )

    # Retained baseline items omitted from follow-up remain `unchanged`
    for base in validated_baseline:
        if base.id not in matched_baseline_ids:
            changes.append(
                ScopeChangeItem(
                    id=next_change_id(),
                    requirement_id=base.id,
                    previous_statement=base.statement,
                    proposed_statement=base.statement,
                    change_type="unchanged",
                    baseline_evidence=base.evidence_spans,
                    follow_up_evidence=[],
                    explanation="Omitted from follow-up; retained unchanged from baseline.",
                    impact_assessments=_assess_impacts(change_type="unchanged", req=base),
                    approval_status="proposed",
                )
            )

    # Aggregate unique impact summary
    impact_by_cat: dict[str, ImpactAssessmentItem] = {}
    for ch in changes:
        for imp in ch.impact_assessments:
            if imp.category not in impact_by_cat or imp.assessment != "No identified change":
                impact_by_cat[imp.category] = imp

    return changes, merged_reqs, conflicts, list(impact_by_cat.values())
