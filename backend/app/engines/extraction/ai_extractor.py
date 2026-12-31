"""AI-powered structured requirement extraction engine."""

from pydantic import BaseModel, Field

from app.prompts.extraction import EXTRACTION_SYSTEM_PROMPT, build_extraction_user_prompt
from app.providers.base import LLMProvider
from app.schemas.requirement import CandidateRequirement

MAX_AI_CANDIDATES = 40


class AIExtractionResponse(BaseModel):
    """Structured JSON schema expected from the hosted LLM extraction call."""

    candidates: list[CandidateRequirement] = Field(
        default_factory=list, max_length=MAX_AI_CANDIDATES
    )


async def extract_ai_candidates(
    *,
    raw_text: str,
    profile_name: str,
    provider: LLMProvider,
    model_id: str | None = None,
    timeout_seconds: int = 25,
    max_output_tokens: int = 2048,
    max_retries: int = 1,
) -> list[CandidateRequirement]:
    """Invoke the configured LLMProvider to propose untrusted CandidateRequirement records."""
    user_prompt = build_extraction_user_prompt(raw_text, profile_name)
    result = await provider.generate_structured(
        system_prompt=EXTRACTION_SYSTEM_PROMPT,
        user_content=user_prompt,
        response_schema=AIExtractionResponse,
        model_id=model_id,
        timeout_seconds=timeout_seconds,
        max_output_tokens=max_output_tokens,
        max_retries=max_retries,
    )
    # Assign deterministic AI temp_ids so provenance is traceable
    normalized: list[CandidateRequirement] = []
    for idx, cand in enumerate(result.candidates[:MAX_AI_CANDIDATES], start=1):
        normalized.append(cand.model_copy(update={"temp_id": f"ai_{idx:03d}"}))
    return normalized
