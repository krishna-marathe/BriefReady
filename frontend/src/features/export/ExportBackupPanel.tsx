import { useMemo, useState } from "react";
import { Download, FileJson, FileText, Printer, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  exportProjectBackupJson,
  loadLocalDrafts,
  saveLocalDrafts,
  validateAndImportProjectBackup,
} from "@/features/drafts/draftStorage";
import {
  buildStructuredReportText,
  downloadBlob,
  downloadTextFile,
  sanitizeFilename,
  type ExportReportMode,
} from "@/features/export/professionalExports";
import { buildUnicodePdf } from "@/features/export/unicodePdf";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function ExportBackupPanel() {
  const {
    activeProjectName,
    activeClientLabel,
    analysisResult,
    editedSections,
    clarificationHistory,
    versionSnapshots,
    approvalRecords,
    acceptanceCriteria,
    exportCurrentAsDraft,
    loadDraft,
  } = useWorkspaceStore();

  const [mode, setMode] = useState<ExportReportMode>("confirmed_scope");
  const [excludeInternalNotes, setExcludeInternalNotes] = useState(true);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [pdfWarning, setPdfWarning] = useState<string | null>(null);

  const previewText = useMemo(() => {
    if (!analysisResult) return "";
    return buildStructuredReportText({
      projectName: activeProjectName,
      clientLabel: activeClientLabel || undefined,
      analysis: analysisResult,
      editedSections,
      clarificationHistory,
      versionSnapshots,
      approvalRecords,
      acceptanceCriteria,
      mode,
      excludeInternalNotes,
    });
  }, [
    acceptanceCriteria,
    activeClientLabel,
    activeProjectName,
    analysisResult,
    approvalRecords,
    clarificationHistory,
    editedSections,
    excludeInternalNotes,
    mode,
    versionSnapshots,
  ]);

  if (!analysisResult) return null;

  const baseName = sanitizeFilename(activeProjectName);

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setImportStatus("Import failed: Backup file exceeds the 2 MB limit.");
      return;
    }
    const text = await file.text();
    const res = validateAndImportProjectBackup(text);
    if (!res.ok) {
      setImportStatus(`Import failed: ${res.error}`);
      return;
    }
    const existing = loadLocalDrafts().drafts;
    saveLocalDrafts([res.project, ...existing].slice(0, 30));
    loadDraft(res.project);
    setImportStatus(`Imported "${res.project.name}" as a new project.`);
  };

  return (
    <div className="space-y-4" data-testid="export-backup-panel">
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <FileText className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Professional Brief Exports
        </h3>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="export-mode" className="block text-xs font-medium text-slate-700 mb-1">
              Report Mode
            </label>
            <select
              id="export-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as ExportReportMode)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="confirmed_scope">Confirmed-Scope Report</option>
              <option value="editable_draft">Editable Draft Brief</option>
              <option value="full_audit">Full Evidence Audit Report</option>
            </select>
          </div>
          <div className="flex items-center gap-2 pt-4">
            <input
              id="exclude-internal-notes"
              type="checkbox"
              checked={excludeInternalNotes}
              onChange={(e) => setExcludeInternalNotes(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <label htmlFor="exclude-internal-notes" className="text-xs text-slate-700">
              Exclude internal privacy warnings from export
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              const res = await buildUnicodePdf({ title: activeProjectName, bodyText: previewText });
              setPdfWarning(res.warning ?? null);
              downloadBlob(`${baseName}-${mode}.pdf`, res.blob);
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PDF
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => globalThis.print?.()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print Unicode PDF
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              downloadTextFile(`${baseName}-${mode}.md`, previewText, "text/markdown;charset=utf-8")
            }
          >
            Download Markdown
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              downloadTextFile(`${baseName}-${mode}.txt`, previewText, "text/plain;charset=utf-8")
            }
          >
            Download Plain Text
          </Button>
        </div>

        {pdfWarning && (
          <p
            role="status"
            className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"
          >
            {pdfWarning}
          </p>
        )}

        <div>
          <p className="text-[11px] font-medium text-slate-600 mb-1">Export Preview</p>
          <pre className="max-h-[220px] overflow-y-auto whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-800">
            {previewText}
          </pre>
        </div>
      </div>

      {/* JSON Backup & Restore */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <FileJson className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Project JSON Backup &amp; Restore
        </h3>
        <p className="text-xs text-slate-600">
          Exports project state (excluding backend secrets). Imports are validated against schema
          and loaded as a new project.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const json = exportProjectBackupJson(exportCurrentAsDraft());
              downloadTextFile(`${baseName}-backup.json`, json, "application/json;charset=utf-8");
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON Backup
          </Button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON Backup
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => void handleImportFile(e.target.files?.[0])}
            />
          </label>
        </div>

        {importStatus && (
          <p role="status" className="text-xs font-medium text-slate-700">
            {importStatus}
          </p>
        )}
      </div>
    </div>
  );
}
