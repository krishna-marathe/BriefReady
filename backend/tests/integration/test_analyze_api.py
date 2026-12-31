"""Integration tests for POST /api/v1/analyze, privacy preflight, concurrency, and contract sync."""

import asyncio
import json
from pathlib import Path
from typing import Any

import httpx
import pytest
from app.core.config import Settings
from app.core.middleware import InMemoryRateLimiter
from app.main import create_app
from app.providers.base import LLMProvider
from fastapi.testclient import TestClient


class _ScriptedMockProvider(LLMProvider):
    """Deterministic mock LLMProvider for CI integration tests (zero paid API calls)."""

    provider_name = "mock-provider"

    def __init__(
        self, extraction_candidates: list[dict[str, Any]], semantic_verdicts: list[dict[str, Any]]
    ):
        self._extraction_candidates = extraction_candidates
        self._semantic_verdicts = semantic_verdicts
        self.calls = 0

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_content: str,
        response_schema: type[Any],
        model_id: str | None = None,
        timeout_seconds: int = 25,
        max_output_tokens: int = 2048,
        max_retries: int = 1,
    ) -> Any:
        self.calls += 1
        if "verdicts" in response_schema.model_fields:
            return response_schema.model_validate({"verdicts": self._semantic_verdicts})
        return response_schema.model_validate({"candidates": self._extraction_candidates})


def test_analyze_returns_503_when_provider_not_configured() -> None:
    settings = Settings(environment="test", llm_provider=None, llm_model=None, llm_api_key=None)
    with TestClient(create_app(settings)) as client:
        resp = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "Build a modern website with booking.",
                "acknowledge_hosted_processing": True,
            },
        )
        assert resp.status_code == 503
        assert resp.json()["error"]["code"] == "PROVIDER_NOT_CONFIGURED"


def test_analyze_requires_hosted_processing_acknowledgment_and_blocks_secrets() -> None:
    settings = Settings(environment="test")
    app = create_app(settings)
    app.state.llm_provider = _ScriptedMockProvider([], [])
    with TestClient(app) as client:
        # Missing acknowledgment -> 422
        r1 = client.post(
            "/api/v1/analyze",
            json={"raw_text": "Build a modern website with booking."},
        )
        assert r1.status_code == 422
        assert r1.json()["error"]["code"] == "HOSTED_PROCESSING_ACK_REQUIRED"

        # High-severity secret -> 422
        r2 = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "Build a website using key sk-1234567890abcdef1234567890.",
                "acknowledge_hosted_processing": True,
            },
        )
        assert r2.status_code == 422
        assert r2.json()["error"]["code"] == "HIGH_SEVERITY_SENSITIVE_DATA"


def test_analyze_end_to_end_required_synthetic_scenario() -> None:
    sample_text = (
        "Build a modern three-page website with a contact form. "
        "Client will provide the logo. Add booking if the budget allows. "
        "No payment gateway. Need it ASAP."
    )
    mock_provider = _ScriptedMockProvider(
        extraction_candidates=[
            {
                "temp_id": "1",
                "category": "deliverable",
                "statement": "Build a three-page website.",
                "proposed_classification": "confirmed",
                "modality": "mandatory",
                "scope_direction": "inclusion",
                "proposed_quote": "three-page website",
            },
            {
                "temp_id": "2",
                "category": "feature",
                "statement": "Include a contact form.",
                "proposed_classification": "confirmed",
                "modality": "mandatory",
                "scope_direction": "inclusion",
                "proposed_quote": "contact form",
            },
            {
                "temp_id": "3",
                "category": "feature",
                "statement": "Invented React Native mobile app.",
                "proposed_classification": "confirmed",
                "modality": "mandatory",
                "scope_direction": "inclusion",
                "proposed_quote": "React Native mobile app",
            },
        ],
        semantic_verdicts=[
            {
                "candidate_id": "ai_001",
                "state": "supported",
                "reason": "Exact match to 'three-page website'.",
            },
            {
                "candidate_id": "ai_002",
                "state": "supported",
                "reason": "Exact match to 'contact form'.",
            },
        ],
    )

    settings = Settings(environment="test", llm_model="mock-model")
    app = create_app(settings)
    app.state.llm_provider = mock_provider

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": sample_text,
                "acknowledge_hosted_processing": True,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["source_document"]["raw_text"] == sample_text
        assert body["project_context"]["profile_id"] == "website"

        # Fabricated 'React Native mobile app' rejected by gate
        assert body["validation_audit"]["candidates_rejected"] >= 1

        reqs = body["requirements"]
        assert any(
            r["classification"] == "confirmed" and "contact form" in r["statement"].lower()
            for r in reqs
        )
        assert any(
            r["scope_direction"] == "exclusion" and "payment gateway" in r["statement"].lower()
            for r in reqs
        )
        assert any(
            r["modality"] == "conditional" and "budget allows" in (r["condition"] or "").lower()
            for r in reqs
        )
        assert any(
            r["classification"] == "unclear" and "asap" in r["statement"].lower() for r in reqs
        )

        # Checklist excludes payment gateway
        checklist_labels = [c["label"].lower() for c in body["deliverables_checklist"]]
        assert not any("payment gateway" in lbl for lbl in checklist_labels)

        # Unresolved sections marked To be confirmed
        acc_sec = next(s for s in body["brief"]["sections"] if s["key"] == "acceptance_criteria")
        assert acc_sec["content"] == "To be confirmed"
        assert len(body["questions"]) >= 1


def test_analyze_rate_limiting_returns_429() -> None:
    settings = Settings(environment="test")
    app = create_app(settings)
    app.state.llm_provider = _ScriptedMockProvider([], [])
    app.state.rate_limiter = InMemoryRateLimiter(max_requests=1, window_seconds=60)

    with TestClient(app) as client:
        r1 = client.post(
            "/api/v1/analyze",
            json={"raw_text": "Build a website.", "acknowledge_hosted_processing": True},
        )
        assert r1.status_code == 200
        r2 = client.post(
            "/api/v1/analyze",
            json={"raw_text": "Build a website.", "acknowledge_hosted_processing": True},
        )
        assert r2.status_code == 429
        assert r2.json()["error"]["code"] == "RATE_LIMITED"


@pytest.mark.anyio
async def test_concurrent_analyze_requests_are_isolated() -> None:
    settings = Settings(environment="test", llm_model="mock")
    app = create_app(settings)
    app.state.llm_provider = _ScriptedMockProvider([], [])

    async with app.router.lifespan_context(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
            r1, r2 = await asyncio.gather(
                ac.post(
                    "/api/v1/analyze",
                    json={"raw_text": "Build a website.", "acknowledge_hosted_processing": True},
                ),
                ac.post(
                    "/api/v1/analyze",
                    json={
                        "raw_text": "Build an iOS mobile app.",
                        "acknowledge_hosted_processing": True,
                    },
                ),
            )
            assert r1.status_code == 200
            assert r2.status_code == 200
            assert r1.json()["project_context"]["profile_id"] == "website"
            assert r2.json()["project_context"]["profile_id"] == "mobile_app"


def test_frontend_typescript_contracts_match_openapi_schema() -> None:
    """Verify key AnalysisRequest & AnalysisResult fields exist in frontend contracts.ts."""
    ts_path = Path(__file__).resolve().parents[3] / "frontend" / "src" / "types" / "contracts.ts"
    ts_text = ts_path.read_text(encoding="utf-8")

    for expected_field in (
        "acknowledge_hosted_processing",
        "confirm_relevance",
        "secondary_questions",
        "processing_notice",
        "duplicates_reconciled",
        "provider_calls",
    ):
        assert expected_field in ts_text


def test_evaluation_corpus_deterministic_gate() -> None:
    """Verify 30-request synthetic evaluation corpus loads and deterministic invariants hold."""
    from scripts.run_evaluation import run_deterministic_corpus_eval

    corpus_path = Path(__file__).resolve().parents[1] / "fixtures" / "evaluation_corpus.json"
    cases = json.loads(corpus_path.read_text(encoding="utf-8"))
    assert len(cases) == 30
    assert sum(1 for c in cases if c["held_out"] is True) >= 12

    summary = run_deterministic_corpus_eval()
    assert summary["total_cases"] == 30
    assert summary["cases_passed"] == 30
    assert summary["live_llm_evaluated"] is False
