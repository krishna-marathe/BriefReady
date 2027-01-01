import type {
  AnalysisResult,
  ApprovalEvidenceRecord,
  ClarificationHistoryEntry,
  ClarificationQuestion,
  ClientReplyRecord,
  ProjectBaseline,
  ProjectVersionSnapshot,
} from "@/types/contracts";

export const DRAFTS_STORAGE_KEY = "briefready.local_drafts.v1";
export const CURRENT_DRAFT_SCHEMA_VERSION = 2;

export interface EditedBriefSection {
  title: string;
  content: string;
  isEdited: boolean;
}

export interface UserChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface LocalDraft {
  id: string;
  version: number;
  name: string;
  savedAtIso: string;
  rawText: string;
  selectedProfileId: string | null;
  analysisResult: AnalysisResult | null;
  editedSections: Record<string, EditedBriefSection>;
  checklistState: Record<string, boolean>;
  userChecklistItems: UserChecklistItem[];
  editedQuestions: Record<string, string>;
  customQuestions?: ClarificationQuestion[];
  dismissedQuestionIds?: string[];
  questionDraftAnswers?: Record<string, string>;
  clientReplies?: ClientReplyRecord[];
  clarificationHistory?: ClarificationHistoryEntry[];
  baselines?: ProjectBaseline[];
  versionSnapshots?: ProjectVersionSnapshot[];
  approvalRecords?: ApprovalEvidenceRecord[];
}

export function migrateDraft(item: unknown): LocalDraft | null {
  if (typeof item !== "object" || item === null) {
    return null;
  }
  const d = item as Partial<LocalDraft>;
  if (
    (d.version !== 1 && d.version !== CURRENT_DRAFT_SCHEMA_VERSION) ||
    typeof d.id !== "string" ||
    typeof d.name !== "string" ||
    typeof d.savedAtIso !== "string" ||
    typeof d.rawText !== "string"
  ) {
    return null;
  }
  return {
    id: d.id,
    version: CURRENT_DRAFT_SCHEMA_VERSION,
    name: d.name,
    savedAtIso: d.savedAtIso,
    rawText: d.rawText,
    selectedProfileId: d.selectedProfileId ?? null,
    analysisResult: d.analysisResult ?? null,
    editedSections: d.editedSections ?? {},
    checklistState: d.checklistState ?? {},
    userChecklistItems: d.userChecklistItems ?? [],
    editedQuestions: d.editedQuestions ?? {},
    customQuestions: d.customQuestions ?? [],
    dismissedQuestionIds: d.dismissedQuestionIds ?? [],
    questionDraftAnswers: d.questionDraftAnswers ?? {},
    clientReplies: d.clientReplies ?? [],
    clarificationHistory: d.clarificationHistory ?? [],
    baselines: d.baselines ?? [],
    versionSnapshots: d.versionSnapshots ?? [],
    approvalRecords: d.approvalRecords ?? [],
  };
}

export function loadLocalDrafts(): { drafts: LocalDraft[]; warning?: string } {
  try {
    const raw = globalThis.localStorage?.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) {
      return { drafts: [] };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { drafts: [], warning: "Saved drafts storage was corrupted and ignored." };
    }
    const valid = parsed.map(migrateDraft).filter((d): d is LocalDraft => d !== null);
    return { drafts: valid };
  } catch {
    return { drafts: [], warning: "Browser localStorage is unavailable or unreadable." };
  }
}

export function saveLocalDrafts(drafts: LocalDraft[]): { ok: boolean; error?: string } {
  try {
    globalThis.localStorage?.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Unable to save draft to browser storage (storage full or disabled).",
    };
  }
}
