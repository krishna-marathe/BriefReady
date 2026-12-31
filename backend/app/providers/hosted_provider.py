"""Hosted OpenAI-compatible LLM provider adapter using httpx.AsyncClient."""

import asyncio
import json
import time
from collections import deque
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.providers.base import LLMProvider
from app.providers.exceptions import (
    ProviderInvalidResponseError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)

T = TypeVar("T", bound=BaseModel)

_PROVIDER_DEFAULT_URLS: dict[str, str] = {
    "adaption": "https://api.prod.adaptionlabs.ai/api/v1/chat/completions",
    "openai": "https://api.openai.com/v1/chat/completions",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    "ollama": "http://127.0.0.1:11434/v1/chat/completions",
}


class GlobalProviderRateBudget:
    """In-process global sliding-window RPM budget shared across concurrent requests."""

    def __init__(self, max_rpm: int = 20) -> None:
        self.max_rpm = max_rpm
        self._timestamps: deque[float] = deque()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        """Reserve one provider call slot or raise ProviderRateLimitError if global RPM is full."""
        now = time.monotonic()
        cutoff = now - 60.0
        async with self._lock:
            while self._timestamps and self._timestamps[0] <= cutoff:
                self._timestamps.popleft()
            if len(self._timestamps) >= self.max_rpm:
                raise ProviderRateLimitError(
                    "Global upstream AI provider rate budget reached. Please retry shortly."
                )
            self._timestamps.append(now)


def _normalize_endpoint_url(url: str) -> str:
    cleaned = url.strip().rstrip("/")
    if cleaned.endswith("/v1"):
        return f"{cleaned}/chat/completions"
    return cleaned


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 2 and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _parse_retry_after(resp: httpx.Response, default_delay: float) -> float:
    raw = resp.headers.get("Retry-After")
    if not raw:
        return default_delay
    try:
        return min(max(0.1, float(raw)), 5.0)
    except ValueError:
        return default_delay


class HostedOpenAICompatibleProvider(LLMProvider):
    """Async LLM adapter supporting Adaption, OpenAI, Gemini, and local Ollama endpoints."""

    def __init__(
        self,
        *,
        provider_name: str,
        api_key: str,
        default_model: str,
        base_url: str | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
        rate_budget: GlobalProviderRateBudget | None = None,
        use_strict_json_schema: bool = False,
    ) -> None:
        self.provider_name = provider_name
        self._api_key = api_key
        self._default_model = default_model
        raw_url = base_url or _PROVIDER_DEFAULT_URLS.get(provider_name.lower())
        if not raw_url:
            raise ValueError(
                f"No default endpoint for provider '{provider_name}'; configure LLM_BASE_URL."
            )
        self._endpoint_url = _normalize_endpoint_url(raw_url)
        self._transport = transport
        self._rate_budget = rate_budget
        self._use_strict_json_schema = use_strict_json_schema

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
        """Invoke the chat-completions endpoint and validate strict JSON output."""
        chosen_model = model_id or self._default_model
        schema_dict = response_schema.model_json_schema()
        schema_json = json.dumps(schema_dict, ensure_ascii=False)
        full_system = (
            f"{system_prompt}\n\n"
            "You MUST respond with a single valid JSON object matching this JSON Schema:\n"
            f"{schema_json}"
        )

        response_format: dict[str, Any] = (
            {
                "type": "json_schema",
                "json_schema": {
                    "name": response_schema.__name__,
                    "schema": schema_dict,
                },
            }
            if self._use_strict_json_schema
            else {"type": "json_object"}
        )

        payload: dict[str, Any] = {
            "model": chosen_model,
            "temperature": 0.0,
            "max_tokens": max_output_tokens,
            "response_format": response_format,
            "messages": [
                {"role": "system", "content": full_system},
                {"role": "user", "content": user_content},
            ],
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        last_error: Exception | None = None
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(timeout_seconds),
            transport=self._transport,
        ) as client:
            for attempt in range(max_retries + 1):
                if self._rate_budget is not None:
                    await self._rate_budget.acquire()
                try:
                    resp = await client.post(self._endpoint_url, json=payload, headers=headers)
                except httpx.TimeoutException as exc:
                    last_error = ProviderTimeoutError()
                    if attempt < max_retries:
                        await asyncio.sleep(0.1 * (attempt + 1))
                        continue
                    raise last_error from exc
                except httpx.HTTPError as exc:
                    last_error = ProviderUnavailableError("Unable to reach upstream AI provider.")
                    if attempt < max_retries:
                        await asyncio.sleep(0.1 * (attempt + 1))
                        continue
                    raise last_error from exc

                if resp.status_code == 429:
                    last_error = ProviderRateLimitError()
                    if attempt < max_retries:
                        await asyncio.sleep(_parse_retry_after(resp, 0.5 * (attempt + 1)))
                        continue
                    raise last_error

                if resp.status_code >= 500:
                    last_error = ProviderUnavailableError(
                        f"Upstream AI provider returned HTTP {resp.status_code}."
                    )
                    if attempt < max_retries:
                        await asyncio.sleep(0.2 * (attempt + 1))
                        continue
                    raise last_error

                if resp.status_code >= 400:
                    raise ProviderUnavailableError(
                        f"Upstream AI provider rejected request (HTTP {resp.status_code})."
                    )

                try:
                    body = resp.json()
                    content = body["choices"][0]["message"]["content"]
                    if not isinstance(content, str) or not content.strip():
                        raise ProviderInvalidResponseError("AI provider returned empty content.")
                    cleaned = _strip_json_fences(content)
                    parsed = json.loads(cleaned)
                    return response_schema.model_validate(parsed)
                except (KeyError, IndexError, TypeError, ValueError, ValidationError) as exc:
                    raise ProviderInvalidResponseError(
                        "AI provider response was malformed or failed schema validation."
                    ) from exc

        raise ProviderUnavailableError(str(last_error) if last_error else "AI provider failed.")
