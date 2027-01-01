import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/routes";
import { DRAFTS_STORAGE_KEY } from "@/features/drafts/draftStorage";
import { usePlatformStore } from "@/stores/usePlatformStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

const SAMPLE_ANALYSIS: AnalysisResult = {
  request_id: "req_test_001",
  source_document: {
    id: "doc_1",
    raw_text:
      "Build a modern three-page website with a contact form. No payment gateway. Need it ASAP.",
    segments: [
      {
        segment_index: 0,
        text: "Build a modern three-page website with a contact form.",
        start_offset: 0,
        end_offset: 54,
      },
    ],
    privacy_warnings: [],
  },
  project_context: {
    profile_id: "website",
    profile_name: "Website",
    selection_source: "auto_detected",
    confidence_note: "Matched website signals",
  },
  requirements: [
    {
      id: "req_001",
      category: "deliverable",
      statement: "Build a three-page website.",
      classification: "confirmed",
      modality: "mandatory",
      scope_direction: "inclusion",
      condition: null,
      owner: "unspecified",
      evidence_spans: [
        {
          source_document_id: "doc_1",
          quote: "three-page website",
          start_offset: 15,
          end_offset: 33,
          segment_index: 0,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      issue_type: null,
      priority: "P2",
      human_review_status: "pending_review",
      related_ids: [],
      ambiguity_reason: null,
      vague_terms: [],
    },
    {
      id: "req_002",
      category: "deadline",
      statement: "Timeline reference: ASAP.",
      classification: "unclear",
      modality: "unspecified",
      scope_direction: "inclusion",
      condition: null,
      owner: "unspecified",
      evidence_spans: [
        {
          source_document_id: "doc_1",
          quote: "ASAP",
          start_offset: 83,
          end_offset: 87,
          segment_index: 2,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      issue_type: "vague_term",
      priority: "P1",
      human_review_status: "pending_review",
      related_ids: [],
      ambiguity_reason: "Vague timeline expression.",
      vague_terms: ["ASAP"],
    },
    {
      id: "req_003",
      category: "exclusion",
      statement: "Explicitly excluded from scope: payment gateway.",
      classification: "confirmed",
      modality: "mandatory",
      scope_direction: "exclusion",
      condition: null,
      owner: "unspecified",
      evidence_spans: [
        {
          source_document_id: "doc_1",
          quote: "No payment gateway",
          start_offset: 55,
          end_offset: 73,
          segment_index: 1,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      issue_type: null,
      priority: "P2",
      human_review_status: "pending_review",
      related_ids: [],
      ambiguity_reason: null,
      vague_terms: [],
    },
  ],
  ambiguities: [],
  conflicts: [],
  missing_decisions: [
    {
      id: "gap_001",
      field_key: "acceptance_criteria",
      label: "Acceptance criteria",
      classification: "missing",
      priority: "P2",
      relevance: "Definition of done and sign-off steps.",
      profile_id: "website",
      human_review_status: "pending_review",
    },
  ],
  questions: [
    {
      id: "q_001",
      priority: "P1",
      question: "What is the specific target launch date instead of ASAP?",
      reason: "Clarifies timeline.",
      linked_item_ids: ["req_002"],
      answer: null,
    },
  ],
  secondary_questions: [],
  deliverables_checklist: [
    {
      id: "del_001",
      label: "Build a three-page website.",
      classification: "confirmed",
      scope_direction: "inclusion",
      source_requirement_id: "req_001",
      origin: "original_request",
      human_review_status: "pending_review",
      checked: false,
    },
  ],
  brief: {
    overview: "[Website] Confirmed scope: Build a three-page website.",
    sections: [
      {
        key: "deliverables",
        title: "Deliverables",
        content: "- Build a three-page website.",
        is_to_be_confirmed: false,
        source_requirement_ids: ["req_001"],
        origin: "original_request",
      },
      {
        key: "timeline",
        title: "Timeline",
        content: "To be confirmed",
        is_to_be_confirmed: true,
        source_requirement_ids: [],
        origin: "original_request",
      },
    ],
  },
  readiness: {
    level: "Not Ready",
    confirmed_count: 2,
    unclear_count: 1,
    missing_count: 1,
    p1_blocker_count: 1,
    summary: "1 P1 clarification remains.",
  },
  validation_audit: {
    candidates_extracted: 3,
    candidates_rejected: 0,
    candidates_downgraded: 0,
    duplicates_reconciled: 0,
    provider_calls: 2,
    warnings: [],
  },
  processing_notice: "Analyzed with deterministic validation and mock provider.",
};

describe("BriefReady Workspace Integration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.localStorage?.clear();
    useWorkspaceStore.getState().resetWorkspace();
    usePlatformStore.setState({
      health: { status: "ok", app_name: "BriefReady API", app_version: "2.1.0" },
      profiles: [
        {
          profile_id: "website",
          name: "Website",
          description: "Websites",
          is_fallback: false,
          relevant_categories: ["deliverable"],
          decision_fields: [],
          default_question_priorities: {},
          relevance_conditions: [],
          contextual_rules: [],
        },
      ],
      isLoading: false,
      error: null,
    });
  });

  it("enforces hosted processing acknowledgment before submission and renders real analysis", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_ANALYSIS), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const router = createMemoryRouter(appRoutes, { initialEntries: ["/workspace"] });
    render(<RouterProvider router={router} />);

    const textarea = screen.getByLabelText(/Client project request text/i);
    fireEvent.change(textarea, {
      target: { value: SAMPLE_ANALYSIS.source_document.raw_text },
    });

    const submitBtn = screen.getByRole("button", { name: /Analyze Request/i });
    expect(submitBtn).toBeDisabled();

    // Check acknowledgment
    fireEvent.click(screen.getByLabelText(/I acknowledge that this request text/i));
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId("original-source-text")).toBeInTheDocument();
    });

    // Filtering requirements
    const reqPanel = screen.getByTestId("requirements-review-panel");
    fireEvent.click(screen.getByRole("button", { name: "Excluded" }));
    expect(within(reqPanel).getByText(/Explicitly excluded from scope: payment gateway\./i)).toBeInTheDocument();
    expect(within(reqPanel).queryByText(/Timeline reference: ASAP\./i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All" }));

    // Edit brief section & verify User Edited badge
    fireEvent.click(screen.getByRole("button", { name: /Edit Timeline/i }));
    const contentBox = screen.getByLabelText(/Section content for Timeline/i);
    fireEvent.change(contentBox, { target: { value: "Client targeting mid-March." } });
    fireEvent.click(screen.getByRole("button", { name: /Preview Timeline/i }));
    expect(screen.getByText("User Edited")).toBeInTheDocument();
    expect(screen.getByText("Client targeting mid-March.")).toBeInTheDocument();

    // Deliverables tab & toggle + user-added item
    fireEvent.click(screen.getByRole("tab", { name: /Deliverables/i }));
    fireEvent.click(screen.getByLabelText(/Build a three-page website\./i));
    fireEvent.change(screen.getByLabelText(/Add user checklist item/i), {
      target: { value: "Prepare staging URL" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Add$/i }));
    expect(screen.getByText("Prepare staging URL")).toBeInTheDocument();
    expect(screen.getByText("User-added")).toBeInTheDocument();

    // Questions tab & copy
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("tab", { name: /Questions/i }));
    fireEvent.click(screen.getByRole("button", { name: /Copy All Primary/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
  }, 15000);

  it("preserves raw input when API returns an error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "PROVIDER_NOT_CONFIGURED",
            message: "Hosted AI analysis is not configured on the server.",
            request_id: "req_err_1",
            retryable: false,
          },
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      ),
    );

    const router = createMemoryRouter(appRoutes, { initialEntries: ["/workspace"] });
    render(<RouterProvider router={router} />);

    const textarea = screen.getByLabelText(/Client project request text/i);
    fireEvent.change(textarea, { target: { value: "Build a website with booking." } });
    fireEvent.click(screen.getByLabelText(/I acknowledge that this request text/i));
    fireEvent.click(screen.getByRole("button", { name: /Analyze Request/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/PROVIDER_NOT_CONFIGURED/i);
    });
    expect(
      (screen.getByLabelText(/Client project request text/i) as HTMLTextAreaElement).value,
    ).toBe("Build a website with booking.");
  });

  it("saves, deletes, and clears optional local drafts", async () => {
    const router = createMemoryRouter(appRoutes, { initialEntries: ["/workspace"] });
    render(<RouterProvider router={router} />);

    fireEvent.change(screen.getByLabelText(/Client project request text/i), {
      target: { value: "Build a portfolio website." },
    });

    fireEvent.click(screen.getByRole("button", { name: /Local Drafts/i }));
    fireEvent.change(screen.getByLabelText(/Draft name/i), {
      target: { value: "Portfolio Draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Draft on This Device/i }));

    expect(screen.getByText("Portfolio Draft")).toBeInTheDocument();
    expect(globalThis.localStorage.getItem(DRAFTS_STORAGE_KEY)).toContain("Portfolio Draft");

    fireEvent.click(screen.getByRole("button", { name: /Delete Portfolio Draft/i }));
    expect(screen.queryByText("Portfolio Draft")).not.toBeInTheDocument();
  });
});
