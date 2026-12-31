"""Execute the 4 bounded live AI smoke tests against POST /api/v1/analyze."""

import json
import time

from app.core.config import get_settings
from app.main import create_app
from fastapi.testclient import TestClient

SMOKE_CASES = [
    ("case1_basic_vague", "Build a modern website quickly."),
    (
        "case2_structured",
        "Build a three-page website with a contact form. Client will provide the logo. "
        "Add booking if the budget allows. No payment gateway. Need it ASAP.",
    ),
    (
        "case3_design_context",
        "Design a minimalist brand identity and logo for a new restaurant.",
    ),
    (
        "case4_conflict",
        "The website must include a payment gateway. "
        "Payment integration is not part of this project.",
    ),
]


def main() -> None:
    settings = get_settings()
    if not settings.llm_provider or not settings.llm_model or not settings.llm_api_key:
        raise RuntimeError("Live provider not configured in backend/.env")

    with TestClient(create_app(settings)) as client:
        for name, raw_text in SMOKE_CASES:
            t0 = time.perf_counter()
            resp = client.post(
                "/api/v1/analyze",
                json={"raw_text": raw_text, "acknowledge_hosted_processing": True},
            )
            ms = round((time.perf_counter() - t0) * 1000, 1)
            if resp.status_code != 200:
                print(
                    json.dumps(
                        {
                            "case": name,
                            "status": resp.status_code,
                            "latency_ms": ms,
                            "error": resp.json(),
                        }
                    )
                )
                continue

            body = resp.json()
            reqs = body["requirements"]
            quote_total = sum(len(r["evidence_spans"]) for r in reqs)
            quote_valid = sum(
                1
                for r in reqs
                for sp in r["evidence_spans"]
                if raw_text[sp["start_offset"] : sp["end_offset"]] == sp["quote"]
            )
            print(
                json.dumps(
                    {
                        "case": name,
                        "status": resp.status_code,
                        "provider": settings.llm_provider,
                        "model": settings.llm_model,
                        "latency_ms": ms,
                        "provider_calls": body["validation_audit"]["provider_calls"],
                        "profile": body["project_context"]["profile_id"],
                        "confirmed": body["readiness"]["confirmed_count"],
                        "unclear": body["readiness"]["unclear_count"],
                        "missing": body["readiness"]["missing_count"],
                        "conflicts": len(body["conflicts"]),
                        "rejected": body["validation_audit"]["candidates_rejected"],
                        "valid_quotes": f"{quote_valid}/{quote_total}",
                        "checklist_count": len(body["deliverables_checklist"]),
                        "questions_count": len(body["questions"]),
                        "sample_reqs": [
                            (
                                r["category"],
                                r["classification"],
                                r["scope_direction"],
                                r["statement"],
                            )
                            for r in reqs[:6]
                        ],
                    }
                )
            )


if __name__ == "__main__":
    main()
