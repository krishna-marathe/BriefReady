import { useEffect, useMemo, useRef, useState } from "react";
import { Check, FileText, HelpCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildHighlightedSegments } from "@/features/evidence/evidenceHighlighter";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { Requirement, SourceDocument } from "@/types/contracts";

export interface OriginalSourcePanelProps {
  sourceDocument: SourceDocument;
  requirements?: Requirement[];
}

interface UnifiedSourceEntry {
  id: string;
  label: string;
  sourceType: string;
  rawText: string;
  timestamp?: string;
}

export function OriginalSourcePanel({
  sourceDocument,
  requirements = [],
}: OriginalSourcePanelProps) {
  const {
    selectedRequirementId,
    activeEvidenceKey,
    clientReplies,
    approvalRecords,
    scopeComparisonResult,
    selectRequirementEvidence,
  } = useWorkspaceStore();
  const activeMarkRef = useRef<HTMLElement | null>(null);

  const sources = useMemo<UnifiedSourceEntry[]>(() => {
    const list: UnifiedSourceEntry[] = [
      {
        id: sourceDocument.id,
        label: "Initial Client Request",
        sourceType: sourceDocument.detected_language
          ? `original_request (${sourceDocument.detected_language})`
          : "original_request",
        rawText: sourceDocument.raw_text,
      },
    ];
    clientReplies.forEach((rep, idx) => {
      list.push({
        id: rep.source_document_id ?? `reply_doc_${rep.id}`,
        label: `Client Reply #${idx + 1}`,
        sourceType: `clarification_reply (${rep.source_type})`,
        rawText: rep.reply_text,
        timestamp: rep.reply_date,
      });
    });
    approvalRecords.forEach((app, idx) => {
      list.push({
        id: app.id,
        label: `Approval Evidence #${idx + 1}`,
        sourceType: `approval (${app.source_type})`,
        rawText: app.approval_text,
        timestamp: app.approval_date,
      });
    });
    if (scopeComparisonResult?.follow_up_document) {
      list.push({
        id: scopeComparisonResult.follow_up_document.id,
        label: "Follow-up Scope Change",
        sourceType: "scope_follow_up",
        rawText: scopeComparisonResult.follow_up_document.raw_text,
      });
    }
    return list;
  }, [approvalRecords, clientReplies, scopeComparisonResult, sourceDocument]);

  const [activeSourceId, setActiveSourceId] = useState<string>(sourceDocument.id);

  // Auto-switch active source when user clicks a requirement whose evidence lives in another source
  useEffect(() => {
    if (!selectedRequirementId) return;
    const req = requirements.find((r) => r.id === selectedRequirementId);
    const targetDocId = req?.evidence_spans[0]?.source_document_id;
    if (targetDocId && sources.some((s) => s.id === targetDocId)) {
      setActiveSourceId(targetDocId);
    }
  }, [selectedRequirementId, requirements, sources]);

  const activeSource = sources.find((s) => s.id === activeSourceId) ?? sources[0]!;

  const segments = useMemo(
    () =>
      buildHighlightedSegments(
        activeSource.rawText,
        requirements.map((r) => ({
          ...r,
          evidence_spans: r.evidence_spans.filter(
            (sp) =>
              sp.source_document_id === activeSource.id ||
              activeSource.id === sourceDocument.id,
          ),
        })),
        selectedRequirementId,
        activeEvidenceKey,
      ),
    [
      activeEvidenceKey,
      activeSource.id,
      activeSource.rawText,
      requirements,
      selectedRequirementId,
      sourceDocument.id,
    ],
  );

  useEffect(() => {
    if (activeMarkRef.current && typeof activeMarkRef.current.scrollIntoView === "function") {
      activeMarkRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [selectedRequirementId, activeEvidenceKey, activeSourceId]);

  let attachedActiveRef = false;

  return (
    <Card className="h-fit">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
          Unified Source Evidence
        </CardTitle>
        <CardDescription>
          Immutable source text ({activeSource.rawText.length.toLocaleString()} chars ·{" "}
          {activeSource.sourceType})
          {activeSource.timestamp ? ` · ${activeSource.timestamp}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {sources.length > 1 && (
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Unified source evidence switcher"
          >
            {sources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setActiveSourceId(src.id)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  activeSource.id === src.id
                    ? "border-brand-600 bg-brand-50 text-brand-800"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>
        )}

        {sourceDocument.language_note && (
          <p className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600">
            Language: {sourceDocument.language_note}
          </p>
        )}

        {sourceDocument.privacy_warnings.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            {sourceDocument.privacy_warnings.map((w) => (
              <p key={w.code}>
                <strong>{w.code}:</strong> {w.message} ({w.match_count})
              </p>
            ))}
          </div>
        )}

        {requirements.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600"
            aria-label="Evidence highlight legend"
          >
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
              <span className="border-b-2 border-emerald-700 bg-emerald-100 px-1 font-medium text-emerald-900">
                Confirmed
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <HelpCircle className="h-3 w-3 text-amber-700" aria-hidden="true" />
              <span className="border-b-2 border-dashed border-amber-700 bg-amber-100 px-1 font-medium text-amber-900">
                Unclear
              </span>
            </span>
            {selectedRequirementId && (
              <button
                type="button"
                onClick={() => selectRequirementEvidence(null, null)}
                className="ml-auto text-brand-700 underline hover:text-brand-800"
              >
                Clear selection
              </button>
            )}
          </div>
        )}

        <div
          className="max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800"
          data-testid="original-source-text"
        >
          {segments.map((seg) => {
            if (seg.classification === "none") {
              return <span key={seg.key}>{seg.text}</span>;
            }

            const shouldAttachRef = seg.isActive && !attachedActiveRef;
            if (shouldAttachRef) {
              attachedActiveRef = true;
            }

            const styleClass =
              seg.classification === "confirmed"
                ? "border-b-2 border-emerald-700 bg-emerald-100/80 text-emerald-950"
                : "border-b-2 border-dashed border-amber-700 bg-amber-100/80 text-amber-950";

            const activeClass = seg.isActive
              ? "ring-2 ring-brand-600 ring-offset-1 font-medium"
              : "hover:brightness-95";

            return (
              <mark
                key={seg.key}
                ref={shouldAttachRef ? activeMarkRef : undefined}
                role="button"
                tabIndex={0}
                aria-label={`${seg.classification === "confirmed" ? "Confirmed" : "Unclear"} evidence: ${seg.text}`}
                data-evidence-status={seg.classification}
                data-evidence-active={seg.isActive ? "true" : "false"}
                onClick={() => {
                  const targetReq = seg.requirementIds[0] ?? null;
                  selectRequirementEvidence(targetReq, {
                    source_document_id: activeSource.id,
                    quote: seg.text,
                    start_offset: seg.startOffset,
                    end_offset: seg.endOffset,
                    verified: true,
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    const targetReq = seg.requirementIds[0] ?? null;
                    selectRequirementEvidence(targetReq, {
                      source_document_id: activeSource.id,
                      quote: seg.text,
                      start_offset: seg.startOffset,
                      end_offset: seg.endOffset,
                      verified: true,
                    });
                  }
                }}
                className={`cursor-pointer rounded-sm px-0.5 transition-all ${styleClass} ${activeClass}`}
              >
                {seg.text}
              </mark>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
