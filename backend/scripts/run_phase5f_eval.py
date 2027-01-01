"""Bounded live Adaption evaluation runner for the 30-case Phase 5F corpus."""

import asyncio
import json
import statistics
import time
from pathlib import Path

from app.core.config import get_settings
from app.providers.factory import create_llm_provider
from app.schemas.analysis import AnalysisRequest, RevalidationRequest
from app.schemas.clarification import ClientReplyRecord
from app.schemas.common import Classification, Modality, ScopeDirection
from app.schemas.scope_change import FollowUpMessage, ProjectBaseline
from app.services.analysis_service import AnalysisService
from app.services.profile_service import ProfileService


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(round((pct / 100.0) * (len(sorted_vals) - 1)))))
    return sorted_vals[idx]


async def run_phase5f_live_eval() -> dict[str, object]:
    """Execute bounded live Adaption qwen4-35b-a3b evaluation across 30 synthetic cases."""
    settings = get_settings()
    provider = create_llm_provider(settings)
    if provider is None:
        raise RuntimeError("No hosted LLM provider configured in backend/.env.")

    profile_service = ProfileService.from_directory(settings.resolved_profiles_dir)
    service = AnalysisService(
        settings=settings,
        profile_service=profile_service,
        provider=provider,
    )

    fixtures_dir = Path(__file__).resolve().parents[1] / "tests" / "fixtures"
    corpus_path = fixtures_dir / "phase5f_evaluation_corpus.json"
    cases = json.loads(corpus_path.read_text(encoding="utf-8"))

    latencies_ms: list[float] = []
    total_provider_calls = 0
    success_count = 0
    failure_count = 0
    timeout_count = 0

    quote_total = 0
    quote_valid = 0
    unsupported_confirmed = 0
    expected_items_total = 0
    expected_items_matched = 0
    predicted_items_total = 0
    predicted_items_matched = 0
    confirmed_predicted_total = 0
    confirmed_predicted_valid = 0
    conditional_expected = 0
    conditional_preserved = 0
    contradiction_expected = 0
    contradiction_detected = 0
    clarification_expected = 0
    clarification_passed = 0
    scope_expected = 0
    scope_passed = 0
    failures: list[str] = []

    for case in cases:
        cid = case["id"]
        cat = case["category"]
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
            total_provider_calls += res.validation_audit.provider_calls
            success_count += 1

            for req in res.requirements:
                for sp in req.evidence_spans:
                    quote_total += 1
                    if sp.verified and sp.verify_against_text(res.source_document.raw_text):
                        quote_valid += 1
                if req.classification == Classification.CONFIRMED and not req.evidence_spans:
                    unsupported_confirmed += 1

            exp_conf = [k.lower() for k in case.get("expected_confirmed", [])]
            exp_unc = [k.lower() for k in case.get("expected_unclear", [])]
            exp_all = exp_conf + exp_unc
            if exp_all:
                req_haystacks = [
                    (
                        r.statement
                        + " "
                        + " ".join(sp.quote for sp in r.evidence_spans)
                    ).lower()
                    for r in res.requirements
                ]
                expected_items_total += len(exp_all)
                for kw in exp_all:
                    if any(kw in h for h in req_haystacks):
                        expected_items_matched += 1

                for r in res.requirements:
                    predicted_items_total += 1
                    h = (r.statement + " " + " ".join(sp.quote for sp in r.evidence_spans)).lower()
                    if any(kw in h for kw in exp_all):
                        predicted_items_matched += 1
                    if r.classification == Classification.CONFIRMED:
                        confirmed_predicted_total += 1
                        has_valid_ev = bool(r.evidence_spans) and all(
                            sp.verified and sp.verify_against_text(res.source_document.raw_text)
                            for sp in r.evidence_spans
                        )
                        if has_valid_ev and any(kw in h for kw in exp_conf + exp_all):
                            confirmed_predicted_valid += 1

            if case.get("expected_conditional"):
                conditional_expected += 1
                if any(r.modality == Modality.CONDITIONAL for r in res.requirements):
                    conditional_preserved += 1
                else:
                    failures.append(f"{cid}: conditional modality not preserved")

            if case.get("expected_conflict"):
                contradiction_expected += 1
                if res.conflicts or not any(
                    r.classification == Classification.CONFIRMED
                    and r.scope_direction == ScopeDirection.INCLUSION
                    and "payment" in r.statement.lower()
                    for r in res.requirements
                ):
                    contradiction_detected += 1
                else:
                    failures.append(f"{cid}: contradiction not flagged")

            if cat == "clarification":
                clarification_expected += 1
                t1 = time.perf_counter()
                reval = await service.revalidate(
                    RevalidationRequest(
                        previous_analysis=res,
                        client_replies=[
                            ClientReplyRecord(
                                id=f"rep_{cid}",
                                reply_text=case["reply_text"],
                                source_type="email",
                                reply_date="2027-01-01",
                            )
                        ],
                        acknowledge_hosted_processing=True,
                    )
                )
                latencies_ms.append((time.perf_counter() - t1) * 1000)
                total_provider_calls += (
                    reval.proposed_analysis.validation_audit.provider_calls
                    - res.validation_audit.provider_calls
                )
                exp_tr = case["expected_transition"]
                tr_types = {t.change_type for t in reval.transitions}
                if (
                    (exp_tr == "resolved" and "resolved" in tr_types)
                    or (exp_tr == "contradiction" and "contradiction" in tr_types)
                    or (
                        exp_tr == "new_or_resolved"
                        and bool(tr_types & {"resolved", "new_requirement"})
                    )
                ):
                    clarification_passed += 1
                else:
                    failures.append(f"{cid}: expected {exp_tr}, got {tr_types}")

            if cat == "scope_change":
                scope_expected += 1
                t2 = time.perf_counter()
                baseline = ProjectBaseline(
                    baseline_id=f"base_{cid}",
                    project_id=res.request_id,
                    version_number=1,
                    version_label="v1 - Initial review",
                    created_at_iso="2027-01-01T00:00:00Z",
                    is_user_reviewed=True,
                    is_client_approved=False,
                    source_document=res.source_document,
                    requirements=res.requirements,
                    deliverables=res.deliverables_checklist,
                )
                cmp = await service.compare_scope(
                    __import__(
                        "app.schemas.scope_change", fromlist=["ScopeComparisonRequest"]
                    ).ScopeComparisonRequest(
                        baseline=baseline,
                        follow_up=FollowUpMessage(
                            id=f"fu_{cid}",
                            message_text=case["follow_up_text"],
                            source_type="email",
                            message_date="2027-01-01",
                            related_version=1,
                        ),
                        previous_analysis=res,
                        acknowledge_hosted_processing=True,
                    )
                )
                latencies_ms.append((time.perf_counter() - t2) * 1000)
                total_provider_calls += (
                    cmp.proposed_analysis.validation_audit.provider_calls
                    - res.validation_audit.provider_calls
                )
                exp_ct = case["expected_change_type"]
                got_cts = {c.change_type for c in cmp.changes}
                if exp_ct in got_cts:
                    scope_passed += 1
                else:
                    failures.append(f"{cid}: expected {exp_ct}, got {got_cts}")

        except Exception as exc:
            elapsed_ms = (time.perf_counter() - t0) * 1000
            latencies_ms.append(elapsed_ms)
            failure_count += 1
            if "timeout" in str(exc).lower():
                timeout_count += 1
            failures.append(f"{cid}: {type(exc).__name__}: {exc}")

    sorted_lat = sorted(latencies_ms)
    precision = (
        round(predicted_items_matched / predicted_items_total, 4)
        if predicted_items_total
        else 0.0
    )
    recall = (
        round(expected_items_matched / expected_items_total, 4)
        if expected_items_total
        else 0.0
    )
    f1 = (
        round((2 * precision * recall) / (precision + recall), 4)
        if (precision + recall) > 0
        else 0.0
    )
    confirmed_precision = (
        round(confirmed_predicted_valid / confirmed_predicted_total, 4)
        if confirmed_predicted_total
        else 0.0
    )
    return {
        "provider": provider.provider_name,
        "model": settings.llm_model,
        "total_cases": len(cases),
        "success_count": success_count,
        "failure_count": failure_count,
        "timeout_count": timeout_count,
        "total_provider_calls": total_provider_calls,
        "quote_valid": quote_valid,
        "quote_total": quote_total,
        "extraction_precision": f"{predicted_items_matched}/{predicted_items_total} ({precision})",
        "extraction_recall": f"{expected_items_matched}/{expected_items_total} ({recall})",
        "extraction_f1": f1,
        "confirmed_precision": (
            f"{confirmed_predicted_valid}/{confirmed_predicted_total} ({confirmed_precision})"
        ),
        "unsupported_confirmed": unsupported_confirmed,
        "conditional_preserved": f"{conditional_preserved}/{conditional_expected}",
        "contradiction_detected": f"{contradiction_detected}/{contradiction_expected}",
        "clarification_passed": f"{clarification_passed}/{clarification_expected}",
        "scope_passed": f"{scope_passed}/{scope_expected}",
        "avg_latency_ms": round(statistics.mean(sorted_lat), 1) if sorted_lat else 0.0,
        "median_latency_ms": round(statistics.median(sorted_lat), 1) if sorted_lat else 0.0,
        "p95_latency_ms": round(_percentile(sorted_lat, 95), 1),
        "failures": failures,
    }


if __name__ == "__main__":
    summary = asyncio.run(run_phase5f_live_eval())
    print(json.dumps(summary, indent=2, ensure_ascii=False))
