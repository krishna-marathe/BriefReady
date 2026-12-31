"""Exact source evidence locator using canonical Python code-point offsets.

Never uses fuzzy matching to silently repair or fabricate quotations.
Handles repeated identical quotations safely by returning all occurrences
and flagging ambiguity rather than arbitrarily picking the first occurrence.
"""

from bisect import bisect_right

from pydantic import BaseModel, Field

from app.schemas.evidence import EvidenceSpan
from app.schemas.source import SourceDocument


class EvidenceLocationResult(BaseModel):
    """Result of locating an exact quotation in a SourceDocument."""

    found: bool
    spans: list[EvidenceSpan] = Field(default_factory=list)
    is_ambiguous_occurrence: bool = False
    reason_code: str
    reason: str


def _segment_index_for_span(
    doc: SourceDocument, start: int, end: int, seg_starts: list[int] | None = None
) -> int | None:
    if not doc.segments:
        return None
    starts = seg_starts if seg_starts is not None else [s.start_offset for s in doc.segments]
    pos = bisect_right(starts, start) - 1
    if pos >= 0:
        seg = doc.segments[pos]
        if seg.start_offset <= start and end <= seg.end_offset:
            return seg.segment_index
    return None


def locate_exact_evidence(
    source_doc: SourceDocument,
    proposed_quote: str | None,
    *,
    proposed_span: tuple[int, int] | None = None,
    source_document_id: str | None = None,
) -> EvidenceLocationResult:
    """Locate exact verbatim occurrences of proposed_quote in source_doc.raw_text."""
    if source_document_id is not None and source_document_id != source_doc.id:
        return EvidenceLocationResult(
            found=False,
            reason_code="SOURCE_DOCUMENT_MISMATCH",
            reason=(
                f"Expected source_document_id '{source_doc.id}', "
                f"got '{source_document_id}'."
            ),
        )

    if not proposed_quote or not proposed_quote.strip():
        return EvidenceLocationResult(
            found=False,
            reason_code="EMPTY_QUOTATION",
            reason="Proposed quotation is empty.",
        )

    raw = source_doc.raw_text

    if proposed_span is not None:
        start, end = proposed_span
        if start < 0 or end <= start or end > len(raw):
            return EvidenceLocationResult(
                found=False,
                reason_code="OFFSET_OUT_OF_BOUNDS",
                reason=f"Proposed span [{start}, {end}) is out of bounds for length {len(raw)}.",
            )
        if raw[start:end] != proposed_quote:
            return EvidenceLocationResult(
                found=False,
                reason_code="SPAN_TEXT_MISMATCH",
                reason="Source text at proposed offsets does not match the quotation verbatim.",
            )
        return EvidenceLocationResult(
            found=True,
            spans=[
                EvidenceSpan(
                    source_document_id=source_doc.id,
                    quote=proposed_quote,
                    start_offset=start,
                    end_offset=end,
                    segment_index=_segment_index_for_span(source_doc, start, end),
                    verified=True,
                )
            ],
            reason_code="EXACT_SPAN_VERIFIED",
            reason="Proposed span verified verbatim against source document.",
        )

    # Find all exact non-overlapping occurrences
    spans: list[EvidenceSpan] = []
    seg_starts = [s.start_offset for s in source_doc.segments]
    search_from = 0
    step = max(1, len(proposed_quote))
    while search_from <= len(raw) - len(proposed_quote):
        idx = raw.find(proposed_quote, search_from)
        if idx == -1:
            break
        end = idx + len(proposed_quote)
        spans.append(
            EvidenceSpan(
                source_document_id=source_doc.id,
                quote=proposed_quote,
                start_offset=idx,
                end_offset=end,
                segment_index=_segment_index_for_span(source_doc, idx, end, seg_starts),
                verified=True,
            )
        )
        search_from = idx + step

    if not spans:
        return EvidenceLocationResult(
            found=False,
            reason_code="QUOTE_NOT_FOUND",
            reason="Proposed quotation does not exist verbatim in the source document.",
        )

    if len(spans) > 1:
        return EvidenceLocationResult(
            found=True,
            spans=spans,
            is_ambiguous_occurrence=True,
            reason_code="MULTIPLE_OCCURRENCES",
            reason=(
                f"Quotation occurs {len(spans)} times in source document without a "
                "disambiguating offset."
            ),
        )

    return EvidenceLocationResult(
        found=True,
        spans=spans,
        reason_code="EXACT_QUOTE_VERIFIED",
        reason="Single exact occurrence verified in source document.",
    )
