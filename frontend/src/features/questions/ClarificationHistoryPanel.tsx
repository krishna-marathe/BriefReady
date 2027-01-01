import { History } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function ClarificationHistoryPanel() {
  const { clarificationHistory } = useWorkspaceStore();

  if (clarificationHistory.length === 0) {
    return (
      <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        No client replies applied yet. Applied clarifications and status transitions will appear here.
      </p>
    );
  }

  return (
    <div className="space-y-3" data-testid="clarification-history">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
        <History className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
        Clarification History ({clarificationHistory.length})
      </h3>
      <ol className="space-y-2.5">
        {clarificationHistory.map((entry, idx) => (
          <li
            key={entry.id}
            className="rounded-md border border-slate-200 bg-white p-3 text-xs space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="font-semibold text-slate-800">Round #{idx + 1}</span>
              <span>{new Date(entry.timestamp_iso).toLocaleString()}</span>
            </div>
            {entry.replies.map((r) => (
              <div key={r.id} className="rounded bg-slate-50 p-2 text-slate-700">
                <span className="font-semibold uppercase text-[10px] text-slate-500">
                  {r.source_type} · {r.reply_date}
                </span>
                <p className="mt-0.5 whitespace-pre-wrap">{r.reply_text}</p>
              </div>
            ))}
            {entry.transitions.length > 0 && (
              <ul className="space-y-1">
                {entry.transitions.map((tr) => (
                  <li key={tr.id} className="flex flex-wrap items-center gap-1.5 text-slate-700">
                    {tr.previous_classification && (
                      <>
                        <StatusBadge status={tr.previous_classification} />
                        <span>→</span>
                      </>
                    )}
                    <StatusBadge status={tr.proposed_classification} />
                    <span>{tr.proposed_statement}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
