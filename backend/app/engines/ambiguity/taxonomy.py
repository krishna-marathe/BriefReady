"""Structured ambiguity taxonomy and conservative rule definitions."""

import re
from enum import StrEnum


class AmbiguityCategory(StrEnum):
    """Categories of ambiguous or underspecified client wording."""

    SUBJECTIVE_WORDING = "subjective_wording"
    VAGUE_PERFORMANCE = "vague_performance"
    VAGUE_TIMELINE = "vague_timeline"
    VAGUE_QUANTITY = "vague_quantity"
    UNCLEAR_REFERENCE = "unclear_reference"


AMBIGUITY_RULES: list[tuple[AmbiguityCategory, re.Pattern[str], str]] = [
    (
        AmbiguityCategory.SUBJECTIVE_WORDING,
        re.compile(
            r"\b(?:modern|simple|beautiful|professional|premium|attractive|"
            r"clean|sleek|minimalist|intuitive|nice|"
            r"achha|accha|sundar|badhiya|mast|chhaan|shandar)\b|"
            r"(?:आकर्षक|सुंदर|छान|चांगले|मस्त|अच्छा|बढ़िया)",
            re.IGNORECASE,
        ),
        "Subjective aesthetic or design term without concrete visual references or criteria.",
    ),
    (
        AmbiguityCategory.VAGUE_PERFORMANCE,
        re.compile(
            r"\b(?:fast|scalable|secure|user-friendly|high-performing|robust|seamless)\b",
            re.IGNORECASE,
        ),
        "Vague quality or performance term without measurable targets or thresholds.",
    ),
    (
        AmbiguityCategory.VAGUE_TIMELINE,
        re.compile(
            r"\b(?:asap|quickly|soon|right\s+away|urgently|"
            r"jaldi|jald\s+se\s+jald|turant|lavkar)\b|"
            r"(?:लवकर|लवकरात\s+लवकर|जल्दी|तुरंत)",
            re.IGNORECASE,
        ),
        "Vague timeline expression; no concrete date or delivery window is specified.",
    ),
    (
        AmbiguityCategory.VAGUE_QUANTITY,
        re.compile(
            r"\b(?:few|several|many|some|various|multiple|a\s+couple\s+of|"
            r"kuch|thoda|bahut|zyada)\b|"
            r"(?:काही|थोडे|खूप|कुछ|थोड़ा|बहुत)",
            re.IGNORECASE,
        ),
        "Imprecise quantity without an exact count or bounded range.",
    ),
    (
        AmbiguityCategory.UNCLEAR_REFERENCE,
        re.compile(
            r"\b(?:like\s+the\s+existing\s+(?:website|site|app|system|portal)|"
            r"similar\s+to\s+the\s+previous\s+(?:design|version|site|app)|"
            r"same\s+as\s+(?:discussed|before|last\s+time)|"
            r"as\s+discussed(?:\s+earlier|\s+previously)?)\b",
            re.IGNORECASE,
        ),
        "References external or prior context not provided in the request.",
    ),
]

# Contexts where a normally vague word is part of a concrete proper noun or technical term
TECHNICAL_ALLOWLIST_RE = re.compile(
    r"\b(?:FastAPI|Fastly|FastText|SimpleJWT|SimpleMDE|Clean\s+Architecture)\b",
    re.IGNORECASE,
)
