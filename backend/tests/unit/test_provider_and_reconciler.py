"""Unit tests for LLM provider adapter, factory, error mapping, and candidate reconciler."""

import json

import httpx
import pytest
from app.core.config import Settings
from app.engines.extraction.ai_extractor import AIExtractionResponse
from app.engines.extraction.reconciler import reconcile_candidates
from app.providers.exceptions import (
    ProviderInvalidResponseError,
    ProviderNotConfiguredError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from app.providers.factory import create_llm_provider
from app.providers.hosted_provider import (
    GlobalProviderRateBudget,
    HostedOpenAICompatibleProvider,
)
from app.schemas.common import Classification, Modality, RequirementCategory, ScopeDirection
from app.schemas.requirement import CandidateRequirement


def test_provider_factory_requires_credentials() -> None:
    settings = Settings(environment="test", llm_provider=None, llm_model=None, llm_api_key=None)
    with pytest.raises(ProviderNotConfiguredError):
        create_llm_provider(settings)


@pytest.mark.anyio
async def test_hosted_provider_valid_structured_response() -> None:
    payload = {
        "candidates": [
            {
                "temp_id": "1",
                "category": "deliverable",
                "statement": "Build a three-page website.",
                "proposed_classification": "confirmed",
                "modality": "mandatory",
                "scope_direction": "inclusion",
                "proposed_quote": "three-page website",
            }
        ]
    }

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(payload)}}]},
        )

    provider = HostedOpenAICompatibleProvider(
        provider_name="openai",
        api_key="test-key",
        default_model="gpt-4o-mini",
        transport=httpx.MockTransport(handler),
    )
    result = await provider.generate_structured(
        system_prompt="Extract",
        user_content="Build a three-page website.",
        response_schema=AIExtractionResponse,
    )
    assert len(result.candidates) == 1
    assert result.candidates[0].proposed_quote == "three-page website"


@pytest.mark.anyio
async def test_hosted_provider_handles_malformed_json_timeout_ratelimit_5xx() -> None:
    # Malformed JSON -> ProviderInvalidResponseError
    bad_transport = httpx.MockTransport(
        lambda _r: httpx.Response(200, json={"choices": [{"message": {"content": "{not json"}}]})
    )
    p_bad = HostedOpenAICompatibleProvider(
        provider_name="openai", api_key="k", default_model="m", transport=bad_transport
    )
    with pytest.raises(ProviderInvalidResponseError):
        await p_bad.generate_structured(
            system_prompt="s", user_content="u", response_schema=AIExtractionResponse, max_retries=0
        )

    # Timeout -> ProviderTimeoutError
    def timeout_handler(_r: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    p_timeout = HostedOpenAICompatibleProvider(
        provider_name="openai",
        api_key="k",
        default_model="m",
        transport=httpx.MockTransport(timeout_handler),
    )
    with pytest.raises(ProviderTimeoutError):
        await p_timeout.generate_structured(
            system_prompt="s", user_content="u", response_schema=AIExtractionResponse, max_retries=0
        )

    # 429 -> ProviderRateLimitError
    p_429 = HostedOpenAICompatibleProvider(
        provider_name="openai",
        api_key="k",
        default_model="m",
        transport=httpx.MockTransport(lambda _r: httpx.Response(429)),
    )
    with pytest.raises(ProviderRateLimitError):
        await p_429.generate_structured(
            system_prompt="s", user_content="u", response_schema=AIExtractionResponse, max_retries=0
        )

    # 503 -> ProviderUnavailableError
    p_503 = HostedOpenAICompatibleProvider(
        provider_name="openai",
        api_key="k",
        default_model="m",
        transport=httpx.MockTransport(lambda _r: httpx.Response(503)),
    )
    with pytest.raises(ProviderUnavailableError):
        await p_503.generate_structured(
            system_prompt="s", user_content="u", response_schema=AIExtractionResponse, max_retries=0
        )


def test_reconciler_deduplicates_and_detects_conflicts() -> None:
    det = [
        CandidateRequirement(
            temp_id="cand_001",
            category=RequirementCategory.FEATURE,
            statement="Requested feature: booking.",
            proposed_classification=Classification.CONFIRMED,
            modality=Modality.CONDITIONAL,
            condition="if the budget allows",
            scope_direction=ScopeDirection.INCLUSION,
            proposed_quote="booking",
        ),
        CandidateRequirement(
            temp_id="cand_002",
            category=RequirementCategory.EXCLUSION,
            statement="Explicitly excluded from scope: payment gateway.",
            proposed_classification=Classification.CONFIRMED,
            scope_direction=ScopeDirection.EXCLUSION,
            proposed_quote="payment gateway",
        ),
    ]
    ai = [
        CandidateRequirement(
            temp_id="ai_001",
            category=RequirementCategory.FEATURE,
            statement="Add online booking if the budget allows.",
            proposed_classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            proposed_quote="booking",
        ),
        CandidateRequirement(
            temp_id="ai_002",
            category=RequirementCategory.EXCLUSION,
            statement="Include payment gateway.",
            proposed_classification=Classification.CONFIRMED,
            scope_direction=ScopeDirection.INCLUSION,
            proposed_quote="payment gateway",
        ),
    ]

    res = reconcile_candidates(det, ai)
    assert res.duplicates_removed == 1
    assert len(res.candidates) == 3  # 1 merged + 1 exclusion + 1 conflicting AI inclusion
    assert res.candidates[0].modality == Modality.CONDITIONAL
    assert res.candidates[0].condition == "if the budget allows"
    assert len(res.conflicts) == 1


@pytest.mark.anyio
async def test_adaption_and_ollama_provider_factory_and_global_rate_budget() -> None:
    # Adaption requires API key
    s_no_key = Settings(
        environment="test",
        llm_provider="adaption",
        llm_model="qwen4-35b-a3b",
        llm_api_key=None,
    )
    with pytest.raises(ProviderNotConfiguredError):
        create_llm_provider(s_no_key)

    # Ollama works without API key
    s_ollama = Settings(environment="test", llm_provider="ollama", llm_model="qwen2.5:7b")
    p_ollama = create_llm_provider(s_ollama)
    assert p_ollama.provider_name == "ollama"

    # GlobalProviderRateBudget enforces RPM across concurrent callers
    budget = GlobalProviderRateBudget(max_rpm=2)
    await budget.acquire()
    await budget.acquire()
    with pytest.raises(ProviderRateLimitError):
        await budget.acquire()
