import { useMemo } from "react";
import { AlertOctagon, CheckCircle2, Info, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { evaluateDefinitionOfReady } from "@/features/analysis/definitionOfReady";
import type {
  AnalysisResult,
  ApprovalEvidenceRecord,
  ProjectVersionSnapshot,
} from "@/types/contracts";

export interface DefinitionOfReadyCardProps {
  analysis: AnalysisResult;
  versionSnapshots: ProjectVersionSnapshot[];
  approvalRecords: ApprovalEvidenceRecord[];
}

const STATUS_STYLE = {
  "Ready for Kickoff Review": "border-emerald-200 bg-emerald-100 text-emerald-900",
  "Needs Clarification": "border-amber-200 bg-amber-100 text-amber-900",
  "Blocked for Kickoff": "border-rose-200 bg-rose-100 text-rose-900",
} as const;

export function DefinitionOfReadyCard({
  analysis,
  versionSnapshots,
  approvalRecords,
}: DefinitionOfReadyCardProps) {
  const dor = useMemo(
    () => evaluateDefinitionOfReady({ analysis, versionSnapshots, approvalRecords }),
    [analysis, versionSnapshots, approvalRecords],
  );

  return (
    <Card data-testid="definition-of-ready-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Evidence-Grounded Definition of Ready
            </CardTitle>
            <CardDescription>
              Kickoff readiness gate derived deterministically from verified evidence and blockers
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="dor-status-badge"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[dor.status]}`}
            >
              {dor.status}
            </span>
            <span
              data-testid="dor-approval-badge"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                dor.hasRecordedClientApproval
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-slate-200 bg-slate-100 text-slate-700"
              }`}
            >
              {dor.approvalStatusLabel}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <p className="text-slate-700">{dor.explanation}</p>

        {dor.blockers.length > 0 ? (
          <div className="rounded-md border border-rose-200 bg-rose-50/70 p-3 space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-rose-900">
              <AlertOctagon className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
              Critical Kickoff Blockers ({dor.blockers.length})
            </p>
            <ul className="space-y-1 text-rose-900">
              {dor.blockers.map((b) => (
                <li key={b.id} className="rounded bg-white/80 px-2.5 py-1.5 border border-rose-100">
                  <span className="font-medium block">{b.title}</span>
                  <span className="text-[11px] text-rose-800">{b.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>No critical kickoff blockers detected in verified scope.</span>
          </div>
        )}

        <div className="rounded-md border border-slate-200 bg-slate-50/80 p-3 space-y-1">
          <p className="font-semibold text-slate-900">Next Kickoff Actions</p>
          <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
            {dor.nextActions.map((act, idx) => (
              <li key={idx}>{act}</li>
            ))}
          </ul>
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          {dor.disclaimer}
        </p>
      </CardContent>
    </Card>
  );
}
