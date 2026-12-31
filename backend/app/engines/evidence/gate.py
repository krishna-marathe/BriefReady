"""Central Evidence & Hallucination Prevention Gate.

Fail-closed pipeline:
  CandidateRequirement
    -> Exact quote & span location
    -> Structural evidence validation
    -> Deterministic consistency checks
    -> Semantic verification (sync narrow OR batched hosted hybrid)
    -> Gate decision (accepted | requires_review | rejected)
"""

from enum import StrEnum

from pydantic import BaseModel, Field

from app.engines.ambiguity.detector import AmbiguityFinding
from app.engines.evidence.consistency import check_candidate_consistency
from app.engines.evidence.locator import locate_exact_evidence
from app.engines.evidence.semantic import (
    DeterministicNarrowSemanticVerifier,
    SemanticVerificationResult,
    SemanticVerificationState,
    SemanticVerifier,
    verify_semantic_batch,
)
from app.engines.evidence.validator import validate_structural_evidence
from app.providers.base import LLMProvider
from app.schemas.common import Classification, EvidenceOrigin, IssueType
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import CandidateRequirement, Requirement
from app.schemas.source import SourceDocument


class GateDecision(StrEnum):
    """Final gate disposition for a candidate requirement."""

    ACCEPTED = "accepted"
    REQUIRES_REVIEW = "requires_review"
    REJECTED = "rejected"


class GateEvaluationResult(BaseModel):
    """Detailed validation outcome for a single CandidateRequirement."""

    candidate_id: str
    decision: GateDecision
    validated_evidence: list[EvidenceSpan] = Field(default_factory=list)
    reason_codes: list[str] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)
    rule_ids: list[str] = Field(default_factory=list)
    semantic_state: SemanticVerificationState
    requirement: Requirement | None = None


class GateOutcome(BaseModel):
    """Aggregated outcome across all candidates evaluated by the gate."""

    accepted_requirements: list[Requirement] = Field(default_factory=list)
    review_queue: list[GateEvaluationResult] = Field(default_factory=list)
    rejected_items: list[GateEvaluationResult] = Field(default_factory=list)
    evaluations: list[GateEvaluationResult] = Field(default_factory=list)


class EvidenceGate:
    """Central deterministic + hybrid semantic validation orchestrator."""

    def __init__(self, semantic_verifier: SemanticVerifier | None = None) -> None:
        self.semantic_verifier = semantic_verifier or DeterministicNarrowSemanticVerifier()

    def _prefilter_candidates(
        self,
        candidates: list[CandidateRequirement],
        source_doc: SourceDocument,
    ) -> tuple[
        list[tuple[CandidateRequirement, list[EvidenceSpan]]],
        list[GateEvaluationResult],
        list[GateEvaluationResult],
    ]:
        """Run exact location, structural checks, and deterministic consistency first."""
        passed_deterministic: list[tuple[CandidateRequirement, list[EvidenceSpan]]] = []
        pre_review: list[GateEvaluationResult] = []
        pre_rejected: list[GateEvaluationResult] = []

        for cand in candidates:
            loc = locate_exact_evidence(source_doc, cand.proposed_quote)
            if not loc.found:
                pre_rejected.append(
                    GateEvaluationResult(
                        candidate_id=cand.temp_id,
                        decision=GateDecision.REJECTED,
                        reason_codes=[loc.reason_code],
                        reasons=[loc.reason],
                        rule_ids=["gate.locator"],
                        semantic_state=SemanticVerificationState.UNSUPPORTED,
                    )
                )
                continue

            if loc.is_ambiguous_occurrence:
                pre_review.append(
                    GateEvaluationResult(
                        candidate_id=cand.temp_id,
                        decision=GateDecision.REQUIRES_REVIEW,
                        validated_evidence=loc.spans,
                        reason_codes=[loc.reason_code],
                        reasons=[loc.reason],
                        rule_ids=["gate.locator.disambiguation"],
                        semantic_state=SemanticVerificationState.UNCERTAIN,
                    )
                )
                continue

            struct = validate_structural_evidence(
                source_doc=source_doc,
                classification=cand.proposed_classification,
                evidence_origin=EvidenceOrigin.ORIGINAL_REQUEST,
                evidence_spans=loc.spans,
            )
            if not struct.is_valid:
                pre_rejected.append(
                    GateEvaluationResult(
                        candidate_id=cand.temp_id,
                        decision=GateDecision.REJECTED,
                        validated_evidence=loc.spans,
                        reason_codes=struct.reason_codes,
                        reasons=struct.reasons,
                        rule_ids=["gate.structural"],
                        semantic_state=SemanticVerificationState.UNSUPPORTED,
                    )
                )
                continue

            cons = check_candidate_consistency(cand, loc.spans, source_doc)
            if not cons.is_consistent:
                pre_rejected.append(
                    GateEvaluationResult(
                        candidate_id=cand.temp_id,
                        decision=GateDecision.REJECTED,
                        validated_evidence=loc.spans,
                        reason_codes=cons.reason_codes,
                        reasons=cons.reasons,
                        rule_ids=cons.rule_ids,
                        semantic_state=SemanticVerificationState.UNSUPPORTED,
                    )
                )
                continue

            passed_deterministic.append((cand, loc.spans))

        return passed_deterministic, pre_review, pre_rejected

    def _finalize(
        self,
        passed_deterministic: list[tuple[CandidateRequirement, list[EvidenceSpan]]],
        pre_review: list[GateEvaluationResult],
        pre_rejected: list[GateEvaluationResult],
        semantic_map: dict[str, SemanticVerificationResult],
        ambiguities: list[AmbiguityFinding],
    ) -> GateOutcome:
        accepted: list[Requirement] = []
        review_queue: list[GateEvaluationResult] = list(pre_review)
        rejected: list[GateEvaluationResult] = list(pre_rejected)
        evaluations: list[GateEvaluationResult] = list(pre_rejected) + list(pre_review)

        for idx, (cand, spans) in enumerate(passed_deterministic, start=1):
            sem = semantic_map[cand.temp_id]
            rule_ids = [sem.rule_id] if sem.rule_id else []

            if sem.state == SemanticVerificationState.UNSUPPORTED:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REJECTED,
                    validated_evidence=spans,
                    reason_codes=["SEMANTIC_UNSUPPORTED"],
                    reasons=[sem.reason],
                    rule_ids=rule_ids,
                    semantic_state=sem.state,
                )
                rejected.append(res)
                evaluations.append(res)
                continue

            if sem.state in {
                SemanticVerificationState.UNCERTAIN,
                SemanticVerificationState.NOT_EVALUATED,
            }:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REQUIRES_REVIEW,
                    validated_evidence=spans,
                    reason_codes=[f"SEMANTIC_{sem.state.value.upper()}"],
                    reasons=[sem.reason],
                    rule_ids=rule_ids,
                    semantic_state=sem.state,
                )
                review_queue.append(res)
                evaluations.append(res)
                continue

            overlapping_vague = [
                amb.phrase
                for amb in ambiguities
                if any(
                    not (amb.end_offset <= sp.start_offset or amb.start_offset >= sp.end_offset)
                    for sp in spans
                )
            ]
            final_classification = cand.proposed_classification
            issue_type: IssueType | None = None
            ambiguity_reason = cand.ambiguity_note
            reason_codes: list[str] = []
            reasons: list[str] = []

            if overlapping_vague and final_classification == Classification.CONFIRMED:
                final_classification = Classification.UNCLEAR
                issue_type = IssueType.VAGUE_TERM
                ambiguity_reason = (
                    ambiguity_reason or "Contains vague wording requiring clarification."
                )
                reason_codes.append("DOWNGRADED_VAGUE_MODIFIER")
                reasons.append("Downgraded to 'unclear' due to overlapping vague term.")

            req = Requirement(
                id=f"req_{idx:03d}",
                category=cand.category,
                statement=cand.statement,
                classification=final_classification,
                modality=cand.modality,
                scope_direction=cand.scope_direction,
                condition=cand.condition,
                owner=cand.owner,
                evidence_spans=spans,
                evidence_origin=EvidenceOrigin.ORIGINAL_REQUEST,
                issue_type=issue_type,
                ambiguity_reason=ambiguity_reason,
                vague_terms=overlapping_vague,
            )
            accepted.append(req)
            res = GateEvaluationResult(
                candidate_id=cand.temp_id,
                decision=GateDecision.ACCEPTED,
                validated_evidence=spans,
                reason_codes=reason_codes or ["VALIDATED_EVIDENCE_SUPPORTED"],
                reasons=reasons
                or ["Candidate passed exact quote, consistency, and semantic checks."],
                rule_ids=rule_ids,
                semantic_state=sem.state,
                requirement=req,
            )
            evaluations.append(res)

        return GateOutcome(
            accepted_requirements=accepted,
            review_queue=review_queue,
            rejected_items=rejected,
            evaluations=evaluations,
        )

    def evaluate(
        self,
        candidates: list[CandidateRequirement],
        source_doc: SourceDocument,
        ambiguities: list[AmbiguityFinding] | None = None,
    ) -> GateOutcome:
        """Synchronous deterministic evaluation (Phase 2 compatibility)."""
        ambiguities = ambiguities or []
        passed_det, pre_review, pre_rejected = self._prefilter_candidates(candidates, source_doc)
        semantic_map = {
            cand.temp_id: self.semantic_verifier.verify(cand, spans) for cand, spans in passed_det
        }
        return self._finalize(passed_det, pre_review, pre_rejected, semantic_map, ambiguities)

    async def evaluate_with_hosted_semantics(
        self,
        candidates: list[CandidateRequirement],
        source_doc: SourceDocument,
        ambiguities: list[AmbiguityFinding] | None = None,
        *,
        provider: LLMProvider | None = None,
        semantic_enabled: bool = True,
        model_id: str | None = None,
        timeout_seconds: int = 25,
        max_output_tokens: int = 1536,
        max_retries: int = 1,
    ) -> GateOutcome:
        """Hybrid evaluation: deterministic checks first, then batched hosted semantic check."""
        ambiguities = ambiguities or []
        passed_det, pre_review, pre_rejected = self._prefilter_candidates(candidates, source_doc)

        semantic_map: dict[str, SemanticVerificationResult] = {}
        needs_llm: list[tuple[CandidateRequirement, list[EvidenceSpan]]] = []

        for cand, spans in passed_det:
            narrow_res = self.semantic_verifier.verify(cand, spans)
            if narrow_res.state == SemanticVerificationState.SUPPORTED:
                semantic_map[cand.temp_id] = narrow_res
            else:
                needs_llm.append((cand, spans))

        if needs_llm and semantic_enabled and provider is not None:
            batch_verdicts = await verify_semantic_batch(
                items=needs_llm,
                source_doc=source_doc,
                provider=provider,
                model_id=model_id,
                timeout_seconds=timeout_seconds,
                max_output_tokens=max_output_tokens,
                max_retries=max_retries,
            )
            for cand, _ in needs_llm:
                semantic_map[cand.temp_id] = batch_verdicts.get(
                    cand.temp_id,
                    SemanticVerificationResult(
                        state=SemanticVerificationState.NOT_EVALUATED,
                        reason="Semantic verifier omitted candidate; held for human review.",
                        rule_id="semantic.omitted",
                    ),
                )
        else:
            for cand, _ in needs_llm:
                semantic_map[cand.temp_id] = SemanticVerificationResult(
                    state=SemanticVerificationState.NOT_EVALUATED,
                    reason="Semantic verification disabled or unavailable; held for review.",
                    rule_id="semantic.not_evaluated",
                )

        return self._finalize(passed_det, pre_review, pre_rejected, semantic_map, ambiguities)
