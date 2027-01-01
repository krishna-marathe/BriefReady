import { useState } from "react";
import { CheckCircle2, Edit3, MessageSquarePlus, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ReplySourceType } from "@/types/contracts";

export interface InlineClarificationBoxProps {
  targetId: string;
  targetType: "requirement" | "missing_decision" | "risk";
  targetLabel: string;
  relatedQuestionIds?: string[];
}

export function InlineClarificationBox({
  targetId,
  targetType,
  targetLabel,
  relatedQuestionIds = [],
}: InlineClarificationBoxProps) {
  const {
    inlineClarificationDrafts,
    acknowledgeHostedProcessing,
    revalidationStatus,
    revalidationError,
    saveInlineClarificationDraft,
    clearInlineClarificationDraft,
    submitInlineClarification,
    setAcknowledgeHostedProcessing,
  } = useWorkspaceStore();

  const existingDraft = inlineClarificationDrafts[targetId];
  const [isOpen, setIsOpen] = useState(false);
  const [answerText, setAnswerText] = useState(existingDraft?.answerText ?? "");
  const [sourceType, setSourceType] = useState<ReplySourceType>(
    existingDraft?.sourceType ?? "email",
  );
  const [replyDate, setReplyDate] = useState(
    existingDraft?.replyDate ?? new Date().toISOString().slice(0, 10),
  );
  const [supportingEvidence, setSupportingEvidence] = useState(
    existingDraft?.supportingEvidence ?? "",
  );

  const handleOpen = () => {
    setAnswerText(existingDraft?.answerText ?? "");
    setSourceType(existingDraft?.sourceType ?? "email");
    setReplyDate(existingDraft?.replyDate ?? new Date().toISOString().slice(0, 10));
    setSupportingEvidence(existingDraft?.supportingEvidence ?? "");
    setIsOpen(true);
  };

  const handleSaveDraft = () => {
    if (!answerText.trim()) return;
    saveInlineClarificationDraft({
      targetId,
      targetType,
      answerText: answerText.trim(),
      sourceType,
      replyDate,
      supportingEvidence: supportingEvidence.trim(),
      status: "draft",
      updatedAtIso: new Date().toISOString(),
    });
    setIsOpen(false);
  };

  const handleVerify = async () => {
    if (!answerText.trim() || !acknowledgeHostedProcessing) return;
    await submitInlineClarification({
      targetId,
      targetType,
      answerText,
      sourceType,
      replyDate,
      supportingEvidence,
      relatedQuestionIds,
      acknowledgeHostedProcessing,
    });
    setIsOpen(false);
  };

  return (
    <div className="pt-1.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {existingDraft ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid={`inline-draft-badge-${targetId}`}
              className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
            >
              {existingDraft.status === "pending_verification"
                ? "Pending verification"
                : "Draft (Unverified)"}
            </span>
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:underline"
            >
              <Edit3 className="h-3 w-3" aria-hidden="true" />
              Edit draft
            </button>
            <button
              type="button"
              onClick={() => {
                clearInlineClarificationDraft(targetId);
                setIsOpen(false);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-700"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Discard
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleOpen}
            data-testid={`record-clarification-${targetId}`}
            className="inline-flex items-center gap-1 rounded border border-brand-200 bg-brand-50/70 px-2.5 py-1 text-[11px] font-medium text-brand-800 hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Record clarification
          </button>
        )}
      </div>

      {isOpen && (
        <div
          data-testid={`inline-clarification-form-${targetId}`}
          className="rounded-md border border-brand-200 bg-brand-50/30 p-3 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">
              Record Client Clarification: {targetLabel}
            </p>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close inline clarification form"
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <textarea
            rows={3}
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
            placeholder="Paste the client's reply or clarification statement (remains unverified until checked by the revalidation engine)..."
            aria-label={`Clarification reply for ${targetLabel}`}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-600 focus:outline-none"
          />

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                Source type
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as ReplySourceType)}
                aria-label="Clarification source type"
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
              >
                <option value="email">Email</option>
                <option value="chat">Chat / WhatsApp</option>
                <option value="meeting_notes">Meeting Notes</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                Reply date
              </label>
              <input
                type="date"
                value={replyDate}
                onChange={(e) => setReplyDate(e.target.value)}
                aria-label="Clarification reply date"
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
              Supporting client quote / evidence (optional)
            </label>
            <input
              type="text"
              value={supportingEvidence}
              onChange={(e) => setSupportingEvidence(e.target.value)}
              placeholder="Verbatim excerpt from client message..."
              aria-label="Supporting client evidence"
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
            />
          </div>

          <label className="flex items-start gap-2 text-[11px] text-slate-700">
            <input
              type="checkbox"
              checked={acknowledgeHostedProcessing}
              onChange={(e) => setAcknowledgeHostedProcessing(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
            />
            <span>
              Acknowledge hosted AI evidence revalidation (manual drafts never enter confirmed scope
              without evidence verification).
            </span>
          </label>

          {revalidationStatus === "error" && revalidationError && (
            <p className="rounded bg-rose-50 px-2 py-1 text-[11px] text-rose-800">
              {revalidationError.message}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSaveDraft}
              disabled={!answerText.trim()}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Save Draft
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleVerify()}
              disabled={
                !answerText.trim() ||
                !acknowledgeHostedProcessing ||
                revalidationStatus === "loading"
              }
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {revalidationStatus === "loading" ? "Verifying..." : "Verify & Preview Changes"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
