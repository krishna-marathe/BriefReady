import { useState } from "react";
import { History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function VersionHistoryPanel() {
  const { versionSnapshots, restoreSnapshotAsDraft } = useWorkspaceStore();
  const [compareLeft, setCompareLeft] = useState<number>(1);
  const [compareRight, setCompareRight] = useState<number>(2);

  if (versionSnapshots.length === 0) {
    return null;
  }

  const leftSnap = versionSnapshots.find((v) => v.version_number === compareLeft);
  const rightSnap = versionSnapshots.find((v) => v.version_number === compareRight);

  return (
    <section
      aria-label="Immutable project version history"
      data-testid="version-history-section"
      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <History className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Immutable Version History ({versionSnapshots.length})
        </h3>
      </div>

      <ol className="space-y-2">
        {versionSnapshots.map((snap) => (
          <li
            key={snap.version_number}
            className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 text-xs space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-900">{snap.version_label}</span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                    snap.is_client_approved
                      ? "border-emerald-200 bg-emerald-100 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {snap.is_client_approved ? "Client-Approved" : "User-Reviewed"}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => restoreSnapshotAsDraft(snap.version_number)}
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Restore as Draft
              </Button>
            </div>
            <p className="text-slate-600">{snap.change_summary}</p>
            <p className="text-[10px] text-slate-400">
              {new Date(snap.created_at_iso).toLocaleString()} · Readiness:{" "}
              {snap.analysis.readiness.score ?? 0}/100 · {snap.analysis.requirements.length}{" "}
              requirement(s)
            </p>
          </li>
        ))}
      </ol>

      {versionSnapshots.length >= 2 && (
        <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-2">
          <p className="font-semibold text-slate-800">Compare Selected Versions</p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Left version to compare"
              value={compareLeft}
              onChange={(e) => setCompareLeft(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              {versionSnapshots.map((v) => (
                <option key={v.version_number} value={v.version_number}>
                  {v.version_label}
                </option>
              ))}
            </select>
            <span className="text-slate-500">vs</span>
            <select
              aria-label="Right version to compare"
              value={compareRight}
              onChange={(e) => setCompareRight(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              {versionSnapshots.map((v) => (
                <option key={v.version_number} value={v.version_number}>
                  {v.version_label}
                </option>
              ))}
            </select>
          </div>
          {leftSnap && rightSnap && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded border border-slate-200 bg-white p-2">
                <p className="font-semibold">{leftSnap.version_label}</p>
                <p className="text-slate-600">
                  Confirmed: {leftSnap.analysis.readiness.confirmed_count} · Readiness:{" "}
                  {leftSnap.analysis.readiness.score ?? 0}/100
                </p>
              </div>
              <div className="rounded border border-slate-200 bg-white p-2">
                <p className="font-semibold">{rightSnap.version_label}</p>
                <p className="text-slate-600">
                  Confirmed: {rightSnap.analysis.readiness.confirmed_count} · Readiness:{" "}
                  {rightSnap.analysis.readiness.score ?? 0}/100
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
