import { useState } from "react";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ApprovalEvidenceRecord, ReplySourceType } from "@/types/contracts";

export function ApprovalEvidencePanel() {
  const { analysisResult, approvalRecords, recordApprovalEvidence } = useWorkspaceStore();
  const [approvalText, setApprovalText] = useState("");
  const [sourceType, setSourceType] = useState<ReplySourceType>("email");
  const [approvalDate, setApprovalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reviewerAction, setReviewerAction] =
    useState<ApprovalEvidenceRecord["reviewer_action"]>("client_approval_recorded");

  if (!analysisResult) return null;

  const handleRecord = () => {
    if (!approvalText.trim()) return;
    recordApprovalEvidence({
      source_type: sourceType,
      approval_date: approvalDate,
      approval_text: approvalText.trim(),
      related_change_ids: [],
      reviewer_action: reviewerAction,
    });
    setApprovalText("");
  };

  return (
    <section
      aria-label="Client approval evidence"
      data-testid="approval-evidence-section"
      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div>
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <FileCheck2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Client Approval Evidence
        </h3>
        <p className="text-[11px] text-slate-600">
          Record actual client approval messages. Local clicks never count as client approval.
        </p>
      </div>

      <textarea
        rows={2}
        value={approvalText}
        onChange={(e) => setApprovalText(e.target.value)}
        placeholder="Paste the client's verbatim approval message (e.g., 'Approved the 5-page scope and April 15 date')..."
        aria-label="Client approval message text"
        className="w-full rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-900"
      />

      <div className="grid gap-2 sm:grid-cols-3">
        <select
          aria-label="Approval source"
          value={sourceType}
          onChange={(e) => setSourceType(e.target.value as ReplySourceType)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
        >
          <option value="email">Email</option>
          <option value="chat">Chat</option>
          <option value="meeting_notes">Meeting Notes</option>
          <option value="other">Other</option>
        </select>
        <input
          type="date"
          aria-label="Approval date"
          value={approvalDate}
          onChange={(e) => setApprovalDate(e.target.value)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
        />
        <select
          aria-label="Reviewer action"
          value={reviewerAction}
          onChange={(e) =>
            setReviewerAction(e.target.value as ApprovalEvidenceRecord["reviewer_action"])
          }
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
        >
          <option value="client_approval_recorded">Client approval recorded</option>
          <option value="needs_clarification">Needs clarification</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="flex justify-end">
        <Button type="button" size="sm" onClick={handleRecord} disabled={!approvalText.trim()}>
          Record Approval Evidence
        </Button>
      </div>

      {approvalRecords.length > 0 && (
        <ul className="space-y-2 pt-1">
          {approvalRecords.map((rec) => (
            <li key={rec.id} className="rounded border border-emerald-200 bg-emerald-50/50 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-900">
                <span>{rec.reviewer_action.replace(/_/g, " ")}</span>
                <span>
                  {rec.source_type} · {rec.approval_date}
                </span>
              </div>
              <p className="mt-1 text-slate-800">&ldquo;{rec.approval_text}&rdquo;</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
