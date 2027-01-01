import { useState } from "react";
import { FolderOpen, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CURRENT_DRAFT_SCHEMA_VERSION,
  loadLocalDrafts,
  saveLocalDrafts,
  type LocalDraft,
} from "@/features/drafts/draftStorage";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function DraftsDrawer() {
  const {
    rawText,
    selectedProfileId,
    analysisResult,
    editedSections,
    checklistState,
    userChecklistItems,
    editedQuestions,
    customQuestions,
    dismissedQuestionIds,
    questionDraftAnswers,
    clientReplies,
    clarificationHistory,
    baselines,
    versionSnapshots,
    approvalRecords,
    isSandboxDemo,
    loadDraft,
  } = useWorkspaceStore();

  const [isOpen, setIsOpen] = useState(false);
  const [drafts, setDrafts] = useState<LocalDraft[]>(() => loadLocalDrafts().drafts);
  const [draftName, setDraftName] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const refresh = () => {
    const res = loadLocalDrafts();
    setDrafts(res.drafts);
    if (res.warning) setStatusMsg(res.warning);
  };

  const handleSave = () => {
    if (isSandboxDemo) {
      setStatusMsg("Sandbox Demo data is isolated and cannot be saved into user drafts.");
      return;
    }
    const name =
      draftName.trim() || `Brief Draft (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`;
    const newDraft: LocalDraft = {
      id: `draft_${Date.now()}`,
      version: CURRENT_DRAFT_SCHEMA_VERSION,
      name,
      savedAtIso: new Date().toISOString(),
      rawText,
      selectedProfileId,
      analysisResult,
      editedSections,
      checklistState,
      userChecklistItems,
      editedQuestions,
      customQuestions,
      dismissedQuestionIds,
      questionDraftAnswers,
      clientReplies,
      clarificationHistory,
      baselines,
      versionSnapshots,
      approvalRecords,
    };
    const next = [newDraft, ...drafts].slice(0, 20);
    const res = saveLocalDrafts(next);
    if (res.ok) {
      setDrafts(next);
      setDraftName("");
      setStatusMsg(`Saved "${name}" on this device.`);
    } else {
      setStatusMsg(res.error ?? "Save failed.");
    }
  };

  const handleRename = (id: string) => {
    const nextName = globalThis.prompt("Enter new draft name:");
    if (!nextName || !nextName.trim()) return;
    const next = drafts.map((d) => (d.id === id ? { ...d, name: nextName.trim() } : d));
    saveLocalDrafts(next);
    setDrafts(next);
  };

  const handleDelete = (id: string) => {
    const next = drafts.filter((d) => d.id !== id);
    saveLocalDrafts(next);
    setDrafts(next);
  };

  const handleClearAll = () => {
    saveLocalDrafts([]);
    setDrafts([]);
    setStatusMsg("All local drafts cleared.");
  };

  return (
    <div className="print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            refresh();
            setIsOpen((v) => !v);
          }}
        >
          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Local Drafts ({drafts.length})
        </Button>
      </div>

      {isOpen && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Saved only in this browser&apos;s localStorage (not cloud-synchronized).
            </p>
            {drafts.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={handleClearAll}>
                Clear All
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Draft name (optional)"
              aria-label="Draft name"
              className="flex-1 min-w-[180px] rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={!rawText.trim() && !analysisResult}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Draft on This Device
            </Button>
          </div>

          {statusMsg && (
            <p role="status" className="text-xs font-medium text-brand-700">
              {statusMsg}
            </p>
          )}

          {drafts.length === 0 ? (
            <p className="text-xs text-slate-500">No saved drafts on this device.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {drafts.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="text-xs font-medium text-slate-900">{d.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(d.savedAtIso).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        loadDraft(d);
                        setIsOpen(false);
                      }}
                    >
                      Open
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRename(d.id)}
                    >
                      Rename
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(d.id)}
                      aria-label={`Delete ${d.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
