"""Bounded live Adaption evaluation runner with strict 1-to-1 matching (Phase 5F.2)."""

import asyncio
import json
import statistics
import sys
import time
from pathlib import Path

from app.core.config import get_settings
from app.providers.factory import create_llm_provider
from app.schemas.analysis import AnalysisRequest, RevalidationRequest
from app.schemas.clarification import ClientReplyRecord
from app.schemas.common import Classification, Modality, ScopeDirection
from app.schemas.scope_change import FollowUpMessage, ProjectBaseline, ScopeComparisonRequest
from app.services.analysis_service import AnalysisService
from app.services.profile_service import ProfileService


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(round((pct / 100.0) * (len(sorted_vals) - 1)))))
    return sorted_vals[idx]


def _one_to_one_match(
    haystacks: list[str],
    expected_keywords: list[str],
) -> tuple[int, set[int], set[int]]:
    """Greedy 1-to-1 bipartite match between predicted requirements and expected items."""
    matched_pred: set[int] = set()
    matched_gt: set[int] = set()
    for gi, kw in enumerate(expected_keywords):
        kw_low = kw.lower()
        for pi, hay in enumerate(haystacks):
            if pi in matched_pred:
                continue
            if kw_low in hay:
                matched_pred.add(pi)
                matched_gt.add(gi)
                break
    return len(matched_gt), matched_pred, matched_gt


async def run_corpus_eval(corpus_filename: str) -> dict[str, object]:
    """Execute bounded live Adaption qwen4-35b-a3b evaluation with 1-to-1 matching."""
    settings = get_settings().model_copy(update={"request_timeout_seconds": 60})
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
    cases = json.loads((fixtures_dir / corpus_filename).read_text(encoding="utf-8"))

    latencies_ms: list[float] = []
    total_provider_calls = 0
    success_count = 0
    failure_count = 0
    timeout_count = 0

    quote_total = 0
    quote_valid = 0
    total_reqs = 0
    unclear_reqs = 0
    unsupported_confirmed = 0

    tp_total = 0
    fp_total = 0
    fn_total = 0
    conf_tp = 0
    conf_fp = 0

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
                total_reqs += 1
                if req.classification == Classification.UNCLEAR:
                    unclear_reqs += 1
                for sp in req.evidence_spans:
                    quote_total += 1
                    if sp.verified and sp.verify_against_text(res.source_document.raw_text):
                        quote_valid += 1
                if req.classification == Classification.CONFIRMED and not req.evidence_spans:
                    unsupported_confirmed += 1

            exp_conf = list(case.get("expected_confirmed", []))
            exp_unc = list(case.get("expected_unclear", []))
            exp_all = exp_conf + exp_unc
            if exp_all:
                hays = [
                    (r.statement + " " + " ".join(sp.quote for sp in r.evidence_spans)).lower()
                    for r in res.requirements
                ]
                tp, matched_pred, _ = _one_to_one_match(hays, exp_all)
                tp_total += tp
                fp_total += len(res.requirements) - len(matched_pred)
                fn_total += len(exp_all) - tp

                # Confirmed precision (1-to-1 against expected_confirmed + valid evidence)
                conf_indices = [
                    i
                    for i, r in enumerate(res.requirements)
                    if r.classification == Classification.CONFIRMED
                ]
                conf_hays = [hays[i] for i in conf_indices]
                c_tp, c_matched, _ = _one_to_one_match(conf_hays, exp_conf or exp_all)
                conf_tp += c_tp
                conf_fp += len(conf_indices) - len(c_matched)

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
                    and ("payment" in r.statement.lower() or "checkout" in r.statement.lower())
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
                    ScopeComparisonRequest(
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
    precision = round(tp_total / (tp_total + fp_total), 4) if (tp_total + fp_total) else 0.0
    recall = round(tp_total / (tp_total + fn_total), 4) if (tp_total + fn_total) else 0.0
    f1 = (
        round((2 * precision * recall) / (precision + recall), 4)
        if (precision + recall) > 0
        else 0.0
    )
    conf_prec = round(conf_tp / (conf_tp + conf_fp), 4) if (conf_tp + conf_fp) else 0.0
    abstention = round(unclear_reqs / total_reqs, 4) if total_reqs else 0.0

    return {
        "corpus": corpus_filename,
        "provider": provider.provider_name,
        "model": settings.llm_model,
        "total_cases": len(cases),
        "success_count": success_count,
        "failure_count": failure_count,
        "timeout_count": timeout_count,
        "total_provider_calls": total_provider_calls,
        "quote_valid": quote_valid,
        "quote_total": quote_total,
        "tp": tp_total,
        "fp": fp_total,
        "fn": fn_total,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "confirmed_tp": conf_tp,
        "confirmed_fp": conf_fp,
        "confirmed_precision": conf_prec,
        "abstention_rate": abstention,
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
    corpus_arg = sys.argv[1] if len(sys.argv) > 1 else "phase5f_evaluation_corpus.json"
    summary = asyncio.run(run_corpus_eval(corpus_arg))
    print(json.dumps(summary, indent=2, ensure_ascii=False))
