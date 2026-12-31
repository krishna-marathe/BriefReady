"""Conservative deterministic consistency checks between claims and source evidence."""

import re

from pydantic import BaseModel, Field

from app.engines.nlp.entities import extract_entities
from app.engines.nlp.modality import detect_modality_signals
from app.engines.nlp.scope import detect_scope_clauses
from app.schemas.common import Modality, OwnerRole, ScopeDirection
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import CandidateRequirement
from app.schemas.source import SourceDocument

_NUMBER_WORDS = {
    "zero": 0.0,
    "one": 1.0,
    "two": 2.0,
    "three": 3.0,
    "four": 4.0,
    "five": 5.0,
    "six": 6.0,
    "seven": 7.0,
    "eight": 8.0,
    "nine": 9.0,
    "ten": 10.0,
    "twelve": 12.0,
    "fifteen": 15.0,
    "twenty": 20.0,
}
_NUM_TOKEN_RE = re.compile(
    r"\b(?:\d+(?:\.\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)\b",
    re.IGNORECASE,
)


class ConsistencyCheckResult(BaseModel):
    """Outcome of deterministic claim-vs-evidence consistency checks."""

    is_consistent: bool
    reason_codes: list[str] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)
    rule_ids: list[str] = Field(default_factory=list)


def _extract_numbers(text: str) -> set[float]:
    values: set[float] = set()
    for token in _NUM_TOKEN_RE.findall(text):
        low = token.lower()
        values.add(_NUMBER_WORDS[low] if low in _NUMBER_WORDS else float(low))
    return values


def _context_window_for_span(doc: SourceDocument, span: EvidenceSpan) -> str:
    for seg in doc.segments:
        if seg.start_offset <= span.start_offset and span.end_offset <= seg.end_offset:
            return seg.text
    return span.quote


def check_candidate_consistency(
    candidate: CandidateRequirement,
    evidence_spans: list[EvidenceSpan],
    source_doc: SourceDocument,
) -> ConsistencyCheckResult:
    """Compare candidate claim against its verified evidence spans and local context."""
    codes: list[str] = []
    reasons: list[str] = []
    rules: list[str] = []

    if not evidence_spans:
        return ConsistencyCheckResult(is_consistent=True)

    combined_context = " ".join(_context_window_for_span(source_doc, s) for s in evidence_spans)

    # 1. Altered numerical values
    src_nums = _extract_numbers(combined_context)
    claim_nums = _extract_numbers(candidate.statement)
    if src_nums and claim_nums and not claim_nums.issubset(src_nums):
        codes.append("ALTERED_QUANTITY_OR_NUMBER")
        reasons.append(
            f"Candidate statement numbers {sorted(claim_nums)} do not match "
            f"source numbers {sorted(src_nums)}."
        )
        rules.append("consistency.numbers")

    # 2. Unsupported dates (e.g. source says ASAP/soon, candidate invents ISO/named date)
    claim_dates = [
        e for e in extract_entities(candidate.statement) if e.entity_type == "date_deadline"
    ]
    src_dates = [
        e for e in extract_entities(combined_context) if e.entity_type == "date_deadline"
    ]
    src_date_phrases = {d.phrase.lower() for d in src_dates}
    for cd in claim_dates:
        if cd.phrase.lower() not in src_date_phrases:
            codes.append("UNSUPPORTED_DATE")
            reasons.append(
                f"Candidate introduces date/deadline '{cd.phrase}' not present in source."
            )
            rules.append("consistency.dates")

    # 3. Reversed inclusion/exclusion
    scope_clauses = detect_scope_clauses(combined_context)
    has_exclusion_in_quote = any(
        sc.scope_direction == ScopeDirection.EXCLUSION
        and (
            sc.target_text.lower() in candidate.statement.lower()
            or (
                candidate.proposed_quote
                and sc.target_text.lower() in candidate.proposed_quote.lower()
            )
        )
        for sc in scope_clauses
    )
    if has_exclusion_in_quote and candidate.scope_direction == ScopeDirection.INCLUSION:
        codes.append("REVERSED_SCOPE_DIRECTION")
        reasons.append("Candidate marks an explicitly excluded item as an inclusion.")
        rules.append("consistency.scope_inversion")

    # 4. Modality & condition preservation
    src_modalities = detect_modality_signals(combined_context)
    for mod in src_modalities:
        if mod.modality == Modality.OPTIONAL and candidate.modality == Modality.MANDATORY:
            codes.append("OPTIONAL_CONVERTED_TO_MANDATORY")
            reasons.append(
                f"Source uses optional phrasing ('{mod.phrase}') but candidate claims mandatory."
            )
            rules.append("consistency.modality_upgrade")
        if mod.modality == Modality.CONDITIONAL and candidate.modality != Modality.CONDITIONAL:
            codes.append("MISSING_CONDITION")
            reasons.append(
                f"Source states a condition ('{mod.phrase}') that was dropped by candidate."
            )
            rules.append("consistency.condition_dropped")

    # 5. Reversed responsibility assignment
    low_ctx = combined_context.lower()
    if (
        ("client will" in low_ctx or "by the client" in low_ctx or "client must" in low_ctx)
        and candidate.owner == OwnerRole.BUILDER
    ):
        codes.append("REVERSED_RESPONSIBILITY")
        reasons.append("Source assigns responsibility to client, but candidate assigns builder.")
        rules.append("consistency.responsibility")
    elif (
        ("developer will" in low_ctx or "developer must" in low_ctx or "builder will" in low_ctx)
        and candidate.owner == OwnerRole.CLIENT
    ):
        codes.append("REVERSED_RESPONSIBILITY")
        reasons.append("Source assigns responsibility to builder, but candidate assigns client.")
        rules.append("consistency.responsibility")

    return ConsistencyCheckResult(
        is_consistent=len(codes) == 0,
        reason_codes=codes,
        reasons=reasons,
        rule_ids=rules,
    )
