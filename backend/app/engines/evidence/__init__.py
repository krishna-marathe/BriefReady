"""Evidence location, validation, consistency, semantic boundary, and prevention gate."""

from app.engines.evidence.gate import (
    EvidenceGate,
    GateDecision,
    GateEvaluationResult,
    GateOutcome,
)
from app.engines.evidence.locator import EvidenceLocationResult, locate_exact_evidence
from app.engines.evidence.semantic import (
    DeterministicNarrowSemanticVerifier,
    SemanticVerificationResult,
    SemanticVerificationState,
    SemanticVerifier,
)

__all__ = [
    "DeterministicNarrowSemanticVerifier",
    "EvidenceGate",
    "EvidenceLocationResult",
    "GateDecision",
    "GateEvaluationResult",
    "GateOutcome",
    "SemanticVerificationResult",
    "SemanticVerificationState",
    "SemanticVerifier",
    "locate_exact_evidence",
]
