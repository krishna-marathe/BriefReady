"""Unit tests for Phase 5E multilingual detection, ambiguity rules, and Devanagari offsets."""

from app.engines.ambiguity.detector import detect_ambiguities
from app.engines.intake.language import detect_request_language
from app.engines.intake.preprocessing import preprocess_request


def test_language_detection_for_english_hindi_marathi_hinglish_and_mixed() -> None:
    assert detect_request_language("Build a modern website.")[0] == "english"
    assert detect_request_language("हमें एक वेबसाइट बनाना है जल्दी।")[0] == "hindi"
    assert detect_request_language("आमच्यासाठी छान वेबसाइट पाहिजे लवकर।")[0] == "marathi"
    assert detect_request_language("Ek achha website chahiye jaldi.")[0] == "hinglish"
    assert detect_request_language("आमच्यासाठी website पाहिजे")[0] == "mixed_marathi_english"


def test_multilingual_ambiguity_and_verbatim_devanagari_offsets() -> None:
    text = "आमच्यासाठी छान website लवकर पाहिजे आणि काही pages असावेत."
    preprocessed = preprocess_request(text)
    assert preprocessed.document.raw_text == text
    assert preprocessed.document.detected_language == "mixed_marathi_english"

    ambiguities = detect_ambiguities(text)
    phrases = [a.phrase for a in ambiguities]
    assert "छान" in phrases
    assert "लवकर" in phrases
    assert "काही" in phrases

    for amb in ambiguities:
        assert text[amb.start_offset : amb.end_offset] == amb.phrase
