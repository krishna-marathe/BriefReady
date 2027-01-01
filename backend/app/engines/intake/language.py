"""Lightweight deterministic language detection for Phase 5E multilingual support."""

import re

_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_LATIN_WORD_RE = re.compile(r"[A-Za-z]{2,}")
_MARATHI_MARKERS_RE = re.compile(
    r"(?:पाहिजे|लवकर|आहे|छान|करून|आमच्यासाठी|लागेल|\b(?:paahije|pahije|lavkar|chhaan)\b)",
    re.IGNORECASE,
)
_HINDI_MARKERS_RE = re.compile(
    r"(?:चाहिए|जल्दी|बनाना|है|नहीं|करना|\b(?:chahiye|banana|karna|nahi|jaldi|aur|mein|hai)\b)",
    re.IGNORECASE,
)


def detect_request_language(raw_text: str) -> tuple[str, str]:
    """Return (detected_language, note) conservatively without external APIs."""
    has_devanagari = bool(_DEVANAGARI_RE.search(raw_text))
    has_latin = bool(_LATIN_WORD_RE.search(raw_text))
    has_marathi = bool(_MARATHI_MARKERS_RE.search(raw_text))
    has_hindi = bool(_HINDI_MARKERS_RE.search(raw_text))

    if has_devanagari and has_latin:
        if has_marathi and not has_hindi:
            return "mixed_marathi_english", "Mixed Marathi (Devanagari) and English detected."
        if has_hindi and not has_marathi:
            return "mixed_hindi_english", "Mixed Hindi (Devanagari) and English detected."
        return "mixed_multilingual", "Mixed Devanagari and Latin script detected."

    if has_devanagari:
        if has_marathi and not has_hindi:
            return "marathi", "Marathi (Devanagari) detected."
        if has_hindi:
            return "hindi", "Hindi (Devanagari) detected."
        return "devanagari_uncertain", "Devanagari script detected (Hindi/Marathi)."

    if has_latin and (has_hindi or has_marathi):
        return "hinglish", "Hinglish / transliterated Indian-language phrasing detected."

    if has_latin:
        return "english", "English detected."

    return "uncertain", "Language could not be reliably determined."
