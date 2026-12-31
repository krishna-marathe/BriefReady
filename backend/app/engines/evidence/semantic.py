"""Typed semantic verification boundary and batched hosted semantic verifier."""

import json
from abc import ABC, abstractmethod
from enum import StrEnum

from pydantic import BaseModel, Field

from app.prompts.semantic_verification import (
    SEMANTIC_VERIFICATION_SYSTEM_PROMPT,
    build_semantic_batch_user_prompt,
)
from app.providers.base import LLMProvider
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import CandidateRequirement
from app.schemas.source import SourceDocument


class SemanticVerificationState(StrEnum):
    """Possible semantic support states."""

    SUPPORTED = "supported"
    UNSUPPORTED = "unsupported"
    UNCERTAIN = "uncertain"
    NOT_EVALUATED = "not_evaluated"


class SemanticVerificationResult(BaseModel):
    """Structured output of a semantic verifier."""

    state: SemanticVerificationState
    reason: str
    rule_id: str | None = None


class SemanticVerifier(ABC):
    """Abstract interface for semantic entailment/support verification."""

    @abstractmethod
    def verify(
        self,
        candidate: CandidateRequirement,
        evidence_spans: list[EvidenceSpan],
    ) -> SemanticVerificationResult:
        """Evaluate whether evidence_spans semantically support candidate.statement."""
        raise NotImplementedError


_NARROW_DETERMINISTIC_PREFIXES = (
    "Requested deliverable: ",
    "Requested feature: ",
    "Explicitly excluded from scope: ",
    "Timeline reference: ",
    "Responsibility stated: ",
    "Unclear specification requiring clarification: ",
)


class DeterministicNarrowSemanticVerifier(SemanticVerifier):
    """Conservative Phase 2 verifier: only accepts narrow deterministic extractions."""

    def verify(
        self,
        candidate: CandidateRequirement,
        evidence_spans: list[EvidenceSpan],
    ) -> SemanticVerificationResult:
        if not evidence_spans:
            return SemanticVerificationResult(
                state=SemanticVerificationState.UNSUPPORTED,
                reason="No verified evidence spans provided.",
                rule_id="semantic.no_evidence",
            )

        if candidate.statement.startswith(_NARROW_DETERMINISTIC_PREFIXES):
            quote_lower = evidence_spans[0].quote.lower()
            stmt_lower = candidate.statement.lower()
            core_claim = stmt_lower.split(": ", 1)[-1].rstrip(".").strip("'")
            if quote_lower in stmt_lower or (core_claim and core_claim in quote_lower):
                return SemanticVerificationResult(
                    state=SemanticVerificationState.SUPPORTED,
                    reason="Narrow deterministic extraction directly anchored to verified quote.",
                    rule_id="semantic.deterministic_narrow",
                )

        return SemanticVerificationResult(
            state=SemanticVerificationState.NOT_EVALUATED,
            reason=(
                "Paraphrased or semantic interpretation requires semantic verification; "
                "cannot enter confirmed scope on quotation match alone."
            ),
            rule_id="semantic.pending_llm",
        )


class SemanticBatchItemVerdict(BaseModel):
    """Single item verdict returned by the independent semantic verification LLM call."""

    candidate_id: str
    state: SemanticVerificationState
    reason: str = Field(..., min_length=1, max_length=400)


class SemanticBatchResponse(BaseModel):
    """Batched semantic verification response."""

    verdicts: list[SemanticBatchItemVerdict] = Field(default_factory=list)


def _local_context(source_doc: SourceDocument, spans: list[EvidenceSpan]) -> str:
    if not spans:
        return ""
    seg_texts: list[str] = []
    for sp in spans:
        matched = next(
            (
                s.text
                for s in source_doc.segments
                if s.start_offset <= sp.start_offset and sp.end_offset <= s.end_offset
            ),
            sp.quote,
        )
        if matched not in seg_texts:
            seg_texts.append(matched)
    return " ".join(seg_texts)


async def verify_semantic_batch(
    *,
    items: list[tuple[CandidateRequirement, list[EvidenceSpan]]],
    source_doc: SourceDocument,
    provider: LLMProvider,
    model_id: str | None = None,
    timeout_seconds: int = 25,
    max_output_tokens: int = 1536,
    max_retries: int = 1,
) -> dict[str, SemanticVerificationResult]:
    """Run one batched independent semantic verification call for non-narrow candidates."""
    if not items:
        return {}

    payload = [
        {
            "candidate_id": cand.temp_id,
            "statement": cand.statement,
            "category": cand.category.value,
            "modality": cand.modality.value,
            "condition": cand.condition,
            "scope_direction": cand.scope_direction.value,
            "source_quotes": [sp.quote for sp in spans],
            "local_context": _local_context(source_doc, spans),
        }
        for cand, spans in items
    ]
    user_prompt = build_semantic_batch_user_prompt(json.dumps(payload, ensure_ascii=False))
    response = await provider.generate_structured(
        system_prompt=SEMANTIC_VERIFICATION_SYSTEM_PROMPT,
        user_content=user_prompt,
        response_schema=SemanticBatchResponse,
        model_id=model_id,
        timeout_seconds=timeout_seconds,
        max_output_tokens=max_output_tokens,
        max_retries=max_retries,
    )

    verdicts: dict[str, SemanticVerificationResult] = {}
    for v in response.verdicts:
        # Never allow an LLM verdict of NOT_EVALUATED to masquerade as SUPPORTED
        verdicts[v.candidate_id] = SemanticVerificationResult(
            state=v.state,
            reason=v.reason,
            rule_id="semantic.hosted_batch",
        )
    return verdicts
