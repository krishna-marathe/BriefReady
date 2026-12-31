"""Minimal future-ready LLM provider contract for Phase 3 benchmarking & integration."""

from abc import ABC, abstractmethod
from typing import TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class LLMProviderError(Exception):
    """Base error raised by LLM provider adapters."""

    def __init__(self, code: str, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retryable = retryable


class LLMProvider(ABC):
    """Abstract interface for hosted LLM structured extraction adapters."""

    provider_name: str

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_content: str,
        response_schema: type[T],
        model_id: str | None = None,
        timeout_seconds: int = 25,
        max_output_tokens: int = 2048,
        max_retries: int = 1,
    ) -> T:
        """Generate a schema-validated structured response from an untrusted input payload."""
        raise NotImplementedError
