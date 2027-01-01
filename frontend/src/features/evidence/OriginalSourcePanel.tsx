import { useEffect, useMemo, useRef } from "react";
import { Check, FileText, HelpCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildHighlightedSegments } from "@/features/evidence/evidenceHighlighter";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { Requirement, SourceDocument } from "@/types/contracts";

export interface OriginalSourcePanelProps {
  sourceDocument: SourceDocument;
  requirements?: Requirement[];
}

export function OriginalSourcePanel({
  sourceDocument,
  requirements = [],
}: OriginalSourcePanelProps) {
  const { selectedRequirementId, activeEvidenceKey, selectRequirementEvidence } =
    useWorkspaceStore();
  const activeMarkRef = useRef<HTMLElement | null>(null);

  const segments = useMemo(
    () =>
      buildHighlightedSegments(
        sourceDocument.raw_text,
        requirements,
        selectedRequirementId,
        activeEvidenceKey,
      ),
    [sourceDocument.raw_text, requirements, selectedRequirementId, activeEvidenceKey],
  );

  useEffect(() => {
    if (activeMarkRef.current && typeof activeMarkRef.current.scrollIntoView === "function") {
      activeMarkRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [selectedRequirementId, activeEvidenceKey]);

  let attachedActiveRef = false;

  return (
    <Card className="h-fit">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
          Original Client Request
        </CardTitle>
        <CardDescription>
          Immutable source text ({sourceDocument.raw_text.length.toLocaleString()} characters,{" "}
          {sourceDocument.segments.length} segment(s))
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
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
                    source_document_id: sourceDocument.id,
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
                      source_document_id: sourceDocument.id,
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
