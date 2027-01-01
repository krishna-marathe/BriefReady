"""Integration & unit tests for Phase 5C Semantic Scope Comparison & Baselines."""

from typing import Any, TypeVar

from app.core.config import Settings
from app.engines.scope_change.engine import compare_follow_up_to_baseline
from app.main import create_app
from app.providers.base import LLMProvider
from app.schemas.common import (
    Classification,
    Modality,
    RequirementCategory,
    ScopeDirection,
)
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import Requirement
from app.schemas.scope_change import ProjectBaseline
from app.schemas.source import SourceDocument
from fastapi.testclient import TestClient
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class _ScopeMockProvider(LLMProvider):
    """Scripted mock provider for scope comparison integration tests."""

    provider_name = "mock-adaption"

    def __init__(self, script: list[dict[str, Any]]) -> None:
        self._extractions = [s for s in script if "candidates" in s]
        self._verdicts = [s for s in script if "verdicts" in s]
        self._ext_idx = 0
        self._ver_idx = 0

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
        if "verdicts" in response_schema.model_fields:
            idx = min(self._ver_idx, len(self._verdicts) - 1)
            self._ver_idx += 1
            return response_schema.model_validate(self._verdicts[idx])
        idx = min(self._ext_idx, len(self._extractions) - 1)
        self._ext_idx += 1
        return response_schema.model_validate(self._extractions[idx])


def _span(doc_id: str, quote: str, start: int = 0) -> EvidenceSpan:
    return EvidenceSpan(
        source_document_id=doc_id,
        quote=quote,
        start_offset=start,
        end_offset=start + len(quote),
        verified=True,
    )


def test_scope_engine_paraphrase_modification_removal_and_retention() -> None:
    base_text = "Build a 3-page website with contact form and booking."
    baseline = ProjectBaseline(
        baseline_id="base_001",
        project_id="proj_001",
        version_number=1,
        version_label="v1 - Initial review",
        created_at_iso="2027-01-01T00:00:00Z",
        is_user_reviewed=True,
        is_client_approved=False,
        source_document=SourceDocument(id="doc_base", raw_text=base_text),
        requirements=[
            Requirement(
                id="req_001",
                category=RequirementCategory.DELIVERABLE,
                statement="Build a 3-page website.",
                classification=Classification.CONFIRMED,
                modality=Modality.MANDATORY,
                scope_direction=ScopeDirection.INCLUSION,
                evidence_spans=[_span("doc_base", "3-page website", 8)],
            ),
            Requirement(
                id="req_002",
                category=RequirementCategory.FEATURE,
                statement="Include contact form.",
                classification=Classification.CONFIRMED,
                modality=Modality.MANDATORY,
                scope_direction=ScopeDirection.INCLUSION,
                evidence_spans=[_span("doc_base", "contact form", 28)],
            ),
            Requirement(
                id="req_003",
                category=RequirementCategory.FEATURE,
                statement="Include booking.",
                classification=Classification.CONFIRMED,
                modality=Modality.MANDATORY,
                scope_direction=ScopeDirection.INCLUSION,
                evidence_spans=[_span("doc_base", "booking", 45)],
            ),
        ],
    )

    follow_up_reqs = [
        # Modified page count
        Requirement(
            id="fu_1",
            category=RequirementCategory.DELIVERABLE,
            statement="Build a 5-page website.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("doc_fu", "5-page website", 0)],
        ),
        # Paraphrased duplicate ("inquiry form" ~ "contact form")
        Requirement(
            id="fu_2",
            category=RequirementCategory.FEATURE,
            statement="Include inquiry form.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("doc_fu", "inquiry form", 20)],
        ),
        # New added requirement
        Requirement(
            id="fu_3",
            category=RequirementCategory.FEATURE,
            statement="Add blog section.",
            classification=Classification.CONFIRMED,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("doc_fu", "blog section", 40)],
        ),
        # Vague follow-up remains unclear
        Requirement(
            id="fu_4",
            category=RequirementCategory.FEATURE,
            statement="Make it very modern.",
            classification=Classification.UNCLEAR,
            modality=Modality.UNSPECIFIED,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("doc_fu", "very modern", 60)],
        ),
    ]

    changes, merged, _, impacts = compare_follow_up_to_baseline(
        baseline=baseline,
        follow_up_reqs=follow_up_reqs,
    )

    types_by_stmt = {c.proposed_statement: c.change_type for c in changes}
    assert types_by_stmt["Build a 5-page website."] == "modified"
    assert types_by_stmt["Include inquiry form."] == "duplicate"
    assert types_by_stmt["Add blog section."] == "added"
    assert types_by_stmt["Make it very modern."] == "unclear"
    # Omitted requirement ("Include booking.") is retained unchanged, NEVER removed
    assert types_by_stmt["Include booking."] == "unchanged"
    assert any(r.statement == "Include booking." for r in merged)
    assert any(i.assessment == "Potential additional effort" for i in impacts)


def test_compare_scope_api_tampered_baseline_and_explicit_removal() -> None:
    script = [
        # Initial analyze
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
                    "category": "feature",
                    "statement": "Include booking.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "inclusion",
                    "proposed_quote": "booking",
                },
            ]
        },
        {
            "verdicts": [
                {"candidate_id": "ai_001", "state": "supported", "reason": "Explicit."},
                {"candidate_id": "ai_002", "state": "supported", "reason": "Explicit."},
            ]
        },
        # Follow-up compare-scope: explicit removal of booking
        {
            "candidates": [
                {
                    "temp_id": "1",
                    "category": "exclusion",
                    "statement": "Remove booking feature.",
                    "proposed_classification": "confirmed",
                    "modality": "mandatory",
                    "scope_direction": "exclusion",
                    "proposed_quote": "remove booking",
                }
            ]
        },
        {
            "verdicts": [
                {"candidate_id": "ai_001", "state": "supported", "reason": "Explicit removal."}
            ]
        },
    ]

    app = create_app(Settings(environment="test", llm_model="mock-qwen4"))
    app.state.llm_provider = _ScopeMockProvider(script)

    with TestClient(app) as client:
        init_resp = client.post(
            "/api/v1/analyze",
            json={
                "raw_text": "Build a website with booking.",
                "acknowledge_hosted_processing": True,
            },
        )
        assert init_resp.status_code == 200
        prev = init_resp.json()

        # Tamper one baseline requirement quote so it doesn't match source_document
        tampered_reqs = list(prev["requirements"])
        tampered_reqs.append(
            {
                "id": "req_tampered",
                "category": "feature",
                "statement": "Invented crypto checkout.",
                "classification": "confirmed",
                "modality": "mandatory",
                "scope_direction": "inclusion",
                "evidence_spans": [
                    {
                        "source_document_id": prev["source_document"]["id"],
                        "quote": "crypto checkout",
                        "start_offset": 0,
                        "end_offset": 15,
                        "verified": True,
                    }
                ],
                "evidence_origin": "original_request",
                "human_review_status": "pending_review",
                "owner": "builder",
                "priority": "P2",
                "related_ids": [],
                "vague_terms": [],
            }
        )

        baseline = {
            "baseline_id": "base_1",
            "project_id": prev["request_id"],
            "version_number": 1,
            "version_label": "v1 - Initial review",
            "created_at_iso": "2027-01-01T00:00:00Z",
            "is_user_reviewed": True,
            "is_client_approved": False,
            "source_document": prev["source_document"],
            "requirements": tampered_reqs,
            "deliverables": prev["deliverables_checklist"],
        }

        cmp_resp = client.post(
            "/api/v1/compare-scope",
            json={
                "baseline": baseline,
                "follow_up": {
                    "id": "fu_1",
                    "message_text": "Please remove booking from scope.",
                    "source_type": "email",
                    "message_date": "2027-01-01",
                    "related_version": 1,
                },
                "previous_analysis": prev,
                "acknowledge_hosted_processing": True,
            },
        )

    assert cmp_resp.status_code == 200
    body = cmp_resp.json()
    assert body["comparison_token"].startswith("cmp_tok_")
    assert any(c["change_type"] == "explicit_removal_requested" for c in body["changes"])
    # Tampered baseline requirement must have been downgraded to unclear
    tampered_after = next(
        r for r in body["proposed_analysis"]["requirements"] if r["id"] == "req_tampered"
    )
    assert tampered_after["classification"] == "unclear"


def test_scope_engine_unclear_paraphrase_is_duplicate_and_timeout_budget() -> None:
    """Unclear semantic paraphrases should not create duplicate unclear requirements."""
    from app.core.config import Settings

    assert Settings(_env_file=None).request_timeout_seconds == 60

    base_text = "Build a website with a contact form."
    baseline = ProjectBaseline(
        baseline_id="base_u1",
        project_id="proj_u1",
        version_number=1,
        version_label="v1",
        created_at_iso="2027-01-01T00:00:00Z",
        source_document=SourceDocument(id="doc_u1", raw_text=base_text),
        requirements=[
            Requirement(
                id="req_u1",
                category=RequirementCategory.FEATURE,
                statement="The website must include a contact form.",
                classification=Classification.UNCLEAR,
                modality=Modality.MANDATORY,
                scope_direction=ScopeDirection.INCLUSION,
                evidence_spans=[_span("doc_u1", "contact form", 23)],
            )
        ],
    )
    fu_reqs = [
        Requirement(
            id="fu_u1",
            category=RequirementCategory.FEATURE,
            statement="The website must include an inquiry form.",
            classification=Classification.UNCLEAR,
            modality=Modality.MANDATORY,
            scope_direction=ScopeDirection.INCLUSION,
            evidence_spans=[_span("doc_fu", "inquiry form", 0)],
        )
    ]
    changes, merged, _, _ = compare_follow_up_to_baseline(
        baseline=baseline,
        follow_up_reqs=fu_reqs,
    )
    assert len(changes) == 1
    assert changes[0].change_type == "duplicate"
    assert changes[0].approval_status == "needs_clarification"
    assert len(merged) == 1
