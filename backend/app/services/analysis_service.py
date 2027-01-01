"""Complete stateless analysis orchestration service (Phase 3)."""

import asyncio
import uuid

from app.core.config import Settings
from app.core.exceptions import BriefReadyError
from app.engines.ambiguity.detector import detect_ambiguities
from app.engines.brief_builder.builder import (
    build_deliverables_checklist,
    build_project_brief,
)
from app.engines.context.classifier import classify_project_context
from app.engines.evidence.gate import EvidenceGate
from app.engines.extraction.ai_extractor import extract_ai_candidates
from app.engines.extraction.deterministic import extract_deterministic_candidates
from app.engines.extraction.reconciler import reconcile_candidates
from app.engines.gap_detection.detector import detect_missing_decisions
from app.engines.intake.preprocessing import preprocess_request
from app.engines.intake.privacy import PrivacySeverity
from app.engines.intake.validator import InputValidity, validate_input
from app.engines.nlp.scanner import scan_nlp_signals
from app.engines.questions.generator import generate_questions
from app.engines.readiness.scorer import evaluate_project_readiness
from app.engines.revalidation.engine import merge_revalidated_requirements
from app.engines.risk.detector import detect_project_risks
from app.engines.scope_change.engine import compare_follow_up_to_baseline
from app.providers.base import LLMProvider, LLMProviderError
from app.providers.exceptions import (
    ProviderInvalidResponseError,
    ProviderNotConfiguredError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from app.schemas.analysis import (
    AnalysisRequest,
    AnalysisResult,
    ProfileSwitchPreviewRequest,
    ProfileSwitchPreviewResponse,
    RevalidationPreviewResponse,
    RevalidationRequest,
    ValidationAudit,
)
from app.schemas.common import Classification, RequirementCategory, ScopeDirection
from app.schemas.project import ProjectContext
from app.schemas.requirement import Conflict, Requirement
from app.schemas.scope_change import ScopeComparisonRequest, ScopeComparisonResponse
from app.schemas.source import PrivacyWarning
from app.services.profile_service import ProfileService


def _map_provider_error(exc: LLMProviderError) -> BriefReadyError:
    if isinstance(exc, ProviderNotConfiguredError):
        return BriefReadyError(status_code=503, code=exc.code, message=exc.message, retryable=False)
    if isinstance(exc, ProviderRateLimitError):
        return BriefReadyError(status_code=429, code=exc.code, message=exc.message, retryable=True)
    if isinstance(exc, ProviderTimeoutError):
        return BriefReadyError(status_code=504, code=exc.code, message=exc.message, retryable=True)
    if isinstance(exc, ProviderInvalidResponseError):
        return BriefReadyError(status_code=502, code=exc.code, message=exc.message, retryable=True)
    if isinstance(exc, ProviderUnavailableError):
        return BriefReadyError(status_code=503, code=exc.code, message=exc.message, retryable=True)
    return BriefReadyError(
        status_code=502, code=exc.code, message=exc.message, retryable=exc.retryable
    )


class AnalysisService:
    """Stateless, concurrency-bounded orchestrator for POST /api/v1/analyze."""

    def __init__(
        self,
        *,
        settings: Settings,
        profile_service: ProfileService,
        provider: LLMProvider | None,
    ) -> None:
        self._settings = settings
        self._profile_service = profile_service
        self._provider = provider
        self._semaphore = asyncio.Semaphore(settings.llm_max_concurrent_requests)

    async def analyze(
        self,
        request: AnalysisRequest,
        *,
        request_id: str | None = None,
    ) -> AnalysisResult:
        """Execute full 19-stage analysis pipeline without fabricating results on failure."""
        req_id = request_id or f"req_{uuid.uuid4().hex[:12]}"

        # 1. Input validation
        validation = validate_input(
            request.raw_text,
            max_chars=self._settings.max_project_request_chars,
        )
        if not validation.is_acceptable:
            raise BriefReadyError(
                status_code=400,
                code="INVALID_INPUT",
                message=" ".join(validation.errors),
                retryable=False,
            )

        # 2. Relevance confirmation gate
        if (
            validation.validity == InputValidity.POSSIBLY_IRRELEVANT
            and not request.confirm_relevance
        ):
            raise BriefReadyError(
                status_code=422,
                code="RELEVANCE_CONFIRMATION_REQUIRED",
                message=(
                    "Input does not clearly resemble a project request. "
                    "Set confirm_relevance=true to proceed anyway."
                ),
                retryable=False,
            )

        # 3. Hosted processing acknowledgment gate
        if not request.acknowledge_hosted_processing:
            raise BriefReadyError(
                status_code=422,
                code="HOSTED_PROCESSING_ACK_REQUIRED",
                message=(
                    "Explicit acknowledgment is required before sending request text to "
                    "the configured hosted AI provider (set acknowledge_hosted_processing=true)."
                ),
                retryable=False,
            )

        # 4. Immutable preprocessing & privacy preflight
        preprocessed = preprocess_request(request.raw_text)
        source_doc = preprocessed.document

        high_secrets = [
            w for w in preprocessed.detailed_privacy_warnings if w.severity == PrivacySeverity.HIGH
        ]
        if high_secrets:
            raise BriefReadyError(
                status_code=422,
                code="HIGH_SEVERITY_SENSITIVE_DATA",
                message=(
                    "High-severity sensitive credentials (e.g., API keys, passwords, or private "
                    "keys) were detected. Remove or redact them before hosted AI analysis."
                ),
                retryable=False,
            )

        # 5. Provider readiness check (fail honestly with 503 if not configured)
        if self._provider is None:
            raise BriefReadyError(
                status_code=503,
                code="PROVIDER_NOT_CONFIGURED",
                message=(
                    "Hosted AI analysis is not configured on the server. "
                    "Configure LLM_PROVIDER, LLM_MODEL, and LLM_API_KEY."
                ),
                retryable=False,
            )

        # 6. Context classification & deterministic NLP
        profiles = self._profile_service.list_profiles()
        if request.profile_id is not None:
            # Validates existence (raises 404 PROFILE_NOT_FOUND if unknown)
            self._profile_service.get_profile(request.profile_id)

        context_res = classify_project_context(
            source_doc.raw_text,
            profiles,
            manual_profile_id=request.profile_id,
        )
        active_profile = self._profile_service.get_profile(context_res.selected_profile_id)

        nlp_signals = scan_nlp_signals(source_doc.raw_text)
        ambiguities = detect_ambiguities(source_doc.raw_text)
        det_candidates = extract_deterministic_candidates(source_doc, nlp_signals, ambiguities)

        # 7. Bounded concurrency hosted LLM extraction + batched semantic verification
        provider_calls = 0
        try:
            async with asyncio.timeout(self._settings.request_timeout_seconds):
                async with self._semaphore:
                    ai_candidates = await extract_ai_candidates(
                        raw_text=source_doc.raw_text,
                        profile_name=active_profile.name,
                        provider=self._provider,
                        model_id=self._settings.llm_model,
                        timeout_seconds=self._settings.llm_timeout_seconds,
                        max_output_tokens=self._settings.llm_max_output_tokens,
                        max_retries=self._settings.llm_max_retries,
                    )
                    provider_calls += 1

                    reconciled = reconcile_candidates(det_candidates, ai_candidates)

                    gate = EvidenceGate()
                    gate_outcome = await gate.evaluate_with_hosted_semantics(
                        reconciled.candidates,
                        source_doc,
                        ambiguities,
                        provider=self._provider,
                        semantic_enabled=self._settings.semantic_verification_enabled,
                        model_id=self._settings.llm_model,
                        timeout_seconds=self._settings.llm_timeout_seconds,
                        max_retries=self._settings.llm_max_retries,
                    )
                    if self._settings.semantic_verification_enabled and any(
                        r.rule_ids == ["semantic.hosted_batch"] for r in gate_outcome.evaluations
                    ):
                        provider_calls += 1
        except TimeoutError as exc:
            raise BriefReadyError(
                status_code=504,
                code="ANALYSIS_TIMEOUT",
                message="The analysis exceeded the configured processing deadline.",
                retryable=True,
            ) from exc
        except LLMProviderError as exc:
            raise _map_provider_error(exc) from exc

        # 8. Basic conflict safety: withhold conflicting items from Confirmed scope
        final_reqs = list(gate_outcome.accepted_requirements)
        conflicts: list[Conflict] = []

        # Detect cross-sentence deadline conflicts (multiple distinct exact deadlines)
        exact_deadlines = [
            r
            for r in final_reqs
            if r.category == RequirementCategory.DEADLINE
            and r.classification == Classification.CONFIRMED
        ]
        if len({r.statement.lower() for r in exact_deadlines}) > 1:
            dl_ids = [r.id for r in exact_deadlines]
            dl_spans = [sp for r in exact_deadlines for sp in r.evidence_spans]
            if len(dl_ids) >= 2 and len(dl_spans) >= 2:
                conflicts.append(
                    Conflict(
                        id=f"conf_{len(conflicts) + 1:03d}",
                        summary="Conflicting deadlines detected",
                        explanation=(
                            "Multiple different deadlines were stated across the request; "
                            "withheld from confirmed scope pending clarification."
                        ),
                        related_requirement_ids=dl_ids,
                        evidence_spans=dl_spans,
                    )
                )
            final_reqs = [
                r.model_copy(
                    update={
                        "classification": Classification.UNCLEAR,
                        "ambiguity_reason": "Conflicting deadlines stated in request.",
                    }
                )
                if r.id in dl_ids
                else r
                for r in final_reqs
            ]

        # Detect cross-sentence inclusion vs exclusion conflict on same feature keyword
        exclusions = [
            r for r in final_reqs if r.scope_direction == ScopeDirection.EXCLUSION
        ]
        inclusions = [
            r
            for r in final_reqs
            if r.scope_direction == ScopeDirection.INCLUSION
            and r.category in {RequirementCategory.FEATURE, RequirementCategory.DELIVERABLE}
        ]
        for inc in inclusions:
            inc_quote = (
                inc.evidence_spans[0].quote if inc.evidence_spans else inc.statement
            ).lower()
            inc_tokens = {w for w in inc_quote.split() if len(w) >= 5}
            for exc in exclusions:
                exc_quote = (
                    exc.evidence_spans[0].quote if exc.evidence_spans else exc.statement
                ).lower()
                exc_tokens = {w for w in exc_quote.split() if len(w) >= 5}
                if inc_quote and (inc_quote in exc_quote or bool(inc_tokens & exc_tokens)):
                    if inc.evidence_spans and exc.evidence_spans:
                        conflicts.append(
                            Conflict(
                                id=f"conf_{len(conflicts) + 1:03d}",
                                summary=f"Conflicting inclusion and exclusion for '{inc_quote}'",
                                explanation=(
                                    "Request appears to both include and exclude the same "
                                    "capability; withheld from confirmed scope."
                                ),
                                related_requirement_ids=[inc.id, exc.id],
                                evidence_spans=[inc.evidence_spans[0], exc.evidence_spans[0]],
                            )
                        )
                    final_reqs = [
                        r.model_copy(
                            update={
                                "classification": Classification.UNCLEAR,
                                "ambiguity_reason": (
                                    "Conflicting inclusion and exclusion statements in request."
                                ),
                            }
                        )
                        if r.id in {inc.id, exc.id}
                        else r
                        for r in final_reqs
                    ]

        # Also surface inclusion/exclusion conflicts held in review_queue due to repeated quotes
        for rev in gate_outcome.review_queue:
            if not rev.validated_evidence:
                continue
            rev_quote = rev.validated_evidence[0].quote.lower()
            for exc in exclusions:
                exc_quote = (
                    exc.evidence_spans[0].quote if exc.evidence_spans else exc.statement
                ).lower()
                if rev_quote and rev_quote in exc_quote and exc.evidence_spans:
                    conflicts.append(
                        Conflict(
                            id=f"conf_{len(conflicts) + 1:03d}",
                            summary=f"Conflicting inclusion and exclusion for '{rev_quote}'",
                            explanation=(
                                "Request appears to both include and exclude the same "
                                "capability; withheld from confirmed scope."
                            ),
                            related_requirement_ids=[rev.candidate_id, exc.id],
                            evidence_spans=[rev.validated_evidence[-1], exc.evidence_spans[0]],
                        )
                    )
                    final_reqs = [
                        r.model_copy(
                            update={
                                "classification": Classification.UNCLEAR,
                                "ambiguity_reason": (
                                    "Conflicting inclusion and exclusion statements in request."
                                ),
                            }
                        )
                        if r.id == exc.id
                        else r
                        for r in final_reqs
                    ]

        if reconciled.conflicts:
            conflicting_quotes = {c.topic.lower() for c in reconciled.conflicts}
            updated_reqs = []
            for req in final_reqs:
                if (
                    any(q.quote.lower() in conflicting_quotes for q in req.evidence_spans)
                    and req.classification == Classification.CONFIRMED
                ):
                    req = req.model_copy(
                        update={
                            "classification": Classification.UNCLEAR,
                            "ambiguity_reason": (
                                "Withheld from confirmed scope due to conflicting interpretation."
                            ),
                        }
                    )
                updated_reqs.append(req)
            final_reqs = updated_reqs

        # 9. Gap detection, questions, brief & checklist
        missing_decisions = detect_missing_decisions(
            profile=active_profile,
            requirements=final_reqs,
            raw_text=source_doc.raw_text,
            check_config=request.check_config,
        )
        question_res = generate_questions(
            requirements=final_reqs,
            missing_decisions=missing_decisions,
            profile_id=active_profile.profile_id,
        )
        brief = build_project_brief(
            requirements=final_reqs,
            missing_decisions=missing_decisions,
            profile_name=active_profile.name,
        )
        checklist = build_deliverables_checklist(final_reqs)
        ambiguity_issues = [amb.to_ambiguity_issue(source_doc.id) for amb in ambiguities]
        readiness = evaluate_project_readiness(
            profile=active_profile,
            requirements=final_reqs,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            conflicts=conflicts,
            raw_text=source_doc.raw_text,
            check_config=request.check_config,
        )
        risks = detect_project_risks(
            requirements=final_reqs,
            ambiguities=ambiguity_issues,
            conflicts=conflicts,
            missing_decisions=missing_decisions,
        )
        # Remove empty/duplicate deliverables check
        downgraded_count = sum(
            1 for ev in gate_outcome.evaluations if "DOWNGRADED_VAGUE_MODIFIER" in ev.reason_codes
        )
        audit_warnings = [ev.reasons[0] for ev in gate_outcome.review_queue if ev.reasons]

        # Ensure RequirementCategory import used for clarity if needed
        _ = RequirementCategory.DELIVERABLE

        return AnalysisResult(
            request_id=req_id,
            source_document=source_doc,
            project_context=context_res.context,
            requirements=final_reqs,
            ambiguities=ambiguity_issues,
            conflicts=conflicts,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            secondary_questions=question_res.secondary_questions,
            deliverables_checklist=checklist,
            brief=brief,
            readiness=readiness,
            risks=risks,
            validation_audit=ValidationAudit(
                candidates_extracted=len(reconciled.candidates),
                candidates_rejected=len(gate_outcome.rejected_items),
                candidates_downgraded=downgraded_count,
                duplicates_reconciled=reconciled.duplicates_removed,
                provider_calls=provider_calls,
                warnings=audit_warnings,
            ),
            processing_notice=(
                f"Analyzed with deterministic validation and configured hosted AI "
                f"({self._provider.provider_name}). Original request text was not stored."
            ),
        )

    async def revalidate(
        self,
        request: RevalidationRequest,
        *,
        request_id: str | None = None,
    ) -> RevalidationPreviewResponse:
        """Re-evaluate unresolved requirements using recorded client replies (Phase 5B)."""
        req_id = request_id or f"reval_{uuid.uuid4().hex[:12]}"

        if not request.acknowledge_hosted_processing:
            raise BriefReadyError(
                status_code=422,
                code="HOSTED_PROCESSING_ACK_REQUIRED",
                message=(
                    "Explicit acknowledgment is required before sending client replies to "
                    "the configured hosted AI provider (set acknowledge_hosted_processing=true)."
                ),
                retryable=False,
            )

        if self._provider is None:
            raise BriefReadyError(
                status_code=503,
                code="PROVIDER_NOT_CONFIGURED",
                message=(
                    "No hosted LLM provider is configured. Configure LLM_PROVIDER, "
                    "LLM_MODEL, and LLM_API_KEY on the backend before revalidating."
                ),
                retryable=False,
            )

        try:
            active_profile = self._profile_service.get_profile(
                request.previous_analysis.project_context.profile_id
            )
        except BriefReadyError:
            active_profile = self._profile_service.get_fallback_profile()
        all_privacy_warnings: list[PrivacyWarning] = []
        reply_reqs: list[tuple] = []
        provider_calls = 0
        total_candidates = 0
        total_rejected = 0
        total_downgraded = 0
        total_dupes = 0
        audit_warnings: list[str] = list(request.previous_analysis.validation_audit.warnings)

        for reply in request.client_replies:
            validation = validate_input(
                reply.reply_text,
                max_chars=self._settings.max_project_request_chars,
            )
            if not validation.is_acceptable:
                raise BriefReadyError(
                    status_code=400,
                    code="INVALID_INPUT",
                    message=f"Reply {reply.id}: {' '.join(validation.errors)}",
                    retryable=False,
                )

            preprocessed = preprocess_request(reply.reply_text)
            reply_doc = preprocessed.document
            all_privacy_warnings.extend(reply_doc.privacy_warnings)
            high_secrets = [
                w
                for w in preprocessed.detailed_privacy_warnings
                if w.severity == PrivacySeverity.HIGH
            ]
            if high_secrets:
                raise BriefReadyError(
                    status_code=422,
                    code="HIGH_SEVERITY_SENSITIVE_DATA",
                    message=(
                        f"Reply {reply.id} contains high-severity credentials or secrets. "
                        "Remove sensitive tokens before sending to the hosted AI provider."
                    ),
                    retryable=False,
                )

            nlp_signals = scan_nlp_signals(reply_doc.raw_text)
            ambiguities = detect_ambiguities(reply_doc.raw_text)
            det_candidates = extract_deterministic_candidates(
                reply_doc, nlp_signals, ambiguities
            )

            try:
                async with asyncio.timeout(self._settings.request_timeout_seconds):
                    async with self._semaphore:
                        ai_candidates = await extract_ai_candidates(
                            raw_text=reply_doc.raw_text,
                            profile_name=active_profile.name,
                            provider=self._provider,
                            model_id=self._settings.llm_model,
                            timeout_seconds=self._settings.llm_timeout_seconds,
                            max_output_tokens=self._settings.llm_max_output_tokens,
                            max_retries=self._settings.llm_max_retries,
                        )
                        provider_calls += 1

                        reconciled = reconcile_candidates(det_candidates, ai_candidates)

                        gate = EvidenceGate()
                        gate_outcome = await gate.evaluate_with_hosted_semantics(
                            reconciled.candidates,
                            reply_doc,
                            ambiguities,
                            provider=self._provider,
                            semantic_enabled=self._settings.semantic_verification_enabled,
                            model_id=self._settings.llm_model,
                            timeout_seconds=self._settings.llm_timeout_seconds,
                            max_retries=self._settings.llm_max_retries,
                        )
                        if self._settings.semantic_verification_enabled and any(
                            r.rule_ids == ["semantic.hosted_batch"]
                            for r in gate_outcome.evaluations
                        ):
                            provider_calls += 1
            except TimeoutError as exc:
                raise BriefReadyError(
                    status_code=504,
                    code="ANALYSIS_TIMEOUT",
                    message="The revalidation exceeded the configured processing deadline.",
                    retryable=True,
                ) from exc
            except LLMProviderError as exc:
                raise _map_provider_error(exc) from exc

            total_candidates += len(reconciled.candidates)
            total_rejected += len(gate_outcome.rejected_items)
            total_downgraded += sum(
                1
                for ev in gate_outcome.evaluations
                if "DOWNGRADED_VAGUE_MODIFIER" in ev.reason_codes
            )
            total_dupes += reconciled.duplicates_removed

            for req in gate_outcome.accepted_requirements:
                reply_reqs.append((reply, req))

        updated_reqs, conflicts, transitions = merge_revalidated_requirements(
            previous=request.previous_analysis,
            reply_requirements=reply_reqs,
        )

        # Regenerate gaps, questions, brief, checklist, readiness, and risks
        combined_text = "\n".join(
            [request.previous_analysis.source_document.raw_text]
            + [r.reply_text for r in request.client_replies]
        )
        missing_decisions = detect_missing_decisions(
            profile=active_profile,
            requirements=updated_reqs,
            raw_text=combined_text,
            check_config=request.check_config,
        )
        question_res = generate_questions(
            requirements=updated_reqs,
            missing_decisions=missing_decisions,
            profile_id=active_profile.profile_id,
        )
        brief = build_project_brief(
            requirements=updated_reqs,
            missing_decisions=missing_decisions,
            profile_name=active_profile.name,
        )
        checklist = build_deliverables_checklist(updated_reqs)
        readiness = evaluate_project_readiness(
            profile=active_profile,
            requirements=updated_reqs,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            conflicts=conflicts,
            raw_text=combined_text,
            check_config=request.check_config,
        )
        risks = detect_project_risks(
            requirements=updated_reqs,
            ambiguities=request.previous_analysis.ambiguities,
            conflicts=conflicts,
            missing_decisions=missing_decisions,
        )

        proposed_analysis = AnalysisResult(
            request_id=req_id,
            source_document=request.previous_analysis.source_document,
            project_context=request.previous_analysis.project_context,
            requirements=updated_reqs,
            ambiguities=request.previous_analysis.ambiguities,
            conflicts=conflicts,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            secondary_questions=question_res.secondary_questions,
            deliverables_checklist=checklist,
            brief=brief,
            readiness=readiness,
            risks=risks,
            validation_audit=ValidationAudit(
                candidates_extracted=(
                    request.previous_analysis.validation_audit.candidates_extracted
                    + total_candidates
                ),
                candidates_rejected=(
                    request.previous_analysis.validation_audit.candidates_rejected
                    + total_rejected
                ),
                candidates_downgraded=(
                    request.previous_analysis.validation_audit.candidates_downgraded
                    + total_downgraded
                ),
                duplicates_reconciled=(
                    request.previous_analysis.validation_audit.duplicates_reconciled + total_dupes
                ),
                provider_calls=(
                    request.previous_analysis.validation_audit.provider_calls + provider_calls
                ),
                warnings=audit_warnings,
            ),
            processing_notice=(
                f"Revalidated with deterministic evidence gate and configured hosted AI "
                f"({self._provider.provider_name}). Original request remains immutable."
            ),
        )

        # Ensure Requirement is referenced cleanly if unused in static checks
        _ = Requirement

        return RevalidationPreviewResponse(
            request_id=req_id,
            revalidation_token=f"tok_{uuid.uuid4().hex[:16]}",
            transitions=transitions,
            proposed_analysis=proposed_analysis,
            privacy_warnings=all_privacy_warnings,
            processing_notice=proposed_analysis.processing_notice,
        )

    async def compare_scope(
        self,
        request: ScopeComparisonRequest,
        *,
        request_id: str | None = None,
    ) -> ScopeComparisonResponse:
        """Compare a follow-up request against a project baseline (Phase 5C)."""
        req_id = request_id or f"cmp_{uuid.uuid4().hex[:12]}"

        if not request.acknowledge_hosted_processing:
            raise BriefReadyError(
                status_code=422,
                code="HOSTED_PROCESSING_ACK_REQUIRED",
                message=(
                    "Explicit acknowledgment is required before sending follow-up text to "
                    "the configured hosted AI provider (set acknowledge_hosted_processing=true)."
                ),
                retryable=False,
            )

        if self._provider is None:
            raise BriefReadyError(
                status_code=503,
                code="PROVIDER_NOT_CONFIGURED",
                message=(
                    "No hosted LLM provider is configured. Configure LLM_PROVIDER, "
                    "LLM_MODEL, and LLM_API_KEY on the backend before comparing scope."
                ),
                retryable=False,
            )

        validation = validate_input(
            request.follow_up.message_text,
            max_chars=self._settings.max_project_request_chars,
        )
        if not validation.is_acceptable:
            raise BriefReadyError(
                status_code=400,
                code="INVALID_INPUT",
                message=" ".join(validation.errors),
                retryable=False,
            )

        preprocessed = preprocess_request(request.follow_up.message_text)
        fu_doc = preprocessed.document
        high_secrets = [
            w for w in preprocessed.detailed_privacy_warnings if w.severity == PrivacySeverity.HIGH
        ]
        if high_secrets:
            raise BriefReadyError(
                status_code=422,
                code="HIGH_SEVERITY_SENSITIVE_DATA",
                message=(
                    "Follow-up message contains high-severity credentials or secrets. "
                    "Remove sensitive tokens before sending to the hosted AI provider."
                ),
                retryable=False,
            )

        try:
            active_profile = self._profile_service.get_profile(
                request.previous_analysis.project_context.profile_id
            )
        except BriefReadyError:
            active_profile = self._profile_service.get_fallback_profile()

        nlp_signals = scan_nlp_signals(fu_doc.raw_text)
        ambiguities = detect_ambiguities(fu_doc.raw_text)
        det_candidates = extract_deterministic_candidates(fu_doc, nlp_signals, ambiguities)

        provider_calls = 0
        try:
            async with asyncio.timeout(self._settings.request_timeout_seconds):
                async with self._semaphore:
                    ai_candidates = await extract_ai_candidates(
                        raw_text=fu_doc.raw_text,
                        profile_name=active_profile.name,
                        provider=self._provider,
                        model_id=self._settings.llm_model,
                        timeout_seconds=self._settings.llm_timeout_seconds,
                        max_output_tokens=self._settings.llm_max_output_tokens,
                        max_retries=self._settings.llm_max_retries,
                    )
                    provider_calls += 1

                    reconciled = reconcile_candidates(det_candidates, ai_candidates)

                    gate = EvidenceGate()
                    gate_outcome = await gate.evaluate_with_hosted_semantics(
                        reconciled.candidates,
                        fu_doc,
                        ambiguities,
                        provider=self._provider,
                        semantic_enabled=self._settings.semantic_verification_enabled,
                        model_id=self._settings.llm_model,
                        timeout_seconds=self._settings.llm_timeout_seconds,
                        max_retries=self._settings.llm_max_retries,
                    )
                    if self._settings.semantic_verification_enabled and any(
                        r.rule_ids == ["semantic.hosted_batch"] for r in gate_outcome.evaluations
                    ):
                        provider_calls += 1
        except TimeoutError as exc:
            raise BriefReadyError(
                status_code=504,
                code="ANALYSIS_TIMEOUT",
                message="The scope comparison exceeded the configured processing deadline.",
                retryable=True,
            ) from exc
        except LLMProviderError as exc:
            raise _map_provider_error(exc) from exc

        changes, merged_reqs, new_conflicts, impact_summary = compare_follow_up_to_baseline(
            baseline=request.baseline,
            follow_up_reqs=list(gate_outcome.accepted_requirements),
        )
        all_conflicts = [*request.previous_analysis.conflicts, *new_conflicts]

        combined_text = "\n".join(
            [request.baseline.source_document.raw_text, fu_doc.raw_text]
        )
        missing_decisions = detect_missing_decisions(
            profile=active_profile,
            requirements=merged_reqs,
            raw_text=combined_text,
        )
        question_res = generate_questions(
            requirements=merged_reqs,
            missing_decisions=missing_decisions,
            profile_id=active_profile.profile_id,
        )
        brief = build_project_brief(
            requirements=merged_reqs,
            missing_decisions=missing_decisions,
            profile_name=active_profile.name,
        )
        checklist = build_deliverables_checklist(merged_reqs)
        readiness = evaluate_project_readiness(
            profile=active_profile,
            requirements=merged_reqs,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            conflicts=all_conflicts,
            raw_text=combined_text,
        )
        risks = detect_project_risks(
            requirements=merged_reqs,
            ambiguities=request.previous_analysis.ambiguities,
            conflicts=all_conflicts,
            missing_decisions=missing_decisions,
        )

        downgraded_count = sum(
            1 for ev in gate_outcome.evaluations if "DOWNGRADED_VAGUE_MODIFIER" in ev.reason_codes
        )
        proposed_analysis = AnalysisResult(
            request_id=req_id,
            source_document=request.previous_analysis.source_document,
            project_context=request.previous_analysis.project_context,
            requirements=merged_reqs,
            ambiguities=request.previous_analysis.ambiguities,
            conflicts=all_conflicts,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            secondary_questions=question_res.secondary_questions,
            deliverables_checklist=checklist,
            brief=brief,
            readiness=readiness,
            risks=risks,
            validation_audit=ValidationAudit(
                candidates_extracted=(
                    request.previous_analysis.validation_audit.candidates_extracted
                    + len(reconciled.candidates)
                ),
                candidates_rejected=(
                    request.previous_analysis.validation_audit.candidates_rejected
                    + len(gate_outcome.rejected_items)
                ),
                candidates_downgraded=(
                    request.previous_analysis.validation_audit.candidates_downgraded
                    + downgraded_count
                ),
                duplicates_reconciled=(
                    request.previous_analysis.validation_audit.duplicates_reconciled
                    + reconciled.duplicates_removed
                ),
                provider_calls=(
                    request.previous_analysis.validation_audit.provider_calls + provider_calls
                ),
                warnings=list(request.previous_analysis.validation_audit.warnings),
            ),
            processing_notice=(
                f"Compared against baseline {request.baseline.baseline_id} using deterministic "
                f"evidence gate and hosted AI ({self._provider.provider_name})."
            ),
        )

        return ScopeComparisonResponse(
            request_id=req_id,
            comparison_token=f"cmp_tok_{uuid.uuid4().hex[:16]}",
            baseline_id=request.baseline.baseline_id,
            follow_up_document=fu_doc,
            changes=changes,
            impact_summary=impact_summary,
            proposed_analysis=proposed_analysis,
            privacy_warnings=fu_doc.privacy_warnings,
            processing_notice=proposed_analysis.processing_notice,
        )

    def preview_profile_switch(
        self,
        request: ProfileSwitchPreviewRequest,
        *,
        request_id: str | None = None,
    ) -> ProfileSwitchPreviewResponse:
        """Deterministically preview profile or check customization changes without LLM calls.

        Preserves source_document, all verified requirements (never silently deletes confirmed
        scope), conflicts, and ambiguities.
        """
        req_id = request_id or f"req_{uuid.uuid4().hex[:12]}"
        prev = request.previous_analysis
        target_profile = self._profile_service.get_profile(request.target_profile_id)

        missing_decisions = detect_missing_decisions(
            profile=target_profile,
            requirements=prev.requirements,
            raw_text=prev.source_document.raw_text,
            check_config=request.check_config,
        )
        question_res = generate_questions(
            requirements=prev.requirements,
            missing_decisions=missing_decisions,
            profile_id=target_profile.profile_id,
        )
        brief = build_project_brief(
            requirements=prev.requirements,
            missing_decisions=missing_decisions,
            profile_name=target_profile.name,
        )
        checklist = build_deliverables_checklist(prev.requirements)
        readiness = evaluate_project_readiness(
            profile=target_profile,
            requirements=prev.requirements,
            missing_decisions=missing_decisions,
            questions=question_res.primary_questions,
            conflicts=prev.conflicts,
            raw_text=prev.source_document.raw_text,
            check_config=request.check_config,
        )
        risks = detect_project_risks(
            requirements=prev.requirements,
            ambiguities=prev.ambiguities,
            conflicts=prev.conflicts,
            missing_decisions=missing_decisions,
        )

        prev_gap_keys = {m.field_key for m in prev.missing_decisions}
        new_gap_keys = {m.field_key for m in missing_decisions}
        added_missing = [m for m in missing_decisions if m.field_key not in prev_gap_keys]
        removed_missing = [m for m in prev.missing_decisions if m.field_key not in new_gap_keys]

        prev_q_texts = {q.question for q in prev.questions}
        new_q_texts = {q.question for q in question_res.primary_questions}
        added_qs = [q for q in question_res.primary_questions if q.question not in prev_q_texts]
        removed_qs = [q for q in prev.questions if q.question not in new_q_texts]

        confirmed_count = sum(
            1 for r in prev.requirements if r.classification == Classification.CONFIRMED
        )

        proposed_analysis = prev.model_copy(
            update={
                "request_id": req_id,
                "project_context": ProjectContext(
                    profile_id=target_profile.profile_id,
                    profile_name=target_profile.name,
                    selection_source="user_selected",
                    confidence_note=(
                        f"Switched to {target_profile.name} profile with preserved "
                        "verified requirements and evidence."
                    ),
                ),
                "missing_decisions": missing_decisions,
                "questions": question_res.primary_questions,
                "secondary_questions": question_res.secondary_questions,
                "deliverables_checklist": checklist,
                "brief": brief,
                "readiness": readiness,
                "risks": risks,
            }
        )

        return ProfileSwitchPreviewResponse(
            request_id=req_id,
            previous_profile_id=prev.project_context.profile_id,
            target_profile_id=target_profile.profile_id,
            target_profile_name=target_profile.name,
            added_missing_decisions=added_missing,
            removed_missing_decisions=removed_missing,
            added_questions=added_qs,
            removed_questions=removed_qs,
            previous_readiness_score=prev.readiness.score,
            proposed_readiness_score=readiness.score,
            previous_risk_count=len(prev.risks),
            proposed_risk_count=len(risks),
            confirmed_requirements_preserved=confirmed_count,
            proposed_analysis=proposed_analysis,
        )
