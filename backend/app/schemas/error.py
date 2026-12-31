"""Standardized API error contract."""

from typing import Any

from pydantic import BaseModel, Field


class APIErrorDetail(BaseModel):
    """Structured error payload returned by all 4xx/5xx API responses."""

    code: str = Field(..., min_length=1, max_length=64)
    message: str = Field(..., min_length=1, max_length=500)
    request_id: str = Field(..., min_length=1, max_length=128)
    retryable: bool = False
    details: list[dict[str, Any]] | None = None


class ErrorResponse(BaseModel):
    """Top-level error envelope."""

    error: APIErrorDetail
