import { useState } from "react";
import { AlertCircle, Check, GitCompare, MessageSquarePlus, ShieldAlert, X } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, ReplySourceType } from "@/types/contracts";

export interface ClarificationReplyPanelProps {
  analysis: AnalysisResult;
}

export function ClarificationReplyPanel({ analysis }: ClarificationReplyPanelProps) {
  const {
    customQuestions,
    revalidationStatus,
    revalidationError,
    revalidationPreview,
    submitRevalidation,
    applyRevalidationPreview,
    cancelRevalidationPreview,
  } = useWorkspaceStore();

  const [replyText, setReplyText] = useState("");
  const [sourceType, setSourceType] = useState<ReplySourceType>("email");
  const [replyDate, setReplyDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [linkedQuestionIds, setLinkedQuestionIds] = useState<string[]>([]);
  const [ackHosted, setAckHosted] = useState(false);

  const allQuestions = [...analysis.questions, ...customQuestions];

  const toggleLinkedQ = (id: string) => {
    setLinkedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async () => {
    if (!replyText.trim() || !ackHosted) return;
    await submitRevalidation({
      reply: {
        id: `reply_${Date.now()}`,
        reply_text: replyText,
        source_type: sourceType,
        reply_date: replyDate,
        related_question_ids: linkedQuestionIds,
      },
      acknowledgeHostedProcessing: ackHosted,
    });
  };

  const handleApply = () => {
    applyRevalidationPreview();
    setReplyText("");
    setLinkedQuestionIds([]);
    setAckHosted(false);
  };

  return (
    <div className="space-y-4">
      {/* Review Before Applying Preview */}
      {revalidationPreview && (
        <section
          aria-label="Review proposed clarification changes"
          data-testid="revalidation-preview"
          className="rounded-lg border-2 border-brand-600 bg-brand-50/40 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <GitCompare className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Review Proposed Changes ({revalidationPreview.transitions.length})
            </h3>
            <span className="text-[11px] text-slate-600">
              Proposed Readiness: {revalidationPreview.proposed_analysis.readiness.score ?? 0}/100
            </span>
          </div>

          {revalidationPreview.transitions.length === 0 ? (
            <p className="text-xs text-slate-700">
              No verified requirement status changes were confirmed from this reply. Existing scope
              remains unchanged.
            </p>
          ) : (
            <ul className="space-y-2 max-h-[280px] overflow-y-auto">
              {revalidationPreview.transitions.map((tr) => (
                <li
                  key={tr.id}
                  className="rounded-md border border-slate-200 bg-white p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold uppercase text-[10px] text-slate-700">
                      {tr.change_type.replace("_", " ")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {tr.previous_classification && (
                        <>
                          <StatusBadge status={tr.previous_classification} />
                          <span className="text-slate-400">→</span>
                        </>
                      )}
                      <StatusBadge status={tr.proposed_classification} />
                    </div>
                  </div>
                  {tr.previous_statement && (
                    <p className="text-slate-500 line-through">{tr.previous_statement}</p>
                  )}
                  <p className="font-medium text-slate-900">{tr.proposed_statement}</p>
                  {tr.supporting_evidence.length > 0 && (
                    <blockquote className="border-l-2 border-brand-600 pl-2 text-slate-600 italic">
                      &ldquo;{tr.supporting_evidence[0]?.quote}&rdquo;
                    </blockquote>
                  )}
                  <p className="text-slate-600">{tr.explanation}</p>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={cancelRevalidationPreview}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={handleApply}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Apply Changes &amp; Regenerate Brief
            </Button>
          </div>
        </section>
      )}

      {/* Client Reply Intake Form */}
      {!revalidationPreview && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="client-reply-input"
              className="block text-xs font-semibold text-slate-800 mb-1"
            >
              Paste Actual Client Reply
            </label>
            <textarea
              id="client-reply-input"
              rows={4}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Paste the client's email, chat message, or meeting notes verbatim..."
              className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reply-source-type"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Reply Source
              </label>
              <select
                id="reply-source-type"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as ReplySourceType)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="email">Email</option>
                <option value="chat">Chat / Messaging</option>
                <option value="meeting_notes">Meeting Notes</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="reply-date" className="block text-xs font-medium text-slate-700 mb-1">
                Reply Date
              </label>
              <input
                id="reply-date"
                type="date"
                value={replyDate}
                onChange={(e) => setReplyDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>

          {allQuestions.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700">
                Link to Questions Answered (optional):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {allQuestions.slice(0, 8).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => toggleLinkedQ(q.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                      linkedQuestionIds.includes(q.id)
                        ? "border-brand-600 bg-brand-50 font-medium text-brand-800"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    [{q.priority}] {q.question.slice(0, 36)}
                    {q.question.length > 36 ? "…" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
            <input
              id="ack-reply-hosted-ai"
              type="checkbox"
              checked={ackHosted}
              onChange={(e) => setAckHosted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <label htmlFor="ack-reply-hosted-ai" className="text-xs text-slate-700">
              I acknowledge this client reply will be sent to the configured hosted AI provider for
              evidence revalidation and contains no secrets.
            </label>
          </div>

          {revalidationStatus === "error" && revalidationError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
              <span>{revalidationError.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              Original request and replies stay immutable.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSubmit()}
              disabled={!replyText.trim() || !ackHosted || revalidationStatus === "loading"}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              {revalidationStatus === "loading"
                ? "Revalidating Reply..."
                : "Revalidate with Client Reply"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
