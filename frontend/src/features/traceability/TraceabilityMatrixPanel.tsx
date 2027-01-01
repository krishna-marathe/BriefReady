import { useMemo, useState } from "react";
import { Crosshair, Download, Search, Table2 } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { buildTraceabilityCsv, downloadTextFile } from "@/features/export/professionalExports";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

export interface TraceabilityMatrixPanelProps {
  analysis: AnalysisResult;
  onJumpToQuestions?: () => void;
}

export function TraceabilityMatrixPanel({
  analysis,
  onJumpToQuestions,
}: TraceabilityMatrixPanelProps) {
  const {
    versionSnapshots,
    approvalRecords,
    clarificationHistory,
    selectRequirementEvidence,
  } = useWorkspaceStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "confirmed" | "unclear">("all");

  const currentVersion =
    versionSnapshots.length > 0
      ? `v${versionSnapshots[versionSnapshots.length - 1]!.version_number}`
      : "v1";
  const hasApproval = approvalRecords.some((a) => a.reviewer_action === "client_approval_recorded");

  const rows = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return analysis.requirements
      .filter((r) => (statusFilter === "all" ? true : r.classification === statusFilter))
      .map((req) => {
        const origSpans =
          req.evidence_origin === "original_request" ? req.evidence_spans : [];
        const clarSpans =
          req.evidence_origin === "client_clarification" ? req.evidence_spans : [];
        const deliv = analysis.deliverables_checklist.find(
          (d) => d.source_requirement_id === req.id,
        );
        const linkedQs = [...analysis.questions, ...analysis.secondary_questions].filter((q) =>
          q.linked_item_ids.includes(req.id),
        );
        const transitions = clarificationHistory
          .flatMap((h) => h.transitions)
          .filter((t) => t.requirement_id === req.id);

        return {
          req,
          origQuote: origSpans[0]?.quote ?? "—",
          clarQuote: clarSpans[0]?.quote ?? "—",
          deliverableLabel: deliv?.label ?? "—",
          questionIds: linkedQs.map((q) => q.id).join(", ") || "—",
          scopeHistory:
            transitions.length > 0
              ? transitions.map((t) => t.change_type).join(", ")
              : "Initial",
          version: currentVersion,
          approvalStatus: hasApproval ? "Client Approval Recorded" : "User-Reviewed Only",
        };
      })
      .filter((row) => {
        if (!qLower) return true;
        return `${row.req.id} ${row.req.statement} ${row.origQuote} ${row.deliverableLabel}`
          .toLowerCase()
          .includes(qLower);
      });
  }, [
    analysis,
    clarificationHistory,
    currentVersion,
    hasApproval,
    search,
    statusFilter,
  ]);

  const handleExportCsv = () => {
    const csv = buildTraceabilityCsv(rows);
    downloadTextFile("briefready-traceability-matrix.csv", csv, "text/csv;charset=utf-8");
  };

  return (
    <div className="space-y-4" data-testid="traceability-matrix-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Table2 className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Requirement Traceability Matrix ({rows.length})
          </h3>
          <p className="text-xs text-slate-600">
            End-to-end provenance linking requirements, source quotes, deliverables, questions, and
            versions.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={handleExportCsv}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, requirement, quote, or deliverable..."
            aria-label="Search traceability matrix"
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
          />
        </div>
        <select
          aria-label="Filter traceability by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "confirmed" | "unclear")}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
        >
          <option value="all">All statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="unclear">Unclear</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-semibold text-slate-700">
            <tr>
              <th className="border-b border-slate-200 px-3 py-2">ID</th>
              <th className="border-b border-slate-200 px-3 py-2">Requirement</th>
              <th className="border-b border-slate-200 px-3 py-2">Status</th>
              <th className="border-b border-slate-200 px-3 py-2">Source Citation</th>
              <th className="border-b border-slate-200 px-3 py-2">Deliverable</th>
              <th className="border-b border-slate-200 px-3 py-2">Questions</th>
              <th className="border-b border-slate-200 px-3 py-2">Version / Approval</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.req.id} className="hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-600">
                  {row.req.id}
                </td>
                <td className="px-3 py-2">
                  <p className="font-medium text-slate-900">{row.req.statement}</p>
                  <p className="text-[10px] capitalize text-slate-500">{row.req.category}</p>
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  <StatusBadge status={row.req.classification} />
                </td>
                <td className="px-3 py-2">
                  {row.req.evidence_spans.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        selectRequirementEvidence(row.req.id, row.req.evidence_spans[0] ?? null)
                      }
                      className="inline-flex items-center gap-1 text-left text-brand-700 hover:underline"
                    >
                      <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>&ldquo;{row.req.evidence_spans[0]?.quote}&rdquo;</span>
                    </button>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-slate-700">{row.deliverableLabel}</td>
                <td className="px-3 py-2">
                  {row.questionIds !== "—" && onJumpToQuestions ? (
                    <button
                      type="button"
                      onClick={onJumpToQuestions}
                      className="text-brand-700 hover:underline"
                    >
                      {row.questionIds}
                    </button>
                  ) : (
                    <span className="text-slate-500">{row.questionIds}</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-[11px] text-slate-600">
                  <span className="font-semibold">{row.version}</span> · {row.approvalStatus}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
