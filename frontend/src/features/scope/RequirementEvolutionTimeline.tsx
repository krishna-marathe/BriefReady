import { useMemo } from "react";
import { ArrowRightLeft, CheckCircle2, GitCommitHorizontal, TrendingUp } from "lucide-react";
import { buildRequirementEvolutionTimeline } from "@/features/scope/evolutionTimeline";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function RequirementEvolutionTimeline() {
  const { versionSnapshots } = useWorkspaceStore();
  const steps = useMemo(
    () => buildRequirementEvolutionTimeline(versionSnapshots),
    [versionSnapshots],
  );

  if (steps.length === 0) {
    return (
      <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600">
        No version snapshots recorded yet. Run an analysis or apply clarifications to track
        requirement evolution over time.
      </section>
    );
  }

  return (
    <section
      aria-label="Requirement evolution timeline"
      data-testid="requirement-evolution-timeline"
      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <TrendingUp className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Requirement Evolution Timeline ({steps.length} snapshot{steps.length === 1 ? "" : "s"})
        </h3>
        <span className="text-[11px] text-slate-500">
          Derived directly from immutable version snapshots
        </span>
      </div>

      <ol className="relative border-l-2 border-brand-200 pl-4 space-y-3">
        {steps.map((step) => (
          <li key={step.versionNumber} className="relative text-xs space-y-1.5">
            <span
              aria-hidden="true"
              className="absolute -left-[21px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-brand-600 ring-2 ring-white"
            >
              <GitCommitHorizontal className="h-2 w-2 text-white" />
            </span>

            <div className="rounded-md border border-slate-200 bg-slate-50/60 p-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-900">{step.versionLabel}</span>
                  <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                    {step.profileName}
                  </span>
                  {step.isClientApproved && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900">
                      <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                      Client-Approved
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-brand-50 border border-brand-200 px-2 py-0.5 font-semibold text-brand-800">
                    Readiness: {step.readinessScore}/100
                  </span>
                  {step.scoreDelta !== null && step.scoreDelta !== 0 && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        step.scoreDelta > 0
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {step.scoreDelta > 0 ? `+${step.scoreDelta}` : step.scoreDelta}
                    </span>
                  )}
                </div>
              </div>

              {step.profileChangedFrom && (
                <p className="inline-flex items-center gap-1 rounded bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-900">
                  <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                  Profile changed: {step.profileChangedFrom} &rarr; {step.profileName}
                </p>
              )}

              <p className="text-slate-700">{step.majorChanges}</p>

              <p className="text-[11px] text-slate-600">
                Confirmed: <strong>{step.confirmedCount}</strong> · Unclear:{" "}
                <strong>{step.unclearCount}</strong> · Missing:{" "}
                <strong>{step.missingCount}</strong>
              </p>

              {step.resolvedDecisions.length > 0 && (
                <div className="text-[11px] text-emerald-900">
                  <strong>Resolved:</strong> {step.resolvedDecisions.join("; ")}
                </div>
              )}

              {step.remainingBlockers.length > 0 && (
                <div className="text-[11px] text-rose-800">
                  <strong>Remaining blockers:</strong> {step.remainingBlockers.join("; ")}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
