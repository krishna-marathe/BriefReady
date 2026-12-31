"""Source evidence span contract and Unicode offset conversion utilities.

Canonical offset convention:
- `start_offset`: 0-based, start-inclusive Python string (Unicode code point) index into `raw_text`.
- `end_offset`: 0-based, end-exclusive Python string (Unicode code point) index into `raw_text`.
- Because JavaScript strings use UTF-16 code units (surrogate pairs for emoji / supplementary
  plane characters take 2 units instead of 1 Python code point), `codepoint_to_utf16_offsets`
  and `utf16_to_codepoint_offsets` provide exact lossless conversion for frontend highlighting.
"""

from pydantic import BaseModel, Field, model_validator


def codepoint_to_utf16_offsets(text: str, start_cp: int, end_cp: int) -> tuple[int, int]:
    """Convert Python code-point [start_cp, end_cp) offsets to JS UTF-16 code-unit offsets."""
    if start_cp < 0 or end_cp < start_cp or end_cp > len(text):
        raise ValueError(
            f"Invalid code-point span [{start_cp}, {end_cp}) for text length {len(text)}."
        )
    prefix_utf16 = len(text[:start_cp].encode("utf-16-le")) // 2
    span_utf16 = len(text[start_cp:end_cp].encode("utf-16-le")) // 2
    return prefix_utf16, prefix_utf16 + span_utf16


def utf16_to_codepoint_offsets(text: str, start_u16: int, end_u16: int) -> tuple[int, int]:
    """Convert JS UTF-16 code-unit [start_u16, end_u16) offsets to Python code-point offsets."""
    encoded = text.encode("utf-16-le")
    total_u16 = len(encoded) // 2
    if start_u16 < 0 or end_u16 < start_u16 or end_u16 > total_u16:
        raise ValueError(
            f"Invalid UTF-16 span [{start_u16}, {end_u16}) for UTF-16 length {total_u16}."
        )
    prefix_str = encoded[: start_u16 * 2].decode("utf-16-le")
    span_str = encoded[start_u16 * 2 : end_u16 * 2].decode("utf-16-le")
    start_cp = len(prefix_str)
    return start_cp, start_cp + len(span_str)


class EvidenceSpan(BaseModel):
    """Verbatim source quotation anchored to exact offsets in a SourceDocument."""

    source_document_id: str = Field(..., min_length=1, max_length=128)
    quote: str = Field(..., min_length=1, max_length=2000)
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    segment_index: int | None = Field(default=None, ge=0)
    verified: bool = False

    @model_validator(mode="after")
    def _validate_offsets(self) -> "EvidenceSpan":
        if self.end_offset <= self.start_offset:
            raise ValueError("end_offset must be strictly greater than start_offset.")
        return self

    def verify_against_text(self, raw_text: str) -> bool:
        """Return True iff raw_text[start_offset:end_offset] equals quote verbatim."""
        if self.end_offset > len(raw_text):
            return False
        return raw_text[self.start_offset : self.end_offset] == self.quote

    def to_utf16_offsets(self, raw_text: str) -> tuple[int, int]:
        """Return (start_utf16, end_utf16) offsets for JavaScript/DOM highlighting."""
        return codepoint_to_utf16_offsets(raw_text, self.start_offset, self.end_offset)


# Alias matching documentation terminology
SourceEvidence = EvidenceSpan
