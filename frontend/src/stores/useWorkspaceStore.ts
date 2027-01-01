import { create } from "zustand";
import type {
  EditedBriefSection,
  LocalDraft,
  UserChecklistItem,
} from "@/features/drafts/draftStorage";
import { analyzeProjectRequest } from "@/services/api/analyze";
import { ApiClientError } from "@/services/api/client";
import type {
  AnalysisResult,
  EvidenceSpan,
  RequirementCategory,
} from "@/types/contracts";

export type RequirementFilter =
  | "all"
  | "confirmed"
  | "unclear"
  | "missing"
  | "excluded"
  | "conditional_optional";

interface WorkspaceState {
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

  activeFilter: RequirementFilter;
  categoryFilter: "all" | RequirementCategory;
  searchQuery: string;
  selectedRequirementId: string | null;
  activeEvidenceKey: string | null;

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

  setActiveFilter: (filter: RequirementFilter) => void;
  setCategoryFilter: (cat: "all" | RequirementCategory) => void;
  setSearchQuery: (q: string) => void;
  selectRequirementEvidence: (reqId: string | null, span?: EvidenceSpan | null) => void;

  loadDraft: (draft: LocalDraft) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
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

  activeFilter: "all",
  categoryFilter: "all",
  searchQuery: "",
  selectedRequirementId: null,
  activeEvidenceKey: null,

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
      const result = await analyzeProjectRequest(
        {
          raw_text: state.rawText,
          profile_id: state.selectedProfileId,
          acknowledge_hosted_processing: state.acknowledgeHostedProcessing,
          confirm_relevance: confirmRel,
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
      status: "idle",
      error: null,
      analysisResult: null,
      editedSections: {},
      checklistState: {},
      userChecklistItems: [],
      editedQuestions: {},
      selectedQuestionIds: [],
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

  setActiveFilter: (filter) => set({ activeFilter: filter }),
  setCategoryFilter: (cat) => set({ categoryFilter: cat }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  loadDraft: (draft) =>
    set((s) => ({
      rawText: draft.rawText,
      selectedProfileId: draft.selectedProfileId,
      analysisResult: draft.analysisResult,
      status: draft.analysisResult ? "success" : "idle",
      error: null,
      editedSections: draft.editedSections ?? {},
      checklistState: draft.checklistState ?? {},
      userChecklistItems: draft.userChecklistItems ?? [],
      editedQuestions: draft.editedQuestions ?? {},
      _requestSeq: s._requestSeq + 1,
    })),
}));
