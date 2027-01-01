import { useMemo, useState } from "react";
import { ArrowRight, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildRecommendedActions,
  type RecommendedAction,
} from "@/features/analysis/recommendedActions";
import type { AnalysisResult, PriorityLevel, ScopeComparisonResponse } from "@/types/contracts";

export interface RecommendedActionsPanelProps {
  analysis: AnalysisResult;
  scopeComparison: ScopeComparisonResponse | null;
  onNavigateAction: (action: RecommendedAction) => void;
}

const PRIO_BADGE: Record<PriorityLevel, string> = {
  P1: "bg-rose-700 text-white",
  P2: "bg-amber-600 text-white",
  P3: "bg-slate-600 text-white",
};

export function RecommendedActionsPanel({
  analysis,
  scopeComparison,
  onNavigateAction,
}: RecommendedActionsPanelProps) {
  const [showAll, setShowAll] = useState(false);

  const actions = useMemo(
    () => buildRecommendedActions(analysis, scopeComparison),
    [analysis, scopeComparison],
  );

  const visibleActions = showAll ? actions : actions.slice(0, 6);

  return (
    <Card data-testid="recommended-actions-panel">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Compass className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Recommended Next Actions ({actions.length})
            </CardTitle>
            <CardDescription>
              Deterministic priority actions from blockers, risks, unclear items, questions, and scope changes.
            </CardDescription>
          </div>
          {actions.length > 6 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show top 6" : `Show all (${actions.length})`}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {actions.length === 0 ? (
          <p className="text-xs text-slate-600">
            No open blockers or clarifications remain. Review the confirmed brief and deliverables.
          </p>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {visibleActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigateAction(act)}
                data-testid={`recommended-action-${act.id}`}
                className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3 text-left transition-colors hover:border-brand-400 hover:bg-brand-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${PRIO_BADGE[act.priority]}`}
                    >
                      {act.priority}
                    </span>
                    <span className="text-[11px] font-medium text-brand-700 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Go to item
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900">{act.title}</p>
                  <p className="text-[11px] text-slate-600">{act.reason}</p>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] space-y-0.5">
                  <p className="text-slate-500">
                    <strong>Related:</strong> {act.relatedLabel}
                  </p>
                  <p className="text-slate-700">
                    <strong>Next step:</strong> {act.recommendedNextStep}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
