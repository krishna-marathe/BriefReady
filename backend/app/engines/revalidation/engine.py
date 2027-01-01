"""Deterministic + evidence-grounded requirement transition & contradiction engine (Phase 5B)."""

import re

from app.schemas.analysis import AnalysisResult, RequirementTransition
from app.schemas.clarification import ClientReplyRecord
from app.schemas.common import Classification, EvidenceOrigin, RequirementCategory, ScopeDirection
from app.schemas.requirement import Conflict, Requirement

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
}


def _topic_tokens(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9]+", text.lower()))
    return {t for t in tokens if len(t) > 2 and t not in _STOPWORDS}


def _matches_missing_field(req: Requirement, field_key: str) -> bool:
    key = field_key.lower()
    stmt = req.statement.lower()
    if key in {"timeline", "deadline", "launch_date"}:
        return req.category == RequirementCategory.DEADLINE
    if key == "budget":
        return req.category == RequirementCategory.CONSTRAINT and any(
            w in stmt for w in ("budget", "cost", "price", "$", "usd", "inr", "eur")
        )
    if key in {"content_ownership", "hosting", "responsibilities", "brand_assets"}:
        return req.category == RequirementCategory.RESPONSIBILITY or key.split("_")[0] in stmt
    if key == "acceptance_criteria":
        return any(w in stmt for w in ("acceptance", "sign-off", "signoff", "criteria", "qa"))
    if key == "required_pages":
        return "page" in stmt
    return bool(_topic_tokens(key.replace("_", " ")) & _topic_tokens(stmt))


def merge_revalidated_requirements(
    *,
    previous: AnalysisResult,
    reply_requirements: list[tuple[ClientReplyRecord, Requirement]],
) -> tuple[list[Requirement], list[Conflict], list[RequirementTransition]]:
    """Merge verified reply requirements into previous requirements without losing provenance.

    - Never silently overwrites existing confirmed scope on contradiction; surfaces a Conflict
      and downgrades the affected requirement to `unclear`.
    - Transitions `unclear` -> `confirmed` or `missing` -> `confirmed` only when the reply
      requirement is `confirmed` with verified `CLIENT_CLARIFICATION` evidence.
    """
    updated_reqs: list[Requirement] = [r.model_copy(deep=True) for r in previous.requirements]
    conflicts: list[Conflict] = [c.model_copy(deep=True) for c in previous.conflicts]
    transitions: list[RequirementTransition] = []

    next_req_num = len(updated_reqs) + 1
    trans_num = 1

    def next_req_id() -> str:
        nonlocal next_req_num
        val = f"req_{next_req_num:03d}"
        next_req_num += 1
        return val

    def next_trans_id() -> str:
        nonlocal trans_num
        val = f"tr_{trans_num:03d}"
        trans_num += 1
        return val

    linked_req_ids_by_reply: dict[str, set[str]] = {}
    q_map = {q.id: q for q in [*previous.questions, *previous.secondary_questions]}
    for reply, _ in reply_requirements:
        if reply.id not in linked_req_ids_by_reply:
            linked_ids: set[str] = set()
            for qid in reply.related_question_ids:
                q = q_map.get(qid)
                if q:
                    linked_ids.update(q.linked_item_ids)
            linked_req_ids_by_reply[reply.id] = linked_ids

    for reply, rep_req in reply_requirements:
        rep_req_tagged = rep_req.model_copy(
            update={
                "evidence_origin": EvidenceOrigin.CLIENT_CLARIFICATION,
            }
        )
        rep_tokens = _topic_tokens(rep_req_tagged.statement)
        linked_ids = linked_req_ids_by_reply.get(reply.id, set())

        # 1. Check for contradiction with existing requirements
        contradicted = False
        for idx, existing in enumerate(updated_reqs):
            ex_tokens = _topic_tokens(existing.statement)
            overlap = rep_tokens & ex_tokens
            opposite_scope = (
                existing.scope_direction != ScopeDirection.UNSPECIFIED
                and rep_req_tagged.scope_direction != ScopeDirection.UNSPECIFIED
                and existing.scope_direction != rep_req_tagged.scope_direction
            )
            conflicting_deadline = (
                existing.category == RequirementCategory.DEADLINE
                and rep_req_tagged.category == RequirementCategory.DEADLINE
                and existing.classification == Classification.CONFIRMED
                and rep_req_tagged.classification == Classification.CONFIRMED
                and existing.statement.lower() != rep_req_tagged.statement.lower()
            )
            if (overlap and opposite_scope) or conflicting_deadline:
                contradicted = True
                prev_cls = existing.classification
                prev_stmt = existing.statement
                updated_reqs[idx] = existing.model_copy(
                    update={
                        "classification": Classification.UNCLEAR,
                        "ambiguity_reason": (
                            f"Contradicted by client reply ({reply.id}): {rep_req_tagged.statement}"
                        ),
                    }
                )
                new_id = next_req_id()
                new_rec = rep_req_tagged.model_copy(
                    update={
                        "id": new_id,
                        "classification": Classification.UNCLEAR,
                        "ambiguity_reason": (
                            f"Conflicts with existing requirement {existing.id}: {prev_stmt}"
                        ),
                    }
                )
                updated_reqs.append(new_rec)

                ev_spans = [
                    *(existing.evidence_spans[:1]),
                    *(rep_req_tagged.evidence_spans[:1]),
                ]
                if len(ev_spans) >= 2:
                    conflicts.append(
                        Conflict(
                            id=f"conf_{len(conflicts) + 1:03d}",
                            summary=f"Reply {reply.id} conflicts with {existing.id}",
                            explanation=(
                                f"Existing '{prev_stmt}' conflicts with client reply "
                                f"'{rep_req_tagged.statement}'."
                            ),
                            related_requirement_ids=[existing.id, new_id],
                            evidence_spans=ev_spans,
                        )
                    )
                transitions.append(
                    RequirementTransition(
                        id=next_trans_id(),
                        change_type="contradiction",
                        requirement_id=existing.id,
                        previous_statement=prev_stmt,
                        proposed_statement=rep_req_tagged.statement,
                        previous_classification=prev_cls,
                        proposed_classification=Classification.UNCLEAR,
                        supporting_evidence=rep_req_tagged.evidence_spans,
                        reply_id=reply.id,
                        explanation=(
                            f"Client reply contradicts '{prev_stmt}'; held as Unclear for review."
                        ),
                    )
                )
                break

        if contradicted:
            continue

        # 2. Check if this resolves an existing Unclear requirement
        resolved_existing = False
        if rep_req_tagged.classification == Classification.CONFIRMED:
            for idx, existing in enumerate(updated_reqs):
                if existing.classification != Classification.UNCLEAR:
                    continue
                same_category = existing.category == rep_req_tagged.category
                ex_tokens = _topic_tokens(existing.statement)
                is_linked = existing.id in linked_ids
                if same_category and (is_linked or bool(rep_tokens & ex_tokens)):
                    prev_stmt = existing.statement
                    merged_spans = [*existing.evidence_spans, *rep_req_tagged.evidence_spans]
                    updated_reqs[idx] = existing.model_copy(
                        update={
                            "statement": rep_req_tagged.statement,
                            "classification": Classification.CONFIRMED,
                            "modality": rep_req_tagged.modality,
                            "condition": rep_req_tagged.condition,
                            "scope_direction": rep_req_tagged.scope_direction,
                            "evidence_spans": merged_spans,
                            "evidence_origin": EvidenceOrigin.CLIENT_CLARIFICATION,
                            "ambiguity_reason": None,
                            "vague_terms": [],
                        }
                    )
                    transitions.append(
                        RequirementTransition(
                            id=next_trans_id(),
                            change_type="resolved",
                            requirement_id=existing.id,
                            previous_statement=prev_stmt,
                            proposed_statement=rep_req_tagged.statement,
                            previous_classification=Classification.UNCLEAR,
                            proposed_classification=Classification.CONFIRMED,
                            supporting_evidence=rep_req_tagged.evidence_spans,
                            reply_id=reply.id,
                            explanation=(
                                f"Clarified via verified client reply ({reply.source_type})."
                            ),
                        )
                    )
                    resolved_existing = True
                    break

        if resolved_existing:
            continue

        # 3. Check if this resolves a MissingDecision -> Confirmed
        matched_gap = next(
            (
                m
                for m in previous.missing_decisions
                if _matches_missing_field(rep_req_tagged, m.field_key)
                or m.id in linked_ids
            ),
            None,
        )
        # Avoid adding exact duplicate statements
        already_exists = any(
            existing.statement.lower() == rep_req_tagged.statement.lower()
            for existing in updated_reqs
        )
        if already_exists:
            continue

        new_id = next_req_id()
        new_req = rep_req_tagged.model_copy(update={"id": new_id})
        updated_reqs.append(new_req)

        if matched_gap and new_req.classification == Classification.CONFIRMED:
            transitions.append(
                RequirementTransition(
                    id=next_trans_id(),
                    change_type="resolved",
                    requirement_id=new_id,
                    previous_statement=f"Missing: {matched_gap.label}",
                    proposed_statement=new_req.statement,
                    previous_classification=Classification.MISSING,
                    proposed_classification=Classification.CONFIRMED,
                    supporting_evidence=new_req.evidence_spans,
                    reply_id=reply.id,
                    explanation=f"Resolved missing '{matched_gap.label}' from client reply.",
                )
            )
        else:
            transitions.append(
                RequirementTransition(
                    id=next_trans_id(),
                    change_type="new_requirement",
                    requirement_id=new_id,
                    previous_statement=None,
                    proposed_statement=new_req.statement,
                    previous_classification=None,
                    proposed_classification=new_req.classification,
                    supporting_evidence=new_req.evidence_spans,
                    reply_id=reply.id,
                    explanation=f"Extracted from client reply ({reply.source_type}).",
                )
            )

    return updated_reqs, conflicts, transitions
