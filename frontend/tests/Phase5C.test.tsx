import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CURRENT_DRAFT_SCHEMA_VERSION, migrateDraft } from "@/features/drafts/draftStorage";
import { ApprovalEvidencePanel } from "@/features/scope/ApprovalEvidencePanel";
import { ScopeChangesPanel } from "@/features/scope/ScopeChangesPanel";
import { VersionHistoryPanel } from "@/features/scope/VersionHistoryPanel";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

const BASE_ANALYSIS: AnalysisResult = {
  request_id: "req_base_5c",
  source_document: {
    id: "doc_1",
    raw_text: "Build a 3-page website with contact form.",
    segments: [
      {
        segment_index: 0,
        text: "Build a 3-page website with contact form.",
        start_offset: 0,
        end_offset: 41,
      },
    ],
    privacy_warnings: [],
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
          source_document_id: "doc_1",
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
  missing_decisions: [],
  questions: [],
  secondary_questions: [],
  deliverables_checklist: [],
  brief: { overview: "3-page website.", sections: [] },
  readiness: {
    level: "Needs Clarification",
    confirmed_count: 1,
    unclear_count: 0,
    missing_count: 0,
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

describe("Phase 5C Draft Migration, Baselines & Version History", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspace();
    useWorkspaceStore.setState({
      analysisResult: BASE_ANALYSIS,
      status: "success",
      versionSnapshots: [
        {
          version_number: 1,
          version_label: "v1 - Initial review",
          created_at_iso: "2027-01-01T00:00:00Z",
          snapshot_type: "initial_review",
          analysis: BASE_ANALYSIS,
          is_user_reviewed: true,
          is_client_approved: false,
          approval_evidence_ids: [],
          change_summary: "Initial review.",
        },
      ],
    });
  });

  it("migrates v1 drafts safely to v2 without losing existing fields", () => {
    const v1Draft = {
      id: "draft_old",
      version: 1,
      name: "Legacy Draft",
      savedAtIso: "2026-12-31T00:00:00Z",
      rawText: "Build a website.",
      selectedProfileId: "website",
      analysisResult: BASE_ANALYSIS,
      editedSections: { overview: { title: "Overview", content: "Manual", isEdited: true } },
      checklistState: {},
      userChecklistItems: [],
      editedQuestions: {},
    };
    const migrated = migrateDraft(v1Draft);
    expect(migrated).not.toBeNull();
    expect(migrated?.version).toBe(CURRENT_DRAFT_SCHEMA_VERSION);
    expect(migrated?.editedSections["overview"]?.content).toBe("Manual");
    expect(migrated?.baselines).toEqual([]);
    expect(migrated?.versionSnapshots).toEqual([]);
  });

  it("distinguishes user-reviewed baseline from client approval and records approval evidence", () => {
    render(
      <div>
        <ScopeChangesPanel />
        <ApprovalEvidencePanel />
        <VersionHistoryPanel />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Establish Baseline/i }));
    const baseline = useWorkspaceStore.getState().baselines[0];
    expect(baseline?.is_user_reviewed).toBe(true);
    expect(baseline?.is_client_approved).toBe(false);
    expect(screen.getByText(/Not Client-Approved/i)).toBeInTheDocument();

    // Record actual client approval message
    fireEvent.change(screen.getByLabelText("Client approval message text"), {
      target: { value: "Approved the 3-page scope via email." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Record Approval Evidence/i }));
    expect(useWorkspaceStore.getState().approvalRecords).toHaveLength(1);
    const snaps = useWorkspaceStore.getState().versionSnapshots;
    expect(snaps).toHaveLength(2);
    expect(snaps[1]?.is_client_approved).toBe(true);

    // Restore v1 as a new draft version without deleting history
    const restoreBtns = screen.getAllByRole("button", { name: /Restore as Draft/i });
    fireEvent.click(restoreBtns[0]!);
    expect(useWorkspaceStore.getState().versionSnapshots).toHaveLength(3);
    expect(useWorkspaceStore.getState().versionSnapshots[2]?.snapshot_type).toBe("restored_draft");
  });

  it("prevents duplicate scope comparison applications and preserves manual brief edits", async () => {
    const proposed: AnalysisResult = {
      ...BASE_ANALYSIS,
      request_id: "cmp_1",
      readiness: { ...BASE_ANALYSIS.readiness, score: 55 },
    };
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            request_id: "cmp_1",
            comparison_token: "cmp_tok_unique_1",
            baseline_id: "base_1",
            follow_up_document: {
              id: "fu_doc_1",
              raw_text: "Add blog section.",
              segments: [],
              privacy_warnings: [],
            },
            changes: [
              {
                id: "chg_001",
                requirement_id: "req_002",
                previous_statement: null,
                proposed_statement: "Add blog section.",
                change_type: "added",
                baseline_evidence: [],
                follow_up_evidence: [
                  {
                    source_document_id: "fu_doc_1",
                    quote: "Add blog section",
                    start_offset: 0,
                    end_offset: 16,
                    verified: true,
                  },
                ],
                explanation: "New requirement.",
                impact_assessments: [
                  {
                    category: "development_effort",
                    assessment: "Potential additional effort",
                    reason: "Added requirement.",
                  },
                ],
                approval_status: "proposed",
              },
            ],
            impact_summary: [],
            proposed_analysis: proposed,
            privacy_warnings: [],
            processing_notice: "Compared.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    useWorkspaceStore.getState().updateBriefSection("overview", "Overview", "Manual user summary");
    useWorkspaceStore.getState().establishBaseline();

    render(<ScopeChangesPanel />);
    fireEvent.change(screen.getByLabelText(/Paste Follow-Up Change Request/i), {
      target: { value: "Add blog section." },
    });
    fireEvent.click(screen.getByLabelText(/I acknowledge this follow-up message/i));
    fireEvent.click(screen.getByRole("button", { name: /Compare Scope Changes/i }));

    await screen.findByTestId("scope-comparison-results");
    fireEvent.click(screen.getByRole("button", { name: /Apply Reviewed Changes/i }));

    expect(useWorkspaceStore.getState().analysisResult?.request_id).toBe("cmp_1");
    expect(useWorkspaceStore.getState().appliedComparisonTokens).toContain("cmp_tok_unique_1");
    expect(useWorkspaceStore.getState().editedSections["overview"]?.content).toBe(
      "Manual user summary",
    );

    vi.unstubAllGlobals();
  });
});
