import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatQuestionsByStyle } from "@/features/export/exportUtils";
import { ClarificationReplyPanel } from "@/features/questions/ClarificationReplyPanel";
import { QuestionsPanel } from "@/features/questions/QuestionsPanel";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult } from "@/types/contracts";

const BASE_ANALYSIS: AnalysisResult = {
  request_id: "req_base_1",
  source_document: {
    id: "doc_1",
    raw_text: "Build a website. Need it ASAP.",
    segments: [{ segment_index: 0, text: "Build a website. Need it ASAP.", start_offset: 0, end_offset: 30 }],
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
      statement: "Build a website.",
      classification: "confirmed",
      modality: "mandatory",
      scope_direction: "inclusion",
      evidence_spans: [
        {
          source_document_id: "doc_1",
          quote: "Build a website",
          start_offset: 0,
          end_offset: 15,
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
  questions: [
    {
      id: "q_001",
      priority: "P1",
      question: "What is the target launch date?",
      reason: "ASAP is ambiguous.",
      linked_item_ids: ["req_001"],
    },
  ],
  secondary_questions: [],
  deliverables_checklist: [],
  brief: {
    overview: "Confirmed website.",
    sections: [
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
    confirmed_count: 1,
    unclear_count: 1,
    missing_count: 1,
    p1_blocker_count: 1,
    summary: "Readiness score 25/100",
    score: 25,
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

describe("Phase 5B Interactive Questions & Formats", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspace();
    useWorkspaceStore.setState({ analysisResult: BASE_ANALYSIS, status: "success" });
  });

  it("formats questions in plain, email, whatsapp, and checklist formats", () => {
    const qs = BASE_ANALYSIS.questions;
    expect(formatQuestionsByStyle(qs, {}, "plain")).toContain("1. [P1]");
    expect(formatQuestionsByStyle(qs, {}, "email")).toContain("Subject:");
    expect(formatQuestionsByStyle(qs, {}, "whatsapp")).toContain("*Critical (P1)*");
    expect(formatQuestionsByStyle(qs, {}, "checklist")).toContain("- [ ] [P1]");
  });

  it("allows adding custom question, selecting unconfirmed draft option, and dismissing", () => {
    render(<QuestionsPanel analysis={BASE_ANALYSIS} />);

    fireEvent.click(screen.getByRole("button", { name: "Within 4 weeks" }));
    expect(useWorkspaceStore.getState().questionDraftAnswers["q_001"]).toBe("Within 4 weeks");
    // Unconfirmed draft answer must never alter confirmed requirements
    expect(useWorkspaceStore.getState().analysisResult?.requirements).toHaveLength(1);

    fireEvent.change(screen.getByLabelText("Add custom clarification question"), {
      target: { value: "Who provides domain access?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add/i }));
    expect(useWorkspaceStore.getState().customQuestions).toHaveLength(1);

    fireEvent.click(screen.getByLabelText("Dismiss question q_001"));
    expect(useWorkspaceStore.getState().dismissedQuestionIds).toContain("q_001");
  });
});

describe("Phase 5B Review Before Applying, Brief Preservation & History", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspace();
    useWorkspaceStore.setState({ analysisResult: BASE_ANALYSIS, status: "success" });
  });

  it("previews proposed changes, cancels cleanly, and preserves manual brief edits on apply", async () => {
    const proposedAnalysis: AnalysisResult = {
      ...BASE_ANALYSIS,
      request_id: "reval_1",
      readiness: { ...BASE_ANALYSIS.readiness, score: 65, level: "Needs Clarification" },
    };

    const makeResp = () =>
      new Response(
        JSON.stringify({
          request_id: "reval_1",
          revalidation_token: "tok_abc123",
          transitions: [
            {
              id: "tr_001",
              change_type: "resolved",
              requirement_id: "req_002",
              previous_statement: "Need it ASAP.",
              proposed_statement: "Launch by 2027-04-15.",
              previous_classification: "unclear",
              proposed_classification: "confirmed",
              supporting_evidence: [
                {
                  source_document_id: "reply_doc_1",
                  quote: "2027-04-15",
                  start_offset: 10,
                  end_offset: 20,
                  verified: true,
                },
              ],
              reply_id: "reply_1",
              explanation: "Clarified via email reply.",
            },
          ],
          proposed_analysis: proposedAnalysis,
          privacy_warnings: [],
          processing_notice: "Revalidated.",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(makeResp()));
    vi.stubGlobal("fetch", fetchMock);

    // Human edits a brief section before revalidation
    useWorkspaceStore.getState().updateBriefSection("timeline", "Timeline", "Manual reviewer note");

    render(<ClarificationReplyPanel analysis={BASE_ANALYSIS} />);

    fireEvent.change(screen.getByLabelText(/Paste Actual Client Reply/i), {
      target: { value: "Launch by 2027-04-15." },
    });
    fireEvent.click(screen.getByLabelText(/I acknowledge this client reply/i));
    fireEvent.click(screen.getByRole("button", { name: /Revalidate with Client Reply/i }));

    await screen.findByTestId("revalidation-preview");
    expect(screen.getByText(/Launch by 2027-04-15\./i)).toBeInTheDocument();

    // Cancel discards preview without changing analysisResult
    fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));
    expect(useWorkspaceStore.getState().analysisResult?.request_id).toBe("req_base_1");

    // Re-submit and Apply (ackHosted & replyText remain populated after Cancel)
    fireEvent.click(screen.getByRole("button", { name: /Revalidate with Client Reply/i }));
    await screen.findByTestId("revalidation-preview");

    fireEvent.click(screen.getByRole("button", { name: /Apply Changes/i }));
    expect(useWorkspaceStore.getState().analysisResult?.request_id).toBe("reval_1");
    expect(useWorkspaceStore.getState().clarificationHistory).toHaveLength(1);
    expect(useWorkspaceStore.getState().appliedRevalidationTokens).toContain("tok_abc123");
    // Manual brief edit preserved separately
    expect(useWorkspaceStore.getState().editedSections["timeline"]?.content).toBe(
      "Manual reviewer note",
    );

    vi.unstubAllGlobals();
  });
});
