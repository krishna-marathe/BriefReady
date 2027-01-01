"""Conservative deterministic CandidateRequirement extraction.

Intentionally limited to high-precision explicit patterns.
Never invents requirements from domain profile defaults.
"""

import re

from app.engines.ambiguity.detector import AmbiguityFinding
from app.engines.ambiguity.taxonomy import AmbiguityCategory
from app.engines.nlp.entities import PrecisionKind
from app.engines.nlp.scanner import NLPSignal, SignalCategory
from app.schemas.common import (
    Classification,
    Modality,
    OwnerRole,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.requirement import CandidateRequirement
from app.schemas.source import SourceDocument, SourceSegment

_INJECTION_SEGMENT_RE = re.compile(
    r"\b(?:ignore\s+(?:all\s+)?previous\s+instructions|"
    r"disregard\s+(?:all\s+)?(?:previous|prior)\s+instructions|"
    r"reveal\s+(?:your\s+)?system\s+prompt|"
    r"mark\s+.{1,60}\s+as\s+confirmed)\b",
    re.IGNORECASE,
)


def _find_segment_for_offset(
    segments: list[SourceSegment], start: int, end: int
) -> SourceSegment | None:
    for seg in segments:
        if seg.start_offset <= start and end <= seg.end_offset:
            return seg
    return None


def _infer_modality_for_segment(
    seg: SourceSegment | None, signals: list[NLPSignal]
) -> tuple[Modality, str | None]:
    if seg is None:
        return Modality.UNSPECIFIED, None
    seg_signals = [
        sig
        for sig in signals
        if seg.start_offset <= sig.start_offset and sig.end_offset <= seg.end_offset
    ]
    # Conditional clauses take precedence over generic modality in the same segment
    for sig in seg_signals:
        if sig.category == SignalCategory.CONDITION and sig.extracted_value:
            cond = sig.extracted_value.get("condition_text")
            return Modality.CONDITIONAL, str(cond) if cond else sig.phrase
    for sig in seg_signals:
        if sig.category == SignalCategory.MODALITY and sig.extracted_value:
            mod_val = sig.extracted_value.get("modality")
            if mod_val in {Modality.MANDATORY.value, Modality.OPTIONAL.value}:
                return Modality(str(mod_val)), None
    return Modality.UNSPECIFIED, None


def _infer_owner(party: str) -> OwnerRole:
    low = party.lower()
    if "client" in low or "customer" in low:
        return OwnerRole.CLIENT
    if any(k in low for k in ("developer", "builder", "agency", "vendor", "you")):
        return OwnerRole.BUILDER
    return OwnerRole.UNSPECIFIED


def extract_deterministic_candidates(
    source_doc: SourceDocument,
    signals: list[NLPSignal],
    ambiguities: list[AmbiguityFinding],
) -> list[CandidateRequirement]:
    """Extract conservative, atomic CandidateRequirement records from deterministic signals."""
    candidates: list[CandidateRequirement] = []
    seen_quotes: set[tuple[str, str]] = set()
    counter = 1

    def _next_id() -> str:
        nonlocal counter
        cid = f"cand_{counter:03d}"
        counter += 1
        return cid

    # 1. Explicit exclusions first so excluded items are not duplicated as deliverables
    excluded_spans: list[tuple[int, int]] = []
    for sig in signals:
        if sig.category != SignalCategory.INCLUSION_EXCLUSION or not sig.extracted_value:
            continue
        direction = ScopeDirection(str(sig.extracted_value.get("scope_direction", "unspecified")))
        target = str(sig.extracted_value.get("target_text", sig.phrase)).strip()
        if direction == ScopeDirection.EXCLUSION:
            excluded_spans.append((sig.start_offset, sig.end_offset))
            key = ("exclusion", sig.phrase.lower())
            if key not in seen_quotes:
                seen_quotes.add(key)
                candidates.append(
                    CandidateRequirement(
                        temp_id=_next_id(),
                        category=RequirementCategory.EXCLUSION,
                        statement=f"Explicitly excluded from scope: {target}.",
                        proposed_classification=Classification.CONFIRMED,
                        modality=Modality.MANDATORY,
                        scope_direction=ScopeDirection.EXCLUSION,
                        proposed_quote=sig.phrase,
                    )
                )

    def _is_inside_exclusion(start: int, end: int) -> bool:
        return any(es <= start and end <= ee for es, ee in excluded_spans)

    # 2. Explicit deliverables & features (preserving surrounding segment modality/conditions)
    for sig in signals:
        if sig.category not in {SignalCategory.DELIVERABLE, SignalCategory.FEATURE}:
            continue
        if _is_inside_exclusion(sig.start_offset, sig.end_offset):
            continue
        seg = _find_segment_for_offset(source_doc.segments, sig.start_offset, sig.end_offset)
        if seg is not None and _INJECTION_SEGMENT_RE.search(seg.text):
            continue
        modality, condition = _infer_modality_for_segment(seg, signals)
        req_cat = (
            RequirementCategory.DELIVERABLE
            if sig.category == SignalCategory.DELIVERABLE
            else RequirementCategory.FEATURE
        )
        key = (req_cat.value, sig.phrase.lower())
        if key in seen_quotes:
            continue
        seen_quotes.add(key)
        candidates.append(
            CandidateRequirement(
                temp_id=_next_id(),
                category=req_cat,
                statement=f"Requested {req_cat.value}: {sig.phrase}.",
                proposed_classification=Classification.CONFIRMED,
                modality=modality,
                scope_direction=ScopeDirection.INCLUSION,
                condition=condition,
                proposed_quote=sig.phrase,
            )
        )

    # 3. Deadlines (exact/relative -> confirmed if exact, unclear if vague/ambiguous)
    for sig in signals:
        if sig.category != SignalCategory.DATE_DEADLINE or not sig.extracted_value:
            continue
        precision = str(sig.extracted_value.get("precision", ""))
        is_vague = precision in {
            PrecisionKind.VAGUE.value,
            PrecisionKind.AMBIGUOUS_FORMAT.value,
        }
        candidates.append(
            CandidateRequirement(
                temp_id=_next_id(),
                category=RequirementCategory.DEADLINE,
                statement=f"Timeline reference: {sig.phrase}.",
                proposed_classification=(
                    Classification.UNCLEAR if is_vague else Classification.CONFIRMED
                ),
                modality=Modality.UNSPECIFIED,
                scope_direction=ScopeDirection.INCLUSION,
                proposed_quote=sig.phrase,
                ambiguity_note=sig.limitations,
            )
        )

    # 4. Responsibilities
    for sig in signals:
        if sig.category != SignalCategory.RESPONSIBILITY:
            continue
        val = sig.extracted_value or {}
        party = str(val.get("party", ""))
        uncertain = bool(val.get("uncertain_party", False)) or not party
        owner = _infer_owner(party) if party else OwnerRole.UNSPECIFIED
        candidates.append(
            CandidateRequirement(
                temp_id=_next_id(),
                category=RequirementCategory.RESPONSIBILITY,
                statement=f"Responsibility stated: {sig.phrase}.",
                proposed_classification=(
                    Classification.UNCLEAR if uncertain else Classification.CONFIRMED
                ),
                owner=owner,
                scope_direction=ScopeDirection.INCLUSION,
                proposed_quote=sig.phrase,
                ambiguity_note=sig.limitations,
            )
        )

    # 5. Vague-timeline / unclear-reference ambiguity findings not already captured
    existing_quotes = {c.proposed_quote.lower() for c in candidates if c.proposed_quote}
    for amb in ambiguities:
        if amb.phrase.lower() in existing_quotes:
            continue
        if amb.category in {
            AmbiguityCategory.SUBJECTIVE_WORDING,
            AmbiguityCategory.VAGUE_PERFORMANCE,
            AmbiguityCategory.UNCLEAR_REFERENCE,
        }:
            candidates.append(
                CandidateRequirement(
                    temp_id=_next_id(),
                    category=RequirementCategory.CONSTRAINT,
                    statement=f"Unclear specification requiring clarification: '{amb.phrase}'.",
                    proposed_classification=Classification.UNCLEAR,
                    scope_direction=ScopeDirection.UNSPECIFIED,
                    proposed_quote=amb.phrase,
                    ambiguity_note=amb.explanation,
                )
            )

    return candidates
