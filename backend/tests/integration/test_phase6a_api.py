"""Integration tests for Phase 6A API endpoints: profile switch preview & input quality."""

from typing import TypeVar

from app.core.config import Settings
from app.main import create_app
from app.providers.base import LLMProvider
from fastapi.testclient import TestClient
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class _MockProfileTestProvider(LLMProvider):
    provider_name = "mock"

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
        return response_schema.model_validate(
            {
                "candidates": [
                    {
                        "temp_id": "cand_1",
                        "category": "deliverable",
                        "statement": "Build a three-page website",
                        "quote": "Build a three-page website",
                        "proposed_classification": "confirmed",
                        "modality": "mandatory",
                        "scope_direction": "inclusion",
                        "owner": "builder",
                        "vague_terms": [],
                    }
                ]
            }
        )


def _client() -> TestClient:
    settings = Settings(
        environment="test",
        llm_provider="openai",
        llm_model="gpt-4o-mini",
        llm_api_key="sk-test",
        semantic_verification_enabled=False,
    )
    app = create_app(settings=settings)
    app.state.llm_provider = _MockProfileTestProvider()
    return TestClient(app)


def test_post_analysis_profile_switch_preview_preserves_confirmed_scope() -> None:
    with _client() as client:
        analyze_res = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "Build a three-page website with a contact form.",
                "acknowledge_hosted_processing": True,
            },
        )
        assert analyze_res.status_code == 200
        analysis = analyze_res.json()
        assert analysis["project_context"]["profile_id"] == "website"
        confirmed_before = [
            r for r in analysis["requirements"] if r["classification"] == "confirmed"
        ]
        assert len(confirmed_before) >= 1

        preview_res = client.post(
            "/api/v1/profiles/preview-switch",
            json={
                "previous_analysis": analysis,
                "target_profile_id": "ecommerce",
            },
        )
        assert preview_res.status_code == 200
        preview = preview_res.json()
        assert preview["target_profile_id"] == "ecommerce"
        assert preview["confirmed_requirements_preserved"] == len(confirmed_before)
        added_keys = {m["field_key"] for m in preview["added_missing_decisions"]}
        assert "product_catalogue" in added_keys
        assert "payment_requirements" in added_keys

        # Confirmed requirements and their verbatim evidence are preserved untouched
        confirmed_after = [
            r
            for r in preview["proposed_analysis"]["requirements"]
            if r["classification"] == "confirmed"
        ]
        assert len(confirmed_after) == len(confirmed_before)
        assert confirmed_after[0]["evidence_spans"] == confirmed_before[0]["evidence_spans"]


def test_greeting_only_rejected_without_calling_provider() -> None:
    with _client() as client:
        res = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "hello good morning",
                "acknowledge_hosted_processing": True,
            },
        )
        assert res.status_code == 400
        assert res.json()["error"]["code"] == "INVALID_INPUT"
