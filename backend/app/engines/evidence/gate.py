"""Central Evidence & Hallucination Prevention Gate.

Fail-closed pipeline:
  CandidateRequirement
    -> Source identity & exact quote/span location
    -> Structural evidence validation
    -> Deterministic consistency checks
    -> Semantic verification state
    -> Gate decision (accepted | requires_review | rejected)

Note: This gate reduces hallucination risk via deterministic grounding and
consistency checks; it does not claim a 'zero hallucination' guarantee.
"""

from enum import StrEnum

from pydantic import BaseModel, Field

from app.engines.ambiguity.detector import AmbiguityFinding
from app.engines.evidence.consistency import check_candidate_consistency
from app.engines.evidence.locator import locate_exact_evidence
from app.engines.evidence.semantic import (
    DeterministicNarrowSemanticVerifier,
    SemanticVerificationState,
    SemanticVerifier,
)
from app.engines.evidence.validator import validate_structural_evidence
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
    """Central deterministic validation orchestrator."""

    def __init__(self, semantic_verifier: SemanticVerifier | None = None) -> None:
        self.semantic_verifier = semantic_verifier or DeterministicNarrowSemanticVerifier()

    def evaluate(
        self,
        candidates: list[CandidateRequirement],
        source_doc: SourceDocument,
        ambiguities: list[AmbiguityFinding] | None = None,
    ) -> GateOutcome:
        """Evaluate every candidate fail-closed before any item enters validated scope."""
        ambiguities = ambiguities or []
        accepted: list[Requirement] = []
        review_queue: list[GateEvaluationResult] = []
        rejected: list[GateEvaluationResult] = []
        evaluations: list[GateEvaluationResult] = []

        for idx, cand in enumerate(candidates, start=1):
            reason_codes: list[str] = []
            reasons: list[str] = []
            rule_ids: list[str] = []

            # 1. Exact quote & span location
            loc = locate_exact_evidence(source_doc, cand.proposed_quote)
            if not loc.found:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REJECTED,
                    reason_codes=[loc.reason_code],
                    reasons=[loc.reason],
                    rule_ids=["gate.locator"],
                    semantic_state=SemanticVerificationState.UNSUPPORTED,
                )
                rejected.append(res)
                evaluations.append(res)
                continue

            if loc.is_ambiguous_occurrence:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REQUIRES_REVIEW,
                    validated_evidence=loc.spans,
                    reason_codes=[loc.reason_code],
                    reasons=[loc.reason],
                    rule_ids=["gate.locator.disambiguation"],
                    semantic_state=SemanticVerificationState.UNCERTAIN,
                )
                review_queue.append(res)
                evaluations.append(res)
                continue

            # 2. Structural evidence validation
            struct = validate_structural_evidence(
                source_doc=source_doc,
                classification=cand.proposed_classification,
                evidence_origin=EvidenceOrigin.ORIGINAL_REQUEST,
                evidence_spans=loc.spans,
            )
            if not struct.is_valid:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REJECTED,
                    validated_evidence=loc.spans,
                    reason_codes=struct.reason_codes,
                    reasons=struct.reasons,
                    rule_ids=["gate.structural"],
                    semantic_state=SemanticVerificationState.UNSUPPORTED,
                )
                rejected.append(res)
                evaluations.append(res)
                continue

            # 3. Deterministic consistency checks
            cons = check_candidate_consistency(cand, loc.spans, source_doc)
            if not cons.is_consistent:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REJECTED,
                    validated_evidence=loc.spans,
                    reason_codes=cons.reason_codes,
                    reasons=cons.reasons,
                    rule_ids=cons.rule_ids,
                    semantic_state=SemanticVerificationState.UNSUPPORTED,
                )
                rejected.append(res)
                evaluations.append(res)
                continue

            # 4. Semantic verification boundary
            sem = self.semantic_verifier.verify(cand, loc.spans)
            if sem.rule_id:
                rule_ids.append(sem.rule_id)

            if sem.state in {
                SemanticVerificationState.UNSUPPORTED,
                SemanticVerificationState.UNCERTAIN,
                SemanticVerificationState.NOT_EVALUATED,
            }:
                res = GateEvaluationResult(
                    candidate_id=cand.temp_id,
                    decision=GateDecision.REQUIRES_REVIEW,
                    validated_evidence=loc.spans,
                    reason_codes=[f"SEMANTIC_{sem.state.value.upper()}"],
                    reasons=[sem.reason],
                    rule_ids=rule_ids,
                    semantic_state=sem.state,
                )
                review_queue.append(res)
                evaluations.append(res)
                continue

            # 5. Check if verified span overlaps a vague-term finding
            overlapping_vague = [
                amb.phrase
                for amb in ambiguities
                if any(
                    not (amb.end_offset <= sp.start_offset or amb.start_offset >= sp.end_offset)
                    for sp in loc.spans
                )
            ]
            final_classification = cand.proposed_classification
            issue_type: IssueType | None = None
            ambiguity_reason = cand.ambiguity_note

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
                evidence_spans=loc.spans,
                evidence_origin=EvidenceOrigin.ORIGINAL_REQUEST,
                issue_type=issue_type,
                ambiguity_reason=ambiguity_reason,
                vague_terms=overlapping_vague,
            )

            accepted.append(req)
            res = GateEvaluationResult(
                candidate_id=cand.temp_id,
                decision=GateDecision.ACCEPTED,
                validated_evidence=loc.spans,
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
