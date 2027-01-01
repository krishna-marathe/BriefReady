import type { ProjectVersionSnapshot } from "@/types/contracts";

export interface EvolutionTimelineStep {
  versionNumber: number;
  versionLabel: string;
  createdAtIso: string;
  snapshotType: ProjectVersionSnapshot["snapshot_type"];
  profileId: string;
  profileName: string;
  profileChangedFrom: string | null;
  readinessScore: number;
  scoreDelta: number | null;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  resolvedDecisions: string[];
  remainingBlockers: string[];
  majorChanges: string;
  isClientApproved: boolean;
}

/**
 * Builds a deterministic requirement evolution timeline directly from actual
 * immutable version snapshots. Never fabricates historical scores.
 */
export function buildRequirementEvolutionTimeline(
  snapshots: ProjectVersionSnapshot[],
): EvolutionTimelineStep[] {
  return snapshots.map((snap, idx) => {
    const prev = idx > 0 ? snapshots[idx - 1] : undefined;
    const score = snap.analysis.readiness.score ?? 0;
    const prevScore = prev ? (prev.analysis.readiness.score ?? 0) : null;
    const scoreDelta = prevScore !== null ? score - prevScore : null;

    const prevMissingKeys = new Set((prev?.analysis.missing_decisions ?? []).map((m) => m.field_key));
    const currMissingKeys = new Set(snap.analysis.missing_decisions.map((m) => m.field_key));
    const resolvedGapLabels = (prev?.analysis.missing_decisions ?? [])
      .filter((m) => !currMissingKeys.has(m.field_key))
      .map((m) => `Resolved gap: ${m.label}`);

    const prevUnclearIds = new Set(
      (prev?.analysis.requirements ?? [])
        .filter((r) => r.classification === "unclear")
        .map((r) => r.id),
    );
    const resolvedReqStatements = snap.analysis.requirements
      .filter((r) => r.classification === "confirmed" && prevUnclearIds.has(r.id))
      .map((r) => `Confirmed: ${r.statement}`);

    const newConfirmedCount = prev
      ? Math.max(
          0,
          snap.analysis.readiness.confirmed_count - prev.analysis.readiness.confirmed_count,
        )
      : 0;
    const resolvedDecisions = [...resolvedGapLabels, ...resolvedReqStatements];
    if (resolvedDecisions.length === 0 && newConfirmedCount > 0) {
      resolvedDecisions.push(`+${newConfirmedCount} newly confirmed requirement(s)`);
    }

    const remainingBlockers = [
      ...snap.analysis.missing_decisions
        .filter((m) => m.priority === "P1")
        .map((m) => m.label),
      ...snap.analysis.conflicts.map((c) => `Conflict: ${c.summary}`),
    ];

    const profileChangedFrom =
      prev && prev.analysis.project_context.profile_id !== snap.analysis.project_context.profile_id
        ? prev.analysis.project_context.profile_name
        : null;

    // Suppress unused variable warning when prevMissingKeys is checked via prev.missing_decisions
    void prevMissingKeys;

    return {
      versionNumber: snap.version_number,
      versionLabel: snap.version_label,
      createdAtIso: snap.created_at_iso,
      snapshotType: snap.snapshot_type,
      profileId: snap.analysis.project_context.profile_id,
      profileName: snap.analysis.project_context.profile_name,
      profileChangedFrom,
      readinessScore: score,
      scoreDelta,
      confirmedCount: snap.analysis.readiness.confirmed_count,
      unclearCount: snap.analysis.readiness.unclear_count,
      missingCount: snap.analysis.readiness.missing_count,
      resolvedDecisions,
      remainingBlockers,
      majorChanges: snap.change_summary,
      isClientApproved: snap.is_client_approved,
    };
  });
}
