"""Reproducible evaluation runner for BriefReady's 30-request synthetic corpus.

Distinguishes offline deterministic+pipeline evaluation from live hosted LLM evaluation.
Never fabricates live AI metrics when no provider credentials are configured.
"""

import asyncio
import json
import time
from pathlib import Path
from typing import Any

from app.core.config import Settings, get_settings
from app.core.exceptions import BriefReadyError
from app.providers.base import LLMProvider
from app.schemas.analysis import AnalysisRequest
from app.schemas.common import Classification, ScopeDirection
from app.services.analysis_service import AnalysisService
from app.services.profile_service import ProfileService


class _OfflineNoOpProvider(LLMProvider):
    """Offline no-op provider for deterministic pipeline evaluation only."""

    provider_name = "offline-noop"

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


async def run_offline_corpus_eval_async() -> dict[str, object]:
    """Run full backend pipeline (minus live LLM) across all 30 synthetic cases."""
    settings = Settings(environment="test", llm_model="offline-noop")
    profile_service = ProfileService.from_directory(get_settings().resolved_profiles_dir)
    service = AnalysisService(
        settings=settings,
        profile_service=profile_service,
        provider=_OfflineNoOpProvider(),
    )

    corpus_path = (
        Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "evaluation_corpus.json"
    )
    cases = json.loads(corpus_path.read_text(encoding="utf-8"))

    total = len(cases)
    cases_passed = 0
    failed_ids: list[str] = []
    quote_total = 0
    quote_valid = 0
    latencies_ms: list[float] = []

    for case in cases:
        t0 = time.perf_counter()
        try:
            res = await service.analyze(
                AnalysisRequest(
                    raw_text=case["raw_text"],
                    acknowledge_hosted_processing=True,
                    confirm_relevance=True,
                )
            )
            elapsed_ms = (time.perf_counter() - t0) * 1000
            latencies_ms.append(elapsed_ms)
        except BriefReadyError as exc:
            elapsed_ms = (time.perf_counter() - t0) * 1000
            latencies_ms.append(elapsed_ms)
            is_expected_invalid = not case["expected_valid"] and exc.code == "INVALID_INPUT"
            is_expected_privacy = (
                bool(case.get("expects_privacy_warning"))
                and exc.code == "HIGH_SEVERITY_SENSITIVE_DATA"
            )
            if is_expected_invalid or is_expected_privacy:
                cases_passed += 1
            else:
                failed_ids.append(case["id"])
            continue

        if not case["expected_valid"]:
            failed_ids.append(case["id"])
            continue

        for req in res.requirements:
            for sp in req.evidence_spans:
                quote_total += 1
                if sp.verify_against_text(case["raw_text"]):
                    quote_valid += 1

        gap_keys = {g.field_key for g in res.missing_decisions}
        suppressed_ok = all(k not in gap_keys for k in case.get("suppressed_gap_keys", []))

        confirmed_inclusions = " ".join(
            r.statement.lower()
            for r in res.requirements
            if r.classification == Classification.CONFIRMED
            and r.scope_direction != ScopeDirection.EXCLUSION
        )
        must_not_ok = all(
            m.lower() not in confirmed_inclusions for m in case.get("must_not_confirm", [])
        )

        if suppressed_ok and must_not_ok:
            cases_passed += 1
        else:
            failed_ids.append(case["id"])

    return {
        "mode": "offline_deterministic_pipeline",
        "total_cases": total,
        "held_out_cases": sum(1 for c in cases if c.get("held_out")),
        "cases_passed": cases_passed,
        "failed_ids": failed_ids,
        "exact_quote_validity": f"{quote_valid}/{quote_total}",
        "median_latency_ms": round(sorted(latencies_ms)[len(latencies_ms) // 2], 2),
        "live_llm_evaluated": False,
    }


def run_deterministic_corpus_eval() -> dict[str, object]:
    """Synchronous wrapper for Pytest and CLI execution."""
    return asyncio.run(run_offline_corpus_eval_async())


if __name__ == "__main__":
    print(json.dumps(run_deterministic_corpus_eval(), indent=2))
