"""Hosted OpenAI-compatible LLM provider adapter using httpx.AsyncClient."""

import asyncio
import json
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
    "openai": "https://api.openai.com/v1/chat/completions",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
}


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


class HostedOpenAICompatibleProvider(LLMProvider):
    """Async hosted LLM adapter supporting OpenAI and Gemini OpenAI-compatible endpoints."""

    def __init__(
        self,
        *,
        provider_name: str,
        api_key: str,
        default_model: str,
        base_url: str | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.provider_name = provider_name
        self._api_key = api_key
        self._default_model = default_model
        resolved_url = base_url or _PROVIDER_DEFAULT_URLS.get(provider_name.lower())
        if not resolved_url:
            raise ValueError(
                f"No default endpoint for provider '{provider_name}'; configure LLM_BASE_URL."
            )
        self._endpoint_url = resolved_url
        self._transport = transport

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
        """Invoke the hosted chat-completions endpoint and validate strict JSON output."""
        chosen_model = model_id or self._default_model
        schema_json = json.dumps(response_schema.model_json_schema(), ensure_ascii=False)
        full_system = (
            f"{system_prompt}\n\n"
            "You MUST respond with a single valid JSON object matching this JSON Schema:\n"
            f"{schema_json}"
        )

        payload: dict[str, Any] = {
            "model": chosen_model,
            "temperature": 0.0,
            "max_tokens": max_output_tokens,
            "response_format": {"type": "json_object"},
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
                        await asyncio.sleep(0.1 * (attempt + 1))
                        continue
                    raise last_error

                if resp.status_code >= 500:
                    last_error = ProviderUnavailableError(
                        f"Upstream AI provider returned HTTP {resp.status_code}."
                    )
                    if attempt < max_retries:
                        await asyncio.sleep(0.1 * (attempt + 1))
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
