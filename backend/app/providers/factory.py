"""Factory for constructing the configured LLM provider (Adaption, OpenAI, Gemini, Ollama)."""

import httpx

from app.core.config import Settings
from app.providers.base import LLMProvider
from app.providers.exceptions import ProviderNotConfiguredError
from app.providers.hosted_provider import (
    GlobalProviderRateBudget,
    HostedOpenAICompatibleProvider,
)


def create_llm_provider(
    settings: Settings,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    rate_budget: GlobalProviderRateBudget | None = None,
) -> LLMProvider:
    """Create a configured LLMProvider or raise ProviderNotConfiguredError."""
    if not settings.llm_provider or not settings.llm_model:
        raise ProviderNotConfiguredError(
            "AI analysis is not configured. Set LLM_PROVIDER and LLM_MODEL."
        )

    provider_name = settings.llm_provider.strip().lower()
    raw_key = settings.llm_api_key.get_secret_value().strip() if settings.llm_api_key else ""

    if provider_name == "ollama":
        api_key = raw_key or "ollama"
    elif not raw_key:
        raise ProviderNotConfiguredError(
            f"LLM_API_KEY is required for hosted provider '{provider_name}'."
        )
    else:
        api_key = raw_key

    budget = rate_budget or GlobalProviderRateBudget(max_rpm=settings.llm_max_rpm)

    try:
        return HostedOpenAICompatibleProvider(
            provider_name=provider_name,
            api_key=api_key,
            default_model=settings.llm_model.strip(),
            base_url=settings.llm_base_url,
            transport=transport,
            rate_budget=budget,
        )
    except ValueError as exc:
        raise ProviderNotConfiguredError(str(exc)) from exc
