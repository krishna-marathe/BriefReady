"""Typed provider exception hierarchy mapped to standardized API status codes."""

from app.providers.base import LLMProviderError


class ProviderNotConfiguredError(LLMProviderError):
    """Raised when analysis is requested without valid LLM provider credentials."""

    def __init__(self, message: str = "AI provider is not configured on the server.") -> None:
        super().__init__("PROVIDER_NOT_CONFIGURED", message, retryable=False)


class ProviderTimeoutError(LLMProviderError):
    """Raised when an upstream LLM call exceeds the configured timeout."""

    def __init__(self, message: str = "The AI provider request timed out.") -> None:
        super().__init__("LLM_PROVIDER_TIMEOUT", message, retryable=True)


class ProviderRateLimitError(LLMProviderError):
    """Raised when the upstream LLM provider returns HTTP 429."""

    def __init__(self, message: str = "The AI provider rate limit was reached.") -> None:
        super().__init__("RATE_LIMITED", message, retryable=True)


class ProviderInvalidResponseError(LLMProviderError):
    """Raised when the upstream LLM returns malformed JSON or schema-invalid output."""

    def __init__(
        self, message: str = "The AI provider returned an invalid structured response."
    ) -> None:
        super().__init__("LLM_INVALID_RESPONSE", message, retryable=True)


class ProviderUnavailableError(LLMProviderError):
    """Raised when the upstream LLM service is unreachable or returns 5xx."""

    def __init__(self, message: str = "The AI provider is temporarily unavailable.") -> None:
        super().__init__("PROVIDER_UNAVAILABLE", message, retryable=True)
