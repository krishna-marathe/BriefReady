"""Security, correlation ID, request size, and rate-limiting boundary middleware."""

import logging
import time
import uuid
from typing import Protocol

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.types import ASGIApp

from app.schemas.error import APIErrorDetail, ErrorResponse

logger = logging.getLogger("briefready.http")


class RateLimiter(Protocol):
    """Extensible rate-limiter contract to be enforced on analysis endpoints in Phase 3."""

    async def check_allowed(self, client_key: str) -> bool:
        """Return True if the client key is within quota, False otherwise."""
        ...


class NoOpRateLimiter:
    """Phase 1 placeholder limiter; real enforcement is wired with POST /analyze in Phase 3."""

    async def check_allowed(self, client_key: str) -> bool:  # noqa: ARG002
        return True


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assigns correlation IDs, enforces max body size, adds security headers, and logs safely."""

    def __init__(self, app: ASGIApp, *, max_body_bytes: int) -> None:
        super().__init__(app)
        self.max_body_bytes = max_body_bytes

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        start = time.perf_counter()

        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > self.max_body_bytes:
                    return self._payload_too_large_response(request_id)
            except ValueError:
                pass

        if request.method in {"POST", "PUT", "PATCH"}:
            body = await request.body()
            if len(body) > self.max_body_bytes:
                return self._payload_too_large_response(request_id)

        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        logger.info(
            "HTTP request completed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response

    def _payload_too_large_response(self, request_id: str) -> JSONResponse:
        error_body = ErrorResponse(
            error=APIErrorDetail(
                code="PAYLOAD_TOO_LARGE",
                message=(
                    f"Request body exceeds maximum allowed size of "
                    f"{self.max_body_bytes} bytes."
                ),
                request_id=request_id,
                retryable=False,
            )
        )
        return JSONResponse(status_code=413, content=error_body.model_dump())
