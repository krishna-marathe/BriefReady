"""Immutable source text segmentation preserving exact Python code-point offsets.

Every emitted SourceSegment satisfies:
    raw_text[segment.start_offset : segment.end_offset] == segment.text
"""

import re

from app.schemas.source import SourceSegment

_BULLET_PREFIX_RE = re.compile(r"^\s*(?:[-*•]|\d+[.)])\s+")
_ABBREVIATIONS = {
    "e.g.",
    "i.e.",
    "etc.",
    "vs.",
    "mr.",
    "mrs.",
    "ms.",
    "dr.",
    "prof.",
    "inc.",
    "ltd.",
    "approx.",
    "est.",
    "no.",
    "fig.",
    "v1.",
    "v2.",
}


def _is_protected_period(text: str, idx: int) -> bool:
    """Return True if the '.' at idx is part of a decimal, URL, version, or abbreviation."""
    prev_char = text[idx - 1] if idx > 0 else ""
    next_char = text[idx + 1] if idx + 1 < len(text) else ""

    # Decimal or version number: 3.5, 1.0.2
    if prev_char.isdigit() and next_char.isdigit():
        return True

    # Domain / URL / file extension: example.com, index.html (period followed by non-space)
    if next_char and not next_char.isspace() and next_char not in {'"', "'", ")", "]"}:
        return True

    # Ellipsis "..."
    if prev_char == "." or next_char == ".":
        return True

    # Common abbreviations (case-insensitive)
    token_start = idx
    while token_start > 0 and not text[token_start - 1].isspace():
        token_start -= 1
    token = text[token_start : idx + 1].lower().lstrip("\"'([")
    return token in _ABBREVIATIONS


def _split_line_sentences(raw_text: str, line_start: int, line_end: int) -> list[tuple[int, int]]:
    """Split a single line span [line_start, line_end) into sentence spans."""
    spans: list[tuple[int, int]] = []
    cur_start = line_start
    i = line_start

    while i < line_end:
        ch = raw_text[i]
        is_terminal = ch in {"!", "?"} or (ch == "." and not _is_protected_period(raw_text, i))
        if is_terminal:
            # Consume trailing closing quotes/parens or repeated punctuation (e.g. "?!")
            j = i + 1
            while j < line_end and raw_text[j] in {"!", "?", ".", '"', "'", ")", "]"}:
                j += 1
            # Split only if at end of line or followed by whitespace
            if j == line_end or raw_text[j].isspace():
                spans.append((cur_start, j))
                # Advance cur_start past whitespace
                while j < line_end and raw_text[j].isspace():
                    j += 1
                cur_start = j
                i = j
                continue
        i += 1

    if cur_start < line_end:
        spans.append((cur_start, line_end))

    return spans


def segment_text(raw_text: str) -> list[SourceSegment]:
    """Segment raw_text into ordered SourceSegments with exact code-point offsets."""
    segments: list[SourceSegment] = []
    n = len(raw_text)
    pos = 0
    seg_idx = 0

    while pos < n:
        # Find next newline (\r\n or \n)
        nl_pos = raw_text.find("\n", pos)
        if nl_pos == -1:
            line_end = n
            next_pos = n
        else:
            line_end = nl_pos - 1 if nl_pos > pos and raw_text[nl_pos - 1] == "\r" else nl_pos
            next_pos = nl_pos + 1

        # Trim leading/trailing horizontal spaces on the line while keeping exact offsets
        trimmed_start = pos
        while trimmed_start < line_end and raw_text[trimmed_start] in {" ", "\t"}:
            trimmed_start += 1
        trimmed_end = line_end
        while trimmed_end > trimmed_start and raw_text[trimmed_end - 1] in {" ", "\t"}:
            trimmed_end -= 1

        if trimmed_start < trimmed_end:
            line_slice = raw_text[trimmed_start:trimmed_end]
            # Keep bullet lines intact or split non-bullet lines into sentences
            if _BULLET_PREFIX_RE.match(line_slice):
                sub_spans = [(trimmed_start, trimmed_end)]
            else:
                sub_spans = _split_line_sentences(raw_text, trimmed_start, trimmed_end)

            for s_start, s_end in sub_spans:
                # Final trim of edge spaces
                while s_start < s_end and raw_text[s_start].isspace():
                    s_start += 1
                while s_end > s_start and raw_text[s_end - 1].isspace():
                    s_end -= 1
                if s_start < s_end:
                    segments.append(
                        SourceSegment(
                            segment_index=seg_idx,
                            text=raw_text[s_start:s_end],
                            start_offset=s_start,
                            end_offset=s_end,
                        )
                    )
                    seg_idx += 1

        pos = next_pos

    return segments
