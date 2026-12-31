"""Deterministic date, deadline, budget, quantity, and range extraction."""

import re
from enum import StrEnum

from pydantic import BaseModel, Field


class PrecisionKind(StrEnum):
    """Precision of a detected numerical or temporal expression."""

    EXACT = "exact"
    UPPER_BOUND = "upper_bound"
    LOWER_BOUND = "lower_bound"
    APPROXIMATE = "approximate"
    RANGE = "range"
    AMBIGUOUS_FORMAT = "ambiguous_format"
    RELATIVE = "relative"
    VAGUE = "vague"


class ExtractedEntity(BaseModel):
    """Structured date, quantity, or budget signal preserving exact original values."""

    entity_type: str  # "date_deadline" | "quantity" | "budget"
    phrase: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    precision: PrecisionKind
    numeric_value: float | None = None
    max_value: float | None = None
    unit: str | None = None
    currency: str | None = None
    note: str | None = None


_NUMBER_WORDS: dict[str, int] = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "twelve": 12,
    "fifteen": 15,
    "twenty": 20,
}

_ISO_DATE_RE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
_NAMED_DATE_RE = re.compile(
    r"\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?|"
    r"\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?)\b",
    re.IGNORECASE,
)
_AMBIGUOUS_SLASH_DATE_RE = re.compile(r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b")
_RELATIVE_DEADLINE_RE = re.compile(
    r"\b(?:next\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|"
    r"this\s+(?:week|friday|month)|in\s+\d+\s+(?:days?|weeks?|months?)|"
    r"within\s+\d+\s+(?:days?|weeks?|months?)|by\s+(?:end\s+of\s+(?:week|month)|eod|eow))\b",
    re.IGNORECASE,
)
_VAGUE_DEADLINE_RE = re.compile(r"\b(?:asap|soon|quickly|right\s+away|urgently)\b", re.IGNORECASE)

_UPPER_BOUND_QTY_RE = re.compile(
    r"\b(?:up\s+to|at\s+most|max(?:imum)?(?:\s+of)?)\s+"
    r"(?P<num>\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)"
    r"[-\s]+(?P<unit>pages?|screens?|users?|products?|items?|revisions?|rounds?|hours?|days?|weeks?)\b",
    re.IGNORECASE,
)
_RANGE_QTY_RE = re.compile(
    r"\b(?P<min>\d+(?:\.\d+)?)\s*(?:-|to)\s*(?P<max>\d+(?:\.\d+)?)\s+"
    r"(?P<unit>pages?|screens?|users?|products?|items?|revisions?|rounds?|hours?|days?|weeks?)\b",
    re.IGNORECASE,
)
_APPROX_QTY_RE = re.compile(
    r"\b(?:around|about|approx(?:imately)?|roughly)\s+"
    r"(?P<num>\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)"
    r"[-\s]+(?P<unit>pages?|screens?|users?|products?|items?|revisions?|rounds?|hours?|days?|weeks?)\b",
    re.IGNORECASE,
)
_EXACT_QTY_RE = re.compile(
    r"\b(?P<num>\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)"
    r"[-\s]+(?P<unit>pages?|screens?|users?|products?|items?|revisions?|rounds?|hours?|days?|weeks?)\b",
    re.IGNORECASE,
)

_BUDGET_RE = re.compile(
    r"(?:(?P<sym>[$€£₹])\s*(?P<amt1>\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?P<suffix1>[kKmM]))?|"
    r"\b(?P<amt2>\d[\d,]*(?:\.\d{1,2})?)\s*(?P<suffix2>[kKmM])?\s*(?P<code1>USD|EUR|GBP|INR)\b)",
    re.IGNORECASE,
)


def _parse_num(token: str) -> float:
    low = token.lower()
    if low in _NUMBER_WORDS:
        return float(_NUMBER_WORDS[low])
    return float(token.replace(",", ""))


def extract_entities(raw_text: str) -> list[ExtractedEntity]:
    """Extract dates, deadlines, quantities, ranges, and budgets without fabricating precision."""
    entities: list[ExtractedEntity] = []
    occupied_spans: list[tuple[int, int]] = []

    def _overlaps(start: int, end: int) -> bool:
        return any(not (end <= s or start >= e) for s, e in occupied_spans)

    def _add(entity: ExtractedEntity) -> None:
        occupied_spans.append((entity.start_offset, entity.end_offset))
        entities.append(entity)

    # 1. Dates & Deadlines
    for m in _ISO_DATE_RE.finditer(raw_text):
        _add(
            ExtractedEntity(
                entity_type="date_deadline",
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                precision=PrecisionKind.EXACT,
            )
        )

    for m in _NAMED_DATE_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="date_deadline",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.EXACT,
                )
            )

    for m in _AMBIGUOUS_SLASH_DATE_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="date_deadline",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.AMBIGUOUS_FORMAT,
                    note="Numeric date format (DD/MM vs MM/DD) requires confirmation.",
                )
            )

    for m in _RELATIVE_DEADLINE_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="date_deadline",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.RELATIVE,
                    note="Relative deadline preserved verbatim without fabricating calendar date.",
                )
            )

    for m in _VAGUE_DEADLINE_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="date_deadline",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.VAGUE,
                    note="Vague urgency expression; no specific deadline stated.",
                )
            )

    # 2. Budgets
    for m in _BUDGET_RE.finditer(raw_text):
        if _overlaps(m.start(), m.end()):
            continue
        raw_amt = m.group("amt1") or m.group("amt2") or "0"
        suffix = (m.group("suffix1") or m.group("suffix2") or "").lower()
        val = float(raw_amt.replace(",", ""))
        if suffix == "k":
            val *= 1_000
        elif suffix == "m":
            val *= 1_000_000
        currency = m.group("sym") or (m.group("code1").upper() if m.group("code1") else None)
        _add(
            ExtractedEntity(
                entity_type="budget",
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                precision=PrecisionKind.EXACT,
                numeric_value=val,
                currency=currency,
            )
        )

    # 3. Quantities (upper bound, range, approx, exact - order matters!)
    for m in _UPPER_BOUND_QTY_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="quantity",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.UPPER_BOUND,
                    max_value=_parse_num(m.group("num")),
                    unit=m.group("unit").lower(),
                    note="Upper bound limit, not an exact requirement.",
                )
            )

    for m in _RANGE_QTY_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="quantity",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.RANGE,
                    numeric_value=float(m.group("min")),
                    max_value=float(m.group("max")),
                    unit=m.group("unit").lower(),
                )
            )

    for m in _APPROX_QTY_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="quantity",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.APPROXIMATE,
                    numeric_value=_parse_num(m.group("num")),
                    unit=m.group("unit").lower(),
                )
            )

    for m in _EXACT_QTY_RE.finditer(raw_text):
        if not _overlaps(m.start(), m.end()):
            _add(
                ExtractedEntity(
                    entity_type="quantity",
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    precision=PrecisionKind.EXACT,
                    numeric_value=_parse_num(m.group("num")),
                    unit=m.group("unit").lower(),
                )
            )

    entities.sort(key=lambda e: (e.start_offset, e.end_offset))
    return entities
