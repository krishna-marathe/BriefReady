import type {
  AcceptanceCriterion,
  AnalysisResult,
  ApprovalEvidenceRecord,
  ClarificationHistoryEntry,
  ClarificationQuestion,
  ClientReplyRecord,
  ProjectBaseline,
  ProjectLifecycleState,
  ProjectVersionSnapshot,
} from "@/types/contracts";

export const DRAFTS_STORAGE_KEY = "briefready.local_drafts.v1";
export const STORAGE_OPT_IN_KEY = "briefready.storage_opt_in.v1";
export const CURRENT_DRAFT_SCHEMA_VERSION = 3;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024; // 2 MB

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
  clientLabel?: string;
  projectCategory?: string;
  archived?: boolean;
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
  acceptanceCriteria?: AcceptanceCriterion[];
  dismissedCriteriaIds?: string[];
}

export interface ProjectComputedMetrics {
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  readinessScore: number;
  pendingClarificationCount: number;
  pendingScopeChangesCount: number;
  currentVersion: number;
  projectState: ProjectLifecycleState;
}

export function getStorageOptIn(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_OPT_IN_KEY) === "true";
  } catch {
    return false;
  }
}

export function setStorageOptIn(enabled: boolean): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_OPT_IN_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage errors
  }
}

export function computeProjectMetrics(draft: LocalDraft): ProjectComputedMetrics {
  const res = draft.analysisResult;
  const confirmedCount = res?.readiness.confirmed_count ?? 0;
  const unclearCount = res?.readiness.unclear_count ?? 0;
  const missingCount = res?.readiness.missing_count ?? 0;
  const readinessScore = res?.readiness.score ?? 0;

  const dismissed = new Set(draft.dismissedQuestionIds ?? []);
  const pendingClarificationCount = res
    ? [...res.questions, ...(draft.customQuestions ?? [])].filter((q) => !dismissed.has(q.id)).length
    : 0;

  const snapshots = draft.versionSnapshots ?? [];
  const currentVersion = snapshots.length > 0 ? snapshots[snapshots.length - 1]!.version_number : 1;
  const hasClientApproval = (draft.approvalRecords ?? []).some(
    (a) => a.reviewer_action === "client_approval_recorded",
  );
  const pendingScopeChangesCount = res
    ? res.conflicts.length + (res.requirements.filter((r) => r.classification === "unclear").length)
    : 0;

  let projectState: ProjectLifecycleState = "draft";
  if (hasClientApproval) {
    projectState = "client_approved";
  } else if (res && pendingClarificationCount > 0) {
    projectState = "clarification_pending";
  } else if (res) {
    projectState = "reviewed";
  }

  return {
    confirmedCount,
    unclearCount,
    missingCount,
    readinessScore,
    pendingClarificationCount,
    pendingScopeChangesCount,
    currentVersion,
    projectState,
  };
}

export function migrateDraft(item: unknown): LocalDraft | null {
  if (typeof item !== "object" || item === null) {
    return null;
  }
  const d = item as Partial<LocalDraft>;
  if (
    (d.version !== 1 && d.version !== 2 && d.version !== CURRENT_DRAFT_SCHEMA_VERSION) ||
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
    clientLabel: typeof d.clientLabel === "string" ? d.clientLabel : undefined,
    projectCategory:
      typeof d.projectCategory === "string"
        ? d.projectCategory
        : d.analysisResult?.project_context.profile_name,
    archived: Boolean(d.archived),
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
    acceptanceCriteria: d.acceptanceCriteria ?? [],
    dismissedCriteriaIds: d.dismissedCriteriaIds ?? [],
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
      return { drafts: [], warning: "Saved projects storage was corrupted and ignored." };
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
      error: "Unable to save project to browser storage (storage full or disabled).",
    };
  }
}

export interface ProjectBackupEnvelope {
  backup_format: "briefready_project_backup";
  schema_version: number;
  exported_at_iso: string;
  project: LocalDraft;
}

export function exportProjectBackupJson(project: LocalDraft): string {
  const sanitized: LocalDraft = {
    ...project,
    version: CURRENT_DRAFT_SCHEMA_VERSION,
  };
  const envelope: ProjectBackupEnvelope = {
    backup_format: "briefready_project_backup",
    schema_version: CURRENT_DRAFT_SCHEMA_VERSION,
    exported_at_iso: new Date().toISOString(),
    project: sanitized,
  };
  return JSON.stringify(envelope, null, 2);
}

export function validateAndImportProjectBackup(
  rawJson: string,
  maxBytes: number = MAX_BACKUP_BYTES,
): { ok: true; project: LocalDraft } | { ok: false; error: string } {
  const byteLength = new TextEncoder().encode(rawJson).length;
  if (byteLength > maxBytes) {
    return { ok: false, error: "Backup file exceeds the 2 MB maximum size limit." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "Invalid JSON syntax in backup file." };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { ok: false, error: "Backup payload must be a JSON object." };
  }
  const env = parsed as Partial<ProjectBackupEnvelope>;
  if (env.backup_format !== "briefready_project_backup") {
    return { ok: false, error: "Unsupported backup format identifier." };
  }
  if (
    typeof env.schema_version !== "number" ||
    env.schema_version < 1 ||
    env.schema_version > CURRENT_DRAFT_SCHEMA_VERSION
  ) {
    return { ok: false, error: "Unsupported backup schema version." };
  }
  const migrated = migrateDraft(env.project);
  if (!migrated) {
    return { ok: false, error: "Backup project payload failed schema validation." };
  }
  // Always import as a new project ID to avoid silently overwriting existing work
  return {
    ok: true,
    project: {
      ...migrated,
      id: `proj_imp_${Date.now()}`,
      name: `${migrated.name} (Imported)`,
      savedAtIso: new Date().toISOString(),
      archived: false,
    },
  };
}
