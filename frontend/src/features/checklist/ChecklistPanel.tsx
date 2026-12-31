import { useState } from "react";
import { Check, Copy, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyToClipboard, formatChecklistText } from "@/features/export/exportUtils";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

export interface ChecklistPanelProps {
  analysis: AnalysisResult;
}

export function ChecklistPanel({ analysis }: ChecklistPanelProps) {
  const {
    checklistState,
    userChecklistItems,
    toggleChecklistItem,
    addUserChecklistItem,
    toggleUserChecklistItem,
  } = useWorkspaceStore();

  const [newItemText, setNewItemText] = useState("");
  const [copied, setCopied] = useState(false);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemText.trim()) return;
    addUserChecklistItem(newItemText);
    setNewItemText("");
  };

  const handleCopy = async () => {
    const text = formatChecklistText(analysis, checklistState, userChecklistItems);
    const ok = await copyToClipboard(text);
    setCopied(ok);
    globalThis.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Populated from confirmed deliverables &amp; features only. Excluded items never appear here.
        </p>
        <Button type="button" size="sm" onClick={() => void handleCopy()}>
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied!" : "Copy Checklist"}
        </Button>
      </div>

      {analysis.deliverables_checklist.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          No confirmed deliverables were extracted from the request.
        </p>
      ) : (
        <ul className="space-y-2">
          {analysis.deliverables_checklist.map((item) => {
            const checked = checklistState[item.id] ?? item.checked;
            const isConditional = item.label.includes("(Conditional:");
            const isOptional = item.label.includes("(Optional)");
            return (
              <li
                key={item.id}
                className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3"
              >
                <input
                  id={`chk-${item.id}`}
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleChecklistItem(item.id)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                />
                <label htmlFor={`chk-${item.id}`} className="flex-1 text-sm text-slate-800">
                  <span className={checked ? "line-through text-slate-500" : ""}>{item.label}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span>Ref: {item.source_requirement_id}</span>
                    {isConditional ? (
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700 font-medium">
                        Conditional
                      </span>
                    ) : isOptional ? (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 font-medium">
                        Optional
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 font-medium">
                        Committed
                      </span>
                    )}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {userChecklistItems.length > 0 && (
        <div className="space-y-2 pt-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            User-Added Tracking Items
          </p>
          <ul className="space-y-2">
            {userChecklistItems.map((u) => (
              <li
                key={u.id}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <input
                  id={`uchk-${u.id}`}
                  type="checkbox"
                  checked={u.checked}
                  onChange={() => toggleUserChecklistItem(u.id)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <label htmlFor={`uchk-${u.id}`} className="flex-1 text-sm text-slate-800">
                  <span className={u.checked ? "line-through text-slate-500" : ""}>{u.label}</span>
                </label>
                <span className="rounded bg-brand-50 border border-brand-200 px-2 py-0.5 text-[10px] font-medium text-brand-700">
                  User-added
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleAdd} className="flex gap-2 pt-2">
        <input
          type="text"
          value={newItemText}
          onChange={(e) => setNewItemText(e.target.value)}
          placeholder="Add a local tracking item (marked User-added)..."
          aria-label="Add user checklist item"
          className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
        />
        <Button type="submit" variant="outline" size="sm" disabled={!newItemText.trim()}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </Button>
      </form>
    </div>
  );
}
