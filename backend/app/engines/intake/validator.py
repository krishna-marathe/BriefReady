"""Deterministic input validation distinguishing invalid, incomplete, and irrelevant inputs."""

import re
from enum import StrEnum

from pydantic import BaseModel, Field


class InputValidity(StrEnum):
    """Tri-state validation outcome."""

    INVALID = "invalid"
    VALID_INCOMPLETE = "valid_incomplete"
    POSSIBLY_IRRELEVANT = "possibly_irrelevant"
    VALID = "valid"


class InputValidationResult(BaseModel):
    """Structured result of validating raw pasted client input."""

    is_acceptable: bool
    validity: InputValidity
    quality_category: str | None = None
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    suggestions: list[str] = Field(default_factory=list)
    requires_user_confirmation: bool = False
    char_count: int = 0
    word_count: int = 0


_CONTROL_CHAR_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_REPEATED_CHAR_RE = re.compile(r"(.)\1{14,}")
_WORD_RE = re.compile(r"[^\W_]+", re.UNICODE)
_CONSONANT_MASH_RE = re.compile(r"\b[bcdfghjklmnpqrstvwxz]{7,}\b", re.IGNORECASE)

_KEYBOARD_MASH_RUNS = (
    "qwerty",
    "asdfg",
    "zxcvb",
    "qwertz",
    "azerty",
    "asdfjkl",
    "hjkl",
    "yuiop",
)

_TECH_ALLOWLIST = {
    "https",
    "http",
    "localhost",
    "postgresql",
    "graphql",
    "html",
    "css",
    "scss",
    "jsx",
    "tsx",
    "pdf",
    "docx",
    "api",
    "sdk",
    "jwt",
    "oauth",
    "mvp",
    "ui",
    "ux",
    "ios",
    "crm",
    "erp",
    "saas",
    "b2b",
    "b2c",
    "cms",
    "lms",
    "pos",
    "sso",
    "crud",
    "rbac",
    "sql",
    "nosql",
    "grpc",
    "nextjs",
    "fastapi",
    "typescript",
    "javascript",
}

_PLACEHOLDER_EXACT = {
    "test",
    "testing",
    "testing 123",
    "test 123",
    "sample",
    "sample text",
    "placeholder",
    "insert text here",
    "enter text here",
    "todo",
    "tbd",
    "foo bar",
    "foobar",
    "asdf",
    "12345",
    "123456",
    "none",
    "n/a",
    "na",
}

_GREETING_WORDS = {
    "hi",
    "hello",
    "hey",
    "helo",
    "hii",
    "hiii",
    "good",
    "morning",
    "afternoon",
    "evening",
    "night",
    "namaste",
    "namaskar",
    "greetings",
    "sir",
    "madam",
    "team",
    "there",
    "how",
    "are",
    "you",
    "bro",
    "dear",
}

_PROJECT_INTENT_HINTS = (
    "build",
    "create",
    "develop",
    "design",
    "make",
    "need",
    "want",
    "website",
    "web",
    "app",
    "application",
    "store",
    "shop",
    "ecommerce",
    "e-commerce",
    "page",
    "portal",
    "dashboard",
    "logo",
    "brand",
    "software",
    "api",
    "script",
    "campaign",
    "redesign",
    "feature",
    "booking",
    "project",
    "platform",
    "system",
    "mvp",
    "mobile",
    "ios",
    "android",
    "saas",
    "crm",
    "erp",
    "cms",
    "lms",
    "pos",
    "sso",
    "chatbot",
    "landing",
    "storefront",
    # Hinglish / Hindi / Marathi intent hints
    "chahiye",
    "banana",
    "banwana",
    "banvani",
    "karwana",
    "banao",
    "dukaan",
    "वेबसाइट",
    "अॅप",
    "ॲप",
    "बनवा",
    "बनवायची",
    "हवी",
    "पाहिजे",
    "डिझाइन",
    "डिजाइन",
    "लोगो",
    "दुकान",
    "प्रोजेक्ट",
    "सॉफ्टवेअर",
    "पोर्टल",
)


def _has_project_intent(stripped: str, lowered: str) -> bool:
    for hint in _PROJECT_INTENT_HINTS:
        if hint.isascii():
            if re.search(rf"\b{re.escape(hint)}\b", lowered):
                return True
        elif hint in stripped:
            return True
    return False


def _is_keyboard_mash(stripped: str, lowered: str, words: list[str], has_hint: bool) -> bool:
    if has_hint or not stripped.isascii():
        return False
    compact = re.sub(r"[^a-z]", "", lowered)
    if len(words) <= 4 and any(run in compact for run in _KEYBOARD_MASH_RUNS):
        return True
    if len(words) <= 3:
        for w in words:
            wl = w.lower()
            if wl in _TECH_ALLOWLIST:
                continue
            if _CONSONANT_MASH_RE.match(wl):
                return True
    return False


def validate_input(
    raw_text: object,
    *,
    max_chars: int = 20000,
    min_chars: int = 5,
) -> InputValidationResult:
    """Validate raw client request text without mutating it."""
    if not isinstance(raw_text, str):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="invalid_type",
            errors=["Project request must be a text string."],
        )

    if "\x00" in raw_text or _CONTROL_CHAR_RE.search(raw_text):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="invalid_characters",
            errors=["Input contains null bytes or unsupported control characters."],
            char_count=len(raw_text),
        )

    stripped = raw_text.strip()
    if not stripped:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="empty",
            errors=["Project request cannot be empty or whitespace-only."],
            suggestions=[
                "Paste the client's email, chat message, or notes describing what to build."
            ],
            char_count=len(raw_text),
        )

    if len(raw_text) > max_chars:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="too_long",
            errors=[f"Project request exceeds the maximum limit of {max_chars} characters."],
            suggestions=["Split very large documents or paste only the relevant scope sections."],
            char_count=len(raw_text),
        )

    words = _WORD_RE.findall(stripped)
    word_count = len(words)

    if len(stripped) < min_chars or word_count == 0:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="too_short",
            errors=["Project request is too short to contain meaningful text."],
            suggestions=[
                "Describe at least the deliverable or goal (e.g., 'Build a 3-page website')."
            ],
            char_count=len(raw_text),
            word_count=word_count,
        )

    lowered = stripped.lower()
    compact_no_space = re.sub(r"\s+", "", lowered)

    if _REPEATED_CHAR_RE.search(stripped) or (
        len(compact_no_space) >= 8 and len(set(compact_no_space)) <= 2
    ):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="repeated_characters",
            errors=["Input appears to contain meaningless repeated characters."],
            suggestions=["Replace repeated characters with an actual client project request."],
            char_count=len(raw_text),
            word_count=word_count,
        )

    if word_count >= 8 and len({w.lower() for w in words}) <= 1:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="placeholder_text",
            errors=["Input appears to be repetitive placeholder text."],
            suggestions=["Paste a real project description instead of repeated placeholder words."],
            char_count=len(raw_text),
            word_count=word_count,
        )

    normalized_phrase = " ".join(w.lower() for w in words)
    if (word_count <= 6 and normalized_phrase in _PLACEHOLDER_EXACT) or lowered.startswith(
        "lorem ipsum"
    ):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="placeholder_text",
            errors=["Input appears to be placeholder or test text without project requirements."],
            suggestions=[
                "Replace placeholder text with actual client deliverables, features, or goals."
            ],
            char_count=len(raw_text),
            word_count=word_count,
        )

    has_project_hint = _has_project_intent(stripped, lowered)

    if (
        not has_project_hint
        and word_count <= 6
        and all(w.lower() in _GREETING_WORDS for w in words)
    ):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="greeting_only",
            errors=["Input looks like a greeting without any project requirements."],
            suggestions=[
                "Add what the client wants built, designed, or delivered after the greeting."
            ],
            char_count=len(raw_text),
            word_count=word_count,
        )

    if _is_keyboard_mash(stripped, lowered, words, has_project_hint):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            quality_category="keyboard_mash",
            errors=["Input looks like accidental keyboard typing rather than a project request."],
            suggestions=["Enter a valid project description in any language."],
            char_count=len(raw_text),
            word_count=word_count,
        )

    if not has_project_hint:
        return InputValidationResult(
            is_acceptable=True,
            validity=InputValidity.POSSIBLY_IRRELEVANT,
            quality_category="insufficient_context",
            warnings=[
                "This text does not clearly mention a project, deliverable, or build request. "
                "Please confirm it is a client project request."
            ],
            suggestions=[
                "If this is a project name or unfamiliar language, confirm relevance to continue."
            ],
            requires_user_confirmation=True,
            char_count=len(raw_text),
            word_count=word_count,
        )

    if word_count < 6:
        return InputValidationResult(
            is_acceptable=True,
            validity=InputValidity.VALID_INCOMPLETE,
            quality_category="brief_request",
            warnings=["The request is very brief; many key project decisions are likely missing."],
            suggestions=[
                "You can analyze now, or add target pages, features, timeline, or budget if known."
            ],
            char_count=len(raw_text),
            word_count=word_count,
        )

    return InputValidationResult(
        is_acceptable=True,
        validity=InputValidity.VALID,
        quality_category="valid",
        char_count=len(raw_text),
        word_count=word_count,
    )
