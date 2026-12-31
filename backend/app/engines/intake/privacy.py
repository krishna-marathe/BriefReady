"""Conservative deterministic privacy & sensitive-data scanner.

This scanner provides best-effort warnings for common PII/secret patterns.
It does NOT guarantee detection of all personal information or secrets,
and never returns detected secret values in warning messages.
"""

import re
from enum import StrEnum

from pydantic import BaseModel, Field

from app.schemas.source import PrivacyWarning


class PrivacySeverity(StrEnum):
    """Severity level for privacy/secret warnings."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class DetailedPrivacyWarning(BaseModel):
    """Structured privacy warning with source position and zero secret leakage."""

    warning_id: str = Field(..., min_length=1, max_length=64)
    category: str = Field(..., min_length=1, max_length=64)
    severity: PrivacySeverity
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    message: str = Field(..., min_length=1, max_length=300)

    def to_schema_warning(self, match_count: int = 1) -> PrivacyWarning:
        """Convert to public SourceDocument PrivacyWarning summary."""
        return PrivacyWarning(
            code=self.category.upper(),
            message=self.message,
            match_count=match_count,
        )


_PRIVACY_RULES: list[tuple[str, PrivacySeverity, re.Pattern[str], str]] = [
    (
        "private_key",
        PrivacySeverity.HIGH,
        re.compile(r"-----BEGIN [A-Z0-9 ]{1,32}PRIVATE KEY-----"),
        "Possible private key block detected. Remove private keys before submitting.",
    ),
    (
        "api_key_or_token",
        PrivacySeverity.HIGH,
        re.compile(
            r"\b(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|"
            r"xox[baprs]-[0-9A-Za-z-]{10,}|Bearer\s+[A-Za-z0-9._-]{16,})\b"
        ),
        "Possible API key or access token detected. Redact credentials before sharing.",
    ),
    (
        "credential_assignment",
        PrivacySeverity.HIGH,
        re.compile(
            r"\b(?:password|passwd|secret|api_key|access_token)\s*[:=]\s*\S{4,64}",
            re.IGNORECASE,
        ),
        "Possible inline credential or password assignment detected.",
    ),
    (
        "email_address",
        PrivacySeverity.LOW,
        re.compile(r"\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,128}\.[A-Za-z]{2,16}\b"),
        "Email address detected. Consider redacting personal contact details if not needed.",
    ),
    (
        "phone_number",
        PrivacySeverity.LOW,
        re.compile(r"(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}(?!\w)"),
        "Possible phone number detected. Consider redacting personal contact details.",
    ),
    (
        "national_id_or_card",
        PrivacySeverity.MEDIUM,
        re.compile(r"\b(?:\d{3}-\d{2}-\d{4}|(?:\d{4}[\s-]?){3}\d{4})\b"),
        "Possible sensitive identification or payment card number detected.",
    ),
]


def scan_privacy_warnings(raw_text: str) -> list[DetailedPrivacyWarning]:
    """Scan raw_text for potentially sensitive patterns without mutating or logging values."""
    findings: list[DetailedPrivacyWarning] = []
    counter = 1
    for category, severity, pattern, message in _PRIVACY_RULES:
        for match in pattern.finditer(raw_text):
            findings.append(
                DetailedPrivacyWarning(
                    warning_id=f"priv_{counter:03d}",
                    category=category,
                    severity=severity,
                    start_offset=match.start(),
                    end_offset=match.end(),
                    message=message,
                )
            )
            counter += 1
    findings.sort(key=lambda item: (item.start_offset, item.end_offset))
    return findings


def summarize_privacy_warnings(
    detailed: list[DetailedPrivacyWarning],
) -> list[PrivacyWarning]:
    """Aggregate detailed warnings by category for SourceDocument."""
    grouped: dict[str, tuple[str, int]] = {}
    for item in detailed:
        if item.category not in grouped:
            grouped[item.category] = (item.message, 1)
        else:
            msg, count = grouped[item.category]
            grouped[item.category] = (msg, count + 1)
    return [
        PrivacyWarning(code=cat.upper(), message=msg, match_count=count)
        for cat, (msg, count) in grouped.items()
    ]
