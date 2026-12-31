"""Tests for Phase 2 Intake: input validation, privacy scanner, and source segmentation."""

import pytest
from app.engines.intake import (
    InputValidity,
    preprocess_request,
    scan_privacy_warnings,
    segment_text,
    validate_input,
)


def test_input_validation_distinguishes_invalid_incomplete_irrelevant_valid() -> None:
    assert validate_input("").validity == InputValidity.INVALID
    assert validate_input("   \n\t  ").validity == InputValidity.INVALID
    assert validate_input("hi").validity == InputValidity.INVALID
    assert validate_input("Build\x00website").validity == InputValidity.INVALID
    assert validate_input("a" * 20001, max_chars=20000).validity == InputValidity.INVALID
    assert validate_input("a" * 30).validity == InputValidity.INVALID
    assert validate_input("test " * 10).validity == InputValidity.INVALID

    # Short but legitimate project request
    short_ok = validate_input("Build a website.")
    assert short_ok.is_acceptable is True
    assert short_ok.validity == InputValidity.VALID_INCOMPLETE

    # Possibly irrelevant text requires confirmation
    irrel = validate_input("The weather in Pune is sunny today and pleasant.")
    assert irrel.is_acceptable is True
    assert irrel.validity == InputValidity.POSSIBLY_IRRELEVANT
    assert irrel.requires_user_confirmation is True

    # Full valid request
    full = validate_input("Build a modern website with booking functionality. Need it ASAP.")
    assert full.is_acceptable is True
    assert full.validity == InputValidity.VALID


def test_privacy_scanner_detects_pii_and_secrets_without_leaking_values() -> None:
    secret_val = "sk-1234567890abcdef123456"
    email_val = "alice.client@example.com"
    phone_val = "+1 (555) 234-5678"
    text = f"Build a portal. Contact {email_val} or {phone_val}. Key: {secret_val}"

    warnings = scan_privacy_warnings(text)
    categories = {w.category for w in warnings}
    assert "email_address" in categories
    assert "phone_number" in categories
    assert "api_key_or_token" in categories

    for w in warnings:
        assert secret_val not in w.message
        assert email_val not in w.message
        assert phone_val not in w.message
        assert text[w.start_offset : w.end_offset]  # valid span


@pytest.mark.parametrize(
    "raw_text",
    [
        "Build a website. Include booking. Need it ASAP.",
        "Line 1: Website\r\nLine 2: Booking flow\r\n\r\nLine 3: ASAP",
        "Build   a   website   with    multiple   spaces.",
        "Requirements:\n- 5 pages\n- Contact form\n1. Booking flow",
        "Need booking now. Need booking now.",
        "Launch 🚀 website with 📅 booking! Cost $2.5k.",
        "Cafe\u0301 menu & na\u00efve re\u0301sume\u0301 page.",
        "Build a bilingual website (English / हिंदी) for https://example.com v1.2.",
    ],
)
def test_segmentation_preserves_exact_offsets_and_handles_edge_cases(raw_text: str) -> None:
    segments = segment_text(raw_text)
    assert len(segments) >= 1
    for seg in segments:
        assert raw_text[seg.start_offset : seg.end_offset] == seg.text


def test_segmentation_does_not_break_urls_decimals_or_abbreviations() -> None:
    text = "Use v1.2 at https://example.com e.g. booking for 3.5 hours."
    segments = segment_text(text)
    assert len(segments) == 1
    assert segments[0].text == text


def test_preprocess_request_preserves_immutable_raw_text() -> None:
    raw = "  Build a website\r\nContact test@example.com  "
    prep = preprocess_request(raw, document_id="doc_fixed")
    assert prep.document.id == "doc_fixed"
    assert prep.document.raw_text == raw
    assert len(prep.document.privacy_warnings) == 1
