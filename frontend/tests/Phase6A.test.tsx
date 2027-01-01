import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateInputQuality } from "@/features/intake/livePreAnalysis";
import { buildRecommendedActions } from "@/features/analysis/recommendedActions";
import { WorkspacePage } from "@/pages/WorkspacePage";
import { usePlatformStore } from "@/stores/usePlatformStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, ProjectProfile, RevalidationPreviewResponse } from "@/types/contracts";

const SAMPLE_PROFILES: ProjectProfile[] = [
  {
    profile_id: "website",
    name: "Website",
    description: "Marketing or informational websites.",
    is_fallback: false,
    relevant_categories: ["deliverable", "feature", "constraint", "deadline", "responsibility", "exclusion"],
    decision_fields: [
      {
        key: "required_pages",
        label: "Required pages",
        description: "Pages needed",
        priority: "P1",
        applicable_by_default: true,
      },
      {
        key: "timeline",
        label: "Timeline",
        description: "Target launch date",
        priority: "P1",
        applicable_by_default: true,
      },
      {
        key: "budget",
        label: "Budget",
        description: "Budget bounds",
        priority: "P2",
        applicable_by_default: false,
      },
    ],
    default_question_priorities: { required_pages: "P1", timeline: "P1", budget: "P2" },
    relevance_conditions: [],
    contextual_rules: [],
  },
  {
    profile_id: "ecommerce",
    name: "E-Commerce",
    description: "Online store.",
    is_fallback: false,
    relevant_categories: ["deliverable", "feature", "constraint", "deadline"],
    decision_fields: [
      {
        key: "product_catalogue",
        label: "Product catalogue",
        description: "Product count and types",
        priority: "P1",
        applicable_by_default: true,
      },
      {
        key: "timeline",
        label: "Timeline",
        description: "Target launch date",
        priority: "P1",
        applicable_by_default: true,
      },
    ],
    default_question_priorities: { product_catalogue: "P1", timeline: "P1" },
    relevance_conditions: [],
    contextual_rules: [],
  },
];

const BASE_ANALYSIS: AnalysisResult = {
  request_id: "req_6a_base",
  source_document: {
    id: "src_6a",
    raw_text: "Build a modern website. Need it ASAP.",
    segments: [{ segment_index: 0, text: "Build a modern website. Need it ASAP.", start_offset: 0, end_offset: 37 }],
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
      statement: "Build a modern website",
      classification: "confirmed",
      modality: "mandatory",
      scope_direction: "inclusion",
      owner: "builder",
      evidence_spans: [
        {
          source_document_id: "src_6a",
          quote: "Build a modern website",
          start_offset: 0,
          end_offset: 22,
          segment_index: 0,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      priority: "P1",
      human_review_status: "pending_review",
      related_ids: [],
      vague_terms: [],
    },
    {
      id: "req_002",
      category: "deadline",
      statement: "Target timeline is ASAP",
      classification: "unclear",
      modality: "mandatory",
      scope_direction: "unspecified",
      owner: "unspecified",
      evidence_spans: [
        {
          source_document_id: "src_6a",
          quote: "Need it ASAP",
          start_offset: 24,
          end_offset: 36,
          segment_index: 0,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      priority: "P1",
      human_review_status: "pending_review",
      related_ids: [],
      ambiguity_reason: "Relative urgency without a concrete target date.",
      vague_terms: ["ASAP"],
    },
  ],
  ambiguities: [],
  conflicts: [],
  missing_decisions: [
    {
      id: "gap_001",
      field_key: "required_pages",
      label: "Required pages",
      classification: "missing",
      priority: "P1",
      relevance: "Pages needed",
      profile_id: "website",
      human_review_status: "pending_review",
    },
  ],
  questions: [
    {
      id: "q_001",
      priority: "P1",
      question: "What is your exact target launch date?",
      reason: "Clarifies ASAP timeline.",
      linked_item_ids: ["req_002"],
    },
  ],
  secondary_questions: [],
  deliverables_checklist: [
    {
      id: "del_001",
      label: "Build a modern website",
      classification: "confirmed",
      scope_direction: "inclusion",
      source_requirement_id: "req_001",
      origin: "original_request",
      human_review_status: "pending_review",
      checked: false,
    },
  ],
  brief: {
    overview: "Website project.",
    sections: [
      {
        key: "timeline",
        title: "Timeline",
        content: "To be confirmed",
        is_to_be_confirmed: true,
        source_requirement_ids: ["req_002"],
        origin: "original_request",
      },
    ],
  },
  readiness: {
    level: "Not Ready",
    confirmed_count: 1,
    unclear_count: 1,
    missing_count: 1,
    p1_blocker_count: 1,
    summary: "Readiness score 40/100",
    score: 40,
    max_score: 100,
    factors: [],
    excluded_categories: [],
    blocking_decisions: ["Required pages"],
    recommended_actions: [],
  },
  risks: [
    {
      id: "risk_001",
      risk_type: "missing_deadline",
      title: "Unconfirmed or Vague Delivery Deadline",
      reason: "Timeline uses ASAP.",
      severity: "high",
      priority: "P1",
      supporting_evidence: [],
      related_requirement_ids: ["req_002"],
      recommended_action: "Ask for a concrete launch date.",
    },
  ],
  validation_audit: {
    candidates_extracted: 2,
    candidates_rejected: 0,
    candidates_downgraded: 1,
    duplicates_reconciled: 0,
    provider_calls: 1,
    warnings: [],
  },
  processing_notice: "Mock notice",
};

describe("Phase 6A Workflow & UX Enhancements", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useWorkspaceStore.getState().resetWorkspace();
    usePlatformStore.setState({
      profiles: SAMPLE_PROFILES,
      health: { status: "ok", app_name: "BriefReady API", app_version: "2.1.0" },
      error: null,
    });
  });

  it("detects invalid input locally while allowing short, multilingual, and uncertain inputs", () => {
    expect(evaluateInputQuality("   ").status).toBe("invalid");
    expect(evaluateInputQuality("aaaaaaaaaaaaaaa").status).toBe("invalid");
    expect(evaluateInputQuality("asdfjkl qwerty").status).toBe("invalid");
    expect(evaluateInputQuality("hello good morning").status).toBe("invalid");
    expect(evaluateInputQuality("lorem ipsum").status).toBe("invalid");

    expect(evaluateInputQuality("Build a website.").status).toBe("warning");
    expect(evaluateInputQuality("माझ्या रेस्टॉरंटसाठी वेबसाइट बनवायची आहे").status).not.toBe("invalid");
    expect(evaluateInputQuality("ek ecommerce website chahiye").status).not.toBe("invalid");
    expect(evaluateInputQuality("Construir una plataforma digital").status).toBe("warning");
    expect(evaluateInputQuality("Build a three-page website with contact form.").status).toBe("valid");
  });

  it("allows custom project checks and resets to profile defaults", () => {
    render(
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText(/Customize project checks/i));
    const accessibilityBox = screen.getByLabelText(/Accessibility/i) as HTMLInputElement;
    expect(accessibilityBox.checked).toBe(false);
    fireEvent.click(accessibilityBox);
    expect(useWorkspaceStore.getState().checkConfig.enabled_checks).toContain("accessibility");

    fireEvent.change(screen.getByLabelText("Custom check label"), {
      target: { value: "GDPR Cookie Banner" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Check/i }));
    expect(useWorkspaceStore.getState().checkConfig.custom_checks.length).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /Reset to profile defaults/i }));
    expect(useWorkspaceStore.getState().checkConfig.enabled_checks).toEqual([]);
    expect(useWorkspaceStore.getState().checkConfig.custom_checks).toEqual([]);
  });

  it("supports inline clarification drafts (never auto-confirmed) and verified revalidation", async () => {
    const resolvedAnalysis: AnalysisResult = {
      ...BASE_ANALYSIS,
      request_id: "req_6a_reval",
      readiness: { ...BASE_ANALYSIS.readiness, score: 75, unclear_count: 0, confirmed_count: 2 },
    };
    const previewResp: RevalidationPreviewResponse = {
      request_id: "req_6a_reval",
      revalidation_token: "rev_tok_6a",
      transitions: [
        {
          id: "tr_001",
          change_type: "resolved",
          requirement_id: "req_002",
          previous_statement: "Target timeline is ASAP",
          proposed_statement: "Launch by 2027-05-01",
          previous_classification: "unclear",
          proposed_classification: "confirmed",
          supporting_evidence: [
            {
              source_document_id: "rep_1",
              quote: "Launch by 2027-05-01",
              start_offset: 0,
              end_offset: 20,
              segment_index: 0,
              verified: true,
            },
          ],
          reply_id: "reply_1",
          explanation: "Verified client reply date.",
        },
      ],
      proposed_analysis: resolvedAnalysis,
      privacy_warnings: [],
      processing_notice: "Revalidated",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(previewResp), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    useWorkspaceStore.setState({ analysisResult: BASE_ANALYSIS, status: "success" });
    render(
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>,
    );

    // Open inline clarification on unclear req_002
    fireEvent.click(screen.getByTestId("record-clarification-req_002"));
    fireEvent.change(screen.getByLabelText(/Clarification reply for/i), {
      target: { value: "Launch by 2027-05-01" },
    });

    // Save as unverified draft first: must NOT confirm req_002
    fireEvent.click(screen.getByRole("button", { name: /Save Draft/i }));
    expect(screen.getByTestId("inline-draft-badge-req_002")).toHaveTextContent(/Draft \(Unverified\)/i);
    expect(
      useWorkspaceStore.getState().analysisResult?.requirements.find((r) => r.id === "req_002")
        ?.classification,
    ).toBe("unclear");

    // Now edit and verify via revalidation engine
    fireEvent.click(screen.getByRole("button", { name: /Edit draft/i }));
    const ackBoxes = screen.getAllByRole("checkbox");
    const lastAck = ackBoxes[ackBoxes.length - 1];
    if (!lastAck) throw new Error("Expected acknowledgment checkbox");
    fireEvent.click(lastAck);
    fireEvent.click(screen.getByRole("button", { name: /Verify & Preview Changes/i }));

    await waitFor(() => {
      expect(screen.getByTestId("inline-revalidation-preview-banner")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Apply Verified Changes/i }));
    expect(useWorkspaceStore.getState().analysisResult?.readiness.score).toBe(75);
    expect(useWorkspaceStore.getState().clarificationHistory.length).toBe(1);
  });

  it("prioritizes recommended actions deterministically and navigates to targets", () => {
    const actions = buildRecommendedActions(BASE_ANALYSIS, null);
    expect(actions.length).toBeGreaterThan(0);
    expect(actions[0]?.priority).toBe("P1");

    useWorkspaceStore.setState({ analysisResult: BASE_ANALYSIS, status: "success" });
    render(
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>,
    );

    const riskActionBtn = screen.getByTestId("recommended-action-act-risk-risk_001");
    fireEvent.click(riskActionBtn);
    expect(useWorkspaceStore.getState().highlightedRiskId).toBe("risk_001");
  });

  it("previews and applies post-analysis profile switch while preserving confirmed requirements", async () => {
    const switchedAnalysis: AnalysisResult = {
      ...BASE_ANALYSIS,
      project_context: {
        profile_id: "ecommerce",
        profile_name: "E-Commerce",
        selection_source: "user_selected",
      },
      readiness: { ...BASE_ANALYSIS.readiness, score: 35 },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            request_id: "req_prev",
            previous_profile_id: "website",
            target_profile_id: "ecommerce",
            target_profile_name: "E-Commerce",
            added_missing_decisions: [
              {
                id: "gap_ec_1",
                field_key: "product_catalogue",
                label: "Product catalogue",
                classification: "missing",
                priority: "P1",
                relevance: "Product count",
                profile_id: "ecommerce",
              },
            ],
            removed_missing_decisions: [],
            added_questions: [],
            removed_questions: [],
            previous_readiness_score: 40,
            proposed_readiness_score: 35,
            previous_risk_count: 1,
            proposed_risk_count: 1,
            confirmed_requirements_preserved: 1,
            proposed_analysis: switchedAnalysis,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    useWorkspaceStore.setState({ analysisResult: BASE_ANALYSIS, status: "success" });
    render(
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId("toggle-profile-switch"));
    fireEvent.change(screen.getByLabelText("Target Project Profile"), {
      target: { value: "ecommerce" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Preview Impact/i }));

    await waitFor(() => {
      expect(screen.getByTestId("profile-switch-preview")).toBeInTheDocument();
    });
    expect(screen.getByTestId("profile-switch-preview")).toHaveTextContent(
      /1 confirmed requirement\(s\) preserved/i,
    );

    fireEvent.click(screen.getByRole("button", { name: /Apply Profile & Checks/i }));
    expect(useWorkspaceStore.getState().analysisResult?.project_context.profile_id).toBe(
      "ecommerce",
    );
    expect(useWorkspaceStore.getState().analysisResult?.requirements[0]?.classification).toBe(
      "confirmed",
    );
  });
});
