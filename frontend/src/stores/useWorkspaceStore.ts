import { create } from "zustand";
import { createSandboxDemoState } from "@/features/demo/sandboxDemo";
import {
  CURRENT_DRAFT_SCHEMA_VERSION,
  type EditedBriefSection,
  type LocalDraft,
  type UserChecklistItem,
} from "@/features/drafts/draftStorage";
import { analyzeProjectRequest } from "@/services/api/analyze";
import { ApiClientError } from "@/services/api/client";
import { compareScopeRequest } from "@/services/api/compareScope";
import { previewProfileSwitchRequest } from "@/services/api/profiles";
import { revalidateProjectRequest } from "@/services/api/revalidate";
import type {
  AcceptanceCriterion,
  AnalysisResult,
  ApprovalEvidenceRecord,
  ApprovalStatus,
  ClarificationHistoryEntry,
  ClarificationQuestion,
  ClientReplyRecord,
  EvidenceSpan,
  FollowUpMessage,
  InlineClarificationDraft,
  PriorityLevel,
  ProfileSwitchPreviewResponse,
  ProjectBaseline,
  ProjectCheckConfig,
  ProjectVersionSnapshot,
  RequirementCategory,
  RevalidationPreviewResponse,
  ScopeComparisonResponse,
} from "@/types/contracts";

export type RequirementFilter =
  | "all"
  | "confirmed"
  | "unclear"
  | "missing"
  | "excluded"
  | "conditional_optional";

interface WorkspaceState {
  activeProjectId: string | null;
  activeProjectName: string;
  activeClientLabel: string;

  rawText: string;
  selectedProfileId: string | null;
  acknowledgeHostedProcessing: boolean;
  confirmRelevance: boolean;

  status: "idle" | "loading" | "success" | "error";
  error: ApiClientError | null;
  analysisResult: AnalysisResult | null;

  editedSections: Record<string, EditedBriefSection>;
  checklistState: Record<string, boolean>;
  userChecklistItems: UserChecklistItem[];
  editedQuestions: Record<string, string>;
  selectedQuestionIds: string[];
  customQuestions: ClarificationQuestion[];
  dismissedQuestionIds: string[];
  questionDraftAnswers: Record<string, string>;

  clientReplies: ClientReplyRecord[];
  revalidationStatus: "idle" | "loading" | "preview" | "error";
  revalidationError: ApiClientError | null;
  revalidationPreview: RevalidationPreviewResponse | null;
  appliedRevalidationTokens: string[];
  clarificationHistory: ClarificationHistoryEntry[];

  baselines: ProjectBaseline[];
  versionSnapshots: ProjectVersionSnapshot[];
  approvalRecords: ApprovalEvidenceRecord[];
  scopeComparisonStatus: "idle" | "loading" | "preview" | "error";
  scopeComparisonError: ApiClientError | null;
  scopeComparisonResult: ScopeComparisonResponse | null;
  changeDecisions: Record<string, ApprovalStatus>;
  appliedComparisonTokens: string[];

  acceptanceCriteria: AcceptanceCriterion[];
  dismissedCriteriaIds: string[];

  activeFilter: RequirementFilter;
  categoryFilter: "all" | RequirementCategory;
  searchQuery: string;
  selectedRequirementId: string | null;
  activeEvidenceKey: string | null;
  highlightedRiskId: string | null;
  highlightedQuestionId: string | null;

  checkConfig: ProjectCheckConfig;
  inlineClarificationDrafts: Record<string, InlineClarificationDraft>;

  profileSwitchStatus: "idle" | "loading" | "preview" | "error";
  profileSwitchError: ApiClientError | null;
  profileSwitchPreview: ProfileSwitchPreviewResponse | null;
  isSandboxDemo: boolean;

  _abortController: AbortController | null;
  _requestSeq: number;

  setRawText: (text: string) => void;
  setSelectedProfileId: (profileId: string | null) => void;
  setAcknowledgeHostedProcessing: (ack: boolean) => void;
  setConfirmRelevance: (confirm: boolean) => void;

  submitAnalysis: (opts?: { confirmRelevance?: boolean }) => Promise<void>;
  cancelAnalysis: () => void;
  resetWorkspace: () => void;

  updateBriefSection: (key: string, title: string, content: string) => void;
  resetBriefSection: (key: string) => void;
  resetAllBriefEdits: () => void;

  toggleChecklistItem: (id: string) => void;
  addUserChecklistItem: (label: string) => void;
  toggleUserChecklistItem: (id: string) => void;

  updateQuestionText: (id: string, text: string) => void;
  toggleQuestionSelect: (id: string) => void;
  addCustomQuestion: (question: string, priority: PriorityLevel, reason?: string) => void;
  dismissQuestion: (id: string) => void;
  restoreQuestion: (id: string) => void;
  setQuestionDraftAnswer: (id: string, answer: string) => void;

  submitRevalidation: (params: {
    reply: ClientReplyRecord;
    acknowledgeHostedProcessing: boolean;
  }) => Promise<void>;
  applyRevalidationPreview: () => void;
  cancelRevalidationPreview: () => void;

  establishBaseline: (label?: string) => void;
  submitScopeComparison: (params: {
    followUp: FollowUpMessage;
    acknowledgeHostedProcessing: boolean;
  }) => Promise<void>;
  setChangeDecision: (changeId: string, status: ApprovalStatus) => void;
  applyReviewedScopeChanges: () => void;
  cancelScopeComparison: () => void;
  recordApprovalEvidence: (record: Omit<ApprovalEvidenceRecord, "id" | "recorded_at_iso">) => void;
  restoreSnapshotAsDraft: (versionNumber: number) => void;

  setActiveProjectMeta: (name: string, clientLabel?: string) => void;
  generateAcceptanceCriteria: () => void;
  updateAcceptanceCriterion: (id: string, statement: string, verificationMethod: string) => void;
  dismissAcceptanceCriterion: (id: string) => void;
  confirmAcceptanceCriterion: (id: string, clientNote: string) => void;
  exportCurrentAsDraft: () => LocalDraft;

  setActiveFilter: (filter: RequirementFilter) => void;
  setCategoryFilter: (cat: "all" | RequirementCategory) => void;
  setSearchQuery: (q: string) => void;
  selectRequirementEvidence: (reqId: string | null, span?: EvidenceSpan | null) => void;
  setHighlightedRiskId: (riskId: string | null) => void;
  setHighlightedQuestionId: (qId: string | null) => void;

  toggleOptionalCheck: (key: string, currentlyEnabled: boolean) => void;
  addCustomCheck: (label: string, description: string, priority: PriorityLevel) => void;
  removeCustomCheck: (key: string) => void;
  resetCheckConfigToDefaults: () => void;

  saveInlineClarificationDraft: (draft: InlineClarificationDraft) => void;
  clearInlineClarificationDraft: (targetId: string) => void;
  submitInlineClarification: (params: {
    targetId: string;
    targetType: "requirement" | "missing_decision" | "risk";
    answerText: string;
    sourceType: ClientReplyRecord["source_type"];
    replyDate: string;
    supportingEvidence?: string;
    relatedQuestionIds?: string[];
    acknowledgeHostedProcessing: boolean;
  }) => Promise<void>;

  previewProfileSwitch: (targetProfileId: string, customCheckConfig?: ProjectCheckConfig) => Promise<void>;
  applyProfileSwitchPreview: () => void;
  cancelProfileSwitchPreview: () => void;
  reanalyzeWithNewProfile: (targetProfileId: string) => Promise<void>;

  enterSandboxDemo: () => void;
  resetSandboxDemo: () => void;
  exitSandboxDemo: () => void;

  loadDraft: (draft: LocalDraft) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  activeProjectId: null,
  activeProjectName: "Untitled Project",
  activeClientLabel: "",

  rawText: "",
  selectedProfileId: null,
  acknowledgeHostedProcessing: false,
  confirmRelevance: false,

  status: "idle",
  error: null,
  analysisResult: null,

  editedSections: {},
  checklistState: {},
  userChecklistItems: [],
  editedQuestions: {},
  selectedQuestionIds: [],
  customQuestions: [],
  dismissedQuestionIds: [],
  questionDraftAnswers: {},

  clientReplies: [],
  revalidationStatus: "idle",
  revalidationError: null,
  revalidationPreview: null,
  appliedRevalidationTokens: [],
  clarificationHistory: [],

  baselines: [],
  versionSnapshots: [],
  approvalRecords: [],
  scopeComparisonStatus: "idle",
  scopeComparisonError: null,
  scopeComparisonResult: null,
  changeDecisions: {},
  appliedComparisonTokens: [],

  acceptanceCriteria: [],
  dismissedCriteriaIds: [],

  activeFilter: "all",
  categoryFilter: "all",
  searchQuery: "",
  selectedRequirementId: null,
  activeEvidenceKey: null,
  highlightedRiskId: null,
  highlightedQuestionId: null,

  checkConfig: {
    enabled_checks: [],
    disabled_checks: [],
    custom_checks: [],
  },
  inlineClarificationDrafts: {},

  profileSwitchStatus: "idle",
  profileSwitchError: null,
  profileSwitchPreview: null,
  isSandboxDemo: false,

  _abortController: null,
  _requestSeq: 0,

  setRawText: (text) => set({ rawText: text }),
  setSelectedProfileId: (profileId) => set({ selectedProfileId: profileId }),
  setAcknowledgeHostedProcessing: (ack) => set({ acknowledgeHostedProcessing: ack }),
  setConfirmRelevance: (confirm) => set({ confirmRelevance: confirm }),

  submitAnalysis: async (opts) => {
    const state = get();
    if (state.status === "loading") {
      return;
    }

    state._abortController?.abort();
    const controller = new AbortController();
    const seq = state._requestSeq + 1;
    const confirmRel = opts?.confirmRelevance ?? state.confirmRelevance;

    set({
      status: "loading",
      error: null,
      confirmRelevance: confirmRel,
      _abortController: controller,
      _requestSeq: seq,
    });

    try {
      const hasCustomConfig =
        state.checkConfig.enabled_checks.length > 0 ||
        state.checkConfig.disabled_checks.length > 0 ||
        state.checkConfig.custom_checks.length > 0;
      const result = await analyzeProjectRequest(
        {
          raw_text: state.rawText,
          profile_id: state.selectedProfileId,
          acknowledge_hosted_processing: state.acknowledgeHostedProcessing,
          confirm_relevance: confirmRel,
          check_config: hasCustomConfig ? state.checkConfig : undefined,
        },
        { signal: controller.signal },
      );

      // Stale response protection
      if (get()._requestSeq !== seq) {
        return;
      }

      set({
        status: "success",
        error: null,
        analysisResult: result,
        editedSections: {},
        checklistState: {},
        userChecklistItems: [],
        editedQuestions: {},
        selectedQuestionIds: [],
        customQuestions: [],
        dismissedQuestionIds: [],
        questionDraftAnswers: {},
        clientReplies: [],
        revalidationStatus: "idle",
        revalidationError: null,
        revalidationPreview: null,
        appliedRevalidationTokens: [],
        clarificationHistory: [],
        baselines: [],
        versionSnapshots: [
          {
            version_number: 1,
            version_label: "v1 - Initial review",
            created_at_iso: new Date().toISOString(),
            snapshot_type: "initial_review",
            analysis: result,
            is_user_reviewed: true,
            is_client_approved: false,
            approval_evidence_ids: [],
            change_summary: "Initial evidence-grounded analysis from client request.",
          },
        ],
        approvalRecords: [],
        scopeComparisonStatus: "idle",
        scopeComparisonError: null,
        scopeComparisonResult: null,
        changeDecisions: {},
        appliedComparisonTokens: [],
        acceptanceCriteria: [],
        dismissedCriteriaIds: [],
        selectedRequirementId: null,
        activeEvidenceKey: null,
        _abortController: null,
      });
    } catch (err) {
      if (get()._requestSeq !== seq) {
        return;
      }
      const apiErr =
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "UNEXPECTED_ERROR",
              message: "An unexpected error occurred during analysis.",
              status: 0,
              retryable: true,
            });
      set({
        status: "error",
        error: apiErr,
        _abortController: null,
      });
    }
  },

  cancelAnalysis: () => {
    const state = get();
    state._abortController?.abort();
    set({
      status: state.analysisResult ? "success" : "idle",
      _abortController: null,
      _requestSeq: state._requestSeq + 1,
    });
  },

  resetWorkspace: () => {
    const state = get();
    state._abortController?.abort();
    set({
      rawText: "",
      selectedProfileId: null,
      acknowledgeHostedProcessing: false,
      confirmRelevance: false,
      isSandboxDemo: false,
      status: "idle",
      error: null,
      analysisResult: null,
      editedSections: {},
      checklistState: {},
      userChecklistItems: [],
      editedQuestions: {},
      selectedQuestionIds: [],
      customQuestions: [],
      dismissedQuestionIds: [],
      questionDraftAnswers: {},
      clientReplies: [],
      revalidationStatus: "idle",
      revalidationError: null,
      revalidationPreview: null,
      appliedRevalidationTokens: [],
      clarificationHistory: [],
      baselines: [],
      versionSnapshots: [],
      approvalRecords: [],
      scopeComparisonStatus: "idle",
      scopeComparisonError: null,
      scopeComparisonResult: null,
      changeDecisions: {},
      appliedComparisonTokens: [],
      acceptanceCriteria: [],
      dismissedCriteriaIds: [],
      activeProjectId: null,
      activeProjectName: "Untitled Project",
      activeClientLabel: "",
      activeFilter: "all",
      categoryFilter: "all",
      searchQuery: "",
      selectedRequirementId: null,
      activeEvidenceKey: null,
      _abortController: null,
      _requestSeq: state._requestSeq + 1,
    });
  },

  selectRequirementEvidence: (reqId, span) =>
    set({
      selectedRequirementId: reqId,
      activeEvidenceKey: span ? `${span.start_offset}:${span.end_offset}` : null,
    }),

  updateBriefSection: (key, title, content) =>
    set((s) => ({
      editedSections: {
        ...s.editedSections,
        [key]: { title, content, isEdited: true },
      },
    })),

  resetBriefSection: (key) =>
    set((s) => {
      const next = { ...s.editedSections };
      delete next[key];
      return { editedSections: next };
    }),

  resetAllBriefEdits: () => set({ editedSections: {} }),

  toggleChecklistItem: (id) =>
    set((s) => {
      const original = s.analysisResult?.deliverables_checklist.find((d) => d.id === id);
      const current = s.checklistState[id] ?? original?.checked ?? false;
      return { checklistState: { ...s.checklistState, [id]: !current } };
    }),

  addUserChecklistItem: (label) =>
    set((s) => ({
      userChecklistItems: [
        ...s.userChecklistItems,
        { id: `user_del_${Date.now()}`, label: label.trim(), checked: false },
      ],
    })),

  toggleUserChecklistItem: (id) =>
    set((s) => ({
      userChecklistItems: s.userChecklistItems.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    })),

  updateQuestionText: (id, text) =>
    set((s) => ({
      editedQuestions: { ...s.editedQuestions, [id]: text },
    })),

  toggleQuestionSelect: (id) =>
    set((s) => ({
      selectedQuestionIds: s.selectedQuestionIds.includes(id)
        ? s.selectedQuestionIds.filter((q) => q !== id)
        : [...s.selectedQuestionIds, id],
    })),

  addCustomQuestion: (question, priority, reason) =>
    set((s) => ({
      customQuestions: [
        ...s.customQuestions,
        {
          id: `q_custom_${Date.now()}`,
          priority,
          question: question.trim(),
          reason: reason?.trim() || "Added by human reviewer for client clarification.",
          linked_item_ids: ["manual_review"],
        },
      ],
    })),

  dismissQuestion: (id) =>
    set((s) => ({
      dismissedQuestionIds: s.dismissedQuestionIds.includes(id)
        ? s.dismissedQuestionIds
        : [...s.dismissedQuestionIds, id],
    })),

  restoreQuestion: (id) =>
    set((s) => ({
      dismissedQuestionIds: s.dismissedQuestionIds.filter((q) => q !== id),
    })),

  setQuestionDraftAnswer: (id, answer) =>
    set((s) => ({
      questionDraftAnswers: { ...s.questionDraftAnswers, [id]: answer },
    })),

  submitRevalidation: async ({ reply, acknowledgeHostedProcessing }) => {
    const state = get();
    if (!state.analysisResult || state.revalidationStatus === "loading") {
      return;
    }
    const baseRequestId = state.analysisResult.request_id;
    set({ revalidationStatus: "loading", revalidationError: null });
    try {
      const hasCustomConfig =
        state.checkConfig.enabled_checks.length > 0 ||
        state.checkConfig.disabled_checks.length > 0 ||
        state.checkConfig.custom_checks.length > 0;
      const preview = await revalidateProjectRequest({
        previous_analysis: state.analysisResult,
        client_replies: [reply],
        acknowledge_hosted_processing: acknowledgeHostedProcessing,
        check_config: hasCustomConfig ? state.checkConfig : undefined,
      });
      // Stale check: ensure workspace still holds the same analysis baseline
      if (get().analysisResult?.request_id !== baseRequestId) {
        return;
      }
      set({
        revalidationStatus: "preview",
        revalidationError: null,
        revalidationPreview: preview,
        clientReplies: [...state.clientReplies, reply],
      });
    } catch (err) {
      const apiErr =
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "REVALIDATION_ERROR",
              message: "An unexpected error occurred during revalidation.",
              status: 0,
              retryable: true,
            });
      set({ revalidationStatus: "error", revalidationError: apiErr });
    }
  },

  applyRevalidationPreview: () =>
    set((s) => {
      const preview = s.revalidationPreview;
      if (!preview || s.appliedRevalidationTokens.includes(preview.revalidation_token)) {
        return {};
      }
      const entry: ClarificationHistoryEntry = {
        id: `hist_${Date.now()}`,
        timestamp_iso: new Date().toISOString(),
        revalidation_token: preview.revalidation_token,
        replies: s.clientReplies.slice(-1),
        transitions: preview.transitions,
        questions_snapshot: [
          ...(s.analysisResult?.questions ?? []),
          ...s.customQuestions,
        ],
      };
      // Note: editedSections are preserved separately and never converted to confirmed facts
      return {
        analysisResult: preview.proposed_analysis,
        revalidationStatus: "idle",
        revalidationPreview: null,
        revalidationError: null,
        inlineClarificationDrafts: {},
        appliedRevalidationTokens: [...s.appliedRevalidationTokens, preview.revalidation_token],
        clarificationHistory: [...s.clarificationHistory, entry],
        versionSnapshots: [
          ...s.versionSnapshots,
          {
            version_number: s.versionSnapshots.length + 1,
            version_label: `v${s.versionSnapshots.length + 1} - Client clarification`,
            created_at_iso: new Date().toISOString(),
            snapshot_type: "clarification",
            analysis: preview.proposed_analysis,
            is_user_reviewed: true,
            is_client_approved: false,
            approval_evidence_ids: [],
            change_summary: `Applied ${preview.transitions.length} clarification transition(s).`,
          },
        ],
      };
    }),

  cancelRevalidationPreview: () =>
    set({
      revalidationStatus: "idle",
      revalidationPreview: null,
      revalidationError: null,
    }),

  establishBaseline: (label) =>
    set((s) => {
      if (!s.analysisResult) return {};
      const res = s.analysisResult;
      const versionNum = s.versionSnapshots.length || 1;
      const baseline: ProjectBaseline = {
        baseline_id: `base_${Date.now()}`,
        project_id: res.request_id,
        version_number: versionNum,
        version_label: label?.trim() || `v${versionNum} - User-reviewed baseline`,
        created_at_iso: new Date().toISOString(),
        is_user_reviewed: true,
        is_client_approved: false,
        source_document: res.source_document,
        requirements: res.requirements,
        deliverables: res.deliverables_checklist,
        constraints: res.requirements.filter((r) => r.category === "constraint"),
        exclusions: res.requirements.filter(
          (r) => r.category === "exclusion" || r.scope_direction === "exclusion",
        ),
        responsibilities: res.requirements.filter((r) => r.category === "responsibility"),
        deadlines: res.requirements.filter((r) => r.category === "deadline"),
        unresolved_requirements: res.requirements.filter((r) => r.classification !== "confirmed"),
      };
      return { baselines: [...s.baselines, baseline] };
    }),

  submitScopeComparison: async ({ followUp, acknowledgeHostedProcessing }) => {
    const state = get();
    const activeBaseline = state.baselines[state.baselines.length - 1];
    if (!state.analysisResult || !activeBaseline || state.scopeComparisonStatus === "loading") {
      return;
    }
    const baselineId = activeBaseline.baseline_id;
    set({ scopeComparisonStatus: "loading", scopeComparisonError: null });
    try {
      const resp = await compareScopeRequest({
        baseline: activeBaseline,
        follow_up: followUp,
        previous_analysis: state.analysisResult,
        acknowledge_hosted_processing: acknowledgeHostedProcessing,
      });
      if (get().baselines[get().baselines.length - 1]?.baseline_id !== baselineId) {
        return;
      }
      const initialDecisions: Record<string, ApprovalStatus> = {};
      for (const ch of resp.changes) {
        initialDecisions[ch.id] = ch.approval_status;
      }
      set({
        scopeComparisonStatus: "preview",
        scopeComparisonError: null,
        scopeComparisonResult: resp,
        changeDecisions: initialDecisions,
      });
    } catch (err) {
      const apiErr =
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "SCOPE_COMPARE_ERROR",
              message: "An unexpected error occurred during scope comparison.",
              status: 0,
              retryable: true,
            });
      set({ scopeComparisonStatus: "error", scopeComparisonError: apiErr });
    }
  },

  setChangeDecision: (changeId, status) =>
    set((s) => ({
      changeDecisions: { ...s.changeDecisions, [changeId]: status },
    })),

  applyReviewedScopeChanges: () =>
    set((s) => {
      const cmp = s.scopeComparisonResult;
      if (!cmp || s.appliedComparisonTokens.includes(cmp.comparison_token)) {
        return {};
      }
      const nextVersion = s.versionSnapshots.length + 1;
      const acceptedCount = Object.values(s.changeDecisions).filter(
        (v) => v === "reviewed" || v === "client_approval_recorded",
      ).length;
      const snapshot: ProjectVersionSnapshot = {
        version_number: nextVersion,
        version_label: `v${nextVersion} - Reviewed scope changes`,
        created_at_iso: new Date().toISOString(),
        snapshot_type: "scope_changes",
        analysis: cmp.proposed_analysis,
        is_user_reviewed: true,
        is_client_approved: false,
        approval_evidence_ids: [],
        change_summary: `Reviewed ${cmp.changes.length} scope item(s) (${acceptedCount} accepted as draft).`,
      };
      // Preserves manual editedSections separately
      return {
        analysisResult: cmp.proposed_analysis,
        scopeComparisonStatus: "idle",
        scopeComparisonResult: null,
        scopeComparisonError: null,
        appliedComparisonTokens: [...s.appliedComparisonTokens, cmp.comparison_token],
        versionSnapshots: [...s.versionSnapshots, snapshot],
      };
    }),

  cancelScopeComparison: () =>
    set({
      scopeComparisonStatus: "idle",
      scopeComparisonResult: null,
      scopeComparisonError: null,
      changeDecisions: {},
    }),

  recordApprovalEvidence: (record) =>
    set((s) => {
      if (!s.analysisResult) return {};
      const newRec: ApprovalEvidenceRecord = {
        ...record,
        id: `appr_${Date.now()}`,
        recorded_at_iso: new Date().toISOString(),
      };
      const isApproved = record.reviewer_action === "client_approval_recorded";
      const nextVersion = s.versionSnapshots.length + 1;
      const snapshot: ProjectVersionSnapshot = {
        version_number: nextVersion,
        version_label: isApproved
          ? `v${nextVersion} - Client approval recorded`
          : `v${nextVersion} - Approval review (${record.reviewer_action})`,
        created_at_iso: newRec.recorded_at_iso,
        snapshot_type: "client_approval",
        analysis: s.analysisResult,
        is_user_reviewed: true,
        is_client_approved: isApproved,
        approval_evidence_ids: [newRec.id],
        change_summary: `Recorded ${record.source_type} approval evidence (${record.approval_date}).`,
      };
      return {
        approvalRecords: [...s.approvalRecords, newRec],
        versionSnapshots: [...s.versionSnapshots, snapshot],
      };
    }),

  restoreSnapshotAsDraft: (versionNumber) =>
    set((s) => {
      const target = s.versionSnapshots.find((v) => v.version_number === versionNumber);
      if (!target) return {};
      const nextVersion = s.versionSnapshots.length + 1;
      const restoredSnapshot: ProjectVersionSnapshot = {
        version_number: nextVersion,
        version_label: `v${nextVersion} - Restored from v${versionNumber}`,
        created_at_iso: new Date().toISOString(),
        snapshot_type: "restored_draft",
        analysis: target.analysis,
        is_user_reviewed: true,
        is_client_approved: false,
        approval_evidence_ids: [],
        change_summary: `Restored v${versionNumber} (${target.version_label}) as a new draft without deleting history.`,
      };
      return {
        analysisResult: target.analysis,
        versionSnapshots: [...s.versionSnapshots, restoredSnapshot],
      };
    }),

  setActiveProjectMeta: (name, clientLabel) =>
    set({
      activeProjectName: name.trim() || "Untitled Project",
      activeClientLabel: clientLabel?.trim() ?? "",
    }),

  generateAcceptanceCriteria: () =>
    set((s) => {
      if (!s.analysisResult) return {};
      const existingByReq = new Set(s.acceptanceCriteria.map((c) => c.requirement_id));
      const generated: AcceptanceCriterion[] = [...s.acceptanceCriteria];
      for (const req of s.analysisResult.requirements) {
        if (
          req.classification !== "confirmed" ||
          req.scope_direction === "exclusion" ||
          (req.category !== "deliverable" && req.category !== "feature") ||
          existingByReq.has(req.id)
        ) {
          continue;
        }
        const stmt = req.statement.toLowerCase();
        const method = stmt.includes("form")
          ? "Manual form submission & validation test"
          : stmt.includes("page")
            ? "Responsive browser & link check across desktop/mobile"
            : "Functional walkthrough & stakeholder sign-off";
        generated.push({
          id: `ac_${req.id}`,
          requirement_id: req.id,
          statement: `Verify that '${req.statement.replace(/\.$/, "")}' works as specified without regressions.`,
          verification_method: method,
          confirmation_status: "proposed_suggestion",
          supporting_evidence: req.evidence_spans,
        });
      }
      return { acceptanceCriteria: generated };
    }),

  updateAcceptanceCriterion: (id, statement, verificationMethod) =>
    set((s) => ({
      acceptanceCriteria: s.acceptanceCriteria.map((c) =>
        c.id === id
          ? { ...c, statement, verification_method: verificationMethod, is_edited: true }
          : c,
      ),
    })),

  dismissAcceptanceCriterion: (id) =>
    set((s) => ({
      dismissedCriteriaIds: s.dismissedCriteriaIds.includes(id)
        ? s.dismissedCriteriaIds
        : [...s.dismissedCriteriaIds, id],
    })),

  confirmAcceptanceCriterion: (id, clientNote) =>
    set((s) => ({
      acceptanceCriteria: s.acceptanceCriteria.map((c) =>
        c.id === id && clientNote.trim()
          ? {
              ...c,
              confirmation_status: "client_confirmed",
              client_confirmation_note: clientNote.trim(),
            }
          : c,
      ),
    })),

  exportCurrentAsDraft: () => {
    const s = get();
    return {
      id: s.activeProjectId ?? `proj_${Date.now()}`,
      version: CURRENT_DRAFT_SCHEMA_VERSION,
      name: s.activeProjectName || "Untitled Project",
      clientLabel: s.activeClientLabel || undefined,
      projectCategory: s.analysisResult?.project_context.profile_name,
      archived: false,
      savedAtIso: new Date().toISOString(),
      rawText: s.rawText,
      selectedProfileId: s.selectedProfileId,
      analysisResult: s.analysisResult,
      editedSections: s.editedSections,
      checklistState: s.checklistState,
      userChecklistItems: s.userChecklistItems,
      editedQuestions: s.editedQuestions,
      customQuestions: s.customQuestions,
      dismissedQuestionIds: s.dismissedQuestionIds,
      questionDraftAnswers: s.questionDraftAnswers,
      clientReplies: s.clientReplies,
      clarificationHistory: s.clarificationHistory,
      baselines: s.baselines,
      versionSnapshots: s.versionSnapshots,
      approvalRecords: s.approvalRecords,
      acceptanceCriteria: s.acceptanceCriteria,
      dismissedCriteriaIds: s.dismissedCriteriaIds,
    };
  },

  setActiveFilter: (filter) => set({ activeFilter: filter }),
  setCategoryFilter: (cat) => set({ categoryFilter: cat }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setHighlightedRiskId: (riskId) => set({ highlightedRiskId: riskId }),
  setHighlightedQuestionId: (qId) => set({ highlightedQuestionId: qId }),

  toggleOptionalCheck: (key, currentlyEnabled) =>
    set((s) => {
      const enabled = new Set(s.checkConfig.enabled_checks);
      const disabled = new Set(s.checkConfig.disabled_checks);
      if (currentlyEnabled) {
        enabled.delete(key);
        disabled.add(key);
      } else {
        disabled.delete(key);
        enabled.add(key);
      }
      return {
        checkConfig: {
          ...s.checkConfig,
          enabled_checks: Array.from(enabled),
          disabled_checks: Array.from(disabled),
        },
      };
    }),

  addCustomCheck: (label, description, priority) =>
    set((s) => {
      const cleanKey = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 48);
      const finalKey = /^[a-z]/.test(cleanKey) ? cleanKey : `custom_${cleanKey || "check"}`;
      if (s.checkConfig.custom_checks.some((c) => c.key === finalKey)) {
        return s;
      }
      return {
        checkConfig: {
          ...s.checkConfig,
          custom_checks: [
            ...s.checkConfig.custom_checks,
            { key: finalKey, label: label.trim(), description: description.trim(), priority },
          ],
        },
      };
    }),

  removeCustomCheck: (key) =>
    set((s) => ({
      checkConfig: {
        ...s.checkConfig,
        custom_checks: s.checkConfig.custom_checks.filter((c) => c.key !== key),
      },
    })),

  resetCheckConfigToDefaults: () =>
    set({
      checkConfig: { enabled_checks: [], disabled_checks: [], custom_checks: [] },
    }),

  saveInlineClarificationDraft: (draft) =>
    set((s) => ({
      inlineClarificationDrafts: {
        ...s.inlineClarificationDrafts,
        [draft.targetId]: draft,
      },
    })),

  clearInlineClarificationDraft: (targetId) =>
    set((s) => {
      const next = { ...s.inlineClarificationDrafts };
      delete next[targetId];
      return { inlineClarificationDrafts: next };
    }),

  submitInlineClarification: async ({
    targetId,
    targetType,
    answerText,
    sourceType,
    replyDate,
    supportingEvidence,
    relatedQuestionIds,
    acknowledgeHostedProcessing,
  }) => {
    const trimmedAnswer = answerText.trim();
    const trimmedEvidence = supportingEvidence?.trim() ?? "";
    const combinedReply =
      trimmedEvidence && !trimmedAnswer.includes(trimmedEvidence)
        ? `${trimmedAnswer}\nSupporting evidence: "${trimmedEvidence}"`
        : trimmedAnswer;

    const replyRecord: ClientReplyRecord = {
      id: `reply_inline_${Date.now()}`,
      reply_text: combinedReply,
      source_type: sourceType,
      reply_date: replyDate,
      related_question_ids: relatedQuestionIds ?? [],
    };

    set((s) => ({
      inlineClarificationDrafts: {
        ...s.inlineClarificationDrafts,
        [targetId]: {
          targetId,
          targetType,
          answerText: trimmedAnswer,
          sourceType,
          replyDate,
          supportingEvidence: trimmedEvidence,
          status: "pending_verification",
          updatedAtIso: new Date().toISOString(),
        },
      },
    }));

    await get().submitRevalidation({
      reply: replyRecord,
      acknowledgeHostedProcessing,
    });
  },

  previewProfileSwitch: async (targetProfileId, customCheckConfig) => {
    const state = get();
    if (!state.analysisResult) return;
    const cfg = customCheckConfig ?? state.checkConfig;
    set({ profileSwitchStatus: "loading", profileSwitchError: null });
    try {
      const preview = await previewProfileSwitchRequest({
        previous_analysis: state.analysisResult,
        target_profile_id: targetProfileId,
        check_config: cfg,
      });
      set({
        profileSwitchStatus: "preview",
        profileSwitchError: null,
        profileSwitchPreview: preview,
      });
    } catch (err) {
      const apiErr =
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "PROFILE_PREVIEW_FAILED",
              message: "Failed to preview profile switch.",
              status: 0,
              retryable: true,
            });
      set({
        profileSwitchStatus: "error",
        profileSwitchError: apiErr,
      });
    }
  },

  applyProfileSwitchPreview: () => {
    const state = get();
    const preview = state.profileSwitchPreview;
    if (!preview) return;
    const nextSnapNum = (state.versionSnapshots[state.versionSnapshots.length - 1]?.version_number ?? 1) + 1;
    set({
      analysisResult: preview.proposed_analysis,
      selectedProfileId: preview.target_profile_id,
      profileSwitchStatus: "idle",
      profileSwitchPreview: null,
      profileSwitchError: null,
      versionSnapshots: [
        ...state.versionSnapshots,
        {
          version_number: nextSnapNum,
          version_label: `v${nextSnapNum} - Profile switched (${preview.target_profile_name})`,
          created_at_iso: new Date().toISOString(),
          snapshot_type: "restored_draft",
          analysis: preview.proposed_analysis,
          is_user_reviewed: true,
          is_client_approved: false,
          approval_evidence_ids: [],
          change_summary: `Switched profile to ${preview.target_profile_name} while preserving verified evidence and manual edits.`,
        },
      ],
    });
  },

  cancelProfileSwitchPreview: () =>
    set({
      profileSwitchStatus: "idle",
      profileSwitchError: null,
      profileSwitchPreview: null,
    }),

  reanalyzeWithNewProfile: async (targetProfileId) => {
    const state = get();
    if (!state.analysisResult || state.status === "loading") return;
    const preservedReplies = state.clientReplies;
    const preservedHistory = state.clarificationHistory;
    const preservedEdits = state.editedSections;
    const preservedBaselines = state.baselines;
    const preservedSnapshots = state.versionSnapshots;
    const preservedApprovals = state.approvalRecords;

    state._abortController?.abort();
    const controller = new AbortController();
    const seq = state._requestSeq + 1;

    set({
      selectedProfileId: targetProfileId,
      profileSwitchStatus: "loading",
      profileSwitchError: null,
      _abortController: controller,
      _requestSeq: seq,
    });

    try {
      const hasCustomConfig =
        state.checkConfig.enabled_checks.length > 0 ||
        state.checkConfig.disabled_checks.length > 0 ||
        state.checkConfig.custom_checks.length > 0;
      const result = await analyzeProjectRequest(
        {
          raw_text: state.analysisResult.source_document.raw_text,
          profile_id: targetProfileId,
          acknowledge_hosted_processing: state.acknowledgeHostedProcessing,
          confirm_relevance: true,
          check_config: hasCustomConfig ? state.checkConfig : undefined,
        },
        { signal: controller.signal },
      );

      if (get()._requestSeq !== seq) return;

      const nextSnapNum = (preservedSnapshots[preservedSnapshots.length - 1]?.version_number ?? 1) + 1;
      set({
        analysisResult: result,
        profileSwitchStatus: "idle",
        profileSwitchPreview: null,
        profileSwitchError: null,
        clientReplies: preservedReplies,
        clarificationHistory: preservedHistory,
        editedSections: preservedEdits,
        baselines: preservedBaselines,
        approvalRecords: preservedApprovals,
        versionSnapshots: [
          ...preservedSnapshots,
          {
            version_number: nextSnapNum,
            version_label: `v${nextSnapNum} - Re-analyzed (${result.project_context.profile_name})`,
            created_at_iso: new Date().toISOString(),
            snapshot_type: "restored_draft",
            analysis: result,
            is_user_reviewed: true,
            is_client_approved: false,
            approval_evidence_ids: [],
            change_summary: `Re-analyzed under ${result.project_context.profile_name} while preserving history and manual edits.`,
          },
        ],
        _abortController: null,
      });
    } catch (err) {
      if (get()._requestSeq !== seq) return;
      const apiErr =
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "REANALYZE_FAILED",
              message: "Failed to re-analyze with the selected profile.",
              status: 0,
              retryable: true,
            });
      set({
        profileSwitchStatus: "error",
        profileSwitchError: apiErr,
        _abortController: null,
      });
    }
  },

  enterSandboxDemo: () => {
    const state = get();
    state._abortController?.abort();
    const demo = createSandboxDemoState();
    set({
      isSandboxDemo: true,
      activeProjectId: null,
      activeProjectName: demo.projectName,
      activeClientLabel: demo.clientLabel,
      rawText: demo.rawText,
      selectedProfileId: demo.analysisResult.project_context.profile_id,
      status: "success",
      error: null,
      analysisResult: demo.analysisResult,
      editedSections: {},
      checklistState: {},
      userChecklistItems: [],
      editedQuestions: {},
      selectedQuestionIds: [],
      customQuestions: [],
      dismissedQuestionIds: [],
      questionDraftAnswers: {},
      clientReplies: demo.clientReplies,
      clarificationHistory: demo.clarificationHistory,
      baselines: demo.baselines,
      versionSnapshots: demo.versionSnapshots,
      approvalRecords: demo.approvalRecords,
      acceptanceCriteria: demo.acceptanceCriteria,
      dismissedCriteriaIds: [],
      revalidationStatus: "idle",
      revalidationPreview: null,
      revalidationError: null,
      scopeComparisonStatus: "idle",
      scopeComparisonResult: null,
      scopeComparisonError: null,
      profileSwitchStatus: "idle",
      profileSwitchPreview: null,
      profileSwitchError: null,
      _requestSeq: state._requestSeq + 1,
    });
  },

  resetSandboxDemo: () => {
    get().enterSandboxDemo();
  },

  exitSandboxDemo: () => {
    get().resetWorkspace();
  },

  loadDraft: (draft) =>
    set((s) => ({
      isSandboxDemo: false,
      rawText: draft.rawText,
      selectedProfileId: draft.selectedProfileId,
      analysisResult: draft.analysisResult,
      status: draft.analysisResult ? "success" : "idle",
      error: null,
      editedSections: draft.editedSections ?? {},
      checklistState: draft.checklistState ?? {},
      userChecklistItems: draft.userChecklistItems ?? [],
      editedQuestions: draft.editedQuestions ?? {},
      customQuestions: draft.customQuestions ?? [],
      dismissedQuestionIds: draft.dismissedQuestionIds ?? [],
      questionDraftAnswers: draft.questionDraftAnswers ?? {},
      clientReplies: draft.clientReplies ?? [],
      clarificationHistory: draft.clarificationHistory ?? [],
      baselines: draft.baselines ?? [],
      versionSnapshots: draft.versionSnapshots ?? [],
      approvalRecords: draft.approvalRecords ?? [],
      acceptanceCriteria: draft.acceptanceCriteria ?? [],
      dismissedCriteriaIds: draft.dismissedCriteriaIds ?? [],
      activeProjectId: draft.id,
      activeProjectName: draft.name,
      activeClientLabel: draft.clientLabel ?? "",
      revalidationStatus: "idle",
      revalidationPreview: null,
      revalidationError: null,
      _requestSeq: s._requestSeq + 1,
    })),
}));
