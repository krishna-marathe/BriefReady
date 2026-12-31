"""Intake validation, privacy scanning, segmentation, and immutable preprocessing."""

from app.engines.intake.preprocessing import preprocess_request
from app.engines.intake.privacy import scan_privacy_warnings
from app.engines.intake.segmentation import segment_text
from app.engines.intake.validator import InputValidationResult, InputValidity, validate_input

__all__ = [
    "InputValidationResult",
    "InputValidity",
    "preprocess_request",
    "scan_privacy_warnings",
    "segment_text",
    "validate_input",
]
