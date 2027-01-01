import type {
  AnalysisResult,
  ClarificationHistoryEntry,
  ClarificationQuestion,
  ClientReplyRecord,
} from "@/types/contracts";

export const DRAFTS_STORAGE_KEY = "briefready.local_drafts.v1";
const SCHEMA_VERSION = 1;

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
}

function isValidDraft(item: unknown): item is LocalDraft {
  if (typeof item !== "object" || item === null) {
    return false;
  }
  const d = item as Partial<LocalDraft>;
  return (
    d.version === SCHEMA_VERSION &&
    typeof d.id === "string" &&
    typeof d.name === "string" &&
    typeof d.savedAtIso === "string" &&
    typeof d.rawText === "string"
  );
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
    const valid = parsed.filter(isValidDraft);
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
