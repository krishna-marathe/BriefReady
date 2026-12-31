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
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    requires_user_confirmation: bool = False
    char_count: int = 0
    word_count: int = 0


_CONTROL_CHAR_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_REPEATED_CHAR_RE = re.compile(r"(.)\1{24,}")
_WORD_RE = re.compile(r"[^\W_]+", re.UNICODE)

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
)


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
            errors=["Project request must be a text string."],
        )

    if "\x00" in raw_text or _CONTROL_CHAR_RE.search(raw_text):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            errors=["Input contains null bytes or unsupported control characters."],
            char_count=len(raw_text),
        )

    stripped = raw_text.strip()
    if not stripped:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            errors=["Project request cannot be empty or whitespace-only."],
            char_count=len(raw_text),
        )

    if len(raw_text) > max_chars:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            errors=[f"Project request exceeds the maximum limit of {max_chars} characters."],
            char_count=len(raw_text),
        )

    words = _WORD_RE.findall(stripped)
    word_count = len(words)

    if len(stripped) < min_chars or word_count == 0:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            errors=["Project request is too short to contain meaningful text."],
            char_count=len(raw_text),
            word_count=word_count,
        )

    if _REPEATED_CHAR_RE.search(stripped):
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            errors=["Input appears to contain excessively repetitive characters."],
            char_count=len(raw_text),
            word_count=word_count,
        )

    # Check if words are overwhelmingly identical (e.g. "test test test test test test")
    if word_count >= 8 and len({w.lower() for w in words}) <= 1:
        return InputValidationResult(
            is_acceptable=False,
            validity=InputValidity.INVALID,
            errors=["Input appears to be repetitive placeholder text."],
            char_count=len(raw_text),
            word_count=word_count,
        )

    lowered = stripped.lower()
    has_project_hint = any(
        re.search(rf"\b{re.escape(hint)}\b", lowered) for hint in _PROJECT_INTENT_HINTS
    )

    if not has_project_hint:
        return InputValidationResult(
            is_acceptable=True,
            validity=InputValidity.POSSIBLY_IRRELEVANT,
            warnings=[
                "This text does not clearly mention a project, deliverable, or build request. "
                "Please confirm it is a client project request."
            ],
            requires_user_confirmation=True,
            char_count=len(raw_text),
            word_count=word_count,
        )

    if word_count < 6:
        return InputValidationResult(
            is_acceptable=True,
            validity=InputValidity.VALID_INCOMPLETE,
            warnings=[
                "The request is very brief; many key project decisions are likely missing."
            ],
            char_count=len(raw_text),
            word_count=word_count,
        )

    return InputValidationResult(
        is_acceptable=True,
        validity=InputValidity.VALID,
        char_count=len(raw_text),
        word_count=word_count,
    )
