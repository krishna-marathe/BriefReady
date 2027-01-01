import { useEffect, useState } from "react";
import { ArrowRightLeft, Check, FolderKanban, PlusCircle, RotateCcw, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AcceptanceCriteriaPanel } from "@/features/acceptance/AcceptanceCriteriaPanel";
import { AnalysisLoadingAndError } from "@/features/analysis/AnalysisLoadingAndError";
import { DefinitionOfReadyCard } from "@/features/analysis/DefinitionOfReadyCard";
import { ProfileSwitchPanel } from "@/features/analysis/ProfileSwitchPanel";
import { ReadinessCard } from "@/features/analysis/ReadinessCard";
import { RecommendedActionsPanel } from "@/features/analysis/RecommendedActionsPanel";
import type { RecommendedAction } from "@/features/analysis/recommendedActions";
import { RisksPanel } from "@/features/analysis/RisksPanel";
import { BriefEditorPanel } from "@/features/brief/BriefEditorPanel";
import { ChecklistPanel } from "@/features/checklist/ChecklistPanel";
import { ProjectsDashboardPanel } from "@/features/dashboard/ProjectsDashboardPanel";
import { DraftsDrawer } from "@/features/drafts/DraftsDrawer";
import { OriginalSourcePanel } from "@/features/evidence/OriginalSourcePanel";
import { ExportBackupPanel } from "@/features/export/ExportBackupPanel";
import { IntakePanel } from "@/features/intake/IntakePanel";
import { ClarificationHistoryPanel } from "@/features/questions/ClarificationHistoryPanel";
import { ClarificationReplyPanel } from "@/features/questions/ClarificationReplyPanel";
import { QuestionsPanel } from "@/features/questions/QuestionsPanel";
import { RequirementsReviewPanel } from "@/features/requirements/RequirementsReviewPanel";
import { ApprovalEvidencePanel } from "@/features/scope/ApprovalEvidencePanel";
import { RequirementEvolutionTimeline } from "@/features/scope/RequirementEvolutionTimeline";
import { ScopeChangesPanel } from "@/features/scope/ScopeChangesPanel";
import { VersionHistoryPanel } from "@/features/scope/VersionHistoryPanel";
import { TraceabilityMatrixPanel } from "@/features/traceability/TraceabilityMatrixPanel";
import { usePlatformStore } from "@/stores/usePlatformStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

type OutputTab =
  | "brief"
  | "checklist"
  | "questions"
  | "clarify"
  | "scope"
  | "traceability"
  | "acceptance"
  | "export";

export function WorkspacePage() {
  const { profiles, loadPlatformStatus } = usePlatformStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    analysisResult,
    activeProjectName,
    scopeComparisonResult,
    revalidationStatus,
    revalidationPreview,
    versionSnapshots,
    approvalRecords,
    isSandboxDemo,
    applyRevalidationPreview,
    cancelRevalidationPreview,
    selectRequirementEvidence,
    setActiveFilter,
    setHighlightedRiskId,
    setHighlightedQuestionId,
    enterSandboxDemo,
    resetSandboxDemo,
    exitSandboxDemo,
    resetWorkspace,
  } = useWorkspaceStore();
  const [activeTab, setActiveTab] = useState<OutputTab>("brief");
  const [showDashboard, setShowDashboard] = useState(false);
  const [showProfileSwitch, setShowProfileSwitch] = useState(false);

  useEffect(() => {
    if (searchParams.get("demo") === "1") {
      enterSandboxDemo();
      setShowDashboard(false);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, enterSandboxDemo, setSearchParams]);

  const handleNavigateAction = (action: RecommendedAction) => {
    if (action.targetType === "requirement") {
      setActiveFilter("all");
      selectRequirementEvidence(action.targetId, action.evidenceSpan ?? null);
    } else if (action.targetType === "missing_decision") {
      setActiveFilter("missing");
      selectRequirementEvidence(action.targetId, null);
      window.setTimeout(() => {
        document.getElementById(`req-card-${action.targetId}`)?.scrollIntoView?.({
          behavior: "smooth",
          block: "nearest",
        });
      }, 50);
    } else if (action.targetType === "question") {
      setHighlightedQuestionId(action.targetId);
      setActiveTab("questions");
    } else if (action.targetType === "risk") {
      setHighlightedRiskId(action.targetId);
      window.setTimeout(() => {
        document.getElementById(`risk-card-${action.targetId}`)?.scrollIntoView?.({
          behavior: "smooth",
          block: "nearest",
        });
      }, 50);
    } else if (action.targetType === "scope_change") {
      setActiveTab("scope");
    }
  };

  useEffect(() => {
    if (profiles.length === 0) {
      const controller = new AbortController();
      void loadPlatformStatus(controller.signal);
      return () => controller.abort();
    }
    return undefined;
  }, [profiles.length, loadPlatformStatus]);

  return (
    <div className="space-y-6">
      {/* Top workspace header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {showDashboard
              ? "Projects Dashboard"
              : analysisResult
                ? activeProjectName
                : "Project Brief Review Workspace"}
          </h1>
          <p className="text-sm text-slate-600">
            {showDashboard
              ? "Manage opt-in local projects, readiness, versions, and JSON backups."
              : analysisResult
                ? `Detected type: ${analysisResult.project_context.profile_name} · ${analysisResult.readiness.level}`
                : "Paste a client request to extract verified requirements, gaps, and questions."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showDashboard ? "default" : "outline"}
            size="sm"
            onClick={() => setShowDashboard((v) => !v)}
          >
            <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
            {showDashboard ? "Back to Review" : "Projects Dashboard"}
          </Button>
          <DraftsDrawer />
          {analysisResult && !showDashboard && (
            <Button
              type="button"
              variant={showProfileSwitch ? "default" : "outline"}
              size="sm"
              onClick={() => setShowProfileSwitch((v) => !v)}
              data-testid="toggle-profile-switch"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Switch Profile / Checks
            </Button>
          )}
          {analysisResult && !showDashboard && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                resetWorkspace();
                setShowDashboard(false);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              New Review
            </Button>
          )}
          {showDashboard && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                resetWorkspace();
                setShowDashboard(false);
              }}
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              New Review
            </Button>
          )}
        </div>
      </div>

      {showDashboard ? (
        <ProjectsDashboardPanel
          profiles={profiles}
          onOpenProject={() => setShowDashboard(false)}
          onStartNewReview={() => setShowDashboard(false)}
        />
      ) : (
        <>
          {isSandboxDemo && (
            <div
              role="region"
              aria-label="Interactive Sandbox Demo Banner"
              data-testid="sandbox-demo-banner"
              className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between print:hidden"
            >
              <div>
                <p className="font-semibold">
                  Interactive Sandbox Demo (Synthetic Sample Project — Zero Hosted AI Calls)
                </p>
                <p className="text-amber-900">
                  Explore evidence, clarifications, readiness, version evolution, and exports safely.
                  Demo data is isolated from your saved projects.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetSandboxDemo}
                  data-testid="reset-sandbox-demo-btn"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Demo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={exitSandboxDemo}
                  data-testid="exit-sandbox-demo-btn"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Exit Demo
                </Button>
              </div>
            </div>
          )}

          {!analysisResult && <IntakePanel profiles={profiles} />}

          <AnalysisLoadingAndError />

          {analysisResult && (
            <div className="space-y-6">
              {/* Summary KPI strip */}
              <section
                aria-label="Analysis summary counts"
                className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:hidden"
              >
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
                  <p className="text-xs font-medium text-emerald-800">Confirmed</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-900">
                    {analysisResult.readiness.confirmed_count}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
                  <p className="text-xs font-medium text-amber-800">Unclear</p>
                  <p className="mt-1 text-2xl font-bold text-amber-900">
                    {analysisResult.readiness.unclear_count}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-xs font-medium text-rose-800">Missing Decisions</p>
                  <p className="mt-1 text-2xl font-bold text-rose-900">
                    {analysisResult.readiness.missing_count}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <p className="text-xs font-medium text-slate-600">Critical (P1) Questions</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {analysisResult.readiness.p1_blocker_count}
                  </p>
                </div>
              </section>

              <p className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600 print:hidden">
                {analysisResult.processing_notice} · {analysisResult.readiness.summary}
                {analysisResult.validation_audit.candidates_rejected > 0 &&
                  ` (${analysisResult.validation_audit.candidates_rejected} ungrounded candidate(s) rejected by evidence gate.)`}
              </p>

              {showProfileSwitch && (
                <ProfileSwitchPanel
                  analysis={analysisResult}
                  profiles={profiles}
                  onClose={() => setShowProfileSwitch(false)}
                />
              )}

              {revalidationStatus === "preview" && revalidationPreview && (
                <div
                  data-testid="inline-revalidation-preview-banner"
                  className="rounded-lg border border-brand-300 bg-brand-50/70 p-4 space-y-2.5 text-xs print:hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">
                      Review Clarification Changes Before Applying ({revalidationPreview.transitions.length}{" "}
                      proposed transition(s))
                    </p>
                    <div className="flex items-center gap-2">
                      <Button type="button" size="sm" onClick={applyRevalidationPreview}>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Apply Verified Changes
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={cancelRevalidationPreview}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {revalidationPreview.transitions.map((tr) => (
                      <div
                        key={tr.id}
                        className="rounded border border-slate-200 bg-white px-3 py-2 space-y-0.5"
                      >
                        <p className="font-medium text-slate-900">
                          {tr.previous_classification ?? "missing"} &rarr;{" "}
                          <span className="text-brand-700">{tr.proposed_classification}</span>:{" "}
                          {tr.proposed_statement}
                        </p>
                        <p className="text-slate-600">{tr.explanation}</p>
                        {tr.supporting_evidence[0] && (
                          <p className="text-slate-500 italic">
                            Evidence: &ldquo;{tr.supporting_evidence[0].quote}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Phase 6A: Context-Aware Recommended Actions */}
              <div className="print:hidden">
                <RecommendedActionsPanel
                  analysis={analysisResult}
                  scopeComparison={scopeComparisonResult}
                  onNavigateAction={handleNavigateAction}
                />
              </div>

              {/* Main 3-column desktop / stacked mobile layout */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-4 print:hidden">
                  <OriginalSourcePanel
                    sourceDocument={analysisResult.source_document}
                    requirements={analysisResult.requirements}
                  />
                </div>

                <div className="lg:col-span-4 print:hidden">
                  <RequirementsReviewPanel analysis={analysisResult} />
                </div>

                <div className="lg:col-span-4 print:col-span-12">
                  <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
                    <div
                      role="tablist"
                      aria-label="Output workspace tabs"
                      className="flex flex-wrap gap-1 border-b border-slate-200 px-3 pt-2 print:hidden"
                    >
                      {(
                        [
                          { id: "brief", label: "Project Brief" },
                          {
                            id: "checklist",
                            label: `Deliverables (${analysisResult.deliverables_checklist.length})`,
                          },
                          {
                            id: "questions",
                            label: `Questions (${analysisResult.questions.length})`,
                          },
                          { id: "clarify", label: "Replies & History" },
                          { id: "scope", label: "Scope & Versions" },
                          { id: "traceability", label: "Traceability" },
                          { id: "acceptance", label: "Acceptance" },
                          { id: "export", label: "Export & Backup" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={activeTab === tab.id}
                          onClick={() => setActiveTab(tab.id)}
                          className={`border-b-2 px-2.5 py-2 text-xs font-semibold transition-colors ${
                            activeTab === tab.id
                              ? "border-brand-600 text-brand-700"
                              : "border-transparent text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="p-4" role="tabpanel">
                      {activeTab === "brief" && <BriefEditorPanel analysis={analysisResult} />}
                      {activeTab === "checklist" && <ChecklistPanel analysis={analysisResult} />}
                      {activeTab === "questions" && <QuestionsPanel analysis={analysisResult} />}
                      {activeTab === "clarify" && (
                        <div className="space-y-6">
                          <ClarificationReplyPanel analysis={analysisResult} />
                          <ClarificationHistoryPanel />
                        </div>
                      )}
                      {activeTab === "scope" && (
                        <div className="space-y-6">
                          <ScopeChangesPanel />
                          <ApprovalEvidencePanel />
                          <RequirementEvolutionTimeline />
                          <VersionHistoryPanel />
                        </div>
                      )}
                      {activeTab === "traceability" && (
                        <TraceabilityMatrixPanel
                          analysis={analysisResult}
                          onJumpToQuestions={() => setActiveTab("questions")}
                        />
                      )}
                      {activeTab === "acceptance" && <AcceptanceCriteriaPanel />}
                      {activeTab === "export" && <ExportBackupPanel />}
                    </div>
                  </div>
                </div>
              </div>

              {/* Phase 5A & 6B: Explainable Readiness, Definition of Ready & Project Risk Analysis */}
              <div className="space-y-6 print:hidden">
                <ReadinessCard readiness={analysisResult.readiness} />
                <DefinitionOfReadyCard
                  analysis={analysisResult}
                  versionSnapshots={versionSnapshots}
                  approvalRecords={approvalRecords}
                />
                <RisksPanel risks={analysisResult.risks ?? []} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
