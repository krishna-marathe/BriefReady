import type {
  AnalysisResult,
  EvidenceSpan,
  PriorityLevel,
  ScopeComparisonResponse,
} from "@/types/contracts";

export type RecommendedActionTargetType =
  | "requirement"
  | "missing_decision"
  | "question"
  | "risk"
  | "scope_change";

export interface RecommendedAction {
  id: string;
  title: string;
  priority: PriorityLevel;
  reason: string;
  relatedLabel: string;
  recommendedNextStep: string;
  targetType: RecommendedActionTargetType;
  targetId: string;
  evidenceSpan?: EvidenceSpan | null;
  sourceRank: number;
}

const PRIO_RANK: Record<PriorityLevel, number> = {
  P1: 0,
  P2: 1,
  P3: 2,
};

/**
 * Deterministic, zero-LLM prioritization of next actions from existing
 * pending scope changes, conflicts, risks, missing decisions, unclear requirements,
 * and prioritized clarification questions.
 */
export function buildRecommendedActions(
  analysis: AnalysisResult,
  scopeComparison: ScopeComparisonResponse | null = null,
): RecommendedAction[] {
  const actions: RecommendedAction[] = [];
  const seenTargets = new Set<string>();

  const pushAction = (item: RecommendedAction) => {
    const key = `${item.targetType}:${item.targetId}`;
    if (seenTargets.has(key)) return;
    seenTargets.add(key);
    actions.push(item);
  };

  // 1. Pending scope changes (highest rank within priority)
  if (scopeComparison) {
    for (const ch of scopeComparison.changes) {
      if (ch.change_type === "unchanged" || ch.change_type === "duplicate") continue;
      const prio: PriorityLevel =
        ch.change_type === "conflicting" || ch.change_type === "explicit_removal_requested"
          ? "P1"
          : "P2";
      pushAction({
        id: `act-scope-${ch.id}`,
        title: `Review ${ch.change_type.replace("_", " ")} scope change`,
        priority: prio,
        reason: ch.explanation,
        relatedLabel: ch.proposed_statement,
        recommendedNextStep: "Open Scope & Versions to accept locally, reject, or request clarification.",
        targetType: "scope_change",
        targetId: ch.id,
        evidenceSpan: ch.follow_up_evidence[0] ?? ch.baseline_evidence[0] ?? null,
        sourceRank: 0,
      });
    }
  }

  // 2. Project risks (especially conflicts, missing deadlines, P1 blockers)
  for (const risk of analysis.risks ?? []) {
    pushAction({
      id: `act-risk-${risk.id}`,
      title: risk.title,
      priority: risk.priority,
      reason: risk.reason,
      relatedLabel: risk.related_requirement_ids[0] ?? risk.risk_type.replace(/_/g, " "),
      recommendedNextStep: risk.recommended_action,
      targetType: "risk",
      targetId: risk.id,
      evidenceSpan: risk.supporting_evidence[0] ?? null,
      sourceRank: risk.risk_type === "scope_contradiction" ? 1 : 2,
    });
  }

  // 3. Missing decisions / readiness blockers
  for (const gap of analysis.missing_decisions) {
    pushAction({
      id: `act-gap-${gap.id}`,
      title: `Confirm missing decision: ${gap.label}`,
      priority: gap.priority,
      reason: gap.relevance,
      relatedLabel: `${gap.label} (${gap.id})`,
      recommendedNextStep: "Record client clarification inline or send the linked question.",
      targetType: "missing_decision",
      targetId: gap.id,
      evidenceSpan: null,
      sourceRank: gap.priority === "P1" ? 1 : 4,
    });
  }

  // 4. Unclear requirements
  for (const req of analysis.requirements) {
    if (req.classification !== "unclear") continue;
    pushAction({
      id: `act-req-${req.id}`,
      title: `Clarify ambiguous ${req.category}: ${req.statement.slice(0, 64)}${req.statement.length > 64 ? "..." : ""}`,
      priority: req.priority,
      reason: req.ambiguity_reason ?? "Requirement contains vague or unverified wording.",
      relatedLabel: `${req.id} (${req.category})`,
      recommendedNextStep: "Inspect highlighted quote and record client clarification.",
      targetType: "requirement",
      targetId: req.id,
      evidenceSpan: req.evidence_spans[0] ?? null,
      sourceRank: 3,
    });
  }

  // 5. Prioritized clarification questions
  for (const q of analysis.questions) {
    pushAction({
      id: `act-q-${q.id}`,
      title: `Ask client (${q.priority}): ${q.question.slice(0, 72)}${q.question.length > 72 ? "..." : ""}`,
      priority: q.priority,
      reason: q.reason,
      relatedLabel: q.linked_item_ids.join(", ") || q.id,
      recommendedNextStep: "Copy or send question and log the client's reply.",
      targetType: "question",
      targetId: q.id,
      evidenceSpan: null,
      sourceRank: 5,
    });
  }

  actions.sort((a, b) => {
    const pDiff = PRIO_RANK[a.priority] - PRIO_RANK[b.priority];
    if (pDiff !== 0) return pDiff;
    if (a.sourceRank !== b.sourceRank) return a.sourceRank - b.sourceRank;
    return a.id.localeCompare(b.id);
  });

  return actions;
}
