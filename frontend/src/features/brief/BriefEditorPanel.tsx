import { useState } from "react";
import { Check, Copy, Download, Edit3, Eye, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  copyToClipboard,
  downloadMarkdownFile,
  formatBriefMarkdown,
} from "@/features/export/exportUtils";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

export interface BriefEditorPanelProps {
  analysis: AnalysisResult;
}

export function BriefEditorPanel({ analysis }: BriefEditorPanelProps) {
  const { editedSections, updateBriefSection, resetBriefSection, resetAllBriefEdits } =
    useWorkspaceStore();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const hasAnyEdits = Object.values(editedSections).some((s) => s.isEdited);

  const handleCopyFull = async () => {
    const md = formatBriefMarkdown(analysis, editedSections);
    const ok = await copyToClipboard(md);
    setCopiedMsg(ok ? "Full brief copied!" : "Clipboard unavailable.");
    globalThis.setTimeout(() => setCopiedMsg(null), 2500);
  };

  const handleCopySection = async (title: string, content: string) => {
    const ok = await copyToClipboard(`## ${title}\n${content}`);
    setCopiedMsg(ok ? `Copied "${title}"` : "Clipboard unavailable.");
    globalThis.setTimeout(() => setCopiedMsg(null), 2500);
  };

  const handleDownload = () => {
    const md = formatBriefMarkdown(analysis, editedSections);
    downloadMarkdownFile("briefready-project-brief.md", md);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => void handleCopyFull()}>
            {copiedMsg ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            Copy Brief
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleDownload}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export .md
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / PDF
          </Button>
        </div>

        {hasAnyEdits && !confirmResetAll && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmResetAll(true)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset All Edits
          </Button>
        )}
        {confirmResetAll && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-600">Discard all brief edits?</span>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                resetAllBriefEdits();
                setEditingKey(null);
                setConfirmResetAll(false);
              }}
            >
              Confirm
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmResetAll(false)}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>

      {copiedMsg && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          {copiedMsg}
        </p>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Overview</p>
        <p className="mt-1 text-sm text-slate-800">{analysis.brief.overview}</p>
      </div>

      <div className="space-y-3">
        {analysis.brief.sections.map((sec) => {
          const edited = editedSections[sec.key];
          const currentTitle = edited ? edited.title : sec.title;
          const currentContent = edited ? edited.content : sec.content;
          const isEditing = editingKey === sec.key;
          const isTbc = !edited?.isEdited && sec.is_to_be_confirmed;

          return (
            <div
              key={sec.key}
              className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">{currentTitle}</h4>
                  {edited?.isEdited && (
                    <span className="rounded bg-brand-50 border border-brand-200 px-2 py-0.5 text-[10px] font-medium text-brand-700">
                      User Edited
                    </span>
                  )}
                  {isTbc && (
                    <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      To be confirmed
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 print:hidden">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingKey(isEditing ? null : sec.key)}
                    aria-label={isEditing ? `Preview ${currentTitle}` : `Edit ${currentTitle}`}
                  >
                    {isEditing ? (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Preview
                      </>
                    ) : (
                      <>
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </>
                    )}
                  </Button>
                  {edited?.isEdited && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => resetBriefSection(sec.key)}
                      aria-label={`Reset ${currentTitle}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopySection(currentTitle, currentContent)}
                    aria-label={`Copy ${currentTitle}`}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={currentTitle}
                    onChange={(e) => updateBriefSection(sec.key, e.target.value, currentContent)}
                    aria-label={`Section heading for ${sec.title}`}
                    className="w-full rounded border border-slate-300 px-2.5 py-1 text-sm font-medium"
                  />
                  <textarea
                    rows={4}
                    value={currentContent}
                    onChange={(e) => updateBriefSection(sec.key, currentTitle, e.target.value)}
                    aria-label={`Section content for ${sec.title}`}
                    className="w-full rounded border border-slate-300 p-2.5 text-sm text-slate-800"
                  />
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-sm text-slate-700">{currentContent}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
