"""Integration tests for Phase 5B POST /api/v1/revalidate."""

from typing import Any, TypeVar

from app.core.config import Settings
from app.main import create_app
from app.providers.base import LLMProvider
from fastapi.testclient import TestClient
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class _RevalMockProvider(LLMProvider):
    """Scripted mock provider returning predetermined extraction & semantic outputs."""

    provider_name = "mock-adaption"

    def __init__(self, script: list[dict[str, Any]]) -> None:
        self._script = list(script)
        self.calls = 0

    def is_configured(self) -> bool:
        return True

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
        _ = system_prompt, user_content, model_id, timeout_seconds, max_output_tokens, max_retries
        idx = min(self.calls, len(self._script) - 1)
        payload = self._script[idx]
        self.calls += 1
        return response_schema.model_validate(payload)


def test_revalidate_resolves_unclear_and_missing_and_updates_readiness() -> None:
    script = [
        # Initial analyze extraction + semantic
        {
            "candidates": [
                {
                    "temp_id": "1",
                    "category": "deliverable",
                    "statement": "Build a website.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "inclusion",
                    "proposed_quote": "Build a website",
                },
                {
                    "temp_id": "2",
                    "category": "deadline",
                    "statement": "Need it ASAP.",
                    "proposed_classification": "unclear",
                    "modality": "unspecified",
                    "scope_direction": "inclusion",
                    "proposed_quote": "ASAP",
                },
            ]
        },
        {
            "verdicts": [
                {"candidate_id": "ai_001", "state": "supported", "reason": "Explicit website."},
            ]
        },
        # Revalidate extraction + semantic
        {
            "candidates": [
                {
                    "temp_id": "1",
                    "category": "deadline",
                    "statement": "Launch by 2027-04-15.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "inclusion",
                    "proposed_quote": "2027-04-15",
                },
                {
                    "temp_id": "2",
                    "category": "responsibility",
                    "statement": "Client will handle hosting.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "inclusion",
                    "proposed_quote": "Client will handle hosting",
                },
                {
                    "temp_id": "3",
                    "category": "feature",
                    "statement": "Invented SEO suite.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "inclusion",
                    "proposed_quote": "full SEO suite",
                },
            ]
        },
        {
            "verdicts": [
                {"candidate_id": "ai_001", "state": "supported", "reason": "Exact date."},
                {"candidate_id": "ai_002", "state": "supported", "reason": "Explicit owner."},
            ]
        },
    ]

    app = create_app(Settings(environment="test", llm_model="mock-qwen4"))
    mock_prov = _RevalMockProvider(script)
    app.state.llm_provider = mock_prov

    with TestClient(app) as client:
        init_resp = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "Build a website. Need it ASAP.",
                "acknowledge_hosted_processing": True,
            },
        )
        assert init_resp.status_code == 200
        prev = init_resp.json()

        reval_resp = client.post(
            "/api/v1/revalidate",
            json={
                "previous_analysis": prev,
                "client_replies": [
                    {
                        "id": "reply_001",
                        "reply_text": "Launch by 2027-04-15. Client will handle hosting.",
                        "source_type": "email",
                        "reply_date": "2027-01-01",
                        "related_question_ids": [prev["questions"][0]["id"]]
                        if prev["questions"]
                        else [],
                    }
                ],
                "acknowledge_hosted_processing": True,
            },
        )

    assert reval_resp.status_code == 200
    data = reval_resp.json()
    assert data["revalidation_token"].startswith("tok_")
    proposed = data["proposed_analysis"]

    # Original source document remains immutable
    assert proposed["source_document"]["raw_text"] == "Build a website. Need it ASAP."

    # Ungrounded "full SEO suite" was rejected by EvidenceGate
    stmts = [r["statement"] for r in proposed["requirements"]]
    assert not any("SEO" in s for s in stmts)

    # Readiness score improved and client_clarification provenance is attached
    assert proposed["readiness"]["score"] >= prev["readiness"]["score"]
    assert any(
        r["evidence_origin"] == "client_clarification" and r["classification"] == "confirmed"
        for r in proposed["requirements"]
    )
    assert any(t["change_type"] == "resolved" for t in data["transitions"])


def test_revalidate_surfaces_contradiction_and_enforces_privacy() -> None:
    script = [
        {
            "candidates": [
                {
                    "temp_id": "1",
                    "category": "feature",
                    "statement": "Include Stripe payment gateway.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "inclusion",
                    "proposed_quote": "Stripe payment gateway",
                }
            ]
        },
        {
            "verdicts": [
                {"candidate_id": "ai_001", "state": "supported", "reason": "Explicitly requested."}
            ]
        },
        {
            "candidates": [
                {
                    "temp_id": "1",
                    "category": "exclusion",
                    "statement": "Exclude Stripe payment gateway.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "exclusion",
                    "proposed_quote": "No Stripe payment gateway",
                }
            ]
        },
        {
            "verdicts": [
                {"candidate_id": "ai_001", "state": "supported", "reason": "Explicit exclusion."}
            ]
        },
    ]

    app = create_app(Settings(environment="test", llm_model="mock-qwen4"))
    mock_prov = _RevalMockProvider(script)
    app.state.llm_provider = mock_prov

    with TestClient(app) as client:
        init_resp = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "Build a website with Stripe payment gateway.",
                "acknowledge_hosted_processing": True,
            },
        )
        prev = init_resp.json()

        # 1. Privacy gate blocks secret token in reply
        secret_resp = client.post(
            "/api/v1/revalidate",
            json={
                "previous_analysis": prev,
                "client_replies": [
                    {
                        "id": "reply_sec",
                        "reply_text": "Use api_key=supersecret123456.",
                        "source_type": "chat",
                        "reply_date": "2027-01-01",
                    }
                ],
                "acknowledge_hosted_processing": True,
            },
        )
        assert secret_resp.status_code == 422
        assert secret_resp.json()["error"]["code"] == "HIGH_SEVERITY_SENSITIVE_DATA"

        # 2. Contradictory reply surfaces conflict & downgrades confirmed item
        reval_resp = client.post(
            "/api/v1/revalidate",
            json={
                "previous_analysis": prev,
                "client_replies": [
                    {
                        "id": "reply_contra",
                        "reply_text": "Actually, No Stripe payment gateway.",
                        "source_type": "email",
                        "reply_date": "2027-01-01",
                    }
                ],
                "acknowledge_hosted_processing": True,
            },
        )
        assert reval_resp.status_code == 200
        body = reval_resp.json()
        assert len(body["proposed_analysis"]["conflicts"]) >= 1
        assert any(t["change_type"] == "contradiction" for t in body["transitions"])
