"""Unified deterministic NLP signal scanner."""

from enum import StrEnum

from pydantic import BaseModel, Field

from app.engines.nlp.entities import extract_entities
from app.engines.nlp.modality import detect_modality_signals
from app.engines.nlp.patterns import (
    CONSTRAINT_PATTERN,
    DEFERRED_CONTENT_PATTERN,
    DELIVERABLE_PATTERN,
    FEATURE_PATTERN,
    PASSIVE_RESPONSIBILITY_PATTERN,
    RESPONSIBILITY_PATTERN,
    UNRESOLVED_REFERENCE_PATTERN,
)
from app.engines.nlp.scope import detect_scope_clauses


class SignalCategory(StrEnum):
    """Deterministic NLP signal taxonomy."""

    DELIVERABLE = "deliverable"
    FEATURE = "feature"
    CONSTRAINT = "constraint"
    DATE_DEADLINE = "date_deadline"
    QUANTITY = "quantity"
    BUDGET = "budget"
    RESPONSIBILITY = "responsibility"
    CONDITION = "condition"
    INCLUSION_EXCLUSION = "inclusion_exclusion"
    MODALITY = "modality"
    VAGUE_EXPRESSION = "vague_expression"
    UNRESOLVED_REFERENCE = "unresolved_reference"


class NLPSignal(BaseModel):
    """Structured deterministic signal anchored to exact source offsets."""

    signal_id: str
    category: SignalCategory
    phrase: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    rule_id: str
    extracted_value: dict[str, object] | None = None
    limitations: str | None = None


def scan_nlp_signals(raw_text: str) -> list[NLPSignal]:
    """Run deterministic NLP scanners over raw_text without external network calls."""
    signals: list[NLPSignal] = []
    counter = 1

    def _next_id() -> str:
        nonlocal counter
        sid = f"sig_{counter:03d}"
        counter += 1
        return sid

    for m in DELIVERABLE_PATTERN.finditer(raw_text):
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.DELIVERABLE,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.deliverable.keyword",
            )
        )

    for m in FEATURE_PATTERN.finditer(raw_text):
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.FEATURE,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.feature.keyword",
            )
        )

    for m in CONSTRAINT_PATTERN.finditer(raw_text):
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.CONSTRAINT,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.constraint.keyword",
            )
        )

    for ent in extract_entities(raw_text):
        cat = (
            SignalCategory.DATE_DEADLINE
            if ent.entity_type == "date_deadline"
            else SignalCategory.BUDGET
            if ent.entity_type == "budget"
            else SignalCategory.QUANTITY
        )
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=cat,
                phrase=ent.phrase,
                start_offset=ent.start_offset,
                end_offset=ent.end_offset,
                rule_id=f"nlp.entity.{ent.entity_type}.{ent.precision.value}",
                extracted_value={
                    "precision": ent.precision.value,
                    "numeric_value": ent.numeric_value,
                    "max_value": ent.max_value,
                    "unit": ent.unit,
                    "currency": ent.currency,
                },
                limitations=ent.note,
            )
        )

    for mod in detect_modality_signals(raw_text):
        cat = (
            SignalCategory.CONDITION
            if mod.condition_text is not None
            else SignalCategory.MODALITY
        )
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=cat,
                phrase=mod.phrase,
                start_offset=mod.start_offset,
                end_offset=mod.end_offset,
                rule_id=f"nlp.modality.{mod.modality.value}",
                extracted_value={
                    "modality": mod.modality.value,
                    "condition_text": mod.condition_text,
                    "is_ambiguous_modality": mod.is_ambiguous_modality,
                },
            )
        )

    for scope_sig in detect_scope_clauses(raw_text):
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.INCLUSION_EXCLUSION,
                phrase=scope_sig.phrase,
                start_offset=scope_sig.start_offset,
                end_offset=scope_sig.end_offset,
                rule_id=f"nlp.scope.{scope_sig.scope_direction.value}",
                extracted_value={
                    "scope_direction": scope_sig.scope_direction.value,
                    "target_text": scope_sig.target_text,
                },
            )
        )

    for m in RESPONSIBILITY_PATTERN.finditer(raw_text):
        party = m.group("party").strip()
        uncertain = party.lower() in {"we", "our team"}
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.RESPONSIBILITY,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.responsibility.active",
                extracted_value={
                    "party": party,
                    "action": m.group("action").strip(),
                    "object": m.group("object").strip(),
                    "uncertain_party": uncertain,
                },
                limitations=(
                    "Speaker identity for 'we'/'our team' is unverified." if uncertain else None
                ),
            )
        )

    for m in PASSIVE_RESPONSIBILITY_PATTERN.finditer(raw_text):
        party = m.group("party").strip()
        uncertain = party.lower() in {"us", "we"}
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.RESPONSIBILITY,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.responsibility.passive",
                extracted_value={
                    "party": party,
                    "object": m.group("object").strip(),
                    "uncertain_party": uncertain,
                },
                limitations="Speaker identity for 'us'/'we' is unverified." if uncertain else None,
            )
        )

    for m in DEFERRED_CONTENT_PATTERN.finditer(raw_text):
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.RESPONSIBILITY,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.responsibility.deferred",
                limitations="Responsibility and delivery date for deferred assets are unspecified.",
            )
        )

    for m in UNRESOLVED_REFERENCE_PATTERN.finditer(raw_text):
        signals.append(
            NLPSignal(
                signal_id=_next_id(),
                category=SignalCategory.UNRESOLVED_REFERENCE,
                phrase=m.group(0),
                start_offset=m.start(),
                end_offset=m.end(),
                rule_id="nlp.reference.unresolved",
                limitations="External or prior reference not included in pasted request.",
            )
        )

    signals.sort(key=lambda s: (s.start_offset, s.end_offset))
    return signals
