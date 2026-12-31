"""Conservative requirement modality and condition detector."""

import re

from pydantic import BaseModel, Field

from app.schemas.common import Modality


class ModalitySignal(BaseModel):
    """Detected modality cue and optional condition text."""

    modality: Modality
    phrase: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    condition_text: str | None = None
    is_ambiguous_modality: bool = False


_CONDITIONAL_RE = re.compile(
    r"\b(?:if\s+(?:the\s+)?budget\s+allows|only\s+(?:when|if)\s+[^.,;\n]{2,60}|"
    r"depending\s+on\s+[^.,;\n]{2,60}|provided\s+that\s+[^.,;\n]{2,60}|"
    r"if\s+time\s+permits)\b",
    re.IGNORECASE,
)

_OPTIONAL_RE = re.compile(
    r"\b(?:optional(?:ly)?|nice\s+to\s+have|preferably|if\s+possible|bonus\s+if)\b",
    re.IGNORECASE,
)

_MANDATORY_RE = re.compile(
    r"\b(?:must\s+(?:include|have|support)|is\s+required|required\s+to|needs?\s+to\s+have)\b",
    re.IGNORECASE,
)

# Conservative: "should" is flagged as ambiguous modality rather than strict mandatory
_SOFT_SHOULD_RE = re.compile(r"\bshould\s+(?:have|include|support)\b", re.IGNORECASE)


def detect_modality_signals(text: str) -> list[ModalitySignal]:
    """Detect mandatory, optional, conditional, and soft-should modality cues."""
    signals: list[ModalitySignal] = []

    for m in _CONDITIONAL_RE.finditer(text):
        signals.append(
            ModalitySignal(
                modality=Modality.CONDITIONAL,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                condition_text=m.group(0),
            )
        )

    for m in _OPTIONAL_RE.finditer(text):
        signals.append(
            ModalitySignal(
                modality=Modality.OPTIONAL,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
            )
        )

    for m in _MANDATORY_RE.finditer(text):
        signals.append(
            ModalitySignal(
                modality=Modality.MANDATORY,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
            )
        )

    for m in _SOFT_SHOULD_RE.finditer(text):
        signals.append(
            ModalitySignal(
                modality=Modality.UNSPECIFIED,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                is_ambiguous_modality=True,
            )
        )

    signals.sort(key=lambda s: (s.start_offset, s.end_offset))
    return signals
