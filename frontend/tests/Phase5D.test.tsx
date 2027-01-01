import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AcceptanceCriteriaPanel } from "@/features/acceptance/AcceptanceCriteriaPanel";
import { ProjectsDashboardPanel } from "@/features/dashboard/ProjectsDashboardPanel";
import {
  CURRENT_DRAFT_SCHEMA_VERSION,
  DRAFTS_STORAGE_KEY,
  exportProjectBackupJson,
  migrateDraft,
  STORAGE_OPT_IN_KEY,
  validateAndImportProjectBackup,
} from "@/features/drafts/draftStorage";
import { ExportBackupPanel } from "@/features/export/ExportBackupPanel";
import {
  buildPdfBlob,
  buildStructuredReportText,
  buildTraceabilityCsv,
  sanitizeCsvCell,
} from "@/features/export/professionalExports";
import { TraceabilityMatrixPanel } from "@/features/traceability/TraceabilityMatrixPanel";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

const SAMPLE_ANALYSIS: AnalysisResult = {
  request_id: "req_5d_1",
  source_document: {
    id: "doc_5d",
    raw_text: "Build a 3-page website with a contact form.",
    segments: [
      {
        segment_index: 0,
        text: "Build a 3-page website with a contact form.",
        start_offset: 0,
        end_offset: 42,
      },
    ],
    privacy_warnings: [
      { code: "EMAIL_ADDRESS", message: "Email detected", match_count: 1 },
    ],
  },
  project_context: {
    profile_id: "website",
    profile_name: "Website",
    selection_source: "auto_detected",
  },
  requirements: [
    {
      id: "req_001",
      category: "deliverable",
      statement: "Build a 3-page website.",
      classification: "confirmed",
      modality: "mandatory",
      scope_direction: "inclusion",
      evidence_spans: [
        {
          source_document_id: "doc_5d",
          quote: "3-page website",
          start_offset: 8,
          end_offset: 22,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      human_review_status: "pending_review",
      owner: "builder",
      priority: "P2",
      related_ids: [],
      vague_terms: [],
    },
  ],
  ambiguities: [],
  conflicts: [],
  missing_decisions: [
    {
      id: "gap_001",
      profile_id: "website",
      field_key: "budget",
      label: "Budget Range",
      relevance: "Commercial bounds.",
      priority: "P2",
      classification: "missing",
      human_review_status: "pending_review",
    },
  ],
  questions: [
    {
      id: "q_001",
      priority: "P2",
      question: "What is the target budget?",
      reason: "Budget missing.",
      linked_item_ids: ["req_001"],
    },
  ],
  secondary_questions: [],
  deliverables_checklist: [
    {
      id: "del_001",
      label: "Build a 3-page website.",
      classification: "confirmed",
      scope_direction: "inclusion",
      source_requirement_id: "req_001",
      origin: "original_request",
      human_review_status: "pending_review",
      checked: false,
    },
  ],
  brief: {
    overview: "3-page website.",
    sections: [
      {
        key: "budget",
        title: "Budget",
        content: "To be confirmed",
        is_to_be_confirmed: true,
        source_requirement_ids: [],
        origin: "original_request",
      },
    ],
  },
  readiness: {
    level: "Needs Clarification",
    confirmed_count: 1,
    unclear_count: 0,
    missing_count: 1,
    p1_blocker_count: 0,
    summary: "Readiness 45/100",
    score: 45,
    max_score: 100,
  },
  risks: [],
  validation_audit: {
    candidates_extracted: 1,
    candidates_rejected: 0,
    candidates_downgraded: 0,
    duplicates_reconciled: 0,
    provider_calls: 1,
    warnings: [],
  },
  processing_notice: "Analyzed.",
};

describe("Phase 5D Multi-Project Dashboard & Backup Validation", () => {
  beforeEach(() => {
    localStorage.clear();
    useWorkspaceStore.getState().resetWorkspace();
  });

  it("supports opt-in storage, project creation, rename, archive, and confirmed delete", () => {
    vi.stubGlobal("prompt", () => "Acme Portal v2");
    vi.stubGlobal("confirm", () => true);

    render(
      <ProjectsDashboardPanel
        profiles={[]}
        onOpenProject={() => {}}
        onStartNewReview={() => {}}
      />,
    );

    // Explicit opt-in required
    const optInBox = screen.getByLabelText("Enable opt-in local browser project storage");
    fireEvent.click(optInBox);
    expect(localStorage.getItem(STORAGE_OPT_IN_KEY)).toBe("true");

    fireEvent.change(screen.getByLabelText("New project name"), {
      target: { value: "Acme Portal" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create & Review/i }));
    expect(screen.getByText("Acme Portal")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Rename Acme Portal"));
    expect(screen.getByText("Acme Portal v2")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Archive Acme Portal v2"));
    expect(screen.queryByText("Acme Portal v2")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter projects"), {
      target: { value: "archived" },
    });
    expect(screen.getByText("Acme Portal v2")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Delete Acme Portal v2"));
    expect(screen.queryByText("Acme Portal v2")).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(DRAFTS_STORAGE_KEY) ?? "[]")).toHaveLength(0);

    vi.unstubAllGlobals();
  });

  it("migrates v2 drafts to v3 and rejects malformed or oversized JSON backups", () => {
    const v2 = {
      id: "d_v2",
      version: 2,
      name: "V2 Project",
      savedAtIso: "2027-01-01T00:00:00Z",
      rawText: "Build app.",
      selectedProfileId: null,
      analysisResult: SAMPLE_ANALYSIS,
      editedSections: {},
      checklistState: {},
      userChecklistItems: [],
      editedQuestions: {},
      baselines: [],
      versionSnapshots: [],
      approvalRecords: [],
    };
    const migrated = migrateDraft(v2);
    expect(migrated?.version).toBe(CURRENT_DRAFT_SCHEMA_VERSION);
    expect(migrated?.acceptanceCriteria).toEqual([]);

    const json = exportProjectBackupJson(migrated!);
    const valid = validateAndImportProjectBackup(json);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.project.id).not.toBe("d_v2");
      expect(valid.project.name).toContain("(Imported)");
    }

    expect(validateAndImportProjectBackup("{bad json").ok).toBe(false);
    expect(validateAndImportProjectBackup(JSON.stringify({ backup_format: "other" })).ok).toBe(
      false,
    );
    expect(validateAndImportProjectBackup(json, 10).ok).toBe(false);
  });
});

describe("Phase 5D Traceability, Acceptance Criteria & Professional Exports", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspace();
    useWorkspaceStore.setState({
      analysisResult: SAMPLE_ANALYSIS,
      activeProjectName: "Acme Website",
      status: "success",
    });
  });

  it("prevents CSV formula injection and navigates from Traceability Matrix", () => {
    expect(sanitizeCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect(sanitizeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(sanitizeCsvCell("-danger")).toBe(`"'-danger"`);
    expect(sanitizeCsvCell("@sum")).toBe(`"'@sum"`);

    const csv = buildTraceabilityCsv([
      {
        req: { id: "req_1", statement: "=EVIL()", category: "feature", classification: "confirmed" },
        origQuote: "quote",
        clarQuote: "—",
        deliverableLabel: "del",
        questionIds: "q_001",
        scopeHistory: "Initial",
        version: "v1",
        approvalStatus: "User-Reviewed Only",
      },
    ]);
    expect(csv).toContain(`"'=EVIL()"`);

    render(<TraceabilityMatrixPanel analysis={SAMPLE_ANALYSIS} />);
    fireEvent.click(screen.getByRole("button", { name: /3-page website/i }));
    expect(useWorkspaceStore.getState().selectedRequirementId).toBe("req_001");
  });

  it("distinguishes proposed acceptance criteria from client-confirmed criteria", () => {
    render(<AcceptanceCriteriaPanel />);
    fireEvent.click(screen.getByRole("button", { name: /Generate Suggestions/i }));
    expect(screen.getByText(/Proposed Suggestion \(Unconfirmed\)/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Client confirmation note for ac_req_001"), {
      target: { value: "Client confirmed via email 2027-01-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Record Confirmation/i }));
    expect(screen.getByText(/Client-Confirmed/i)).toBeInTheDocument();
  });

  it("generates PDF, excludes internal privacy warnings by default, and never marks unapproved as approved", () => {
    const text = buildStructuredReportText({
      projectName: "Acme Website",
      analysis: SAMPLE_ANALYSIS,
      editedSections: {},
      clarificationHistory: [],
      versionSnapshots: [],
      approvalRecords: [],
      acceptanceCriteria: [],
      mode: "confirmed_scope",
      excludeInternalNotes: true,
    });
    expect(text).toContain("Not Client-Approved");
    expect(text).not.toContain("EMAIL_ADDRESS");

    const pdf = buildPdfBlob("Acme Website", text);
    expect(pdf.type).toBe("application/pdf");
    expect(pdf.size).toBeGreaterThan(100);

    render(<ExportBackupPanel />);
    expect(screen.getByTestId("export-backup-panel")).toBeInTheDocument();
  });
});
