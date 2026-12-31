"""Clause-level scope inclusion and exclusion detector."""

import re

from pydantic import BaseModel, Field

from app.schemas.common import ScopeDirection


class ScopeClauseSignal(BaseModel):
    """Detected inclusion or exclusion clause with exact offsets."""

    scope_direction: ScopeDirection
    phrase: str
    target_text: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    needs_scope_review: bool = False


# Split clauses on 'but', 'however', semicolons, newlines, commas not inside numbers,
# or sentence-ending punctuation followed by whitespace/end.
_CLAUSE_SPLIT_RE = re.compile(
    r"(?:\bbut\b|\bhowever\b|[;!\?\n]|(?<!\d),(?!\d)|\.(?=\s|$))",
    re.IGNORECASE,
)

_EXCLUSION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(
        r"\b(?:do\s+not\s+include|don't\s+include|no|without|exclude|excluding)\s+"
        r"(?P<target>[A-Za-z0-9][A-Za-z0-9\s/-]{1,60}?)(?:\s+(?:required|needed))?$",
        re.IGNORECASE,
    ),
    re.compile(
        r"^(?P<target>[A-Za-z0-9][A-Za-z0-9\s/-]{1,60}?)\s+"
        r"(?:is|are)\s+(?:out\s+of\s+scope|outside\s+scope|"
        r"not\s+(?:required|needed|included|part\s+of\s+(?:this\s+)?(?:project|scope)))$",
        re.IGNORECASE,
    ),
]

_INCLUSION_PATTERN = re.compile(
    r"\b(?:include|including|with|add|must\s+have|needs?\s+(?:a|an)?)\s+"
    r"(?P<target>[A-Za-z0-9][A-Za-z0-9$.,\s/-]{1,60})$",
    re.IGNORECASE,
)


def detect_scope_clauses(raw_text: str) -> list[ScopeClauseSignal]:
    """Split text into clauses and resolve inclusion/exclusion without inverting scope."""
    signals: list[ScopeClauseSignal] = []

    # Iterate clause spans delimited by commas, semicolons, newlines, 'but', 'however'
    last_end = 0
    clause_spans: list[tuple[int, int]] = []
    for sep in _CLAUSE_SPLIT_RE.finditer(raw_text):
        clause_spans.append((last_end, sep.start()))
        last_end = sep.end()
    clause_spans.append((last_end, len(raw_text)))

    for c_start, c_end in clause_spans:
        # Trim whitespace and trailing punctuation
        while c_start < c_end and raw_text[c_start].isspace():
            c_start += 1
        while c_end > c_start and (raw_text[c_end - 1].isspace() or raw_text[c_end - 1] in ".!?"):
            c_end -= 1
        if c_start >= c_end:
            continue

        clause = raw_text[c_start:c_end]
        matched_exclusion = False

        for pat in _EXCLUSION_PATTERNS:
            m = pat.search(clause)
            if m:
                target = m.group("target").strip()
                signals.append(
                    ScopeClauseSignal(
                        scope_direction=ScopeDirection.EXCLUSION,
                        phrase=clause,
                        target_text=target,
                        start_offset=c_start,
                        end_offset=c_end,
                    )
                )
                matched_exclusion = True
                break

        if matched_exclusion:
            continue

        m_inc = _INCLUSION_PATTERN.search(clause)
        if m_inc:
            target = m_inc.group("target").strip()
            signals.append(
                ScopeClauseSignal(
                    scope_direction=ScopeDirection.INCLUSION,
                    phrase=clause,
                    target_text=target,
                    start_offset=c_start,
                    end_offset=c_end,
                )
            )

    return signals
