"""Immutable source document preprocessing."""

import uuid

from pydantic import BaseModel, Field

from app.engines.intake.privacy import (
    DetailedPrivacyWarning,
    scan_privacy_warnings,
    summarize_privacy_warnings,
)
from app.engines.intake.segmentation import segment_text
from app.schemas.source import SourceDocument


class PreprocessedSource(BaseModel):
    """Immutable SourceDocument paired with detailed privacy warnings."""

    document: SourceDocument
    detailed_privacy_warnings: list[DetailedPrivacyWarning] = Field(default_factory=list)


def preprocess_request(raw_text: str, *, document_id: str | None = None) -> PreprocessedSource:
    """Create an immutable SourceDocument with exact segments and privacy warnings."""
    doc_id = document_id or f"doc_{uuid.uuid4().hex[:12]}"
    segments = segment_text(raw_text)
    detailed_warnings = scan_privacy_warnings(raw_text)
    summary_warnings = summarize_privacy_warnings(detailed_warnings)

    doc = SourceDocument(
        id=doc_id,
        raw_text=raw_text,
        segments=segments,
        privacy_warnings=summary_warnings,
    )
    return PreprocessedSource(
        document=doc,
        detailed_privacy_warnings=detailed_warnings,
    )
