import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateDefinitionOfReady } from "@/features/analysis/definitionOfReady";
import { buildRequirementEvolutionTimeline } from "@/features/scope/evolutionTimeline";
import { WorkspacePage } from "@/pages/WorkspacePage";
import { usePlatformStore } from "@/stores/usePlatformStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, ProjectVersionSnapshot } from "@/types/contracts";

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    request_id: "req_6b",
    source_document: {
      id: "src_6b",
      raw_text: "Build a portal.",
      segments: [{ segment_index: 0, text: "Build a portal.", start_offset: 0, end_offset: 15 }],
      privacy_warnings: [],
    },
    project_context: {
      profile_id: "website",
      profile_name: "Website",
      selection_source: "auto_detected",
    },
    requirements: [],
    ambiguities: [],
    conflicts: [],
    missing_decisions: [],
    questions: [],
    secondary_questions: [],
    deliverables_checklist: [
      {
        id: "del_1",
        label: "Portal",
        classification: "confirmed",
        scope_direction: "inclusion",
        source_requirement_id: "req_1",
        origin: "original_request",
        human_review_status: "accepted",
        checked: false,
      },
    ],
    brief: { overview: "Portal", sections: [] },
    readiness: {
      level: "Ready for Estimate",
      confirmed_count: 3,
      unclear_count: 0,
      missing_count: 0,
      p1_blocker_count: 0,
      summary: "Ready",
      score: 85,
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
    processing_notice: "Mock",
    ...overrides,
  };
}

describe("Phase 6B Enhancements", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useWorkspaceStore.getState().resetWorkspace();
    usePlatformStore.setState({
      profiles: [],
      health: { status: "ok", app_name: "BriefReady API", app_version: "2.1.0" },
      error: null,
    });
  });

  it("launches Interactive Sandbox Demo with zero LLM calls, isolates drafts, and exits cleanly", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    render(
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>,
    );

    fetchSpy.mockClear();
    fireEvent.click(screen.getByTestId("intake-sandbox-demo-btn"));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("sandbox-demo-banner")).toBeInTheDocument();
    expect(screen.getByTestId("definition-of-ready-card")).toBeInTheDocument();

    // DraftsDrawer blocks saving sandbox demo into user drafts
    fireEvent.click(screen.getByRole("button", { name: /Local Drafts/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Draft on This Device/i }));
    expect(
      screen.getByText(/Sandbox Demo data is isolated and cannot be saved into user drafts/i),
    ).toBeInTheDocument();

    // Reset & Exit Demo
    fireEvent.click(screen.getByTestId("reset-sandbox-demo-btn"));
    expect(screen.getByTestId("sandbox-demo-banner")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("exit-sandbox-demo-btn"));
    expect(screen.queryByTestId("sandbox-demo-banner")).not.toBeInTheDocument();
    expect(useWorkspaceStore.getState().isSandboxDemo).toBe(false);
  });

  it("evaluates Definition of Ready dynamically and separates readiness from client approval", () => {
    const blocked = evaluateDefinitionOfReady({
      analysis: makeAnalysis({
        missing_decisions: [
          {
            id: "gap_1",
            field_key: "timeline",
            label: "Timeline",
            classification: "missing",
            priority: "P1",
            relevance: "Need launch date",
            profile_id: "website",
            human_review_status: "pending_review",
          },
        ],
        readiness: {
          level: "Not Ready",
          confirmed_count: 1,
          unclear_count: 0,
          missing_count: 1,
          p1_blocker_count: 1,
          summary: "Not ready",
          score: 40,
          max_score: 100,
        },
      }),
      versionSnapshots: [],
      approvalRecords: [],
    });
    expect(blocked.status).toBe("Blocked for Kickoff");
    expect(blocked.blockers.length).toBe(1);
    expect(blocked.hasRecordedClientApproval).toBe(false);

    const needsClarification = evaluateDefinitionOfReady({
      analysis: makeAnalysis({
        readiness: {
          level: "Needs Clarification",
          confirmed_count: 2,
          unclear_count: 1,
          missing_count: 1,
          p1_blocker_count: 0,
          summary: "Needs clarification",
          score: 55,
          max_score: 100,
        },
      }),
      versionSnapshots: [],
      approvalRecords: [],
    });
    expect(needsClarification.status).toBe("Needs Clarification");
    expect(needsClarification.blockers.length).toBe(0);

    // Ready for Kickoff Review without client approval must still say No Client Approval Recorded
    const readyNoApproval = evaluateDefinitionOfReady({
      analysis: makeAnalysis(),
      versionSnapshots: [],
      approvalRecords: [],
    });
    expect(readyNoApproval.status).toBe("Ready for Kickoff Review");
    expect(readyNoApproval.hasRecordedClientApproval).toBe(false);
    expect(readyNoApproval.approvalStatusLabel).toBe("No Client Approval Recorded");

    // With recorded client approval
    const readyWithApproval = evaluateDefinitionOfReady({
      analysis: makeAnalysis(),
      versionSnapshots: [],
      approvalRecords: [
        {
          id: "app_1",
          source_type: "email",
          approval_date: "2027-01-02",
          approval_text: "Approved to proceed.",
          related_change_ids: [],
          reviewer_action: "client_approval_recorded",
          recorded_at_iso: "2027-01-02T00:00:00Z",
        },
      ],
    });
    expect(readyWithApproval.hasRecordedClientApproval).toBe(true);
  });

  it("builds Requirement Evolution Timeline from actual snapshots and detects profile changes", () => {
    const v1: ProjectVersionSnapshot = {
      version_number: 1,
      version_label: "v1 - Initial review",
      created_at_iso: "2027-01-02T01:00:00Z",
      snapshot_type: "initial_review",
      analysis: makeAnalysis({
        missing_decisions: [
          {
            id: "gap_1",
            field_key: "timeline",
            label: "Timeline",
            classification: "missing",
            priority: "P1",
            relevance: "Need date",
            profile_id: "website",
            human_review_status: "pending_review",
          },
        ],
        readiness: {
          level: "Not Ready",
          confirmed_count: 1,
          unclear_count: 0,
          missing_count: 1,
          p1_blocker_count: 1,
          summary: "Not Ready",
          score: 45,
          max_score: 100,
        },
      }),
      is_user_reviewed: true,
      is_client_approved: false,
      approval_evidence_ids: [],
      change_summary: "Initial review",
    };

    const v2: ProjectVersionSnapshot = {
      version_number: 2,
      version_label: "v2 - Clarification",
      created_at_iso: "2027-01-02T02:00:00Z",
      snapshot_type: "clarification",
      analysis: makeAnalysis({
        project_context: {
          profile_id: "ecommerce",
          profile_name: "E-Commerce",
          selection_source: "user_selected",
        },
        missing_decisions: [],
        readiness: {
          level: "Ready for Estimate",
          confirmed_count: 2,
          unclear_count: 0,
          missing_count: 0,
          p1_blocker_count: 0,
          summary: "Ready",
          score: 80,
          max_score: 100,
        },
      }),
      is_user_reviewed: true,
      is_client_approved: false,
      approval_evidence_ids: [],
      change_summary: "Resolved timeline & switched to E-Commerce",
    };

    const steps = buildRequirementEvolutionTimeline([v1, v2]);
    expect(steps.length).toBe(2);
    expect(steps[0]?.readinessScore).toBe(45);
    expect(steps[1]?.readinessScore).toBe(80);
    expect(steps[1]?.scoreDelta).toBe(35);
    expect(steps[1]?.resolvedDecisions).toContain("Resolved gap: Timeline");
    expect(steps[1]?.profileChangedFrom).toBe("Website");
  });
});
