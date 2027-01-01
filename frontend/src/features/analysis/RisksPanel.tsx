import { Crosshair, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ProjectRisk } from "@/types/contracts";

export interface RisksPanelProps {
  risks: ProjectRisk[];
}

const SEVERITY_BADGE: Record<string, string> = {
  high: "bg-rose-100 text-rose-900 border-rose-200",
  medium: "bg-amber-100 text-amber-900 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

export function RisksPanel({ risks }: RisksPanelProps) {
  const { selectRequirementEvidence } = useWorkspaceStore();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
          Project Risk Analysis ({risks.length})
        </CardTitle>
        <CardDescription>
          Rule-based delivery risks derived from missing decisions, ambiguities, and conflicts
        </CardDescription>
      </CardHeader>
      <CardContent>
        {risks.length === 0 ? (
          <p className="text-xs text-slate-600">
            No major deterministic delivery risks detected in the current specification.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {risks.map((risk) => (
              <article
                key={risk.id}
                className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {risk.priority}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${
                        SEVERITY_BADGE[risk.severity] ?? SEVERITY_BADGE.medium
                      }`}
                    >
                      {risk.severity} severity
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">{risk.id}</span>
                </div>

                <h3 className="text-sm font-semibold text-slate-900">{risk.title}</h3>
                <p className="text-xs text-slate-700">{risk.reason}</p>

                {risk.supporting_evidence.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {risk.supporting_evidence.map((sp, i) => (
                      <button
                        key={`${risk.id}-ev-${i}`}
                        type="button"
                        onClick={() =>
                          selectRequirementEvidence(risk.related_requirement_ids[0] ?? null, sp)
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-brand-700 hover:bg-brand-50"
                      >
                        <Crosshair className="h-3 w-3" aria-hidden="true" />
                        &ldquo;{sp.quote}&rdquo;
                      </button>
                    ))}
                  </div>
                )}

                <p className="rounded bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                  <strong>Action:</strong> {risk.recommended_action}
                </p>
              </article>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
