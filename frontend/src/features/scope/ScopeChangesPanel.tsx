import { useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  GitBranch,
  GitCompare,
  ShieldAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ApprovalStatus, ReplySourceType, ScopeChangeType } from "@/types/contracts";

const CHANGE_BADGE: Record<ScopeChangeType, string> = {
  added: "bg-emerald-100 text-emerald-900 border-emerald-200",
  modified: "bg-sky-100 text-sky-900 border-sky-200",
  explicit_removal_requested: "bg-rose-100 text-rose-900 border-rose-200",
  conflicting: "bg-rose-100 text-rose-900 border-rose-300",
  unclear: "bg-amber-100 text-amber-900 border-amber-200",
  duplicate: "bg-slate-100 text-slate-700 border-slate-200",
  unchanged: "bg-slate-100 text-slate-600 border-slate-200",
};

const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  proposed: "Proposed",
  reviewed: "Reviewed (Local Draft)",
  client_approval_recorded: "Client Approval Recorded",
  rejected: "Rejected",
  needs_clarification: "Needs Clarification",
};

export function ScopeChangesPanel() {
  const {
    analysisResult,
    baselines,
    versionSnapshots,
    scopeComparisonStatus,
    scopeComparisonError,
    scopeComparisonResult,
    changeDecisions,
    establishBaseline,
    submitScopeComparison,
    setChangeDecision,
    applyReviewedScopeChanges,
    cancelScopeComparison,
  } = useWorkspaceStore();

  const [followUpText, setFollowUpText] = useState("");
  const [sourceType, setSourceType] = useState<ReplySourceType>("email");
  const [messageDate, setMessageDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ackHosted, setAckHosted] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const activeBaseline = baselines[baselines.length - 1] ?? null;

  const handleEstablishBaseline = () => {
    establishBaseline();
  };

  const handleCompare = async () => {
    if (!followUpText.trim() || !ackHosted || !activeBaseline) return;
    await submitScopeComparison({
      followUp: {
        id: `fu_${Date.now()}`,
        message_text: followUpText,
        source_type: sourceType,
        message_date: messageDate,
        related_version: activeBaseline.version_number,
      },
      acknowledgeHostedProcessing: ackHosted,
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyBatchDecision = (status: ApprovalStatus) => {
    for (const id of selectedIds) {
      setChangeDecision(id, status);
    }
  };

  if (!analysisResult) return null;

  return (
    <div className="space-y-4">
      {/* Feature 1: Project Scope Baseline */}
      <section
        aria-label="Project scope baseline"
        data-testid="scope-baseline-section"
        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <BookmarkCheck className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Project Scope Baseline
            </h3>
            <p className="text-[11px] text-slate-600">
              {activeBaseline
                ? `${activeBaseline.version_label} · ${activeBaseline.requirements.length} requirement(s)`
                : "Lock the current reviewed brief as a baseline before comparing follow-up requests."}
            </p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={handleEstablishBaseline}>
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            {activeBaseline ? "Update Baseline" : "Establish Baseline"}
          </Button>
        </div>

        {activeBaseline && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-medium text-sky-900">
              User-Reviewed Baseline (v{activeBaseline.version_number})
            </span>
            <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-900">
              {activeBaseline.is_client_approved
                ? "Client-Approved"
                : "Not Client-Approved (Requires Approval Evidence)"}
            </span>
          </div>
        )}
      </section>

      {/* Feature 2: Follow-Up Request Collection */}
      {activeBaseline && !scopeComparisonResult && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
          <div>
            <label
              htmlFor="follow-up-request-input"
              className="block text-xs font-semibold text-slate-800 mb-1"
            >
              Paste Follow-Up Change Request
            </label>
            <textarea
              id="follow-up-request-input"
              rows={4}
              value={followUpText}
              onChange={(e) => setFollowUpText(e.target.value)}
              placeholder="Paste new client message or scope change request verbatim..."
              className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="fu-source-type"
                className="block text-[11px] font-medium text-slate-700 mb-1"
              >
                Source Type
              </label>
              <select
                id="fu-source-type"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as ReplySourceType)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              >
                <option value="email">Email</option>
                <option value="chat">Chat</option>
                <option value="meeting_notes">Meeting Notes</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="fu-date" className="block text-[11px] font-medium text-slate-700 mb-1">
                Message Date
              </label>
              <input
                id="fu-date"
                type="date"
                value={messageDate}
                onChange={(e) => setMessageDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-700 mb-1">
                Related Version
              </span>
              <p className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700">
                v{versionSnapshots.length || activeBaseline.version_number}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
            <input
              id="ack-fu-hosted-ai"
              type="checkbox"
              checked={ackHosted}
              onChange={(e) => setAckHosted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <label htmlFor="ack-fu-hosted-ai" className="text-xs text-slate-700">
              I acknowledge this follow-up message will be sent to the configured hosted AI
              provider for semantic scope comparison and contains no secrets.
            </label>
          </div>

          {scopeComparisonStatus === "error" && scopeComparisonError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
              <span>{scopeComparisonError.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              Omitted baseline items are retained automatically.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCompare()}
              disabled={!followUpText.trim() || !ackHosted || scopeComparisonStatus === "loading"}
            >
              <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
              {scopeComparisonStatus === "loading"
                ? "Comparing Against Baseline..."
                : "Compare Scope Changes"}
            </Button>
          </div>
        </div>
      )}

      {/* Feature 4 & 5: Change Review Workspace */}
      {scopeComparisonResult && (
        <section
          aria-label="Scope change comparison review"
          data-testid="scope-comparison-results"
          className="rounded-lg border-2 border-brand-600 bg-white p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <GitCompare className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Semantic Scope Comparison ({scopeComparisonResult.changes.length} items)
            </h3>
            <span className="text-[11px] text-slate-600">
              Proposed Readiness: {scopeComparisonResult.proposed_analysis.readiness.score ?? 0}/100
            </span>
          </div>

          {/* Qualitative Impact Summary */}
          {scopeComparisonResult.impact_summary.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
              <p className="font-semibold text-slate-800">Qualitative Scope Impact Assessment</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {scopeComparisonResult.impact_summary.map((imp) => (
                  <div key={imp.category} className="rounded border border-slate-200 bg-white p-2">
                    <p className="font-semibold capitalize text-slate-800">
                      {imp.category.replace("_", " ")}: {imp.assessment}
                    </p>
                    <p className="text-[11px] text-slate-600">{imp.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Multi-select batch controls */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded bg-slate-100 p-2 text-xs">
              <span className="font-medium text-slate-700">{selectedIds.length} selected:</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyBatchDecision("reviewed")}
              >
                Accept as Draft
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyBatchDecision("rejected")}
              >
                Reject
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyBatchDecision("needs_clarification")}
              >
                Needs Clarification
              </Button>
            </div>
          )}

          {/* Side-by-side change items */}
          <ul className="space-y-2.5 max-h-[360px] overflow-y-auto">
            {scopeComparisonResult.changes.map((ch) => {
              const decision = changeDecisions[ch.id] ?? ch.approval_status;
              return (
                <li
                  key={ch.id}
                  className="rounded-md border border-slate-200 bg-slate-50/50 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(ch.id)}
                        onChange={() => toggleSelect(ch.id)}
                        aria-label={`Select change ${ch.id}`}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                      />
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          CHANGE_BADGE[ch.change_type]
                        }`}
                      >
                        {ch.change_type.replace(/_/g, " ")}
                      </span>
                      <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                        {APPROVAL_LABEL[decision]}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400">{ch.requirement_id}</span>
                  </div>

                  {/* Side-by-side baseline vs proposed */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded border border-slate-200 bg-white p-2">
                      <p className="text-[10px] font-semibold uppercase text-slate-500">
                        Baseline Scope
                      </p>
                      <p className="mt-0.5 text-slate-700">
                        {ch.previous_statement ?? "Not in baseline"}
                      </p>
                    </div>
                    <div className="rounded border border-slate-200 bg-white p-2">
                      <p className="text-[10px] font-semibold uppercase text-slate-500">
                        Proposed Scope
                      </p>
                      <p className="mt-0.5 font-medium text-slate-900">{ch.proposed_statement}</p>
                    </div>
                  </div>

                  <p className="text-slate-600">{ch.explanation}</p>

                  {ch.change_type !== "unchanged" && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setChangeDecision(ch.id, "reviewed")}
                        className={`rounded border px-2 py-0.5 text-[11px] ${
                          decision === "reviewed"
                            ? "border-brand-600 bg-brand-50 font-semibold text-brand-800"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        Accept Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => setChangeDecision(ch.id, "rejected")}
                        className={`rounded border px-2 py-0.5 text-[11px] ${
                          decision === "rejected"
                            ? "border-rose-600 bg-rose-50 font-semibold text-rose-800"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setChangeDecision(ch.id, "needs_clarification")}
                        className={`rounded border px-2 py-0.5 text-[11px] ${
                          decision === "needs_clarification"
                            ? "border-amber-600 bg-amber-50 font-semibold text-amber-900"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        Needs Clarification
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={cancelScopeComparison}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                applyReviewedScopeChanges();
                setFollowUpText("");
                setAckHosted(false);
                setSelectedIds([]);
              }}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Apply Reviewed Changes
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
