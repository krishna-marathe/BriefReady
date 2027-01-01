import { AlertOctagon, Ban, Crosshair, Quote, Search } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InlineClarificationBox } from "@/features/requirements/InlineClarificationBox";
import { useWorkspaceStore, type RequirementFilter } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, RequirementCategory } from "@/types/contracts";

const FILTER_OPTIONS: Array<{ value: RequirementFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "confirmed", label: "Confirmed" },
  { value: "unclear", label: "Unclear" },
  { value: "missing", label: "Missing" },
  { value: "excluded", label: "Excluded" },
  { value: "conditional_optional", label: "Conditional / Optional" },
];

export interface RequirementsReviewPanelProps {
  analysis: AnalysisResult;
}

export function RequirementsReviewPanel({ analysis }: RequirementsReviewPanelProps) {
  const {
    activeFilter,
    categoryFilter,
    searchQuery,
    selectedRequirementId,
    setActiveFilter,
    setCategoryFilter,
    setSearchQuery,
    selectRequirementEvidence,
  } = useWorkspaceStore();

  const query = searchQuery.trim().toLowerCase();

  const filteredRequirements = analysis.requirements.filter((req) => {
    if (activeFilter === "confirmed" && req.classification !== "confirmed") return false;
    if (activeFilter === "unclear" && req.classification !== "unclear") return false;
    if (activeFilter === "missing") return false;
    if (activeFilter === "excluded" && req.scope_direction !== "exclusion") return false;
    if (
      activeFilter === "conditional_optional" &&
      req.modality !== "conditional" &&
      req.modality !== "optional"
    ) {
      return false;
    }
    if (categoryFilter !== "all" && req.category !== categoryFilter) return false;
    if (query) {
      const hay = `${req.statement} ${req.evidence_spans.map((s) => s.quote).join(" ")}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const showMissing =
    (activeFilter === "all" || activeFilter === "missing") && categoryFilter === "all";
  const filteredMissing = showMissing
    ? analysis.missing_decisions.filter((m) =>
        query ? `${m.label} ${m.relevance}`.toLowerCase().includes(query) : true,
      )
    : [];

  return (
    <Card data-testid="requirements-review-panel">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Requirements &amp; Gaps Review</CardTitle>
        <CardDescription>
          Verified items cite exact source quotations. Missing decisions have no fabricated quotes.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {analysis.conflicts.length > 0 && (
          <div
            role="region"
            aria-label="Detected conflicts"
            className="space-y-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
          >
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertOctagon className="h-4 w-4 text-rose-700" aria-hidden="true" />
              Potential Conflicts Detected ({analysis.conflicts.length})
            </p>
            {analysis.conflicts.map((conf) => (
              <div key={conf.id} className="rounded bg-white/80 p-2 border border-rose-100">
                <p className="font-medium">{conf.summary}</p>
                <p className="text-rose-800">{conf.explanation}</p>
              </div>
            ))}
          </div>
        )}

        {/* Filter bar */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
            {FILTER_OPTIONS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setActiveFilter(f.value)}
                aria-pressed={activeFilter === f.value}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  activeFilter === f.value
                    ? "bg-brand-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search requirements or quotes..."
                aria-label="Search requirements or quotes"
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-brand-600 focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by requirement category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as "all" | RequirementCategory)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="all">All categories</option>
              <option value="deliverable">Deliverable</option>
              <option value="feature">Feature</option>
              <option value="constraint">Constraint</option>
              <option value="deadline">Deadline</option>
              <option value="responsibility">Responsibility</option>
              <option value="exclusion">Exclusion</option>
            </select>
          </div>
        </div>

        {/* Cards */}
        <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
          {filteredRequirements.map((req) => {
            const isSelected = selectedRequirementId === req.id;
            return (
              <article
                key={req.id}
                className={`rounded-lg border bg-white p-3.5 space-y-2 transition-shadow ${
                  isSelected
                    ? "border-brand-600 ring-2 ring-brand-600/20"
                    : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={req.classification} />
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 capitalize">
                      {req.category}
                    </span>
                    {req.scope_direction === "exclusion" && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                        <Ban className="h-3 w-3" aria-hidden="true" />
                        Excluded
                      </span>
                    )}
                    {(req.modality === "conditional" || req.modality === "optional") && (
                      <span className="rounded bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800 capitalize">
                        {req.modality}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {req.evidence_spans.length > 0 && (
                      <button
                        type="button"
                        onClick={() => selectRequirementEvidence(req.id, req.evidence_spans[0])}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                      >
                        <Crosshair className="h-3 w-3" aria-hidden="true" />
                        Locate
                      </button>
                    )}
                    <span className="text-[11px] text-slate-400">{req.id}</span>
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-900">{req.statement}</p>

                {req.condition && (
                  <p className="text-xs text-sky-800 bg-sky-50 rounded px-2 py-1">
                    <strong>Condition:</strong> {req.condition}
                  </p>
                )}

                {req.ambiguity_reason && (
                  <p className="text-xs text-amber-800 bg-amber-50 rounded px-2 py-1">
                    {req.ambiguity_reason}
                  </p>
                )}

                {req.evidence_spans.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {req.evidence_spans.map((sp, i) => (
                      <button
                        key={`${req.id}-sp-${i}`}
                        type="button"
                        onClick={() => selectRequirementEvidence(req.id, sp)}
                        className="flex w-full items-start gap-1.5 rounded border-l-2 border-brand-600 bg-slate-50 px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-brand-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                      >
                        <Quote className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" aria-hidden="true" />
                        <span>
                          &ldquo;{sp.quote}&rdquo;{" "}
                          <span className="text-[10px] text-slate-400">
                            [{sp.start_offset}:{sp.end_offset}]
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {req.classification === "unclear" && (
                  <InlineClarificationBox
                    targetId={req.id}
                    targetType="requirement"
                    targetLabel={req.statement.slice(0, 80)}
                    relatedQuestionIds={analysis.questions
                      .filter((q) => q.linked_item_ids.includes(req.id))
                      .map((q) => q.id)}
                  />
                )}
              </article>
            );
          })}

          {filteredMissing.map((gap) => {
            const isSelected = selectedRequirementId === gap.id;
            return (
              <article
                key={gap.id}
                id={`req-card-${gap.id}`}
                className={`rounded-lg border p-3.5 space-y-1.5 ${
                  isSelected
                    ? "border-brand-600 bg-rose-50/60 ring-2 ring-brand-600/20"
                    : "border-rose-200 bg-rose-50/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status="missing" />
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {gap.priority}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">{gap.id}</span>
                </div>
                <p className="text-sm font-medium text-slate-900">{gap.label}</p>
                <p className="text-xs text-slate-600">{gap.relevance}</p>
                <InlineClarificationBox
                  targetId={gap.id}
                  targetType="missing_decision"
                  targetLabel={gap.label}
                  relatedQuestionIds={analysis.questions
                    .filter((q) => q.linked_item_ids.includes(gap.id))
                    .map((q) => q.id)}
                />
              </article>
            );
          })}

          {filteredRequirements.length === 0 && filteredMissing.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500">
              No items match the current filter.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
