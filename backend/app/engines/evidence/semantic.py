"""Typed semantic verification boundary for Phase 2 -> Phase 3 integration.

In Phase 2, semantic verification is intentionally conservative:
- Narrowly scoped deterministic candidates whose quote matches explicit rule
  output without adding unstated facts may be marked `supported`.
- Arbitrary paraphrases or LLM-generated interpretations remain `not_evaluated`
  or `uncertain` until a Phase 3 semantic verifier evaluates them.
"""

from abc import ABC, abstractmethod
from enum import StrEnum

from pydantic import BaseModel

from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import CandidateRequirement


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
            if quote_lower in candidate.statement.lower():
                return SemanticVerificationResult(
                    state=SemanticVerificationState.SUPPORTED,
                    reason="Narrow deterministic extraction directly anchored to verified quote.",
                    rule_id="semantic.deterministic_narrow",
                )

        return SemanticVerificationResult(
            state=SemanticVerificationState.NOT_EVALUATED,
            reason=(
                "Paraphrased or semantic interpretation requires Phase 3 semantic verification; "
                "cannot enter confirmed scope on quotation match alone."
            ),
            rule_id="semantic.pending_phase3",
        )
