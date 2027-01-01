"""Source document, segmentation, and privacy warning contracts."""

from pydantic import BaseModel, Field


class SourceSegment(BaseModel):
    """Character-indexed line or sentence segment of a SourceDocument."""

    segment_index: int = Field(..., ge=0)
    text: str = Field(..., min_length=1)
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)


class PrivacyWarning(BaseModel):
    """Non-blocking alert when pasted text appears to contain PII or secrets."""

    code: str = Field(..., min_length=1, max_length=64)
    message: str = Field(..., min_length=1, max_length=300)
    match_count: int = Field(..., ge=1)


class SourceDocument(BaseModel):
    """Immutable original client request text and its derived segment index."""

    id: str = Field(..., min_length=1, max_length=128)
    raw_text: str = Field(..., min_length=1, max_length=20000)
    segments: list[SourceSegment] = Field(default_factory=list)
    privacy_warnings: list[PrivacyWarning] = Field(default_factory=list)
    detected_language: str | None = Field(default=None, max_length=64)
    language_note: str | None = Field(default=None, max_length=200)
