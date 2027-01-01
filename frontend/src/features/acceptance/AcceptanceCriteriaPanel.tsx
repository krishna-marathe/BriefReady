import { useState } from "react";
import { CheckCircle2, Edit3, PlusCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function AcceptanceCriteriaPanel() {
  const {
    analysisResult,
    acceptanceCriteria,
    dismissedCriteriaIds,
    generateAcceptanceCriteria,
    updateAcceptanceCriterion,
    dismissAcceptanceCriterion,
    confirmAcceptanceCriterion,
  } = useWorkspaceStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStmt, setEditStmt] = useState("");
  const [editMethod, setEditMethod] = useState("");
  const [confirmNoteById, setConfirmNoteById] = useState<Record<string, string>>({});

  if (!analysisResult) return null;

  const activeCriteria = acceptanceCriteria.filter((c) => !dismissedCriteriaIds.includes(c.id));

  return (
    <div className="space-y-4" data-testid="acceptance-criteria-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <CheckCircle2 className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Acceptance Criteria Suggestions ({activeCriteria.length})
          </h3>
          <p className="text-xs text-slate-600">
            Proposed criteria for confirmed deliverables remain unconfirmed suggestions until client
            confirmation evidence is recorded.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={generateAcceptanceCriteria}>
          <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Generate Suggestions
        </Button>
      </div>

      {activeCriteria.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          Click &ldquo;Generate Suggestions&rdquo; to draft verification criteria for confirmed
          deliverables and features.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {activeCriteria.map((ac) => {
            const isConfirmed = ac.confirmation_status === "client_confirmed";
            const isEditing = editingId === ac.id;
            return (
              <li
                key={ac.id}
                className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                        isConfirmed
                          ? "border-emerald-200 bg-emerald-100 text-emerald-900"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      {isConfirmed ? "Client-Confirmed" : "Proposed Suggestion (Unconfirmed)"}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      Req: {ac.requirement_id}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (isEditing) {
                          updateAcceptanceCriterion(ac.id, editStmt, editMethod);
                          setEditingId(null);
                        } else {
                          setEditingId(ac.id);
                          setEditStmt(ac.statement);
                          setEditMethod(ac.verification_method);
                        }
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {isEditing ? "Save" : "Edit"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Dismiss criterion ${ac.id}`}
                      onClick={() => dismissAcceptanceCriterion(ac.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editStmt}
                      onChange={(e) => setEditStmt(e.target.value)}
                      aria-label="Criterion statement"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      value={editMethod}
                      onChange={(e) => setEditMethod(e.target.value)}
                      aria-label="Verification method"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-medium text-slate-900">{ac.statement}</p>
                    <p className="text-slate-600">
                      <strong>Verification:</strong> {ac.verification_method}
                    </p>
                  </>
                )}

                {ac.supporting_evidence[0] && (
                  <p className="text-[11px] text-slate-500">
                    Source requirement quote: &ldquo;{ac.supporting_evidence[0].quote}&rdquo;
                  </p>
                )}

                {isConfirmed && ac.client_confirmation_note ? (
                  <p className="rounded bg-emerald-50 px-2 py-1 text-emerald-900">
                    <strong>Client confirmation:</strong> {ac.client_confirmation_note}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      value={confirmNoteById[ac.id] ?? ""}
                      onChange={(e) =>
                        setConfirmNoteById((prev) => ({ ...prev, [ac.id]: e.target.value }))
                      }
                      placeholder="Record client confirmation message/source..."
                      aria-label={`Client confirmation note for ${ac.id}`}
                      className="min-w-[180px] flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!(confirmNoteById[ac.id] ?? "").trim()}
                      onClick={() =>
                        confirmAcceptanceCriterion(ac.id, confirmNoteById[ac.id] ?? "")
                      }
                    >
                      Record Confirmation
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
