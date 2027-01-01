import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReadinessAssessment } from "@/types/contracts";

export interface ReadinessCardProps {
  readiness: ReadinessAssessment;
}

const STATUS_BADGE: Record<string, string> = {
  confirmed: "bg-emerald-100 text-emerald-900 border-emerald-200",
  unclear: "bg-amber-100 text-amber-900 border-amber-200",
  missing: "bg-rose-100 text-rose-900 border-rose-200",
  excluded_irrelevant: "bg-slate-100 text-slate-600 border-slate-200",
};

const STATUS_LABEL: Record<string, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear (0 pts)",
  missing: "Missing (0 pts)",
  excluded_irrelevant: "Excluded (N/A)",
};

export function ReadinessCard({ readiness }: ReadinessCardProps) {
  const score = readiness.score ?? 0;
  const factors = readiness.factors ?? [];
  const blocking = readiness.blocking_decisions ?? [];
  const actions = readiness.recommended_actions ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Explainable Project Readiness</CardTitle>
            <CardDescription>
              Deterministic completeness score across profile-weighted decision categories
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-1 text-lg font-bold text-brand-800"
              data-testid="readiness-score"
            >
              {score} / {readiness.max_score ?? 100}
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress bar */}
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Project readiness score"
        >
          <div
            className={`h-full transition-all ${
              score >= 75 ? "bg-emerald-600" : score >= 40 ? "bg-amber-500" : "bg-rose-600"
            }`}
            style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
          />
        </div>

        {/* Factor breakdown */}
        {factors.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {factors.map((f) => (
              <div
                key={f.category}
                className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{f.label}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                      STATUS_BADGE[f.status] ?? STATUS_BADGE.missing
                    }`}
                  >
                    {STATUS_LABEL[f.status] ?? f.status}
                  </span>
                </div>
                <p className="text-slate-600">{f.reason}</p>
                {f.status !== "excluded_irrelevant" && (
                  <p className="text-[11px] font-medium text-slate-700">
                    Points: {f.earned_points} / {f.weight}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {(blocking.length > 0 || actions.length > 0) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {blocking.length > 0 && (
              <div className="rounded-md border border-rose-200 bg-rose-50/60 p-3 text-xs space-y-1.5">
                <p className="flex items-center gap-1.5 font-semibold text-rose-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
                  Blocking Unresolved Decisions
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-rose-800">
                  {blocking.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}
            {actions.length > 0 && (
              <div className="rounded-md border border-brand-200 bg-brand-50/50 p-3 text-xs space-y-1.5">
                <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <CheckCircle2 className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                  Recommended Next Actions
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                  {actions.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          {readiness.confidence_disclaimer ??
            "Readiness measures deterministic specification completeness, not AI model confidence."}
        </p>
      </CardContent>
    </Card>
  );
}
