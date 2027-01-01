import type {
  AnalysisResult,
  ApprovalEvidenceRecord,
  ProjectVersionSnapshot,
} from "@/types/contracts";

export type KickoffReadinessStatus =
  | "Ready for Kickoff Review"
  | "Needs Clarification"
  | "Blocked for Kickoff";

export interface KickoffBlocker {
  id: string;
  category: "conflict" | "missing_p1" | "high_risk" | "unclear_p1" | "no_deliverables";
  title: string;
  detail: string;
}

export interface DefinitionOfReadyResult {
  status: KickoffReadinessStatus;
  readinessScore: number;
  blockers: KickoffBlocker[];
  hasRecordedClientApproval: boolean;
  approvalStatusLabel: string;
  explanation: string;
  nextActions: string[];
  disclaimer: string;
}

/**
 * Deterministic, evidence-grounded Definition of Ready evaluator.
 * Reuses existing readiness, risk, conflict, and approval records with zero LLM calls.
 * Strictly separates specification readiness from recorded client approval.
 */
export function evaluateDefinitionOfReady(params: {
  analysis: AnalysisResult;
  versionSnapshots: ProjectVersionSnapshot[];
  approvalRecords: ApprovalEvidenceRecord[];
}): DefinitionOfReadyResult {
  const { analysis, versionSnapshots, approvalRecords } = params;
  const blockers: KickoffBlocker[] = [];

  for (const conf of analysis.conflicts) {
    blockers.push({
      id: `dor-conf-${conf.id}`,
      category: "conflict",
      title: `Scope conflict: ${conf.summary}`,
      detail: conf.explanation,
    });
  }

  for (const gap of analysis.missing_decisions) {
    if (gap.priority === "P1") {
      blockers.push({
        id: `dor-gap-${gap.id}`,
        category: "missing_p1",
        title: `Missing P1 decision: ${gap.label}`,
        detail: gap.relevance,
      });
    }
  }

  for (const risk of analysis.risks ?? []) {
    if (risk.severity === "high" && risk.risk_type !== "scope_contradiction") {
      blockers.push({
        id: `dor-risk-${risk.id}`,
        category: "high_risk",
        title: `High-severity risk: ${risk.title}`,
        detail: risk.reason,
      });
    }
  }

  for (const req of analysis.requirements) {
    if (req.classification === "unclear" && req.priority === "P1") {
      blockers.push({
        id: `dor-req-${req.id}`,
        category: "unclear_p1",
        title: `Unclear P1 requirement: ${req.statement}`,
        detail: req.ambiguity_reason ?? "Contains ambiguous wording needing client confirmation.",
      });
    }
  }

  if (analysis.deliverables_checklist.length === 0) {
    blockers.push({
      id: "dor-no-deliverables",
      category: "no_deliverables",
      title: "No confirmed deliverables",
      detail: "At least one deliverable must be confirmed with verified evidence before kickoff.",
    });
  }

  const score = analysis.readiness.score ?? 0;
  let status: KickoffReadinessStatus;
  if (blockers.length > 0) {
    status = "Blocked for Kickoff";
  } else if (
    analysis.readiness.unclear_count > 0 ||
    analysis.readiness.missing_count > 0 ||
    score < 75
  ) {
    status = "Needs Clarification";
  } else {
    status = "Ready for Kickoff Review";
  }

  const hasRecordedClientApproval =
    approvalRecords.some((r) => r.reviewer_action === "client_approval_recorded") ||
    versionSnapshots.some((s) => s.is_client_approved);

  const approvalStatusLabel = hasRecordedClientApproval
    ? "Client Approval Evidence Recorded"
    : "No Client Approval Recorded";

  const explanation =
    blockers.length > 0
      ? `${blockers.length} critical kickoff blocker(s) remain unresolved in the verified specification.`
      : status === "Needs Clarification"
        ? "No P1 kickoff blockers remain, though non-blocking unclear or missing items still need confirmation."
        : "All weighted specification categories and P1 requirements have verified evidence for kickoff review.";

  const nextActions: string[] = [];
  if (blockers.length > 0) {
    nextActions.push(`Resolve the ${blockers.length} critical kickoff blocker(s) via client clarification.`);
  }
  if (analysis.readiness.unclear_count > 0) {
    nextActions.push(
      `Clarify ${analysis.readiness.unclear_count} remaining unclear item(s) with verified replies.`,
    );
  }
  if (!hasRecordedClientApproval) {
    nextActions.push(
      "Record explicit client approval evidence in Scope & Versions before treating scope as client-approved.",
    );
  }
  if (nextActions.length === 0) {
    nextActions.push("Export the Confirmed-Scope Brief and proceed with kickoff.");
  }

  return {
    status,
    readinessScore: score,
    blockers,
    hasRecordedClientApproval,
    approvalStatusLabel,
    explanation,
    nextActions,
    disclaimer:
      "Specification readiness reflects deterministic completeness only—it is not legal approval and does not guarantee project readiness.",
  };
}
