import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ReadinessCard } from "@/features/analysis/ReadinessCard";
import { RisksPanel } from "@/features/analysis/RisksPanel";
import { OriginalSourcePanel } from "@/features/evidence/OriginalSourcePanel";
import { buildHighlightedSegments } from "@/features/evidence/evidenceHighlighter";
import { runLivePreAnalysis } from "@/features/intake/livePreAnalysis";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ProjectProfile, Requirement } from "@/types/contracts";

const SAMPLE_PROFILES: ProjectProfile[] = [
  {
    profile_id: "website",
    name: "Website",
    description: "Marketing or informational website",
    is_fallback: false,
    relevant_categories: ["deliverable", "feature", "deadline"],
    decision_fields: [
      {
        key: "timeline",
        label: "Delivery Timeline",
        description: "Launch date",
        priority: "P1",
        applicable_by_default: true,
      },
      {
        key: "hosting",
        label: "Hosting Ownership",
        description: "Who hosts",
        priority: "P2",
        applicable_by_default: true,
      },
    ],
    default_question_priorities: { timeline: "P1" },
    relevance_conditions: [],
    contextual_rules: [],
  },
];

describe("Phase 5A Evidence Highlighting", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspace();
  });

  it("handles Unicode emoji, multiline text, repeated phrases, and overlapping spans", () => {
    const raw = "Build 🚀 website\nwebsite fast";
    const cps = Array.from(raw);
    const firstWebsiteStart = cps.indexOf("w");
    const secondWebsiteStart = cps.indexOf("w", firstWebsiteStart + 7);
    const fastStart = cps.indexOf("f");

    const reqs: Requirement[] = [
      {
        id: "req_1",
        category: "deliverable",
        statement: "Build website",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        evidence_spans: [
          {
            source_document_id: "doc_1",
            quote: "website",
            start_offset: firstWebsiteStart,
            end_offset: firstWebsiteStart + 7,
            verified: true,
          },
        ],
        evidence_origin: "original_request",
        human_review_status: "pending_review",
        owner: "unspecified",
        priority: "P2",
        related_ids: [],
        vague_terms: [],
      },
      {
        id: "req_2",
        category: "feature",
        statement: "Repeated website fast",
        classification: "unclear",
        modality: "mandatory",
        scope_direction: "inclusion",
        evidence_spans: [
          {
            source_document_id: "doc_1",
            quote: "website fast",
            start_offset: secondWebsiteStart,
            end_offset: fastStart + 4,
            verified: true,
          },
        ],
        evidence_origin: "original_request",
        human_review_status: "pending_review",
        owner: "unspecified",
        priority: "P2",
        related_ids: [],
        vague_terms: ["fast"],
      },
    ];

    const segs = buildHighlightedSegments(raw, reqs, "req_1", null);
    expect(segs.map((s) => s.text).join("")).toBe(raw);
    const marks = segs.filter((s) => s.classification !== "none");
    expect(marks).toHaveLength(2);
    expect(marks[0]?.text).toBe("website");
    expect(marks[0]?.classification).toBe("confirmed");
    expect(marks[0]?.isActive).toBe(true);
    expect(marks[1]?.text).toBe("website fast");
    expect(marks[1]?.classification).toBe("unclear");
  });

  it("never highlights unverified or mismatched spans", () => {
    const raw = "Build a website.";
    const reqs: Requirement[] = [
      {
        id: "req_bad",
        category: "deliverable",
        statement: "Use React",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        evidence_spans: [
          {
            source_document_id: "doc_1",
            quote: "React",
            start_offset: 0,
            end_offset: 5,
            verified: false,
          },
        ],
        evidence_origin: "original_request",
        human_review_status: "pending_review",
        owner: "unspecified",
        priority: "P2",
        related_ids: [],
        vague_terms: [],
      },
    ];

    const segs = buildHighlightedSegments(raw, reqs, null, null);
    expect(segs.filter((s) => s.classification !== "none")).toHaveLength(0);
  });

  it("selects requirement when clicking highlighted mark in OriginalSourcePanel", () => {
    const raw = "Build a modern website.";
    render(
      <OriginalSourcePanel
        sourceDocument={{ id: "doc_1", raw_text: raw, segments: [], privacy_warnings: [] }}
        requirements={[
          {
            id: "req_1",
            category: "deliverable",
            statement: "Modern website",
            classification: "unclear",
            modality: "mandatory",
            scope_direction: "inclusion",
            evidence_spans: [
              {
                source_document_id: "doc_1",
                quote: "modern website",
                start_offset: 8,
                end_offset: 22,
                verified: true,
              },
            ],
            evidence_origin: "original_request",
            human_review_status: "pending_review",
            owner: "unspecified",
            priority: "P2",
            related_ids: [],
            vague_terms: ["modern"],
          },
        ]}
      />,
    );

    const mark = screen.getByRole("button", { name: /Unclear evidence: modern website/i });
    fireEvent.click(mark);
    expect(useWorkspaceStore.getState().selectedRequirementId).toBe("req_1");
  });
});

describe("Phase 5A Live Pre-Analysis & Readiness/Risks UI", () => {
  it("detects vague wording and respects FastAPI allowlist without calling LLM", () => {
    const res = runLivePreAnalysis(
      "Build a modern website using FastAPI. Need it ASAP.",
      SAMPLE_PROFILES,
      "website",
    );
    const vagueWords = res.vaguePhrases.map((v) => v.phrase.toLowerCase());
    expect(vagueWords).toContain("modern");
    expect(vagueWords).toContain("asap");
    expect(vagueWords).not.toContain("fast");
    expect(res.missingProfileDecisions.some((m) => m.key === "hosting")).toBe(true);
  });

  it("renders ReadinessCard and RisksPanel cleanly", () => {
    render(
      <div>
        <ReadinessCard
          readiness={{
            level: "Not Ready",
            confirmed_count: 1,
            unclear_count: 1,
            missing_count: 1,
            p1_blocker_count: 1,
            summary: "Readiness score 25/100",
            score: 25,
            max_score: 100,
            factors: [
              {
                category: "deliverables",
                label: "Deliverables",
                weight: 25,
                earned_points: 25,
                status: "confirmed",
                reason: "1 confirmed deliverable",
              },
            ],
            blocking_decisions: ["Target launch date"],
            recommended_actions: ["Send P1 questions"],
            confidence_disclaimer: "Readiness measures specification completeness, not AI confidence.",
          }}
        />
        <RisksPanel
          risks={[
            {
              id: "risk_001",
              risk_type: "missing_deadline",
              title: "Unconfirmed or Vague Delivery Deadline",
              reason: "Timeline uses ASAP.",
              severity: "high",
              priority: "P1",
              supporting_evidence: [],
              related_requirement_ids: [],
              recommended_action: "Ask for concrete launch date.",
            },
          ]}
        />
      </div>,
    );

    expect(screen.getByTestId("readiness-score")).toHaveTextContent("25 / 100");
    expect(screen.getByText(/Unconfirmed or Vague Delivery Deadline/i)).toBeInTheDocument();
  });
});
