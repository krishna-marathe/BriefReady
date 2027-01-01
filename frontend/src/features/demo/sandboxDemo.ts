import type {
  AcceptanceCriterion,
  AnalysisResult,
  ApprovalEvidenceRecord,
  ClarificationHistoryEntry,
  ClientReplyRecord,
  ProjectBaseline,
  ProjectVersionSnapshot,
} from "@/types/contracts";

export interface SandboxDemoBundle {
  projectName: string;
  clientLabel: string;
  rawText: string;
  analysisResult: AnalysisResult;
  clientReplies: ClientReplyRecord[];
  clarificationHistory: ClarificationHistoryEntry[];
  baselines: ProjectBaseline[];
  versionSnapshots: ProjectVersionSnapshot[];
  approvalRecords: ApprovalEvidenceRecord[];
  acceptanceCriteria: AcceptanceCriterion[];
}

const DEMO_RAW_TEXT =
  "Build a 4-page website for Horizon Bakery with a custom cake inquiry form. " +
  "Client will provide bakery photos and menu copy. " +
  "Add online pre-order pickup if the budget allows. No payment gateway. " +
  "Launch by 2027-06-01.";

function span(quote: string, docId = "demo_src_001") {
  const start = DEMO_RAW_TEXT.indexOf(quote);
  if (start < 0) {
    throw new Error(`Sandbox demo quote not found in source: ${quote}`);
  }
  return {
    source_document_id: docId,
    quote,
    start_offset: start,
    end_offset: start + quote.length,
    segment_index: 0,
    verified: true,
  };
}

/**
 * Creates a self-contained, clearly labelled synthetic sandbox project
 * showcasing the complete BriefReady lifecycle with zero hosted LLM calls.
 */
export function createSandboxDemoState(): SandboxDemoBundle {
  const v1Analysis: AnalysisResult = {
    request_id: "demo_req_v1",
    source_document: {
      id: "demo_src_001",
      raw_text: DEMO_RAW_TEXT,
      segments: [
        {
          segment_index: 0,
          text: DEMO_RAW_TEXT,
          start_offset: 0,
          end_offset: DEMO_RAW_TEXT.length,
        },
      ],
      privacy_warnings: [],
      detected_language: "english",
      language_note: "Sandbox demonstration project (synthetic data).",
    },
    project_context: {
      profile_id: "website",
      profile_name: "Website",
      selection_source: "auto_detected",
      confidence_note: "Sandbox demo auto-selected Website profile.",
    },
    requirements: [
      {
        id: "demo_r1",
        category: "deliverable",
        statement: "Build a 4-page website for Horizon Bakery",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        owner: "builder",
        evidence_spans: [span("Build a 4-page website for Horizon Bakery")],
        evidence_origin: "original_request",
        priority: "P1",
        human_review_status: "accepted",
        related_ids: [],
        vague_terms: [],
      },
      {
        id: "demo_r2",
        category: "feature",
        statement: "Custom cake inquiry form",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        owner: "builder",
        evidence_spans: [span("custom cake inquiry form")],
        evidence_origin: "original_request",
        priority: "P1",
        human_review_status: "accepted",
        related_ids: [],
        vague_terms: [],
      },
      {
        id: "demo_r3",
        category: "responsibility",
        statement: "Client will provide bakery photos and menu copy",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        owner: "client",
        evidence_spans: [span("Client will provide bakery photos and menu copy")],
        evidence_origin: "original_request",
        priority: "P1",
        human_review_status: "accepted",
        related_ids: [],
        vague_terms: [],
      },
      {
        id: "demo_r4",
        category: "feature",
        statement: "Online pre-order pickup (conditional on budget)",
        classification: "unclear",
        modality: "conditional",
        scope_direction: "inclusion",
        condition: "if the budget allows",
        owner: "builder",
        evidence_spans: [span("Add online pre-order pickup if the budget allows")],
        evidence_origin: "original_request",
        priority: "P2",
        human_review_status: "pending_review",
        related_ids: [],
        ambiguity_reason: "Conditional on undefined budget.",
        vague_terms: ["budget allows"],
      },
      {
        id: "demo_r5",
        category: "exclusion",
        statement: "No payment gateway",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "exclusion",
        owner: "unspecified",
        evidence_spans: [span("No payment gateway")],
        evidence_origin: "original_request",
        priority: "P1",
        human_review_status: "accepted",
        related_ids: [],
        vague_terms: [],
      },
      {
        id: "demo_r6",
        category: "deadline",
        statement: "Launch by 2027-06-01",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        owner: "shared",
        evidence_spans: [span("Launch by 2027-06-01")],
        evidence_origin: "original_request",
        priority: "P1",
        human_review_status: "accepted",
        related_ids: [],
        vague_terms: [],
      },
    ],
    ambiguities: [],
    conflicts: [],
    missing_decisions: [
      {
        id: "demo_gap_hosting",
        field_key: "hosting_responsibility",
        label: "Hosting responsibility",
        classification: "missing",
        priority: "P2",
        relevance: "Who owns domain registration, DNS, SSL, and hosting setup.",
        profile_id: "website",
        human_review_status: "pending_review",
      },
      {
        id: "demo_gap_acc",
        field_key: "acceptance_criteria",
        label: "Acceptance criteria",
        classification: "missing",
        priority: "P2",
        relevance: "Definition of done and sign-off process.",
        profile_id: "website",
        human_review_status: "pending_review",
      },
    ],
    questions: [
      {
        id: "demo_q1",
        priority: "P2",
        question: "Who will manage domain registration, hosting, and SSL?",
        reason: "Hosting responsibility was not specified.",
        linked_item_ids: ["demo_gap_hosting"],
      },
      {
        id: "demo_q2",
        priority: "P2",
        question: "Should online pre-order pickup be included within a specific budget range?",
        reason: "Pre-order pickup is conditional on budget.",
        linked_item_ids: ["demo_r4"],
      },
    ],
    secondary_questions: [],
    deliverables_checklist: [
      {
        id: "demo_del_1",
        label: "Build a 4-page website for Horizon Bakery",
        classification: "confirmed",
        scope_direction: "inclusion",
        source_requirement_id: "demo_r1",
        origin: "original_request",
        human_review_status: "accepted",
        checked: false,
      },
      {
        id: "demo_del_2",
        label: "Custom cake inquiry form",
        classification: "confirmed",
        scope_direction: "inclusion",
        source_requirement_id: "demo_r2",
        origin: "original_request",
        human_review_status: "accepted",
        checked: false,
      },
    ],
    brief: {
      overview: "[SANDBOX DEMO] Horizon Bakery 4-page website with custom cake inquiry form.",
      sections: [
        {
          key: "deliverables",
          title: "Deliverables",
          content: "- 4-page website for Horizon Bakery\n- Custom cake inquiry form",
          is_to_be_confirmed: false,
          source_requirement_ids: ["demo_r1", "demo_r2"],
          origin: "original_request",
        },
        {
          key: "timeline",
          title: "Timeline",
          content: "- Launch by 2027-06-01",
          is_to_be_confirmed: false,
          source_requirement_ids: ["demo_r6"],
          origin: "original_request",
        },
        {
          key: "exclusions",
          title: "Exclusions",
          content: "- No payment gateway",
          is_to_be_confirmed: false,
          source_requirement_ids: ["demo_r5"],
          origin: "original_request",
        },
        {
          key: "acceptance_criteria",
          title: "Acceptance Criteria",
          content: "To be confirmed",
          is_to_be_confirmed: true,
          source_requirement_ids: [],
          origin: "original_request",
        },
      ],
    },
    readiness: {
      level: "Needs Clarification",
      confirmed_count: 5,
      unclear_count: 1,
      missing_count: 2,
      p1_blocker_count: 0,
      summary: "Readiness score 55/100: 5 confirmed, 1 conditional/unclear, 2 missing decisions.",
      score: 55,
      max_score: 100,
      factors: [
        {
          category: "deliverables",
          label: "Deliverables",
          weight: 25,
          earned_points: 25,
          status: "confirmed",
          reason: "1 confirmed deliverable with verified source evidence.",
        },
        {
          category: "timeline",
          label: "Timeline & Deadlines",
          weight: 20,
          earned_points: 20,
          status: "confirmed",
          reason: "Launch by 2027-06-01 confirmed.",
        },
        {
          category: "responsibilities",
          label: "Responsibilities & Ownership",
          weight: 10,
          earned_points: 10,
          status: "confirmed",
          reason: "Client content ownership confirmed.",
        },
        {
          category: "features",
          label: "Functional Features",
          weight: 20,
          earned_points: 0,
          status: "unclear",
          reason: "Pre-order pickup remains conditional on budget.",
        },
        {
          category: "acceptance_criteria",
          label: "Acceptance Criteria",
          weight: 10,
          earned_points: 0,
          status: "missing",
          reason: "No acceptance criteria specified yet.",
        },
      ],
      excluded_categories: ["Budget & Commercial Constraints"],
      blocking_decisions: [],
      recommended_actions: ["Confirm hosting ownership and acceptance criteria."],
    },
    risks: [
      {
        id: "demo_risk_1",
        risk_type: "conditional_feature",
        title: "Conditional Scope Item (Pre-Order Pickup)",
        reason: "Online pre-order pickup depends on undefined budget.",
        severity: "medium",
        priority: "P2",
        supporting_evidence: [span("Add online pre-order pickup if the budget allows")],
        related_requirement_ids: ["demo_r4"],
        recommended_action: "Confirm whether pre-order pickup is in initial scope.",
      },
    ],
    validation_audit: {
      candidates_extracted: 6,
      candidates_rejected: 0,
      candidates_downgraded: 1,
      duplicates_reconciled: 0,
      provider_calls: 0,
      warnings: ["Sandbox Demo mode — zero hosted AI calls made."],
    },
    processing_notice: "Sandbox Demo (Synthetic sample project — zero hosted AI calls).",
  };

  const replyText = "Client will manage domain and hosting on Vercel. Final sign-off after staging review.";
  const demoReply: ClientReplyRecord = {
    id: "demo_reply_1",
    reply_text: replyText,
    source_type: "email",
    reply_date: "2027-01-02",
    related_question_ids: ["demo_q1"],
  };

  const v2Analysis: AnalysisResult = {
    ...v1Analysis,
    request_id: "demo_req_v2",
    requirements: [
      ...v1Analysis.requirements,
      {
        id: "demo_r7",
        category: "responsibility",
        statement: "Client will manage domain and hosting on Vercel",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        owner: "client",
        evidence_spans: [
          {
            source_document_id: "demo_reply_1",
            quote: "Client will manage domain and hosting on Vercel",
            start_offset: 0,
            end_offset: 48,
            segment_index: 0,
            verified: true,
          },
        ],
        evidence_origin: "client_clarification",
        priority: "P2",
        human_review_status: "accepted",
        related_ids: ["demo_gap_hosting"],
        vague_terms: [],
      },
      {
        id: "demo_r8",
        category: "constraint",
        statement: "Acceptance sign-off after staging review",
        classification: "confirmed",
        modality: "mandatory",
        scope_direction: "inclusion",
        owner: "client",
        evidence_spans: [
          {
            source_document_id: "demo_reply_1",
            quote: "Final sign-off after staging review",
            start_offset: 50,
            end_offset: 85,
            segment_index: 0,
            verified: true,
          },
        ],
        evidence_origin: "client_clarification",
        priority: "P2",
        human_review_status: "accepted",
        related_ids: ["demo_gap_acc"],
        vague_terms: [],
      },
    ],
    missing_decisions: [],
    questions: [v1Analysis.questions[1]!],
    readiness: {
      ...v1Analysis.readiness,
      confirmed_count: 7,
      missing_count: 0,
      score: 76,
      summary: "Readiness score 76/100: Hosting and acceptance criteria confirmed via client reply.",
      factors: v1Analysis.readiness.factors?.map((f) =>
        f.category === "acceptance_criteria"
          ? {
              ...f,
              earned_points: 10,
              status: "confirmed" as const,
              reason: "Staging review sign-off confirmed.",
            }
          : f,
      ),
    },
  };

  const historyEntry: ClarificationHistoryEntry = {
    id: "demo_hist_1",
    timestamp_iso: "2027-01-02T03:30:00.000Z",
    revalidation_token: "demo_rev_tok",
    replies: [demoReply],
    transitions: [
      {
        id: "demo_tr_1",
        change_type: "new_requirement",
        requirement_id: "demo_r7",
        previous_statement: null,
        proposed_statement: "Client will manage domain and hosting on Vercel",
        previous_classification: "missing",
        proposed_classification: "confirmed",
        supporting_evidence: v2Analysis.requirements[6]!.evidence_spans,
        reply_id: "demo_reply_1",
        explanation: "Resolved hosting responsibility from client email reply.",
      },
    ],
    questions_snapshot: v1Analysis.questions,
  };

  const baseline: ProjectBaseline = {
    baseline_id: "demo_base_1",
    project_id: "demo_proj_1",
    version_number: 2,
    version_label: "v2 - Client clarification",
    created_at_iso: "2027-01-02T03:32:00.000Z",
    is_user_reviewed: true,
    is_client_approved: false,
    source_document: v2Analysis.source_document,
    requirements: v2Analysis.requirements,
    deliverables: v2Analysis.deliverables_checklist,
    constraints: v2Analysis.requirements.filter((r) => r.category === "constraint"),
    exclusions: v2Analysis.requirements.filter((r) => r.scope_direction === "exclusion"),
    responsibilities: v2Analysis.requirements.filter((r) => r.category === "responsibility"),
    deadlines: v2Analysis.requirements.filter((r) => r.category === "deadline"),
    unresolved_requirements: v2Analysis.requirements.filter((r) => r.classification === "unclear"),
  };

  const snapshots: ProjectVersionSnapshot[] = [
    {
      version_number: 1,
      version_label: "v1 - Initial review",
      created_at_iso: "2027-01-02T03:25:00.000Z",
      snapshot_type: "initial_review",
      analysis: v1Analysis,
      is_user_reviewed: true,
      is_client_approved: false,
      approval_evidence_ids: [],
      change_summary: "Initial evidence-grounded extraction (5 confirmed, 1 conditional, 2 missing).",
    },
    {
      version_number: 2,
      version_label: "v2 - Client clarification",
      created_at_iso: "2027-01-02T03:30:00.000Z",
      snapshot_type: "clarification",
      analysis: v2Analysis,
      is_user_reviewed: true,
      is_client_approved: false,
      approval_evidence_ids: [],
      change_summary: "Resolved hosting responsibility and staging sign-off via client email.",
    },
  ];

  const acceptanceCriteria: AcceptanceCriterion[] = [
    {
      id: "demo_ac_1",
      requirement_id: "demo_r1",
      statement: "All 4 pages render responsively on desktop and mobile without broken links.",
      verification_method: "Staging walkthrough & responsive check",
      confirmation_status: "proposed_suggestion",
      supporting_evidence: [],
    },
  ];

  return {
    projectName: "[SANDBOX DEMO] Horizon Bakery Website",
    clientLabel: "Synthetic Demo Client",
    rawText: DEMO_RAW_TEXT,
    analysisResult: v2Analysis,
    clientReplies: [demoReply],
    clarificationHistory: [historyEntry],
    baselines: [baseline],
    versionSnapshots: snapshots,
    approvalRecords: [],
    acceptanceCriteria,
  };
}
