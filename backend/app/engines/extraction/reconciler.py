"""Hybrid reconciliation of Phase 2 deterministic and Phase 3 AI candidates."""

import re

from pydantic import BaseModel, Field

from app.schemas.common import Classification, Modality, ScopeDirection
from app.schemas.requirement import CandidateRequirement


class ReconciliationConflict(BaseModel):
    """Potential conflict detected between two candidates on the same topic."""

    topic: str
    candidate_ids: list[str]
    reason: str


class ReconciliationResult(BaseModel):
    """Merged candidate list with provenance and conflict notes."""

    candidates: list[CandidateRequirement] = Field(default_factory=list)
    duplicates_removed: int = 0
    conflicts: list[ReconciliationConflict] = Field(default_factory=list)


_NON_ALNUM_RE = re.compile(r"[^a-z0-9\s]+")


def _norm_quote(quote: str | None) -> str:
    if not quote:
        return ""
    return _NON_ALNUM_RE.sub(" ", quote.lower()).strip()


def _is_equivalent(a: CandidateRequirement, b: CandidateRequirement) -> bool:
    """Return True when two candidates share category, classification, scope, and quote."""
    if a.category != b.category:
        return False
    # Never merge confirmed and unclear aspects into one item
    if a.proposed_classification != b.proposed_classification:
        return False
    # Never merge inclusion with exclusion
    if a.scope_direction != b.scope_direction:
        return False

    qa = _norm_quote(a.proposed_quote)
    qb = _norm_quote(b.proposed_quote)
    if not qa or not qb:
        return False
    if qa == qb:
        return True
    # Subsumption: generic deterministic quote ("website", "contact form") inside richer AI quote
    shorter, longer = (qa, qb) if len(qa) <= len(qb) else (qb, qa)
    return bool(re.search(rf"\b{re.escape(shorter)}\b", longer))


def _pick_more_precise(det: CandidateRequirement, ai: CandidateRequirement) -> CandidateRequirement:
    """Preserve deterministic conditions/exclusions while keeping richer AI statement."""
    condition = det.condition or ai.condition
    modality = det.modality if det.modality != Modality.UNSPECIFIED else ai.modality
    owner = det.owner if det.owner.value != "unspecified" else ai.owner
    ambiguity_note = det.ambiguity_note or ai.ambiguity_note
    # Keep deterministic statement if AI is shorter; otherwise keep richer AI statement
    use_ai = len(ai.statement) >= len(det.statement)
    statement = ai.statement if use_ai else det.statement
    proposed_quote = ai.proposed_quote if use_ai and ai.proposed_quote else det.proposed_quote
    return det.model_copy(
        update={
            "statement": statement,
            "proposed_quote": proposed_quote,
            "modality": modality,
            "condition": condition,
            "owner": owner,
            "ambiguity_note": ambiguity_note,
        }
    )


def reconcile_candidates(
    deterministic_candidates: list[CandidateRequirement],
    ai_candidates: list[CandidateRequirement],
) -> ReconciliationResult:
    """Reconcile deterministic and AI candidates without bypassing the EvidenceGate."""
    merged: list[CandidateRequirement] = list(deterministic_candidates)
    duplicates_removed = 0
    conflicts: list[ReconciliationConflict] = []

    for ai_cand in ai_candidates:
        matched_idx: int | None = None
        for idx, existing in enumerate(merged):
            if _is_equivalent(existing, ai_cand):
                matched_idx = idx
                break

            # If a generic deterministic INCLUSION quote ("booking") is inside an AI EXCLUSION
            # quote ("remove booking"), drop the false-positive deterministic inclusion.
            q_ex = _norm_quote(existing.proposed_quote)
            q_ai = _norm_quote(ai_cand.proposed_quote)
            if (
                existing.temp_id.startswith("cand_")
                and existing.scope_direction == ScopeDirection.INCLUSION
                and ai_cand.scope_direction == ScopeDirection.EXCLUSION
                and q_ex
                and q_ai
                and re.search(rf"\b{re.escape(q_ex)}\b", q_ai)
            ):
                merged[idx] = ai_cand
                matched_idx = idx
                break

            # Detect opposing scope_direction on the exact same normalized quote
            if (
                _norm_quote(existing.proposed_quote)
                and _norm_quote(existing.proposed_quote) == _norm_quote(ai_cand.proposed_quote)
                and {existing.scope_direction, ai_cand.scope_direction}
                == {ScopeDirection.INCLUSION, ScopeDirection.EXCLUSION}
            ):
                conflicts.append(
                    ReconciliationConflict(
                        topic=existing.proposed_quote or existing.statement,
                        candidate_ids=[existing.temp_id, ai_cand.temp_id],
                        reason="Opposing inclusion/exclusion interpretations for the same quote.",
                    )
                )

        if matched_idx is not None:
            merged[matched_idx] = _pick_more_precise(merged[matched_idx], ai_cand)
            duplicates_removed += 1
        else:
            # Ensure AI candidates cannot silently merge confirmed + unclear
            if (
                ai_cand.proposed_classification == Classification.CONFIRMED
                and ai_cand.ambiguity_note
            ):
                ai_cand = ai_cand.model_copy(
                    update={"proposed_classification": Classification.UNCLEAR}
                )
            merged.append(ai_cand)

    return ReconciliationResult(
        candidates=merged,
        duplicates_removed=duplicates_removed,
        conflicts=conflicts,
    )
