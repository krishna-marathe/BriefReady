"""Bounded live benchmark for Adaption models (never logs or prints API keys)."""

import asyncio
import json
import time

import httpx
from app.core.config import get_settings
from app.engines.evidence.gate import EvidenceGate
from app.engines.extraction.ai_extractor import AIExtractionResponse
from app.engines.intake.preprocessing import preprocess_request
from app.prompts.extraction import EXTRACTION_SYSTEM_PROMPT, build_extraction_user_prompt
from app.providers.hosted_provider import HostedOpenAICompatibleProvider

MODELS = ["qwen4-35b-a3b", "gemma-4-31b-it", "glm-5.3-flash"]
BENCH_CASES = [
    ("case1_vague", "Build a modern website quickly."),
    (
        "case2_structured",
        "Build a three-page website with a contact form. Client will provide the logo. "
        "Add booking if the budget allows. No payment gateway. Need it ASAP.",
    ),
]


async def _probe_json_schema_support(api_key: str, endpoint: str, model: str) -> dict[str, str]:
    results: dict[str, str] = {}
    schema = AIExtractionResponse.model_json_schema()
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(30)) as client:
        for mode_name, rf in [
            ("json_object", {"type": "json_object"}),
            (
                "json_schema",
                {
                    "type": "json_schema",
                    "json_schema": {"name": "AIExtractionResponse", "schema": schema},
                },
            ),
        ]:
            payload = {
                "model": model,
                "temperature": 0.0,
                "max_tokens": 512,
                "response_format": rf,
                "messages": [
                    {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": build_extraction_user_prompt("Build a website.", "Website"),
                    },
                ],
            }
            try:
                r = await client.post(endpoint, json=payload, headers=headers)
                results[mode_name] = f"HTTP {r.status_code}"
            except Exception as exc:
                results[mode_name] = f"ERR {type(exc).__name__}"
    return results


async def main() -> None:
    settings = get_settings()
    if not settings.llm_api_key:
        raise RuntimeError("LLM_API_KEY not set in backend/.env")
    api_key = settings.llm_api_key.get_secret_value().strip()
    endpoint = settings.llm_base_url or "https://api.prod.adaptionlabs.ai/api/v1/chat/completions"

    schema_probe = await _probe_json_schema_support(api_key, endpoint, MODELS[0])
    print("RESPONSE_FORMAT_PROBE:", json.dumps(schema_probe))

    provider = HostedOpenAICompatibleProvider(
        provider_name="adaption",
        api_key=api_key,
        default_model=MODELS[0],
        base_url=endpoint,
    )

    for model in MODELS:
        for case_name, text in BENCH_CASES:
            doc = preprocess_request(text).document
            t0 = time.perf_counter()
            try:
                res = await provider.generate_structured(
                    system_prompt=EXTRACTION_SYSTEM_PROMPT,
                    user_content=build_extraction_user_prompt(text, "Website"),
                    response_schema=AIExtractionResponse,
                    model_id=model,
                    timeout_seconds=30,
                    max_output_tokens=1536,
                    max_retries=1,
                )
                ms = round((time.perf_counter() - t0) * 1000, 1)
                gate = EvidenceGate().evaluate(res.candidates, doc)
                valid_quotes = sum(
                    1
                    for c in res.candidates
                    if c.proposed_quote and c.proposed_quote in text
                )
                print(
                    json.dumps(
                        {
                            "model": model,
                            "case": case_name,
                            "status": "OK",
                            "latency_ms": ms,
                            "candidates": len(res.candidates),
                            "valid_quotes": f"{valid_quotes}/{len(res.candidates)}",
                            "gate_rejected": len(gate.rejected_items),
                            "gate_review": len(gate.review_queue),
                        }
                    )
                )
            except Exception as exc:
                ms = round((time.perf_counter() - t0) * 1000, 1)
                print(
                    json.dumps(
                        {
                            "model": model,
                            "case": case_name,
                            "status": "ERROR",
                            "latency_ms": ms,
                            "error_type": type(exc).__name__,
                            "error": str(exc),
                        }
                    )
                )


if __name__ == "__main__":
    asyncio.run(main())
