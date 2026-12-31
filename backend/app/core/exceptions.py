"""Custom exceptions and standardized API error handlers."""

import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import Settings
from app.schemas.error import APIErrorDetail, ErrorResponse

logger = logging.getLogger("briefready.errors")


class BriefReadyError(Exception):
    """Base application exception mapped to a standardized API error response."""

    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        message: str,
        retryable: bool = False,
        details: list[dict[str, Any]] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.retryable = retryable
        self.details = details


def _get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


def register_exception_handlers(app: FastAPI, settings: Settings) -> None:
    """Register global exception handlers that never leak secrets or stack traces."""

    @app.exception_handler(BriefReadyError)
    async def handle_briefready_error(request: Request, exc: BriefReadyError) -> JSONResponse:
        body = ErrorResponse(
            error=APIErrorDetail(
                code=exc.code,
                message=exc.message,
                request_id=_get_request_id(request),
                retryable=exc.retryable,
                details=exc.details,
            )
        )
        headers = {"Retry-After": "60"} if exc.status_code == 429 else None
        return JSONResponse(status_code=exc.status_code, content=body.model_dump(), headers=headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        safe_details = [
            {"loc": list(err.get("loc", [])), "msg": err.get("msg", "Invalid value")}
            for err in exc.errors()
        ]
        body = ErrorResponse(
            error=APIErrorDetail(
                code="VALIDATION_ERROR",
                message="Request payload failed schema validation.",
                request_id=_get_request_id(request),
                retryable=False,
                details=safe_details,
            )
        )
        return JSONResponse(status_code=422, content=body.model_dump())

    @app.exception_handler(StarletteHTTPException)
    @app.exception_handler(HTTPException)
    async def handle_http_exception(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        body = ErrorResponse(
            error=APIErrorDetail(
                code=f"HTTP_{exc.status_code}",
                message=str(exc.detail) if exc.detail else "Request error.",
                request_id=_get_request_id(request),
                retryable=exc.status_code in {429, 502, 503, 504},
            )
        )
        return JSONResponse(status_code=exc.status_code, content=body.model_dump())

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = _get_request_id(request)
        logger.error(
            "Unhandled server exception",
            extra={"request_id": request_id, "path": request.url.path},
            exc_info=settings.environment == "development",
        )
        body = ErrorResponse(
            error=APIErrorDetail(
                code="INTERNAL_ERROR",
                message="An unexpected internal error occurred.",
                request_id=request_id,
                retryable=True,
            )
        )
        return JSONResponse(status_code=500, content=body.model_dump())
