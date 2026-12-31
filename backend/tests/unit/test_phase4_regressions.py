"""Phase 4 pre-integration backend regression tests."""

from typing import Any

from app.core.config import Settings
from app.engines.intake.segmentation import segment_text
from app.engines.nlp.entities import extract_entities
from app.engines.nlp.scope import detect_scope_clauses
from app.main import create_app
from app.providers.base import LLMProvider
from fastapi.testclient import TestClient


class _MockEmptyProvider(LLMProvider):
    provider_name = "mock-provider"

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
        if "verdicts" in response_schema.model_fields:
            return response_schema.model_validate({"verdicts": []})
        return response_schema.model_validate({"candidates": []})


def test_decimal_currency_urls_abbreviations_preserved_across_clauses() -> None:
    text = (
        "Load time must be under 2.5 seconds. Budget is $2,500. "
        "See https://example.com/path?a=1&b=2 e.g. v1.2 by 2027-03-15."
    )
    segments = segment_text(text)
    assert len(segments) == 3
    assert "$2,500" in segments[1].text
    assert "2.5 seconds" in segments[0].text
    assert "https://example.com/path?a=1&b=2" in segments[2].text

    entities = extract_entities(text)
    budget = next(e for e in entities if e.entity_type == "budget")
    assert budget.numeric_value == 2500.0
    assert budget.phrase == "$2,500"

    # Clause splitting must NOT split '$2,500' into '$2' and '500'
    clauses = detect_scope_clauses("Include booking for $2,500, but no payment gateway.")
    assert any("$2,500" in c.phrase for c in clauses)


def test_conflicting_deadlines_and_features_withheld_from_confirmed_scope() -> None:
    text = (
        "Build a website with a contact form. No payment gateway. "
        "Actually include payment gateway. Launch by 2027-03-15. "
        "Wait, launch by 2027-04-01 instead."
    )
    settings = Settings(environment="test", llm_model="mock")
    app = create_app(settings)
    app.state.llm_provider = _MockEmptyProvider()

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analyze",
            json={"raw_text": text, "acknowledge_hosted_processing": True},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert len(body["conflicts"]) >= 2

        # Neither conflicting deadline nor conflicting payment gateway is Confirmed
        confirmed_stmts = [
            r["statement"].lower()
            for r in body["requirements"]
            if r["classification"] == "confirmed"
        ]
        assert not any("2027-03-15" in s or "2027-04-01" in s for s in confirmed_stmts)
        assert not any("payment gateway" in s for s in confirmed_stmts)


def test_explicit_quantity_and_conditional_deliverable_in_brief() -> None:
    text = "Build a 4-page website. Add booking if the budget allows."
    settings = Settings(environment="test", llm_model="mock")
    app = create_app(settings)
    app.state.llm_provider = _MockEmptyProvider()

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analyze",
            json={"raw_text": text, "acknowledge_hosted_processing": True},
        )
        assert resp.status_code == 200
        body = resp.json()
        cond_items = [
            d for d in body["deliverables_checklist"] if "Conditional:" in d["label"]
        ]
        assert len(cond_items) == 1
        assert "budget allows" in cond_items[0]["label"].lower()
