"""Factory for constructing the configured hosted LLM provider."""

import httpx

from app.core.config import Settings
from app.providers.base import LLMProvider
from app.providers.exceptions import ProviderNotConfiguredError
from app.providers.hosted_provider import HostedOpenAICompatibleProvider


def create_llm_provider(
    settings: Settings,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> LLMProvider:
    """Create a configured LLMProvider or raise ProviderNotConfiguredError."""
    if not settings.llm_provider or not settings.llm_model or not settings.llm_api_key:
        raise ProviderNotConfiguredError(
            "Hosted AI analysis is not configured. Set LLM_PROVIDER, LLM_MODEL, and LLM_API_KEY."
        )

    api_key = settings.llm_api_key.get_secret_value().strip()
    if not api_key:
        raise ProviderNotConfiguredError("LLM_API_KEY is empty.")

    try:
        return HostedOpenAICompatibleProvider(
            provider_name=settings.llm_provider.strip().lower(),
            api_key=api_key,
            default_model=settings.llm_model.strip(),
            base_url=settings.llm_base_url,
            transport=transport,
        )
    except ValueError as exc:
        raise ProviderNotConfiguredError(str(exc)) from exc
