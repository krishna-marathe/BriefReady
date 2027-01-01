import type {
  AcceptanceCriterion,
  AnalysisResult,
  ApprovalEvidenceRecord,
  ClarificationHistoryEntry,
  ProjectVersionSnapshot,
} from "@/types/contracts";
import type { EditedBriefSection } from "@/features/drafts/draftStorage";

export type ExportReportMode = "editable_draft" | "confirmed_scope" | "full_audit";

export interface ExportBuildInput {
  projectName: string;
  clientLabel?: string;
  analysis: AnalysisResult;
  editedSections: Record<string, EditedBriefSection>;
  clarificationHistory: ClarificationHistoryEntry[];
  versionSnapshots: ProjectVersionSnapshot[];
  approvalRecords: ApprovalEvidenceRecord[];
  acceptanceCriteria: AcceptanceCriterion[];
  mode: ExportReportMode;
  excludeInternalNotes: boolean;
}

/**
 * Prevent CSV formula injection by prefixing values starting with =, +, -, @, tab, or CR.
 */
export function sanitizeCsvCell(value: string): string {
  const str = String(value ?? "");
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  const safe = needsPrefix ? `'${str}` : str;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "briefready-export"
  );
}

export interface TraceabilityCsvRow {
  req: { id: string; statement: string; category: string; classification: string };
  origQuote: string;
  clarQuote: string;
  deliverableLabel: string;
  questionIds: string;
  scopeHistory: string;
  version: string;
  approvalStatus: string;
}

export function buildTraceabilityCsv(rows: TraceabilityCsvRow[]): string {
  const header = [
    "Requirement ID",
    "Statement",
    "Category",
    "Status",
    "Original Citation",
    "Clarification Evidence",
    "Related Deliverable",
    "Linked Questions",
    "Scope History",
    "Version",
    "Approval Status",
  ].map(sanitizeCsvCell);

  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.req.id,
        r.req.statement,
        r.req.category,
        r.req.classification,
        r.origQuote,
        r.clarQuote,
        r.deliverableLabel,
        r.questionIds,
        r.scopeHistory,
        r.version,
        r.approvalStatus,
      ]
        .map(sanitizeCsvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}

export function buildStructuredReportText(input: ExportBuildInput): string {
  const {
    projectName,
    clientLabel,
    analysis,
    editedSections,
    clarificationHistory,
    versionSnapshots,
    approvalRecords,
    acceptanceCriteria,
    mode,
    excludeInternalNotes,
  } = input;

  const latestVersion =
    versionSnapshots.length > 0
      ? versionSnapshots[versionSnapshots.length - 1]!.version_label
      : "v1 - Initial review";
  const hasClientApproval = approvalRecords.some(
    (a) => a.reviewer_action === "client_approval_recorded",
  );
  const approvalLabel = hasClientApproval
    ? "Client Approval Recorded (see Approval Evidence)"
    : "Not Client-Approved (User-Reviewed Draft Only)";

  const lines: string[] = [
    `# ${projectName}`,
    ...(clientLabel ? [`Client: ${clientLabel}`] : []),
    `Project Type: ${analysis.project_context.profile_name}`,
    `Version: ${latestVersion}`,
    `Approval Status: ${approvalLabel}`,
    `Report Mode: ${mode.replace(/_/g, " ").toUpperCase()}`,
    "",
    "## Project Overview",
    analysis.brief.overview,
    "",
    "## Confirmed Requirements",
  ];

  const confirmedReqs = analysis.requirements.filter((r) => r.classification === "confirmed");
  if (confirmedReqs.length === 0) {
    lines.push("- To be confirmed");
  } else {
    for (const r of confirmedReqs) {
      const quote = r.evidence_spans[0]?.quote ? ` (Evidence: "${r.evidence_spans[0].quote}")` : "";
      lines.push(`- [${r.id}] ${r.statement}${mode === "full_audit" ? quote : ""}`);
    }
  }

  lines.push("", "## Deliverables Checklist");
  if (analysis.deliverables_checklist.length === 0) {
    lines.push("- To be confirmed");
  } else {
    for (const d of analysis.deliverables_checklist) {
      lines.push(`- [${d.checked ? "x" : " "}] ${d.label}`);
    }
  }

  lines.push("", "## Brief Sections");
  for (const sec of analysis.brief.sections) {
    const edited = mode === "editable_draft" ? editedSections[sec.key] : undefined;
    const content = edited?.content ?? sec.content;
    const tag = edited?.isEdited ? " [User Edited Draft]" : "";
    lines.push(`### ${sec.title}${tag}`, content, "");
  }

  if (mode !== "confirmed_scope") {
    lines.push("## Pending Decisions & Unresolved Items");
    if (analysis.missing_decisions.length === 0) {
      lines.push("- None");
    } else {
      for (const m of analysis.missing_decisions) {
        lines.push(`- [${m.priority}] ${m.label}: To be confirmed`);
      }
    }
    lines.push("");
  }

  lines.push("## Readiness & Risks");
  lines.push(`- Readiness: ${analysis.readiness.level} (${analysis.readiness.score ?? 0}/100)`);
  for (const risk of analysis.risks ?? []) {
    lines.push(`- [${risk.priority}] ${risk.title}: ${risk.recommended_action}`);
  }

  if (acceptanceCriteria.length > 0) {
    lines.push("", "## Acceptance Criteria");
    for (const ac of acceptanceCriteria) {
      const tag =
        ac.confirmation_status === "client_confirmed" ? "[Client-Confirmed]" : "[Proposed]";
      lines.push(`- ${tag} (${ac.requirement_id}) ${ac.statement}`);
    }
  }

  if (mode === "full_audit") {
    lines.push("", "## Clarification History");
    if (clarificationHistory.length === 0) {
      lines.push("- No follow-up clarifications applied.");
    } else {
      for (const h of clarificationHistory) {
        lines.push(`- ${h.timestamp_iso}: ${h.transitions.length} transition(s)`);
      }
    }
  }

  if (!excludeInternalNotes && analysis.source_document.privacy_warnings.length > 0) {
    lines.push("", "## Internal Privacy Warnings");
    for (const w of analysis.source_document.privacy_warnings) {
      lines.push(`- ${w.code}: ${w.message}`);
    }
  }

  return lines.join("\n");
}

/**
 * Generate a valid multi-line PDF-1.4 document Blob in pure TypeScript (zero dependencies).
 */
export function buildPdfBlob(title: string, bodyText: string): Blob {
  const esc = (s: string) =>
    s
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");

  const rawLines = bodyText.split(/\r?\n/);
  const wrapped: string[] = [title, "=".repeat(Math.min(60, title.length)), ""];
  for (const line of rawLines) {
    if (line.length <= 88) {
      wrapped.push(line);
    } else {
      for (let i = 0; i < line.length; i += 88) {
        wrapped.push(line.slice(i, i + 88));
      }
    }
  }

  const linesPerPage = 48;
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([title]);

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font
  const pageObjIds: number[] = [];
  let nextId = 4;

  for (const pageLines of pages) {
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjIds.push(pageId);

    const streamLines = ["BT", "/F1 10 Tf", "50 760 Td", "14 TL"];
    for (const l of pageLines) {
      streamLines.push(`(${esc(l)}) Tj T*`);
    }
    streamLines.push("ET");
    const stream = streamLines.join("\n");
    objects[contentId] = `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
    objects[pageId] = `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`;
  }

  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`;
  objects[3] = "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = pdf.length;
    pdf += objects[id] ?? "";
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdf += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
