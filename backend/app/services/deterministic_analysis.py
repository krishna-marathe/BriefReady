"""Stateless internal deterministic analysis orchestration service."""

from pydantic import BaseModel, Field

from app.engines.ambiguity.detector import AmbiguityFinding, detect_ambiguities
from app.engines.context.classifier import ContextClassificationResult, classify_project_context
from app.engines.evidence.gate import EvidenceGate, GateOutcome
from app.engines.extraction.deterministic import extract_deterministic_candidates
from app.engines.intake.preprocessing import preprocess_request
from app.engines.intake.privacy import DetailedPrivacyWarning
from app.engines.intake.validator import InputValidationResult, validate_input
from app.engines.nlp.scanner import NLPSignal, scan_nlp_signals
from app.schemas.project import ProjectProfile
from app.schemas.requirement import CandidateRequirement
from app.schemas.source import SourceDocument


class DeterministicAnalysisResult(BaseModel):
    """Typed internal result of the Phase 2 deterministic analysis pipeline."""

    validation: InputValidationResult
    source_document: SourceDocument | None = None
    detailed_privacy_warnings: list[DetailedPrivacyWarning] = Field(default_factory=list)
    context: ContextClassificationResult | None = None
    nlp_signals: list[NLPSignal] = Field(default_factory=list)
    ambiguities: list[AmbiguityFinding] = Field(default_factory=list)
    candidates: list[CandidateRequirement] = Field(default_factory=list)
    gate_outcome: GateOutcome | None = None


def run_deterministic_analysis(
    raw_text: str,
    profiles: list[ProjectProfile],
    *,
    manual_profile_id: str | None = None,
    max_chars: int = 20000,
    document_id: str | None = None,
) -> DeterministicAnalysisResult:
    """Execute the stateless Phase 2 deterministic pipeline end-to-end."""
    validation = validate_input(raw_text, max_chars=max_chars)
    if not validation.is_acceptable:
        return DeterministicAnalysisResult(validation=validation)

    preprocessed = preprocess_request(raw_text, document_id=document_id)
    source_doc = preprocessed.document

    context = classify_project_context(
        raw_text,
        profiles,
        manual_profile_id=manual_profile_id,
    )
    nlp_signals = scan_nlp_signals(raw_text)
    ambiguities = detect_ambiguities(raw_text)
    candidates = extract_deterministic_candidates(source_doc, nlp_signals, ambiguities)

    gate = EvidenceGate()
    gate_outcome = gate.evaluate(candidates, source_doc, ambiguities)

    return DeterministicAnalysisResult(
        validation=validation,
        source_document=source_doc,
        detailed_privacy_warnings=preprocessed.detailed_privacy_warnings,
        context=context,
        nlp_signals=nlp_signals,
        ambiguities=ambiguities,
        candidates=candidates,
        gate_outcome=gate_outcome,
    )
