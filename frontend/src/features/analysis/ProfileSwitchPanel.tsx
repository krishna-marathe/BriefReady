import { useState } from "react";
import { ArrowRightLeft, Check, RefreshCw, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CustomChecksPanel } from "@/features/intake/CustomChecksPanel";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, ProjectProfile } from "@/types/contracts";

export interface ProfileSwitchPanelProps {
  analysis: AnalysisResult;
  profiles: ProjectProfile[];
  onClose: () => void;
}

export function ProfileSwitchPanel({ analysis, profiles, onClose }: ProfileSwitchPanelProps) {
  const {
    checkConfig,
    profileSwitchStatus,
    profileSwitchError,
    profileSwitchPreview,
    acknowledgeHostedProcessing,
    setAcknowledgeHostedProcessing,
    toggleOptionalCheck,
    addCustomCheck,
    removeCustomCheck,
    resetCheckConfigToDefaults,
    previewProfileSwitch,
    applyProfileSwitchPreview,
    cancelProfileSwitchPreview,
    reanalyzeWithNewProfile,
  } = useWorkspaceStore();

  const [targetProfileId, setTargetProfileId] = useState(analysis.project_context.profile_id);
  const [confirmReanalysis, setConfirmReanalysis] = useState(false);

  const selectedProfile = profiles.find((p) => p.profile_id === targetProfileId) ?? profiles[0];

  const handleApplyDeterministic = () => {
    applyProfileSwitchPreview();
    onClose();
  };

  const handleReanalyze = async () => {
    if (!confirmReanalysis || !acknowledgeHostedProcessing) return;
    await reanalyzeWithNewProfile(targetProfileId);
    onClose();
  };

  return (
    <Card data-testid="profile-switch-panel" className="border-brand-200 bg-white">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowRightLeft className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Switch Project Profile &amp; Customize Checks
            </CardTitle>
            <CardDescription>
              Preview how another domain profile or custom check affects missing decisions, risks,
              questions, and readiness. Confirmed requirements and evidence are always preserved.
            </CardDescription>
          </div>
          <button
            type="button"
            onClick={() => {
              cancelProfileSwitchPreview();
              onClose();
            }}
            aria-label="Close profile switch panel"
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="post-profile-select" className="block text-xs font-medium text-slate-700 mb-1">
              Target Project Profile
            </label>
            <select
              id="post-profile-select"
              value={targetProfileId}
              onChange={(e) => setTargetProfileId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {profiles.map((p) => (
                <option key={p.profile_id} value={p.profile_id}>
                  {p.name}
                  {p.profile_id === analysis.project_context.profile_id ? " (Current)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              onClick={() => void previewProfileSwitch(targetProfileId)}
              disabled={profileSwitchStatus === "loading"}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {profileSwitchStatus === "loading" ? "Calculating Preview..." : "Preview Impact"}
            </Button>
          </div>
        </div>

        <CustomChecksPanel
          profile={selectedProfile}
          checkConfig={checkConfig}
          onToggleCheck={toggleOptionalCheck}
          onAddCustomCheck={addCustomCheck}
          onRemoveCustomCheck={removeCustomCheck}
          onResetDefaults={resetCheckConfigToDefaults}
          compact
        />

        {profileSwitchStatus === "error" && profileSwitchError && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {profileSwitchError.message}
          </p>
        )}

        {profileSwitchPreview && (
          <div
            data-testid="profile-switch-preview"
            className="rounded-lg border border-brand-200 bg-brand-50/40 p-4 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                Preview: {analysis.project_context.profile_name} &rarr;{" "}
                {profileSwitchPreview.target_profile_name}
              </p>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-900">
                {profileSwitchPreview.confirmed_requirements_preserved} confirmed requirement(s) preserved
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded bg-white p-2.5 border border-slate-200">
                <span className="text-slate-500">Readiness Score:</span>{" "}
                <strong>
                  {profileSwitchPreview.previous_readiness_score} &rarr;{" "}
                  {profileSwitchPreview.proposed_readiness_score} / 100
                </strong>
              </div>
              <div className="rounded bg-white p-2.5 border border-slate-200">
                <span className="text-slate-500">Detected Risks:</span>{" "}
                <strong>
                  {profileSwitchPreview.previous_risk_count} &rarr;{" "}
                  {profileSwitchPreview.proposed_risk_count}
                </strong>
              </div>
            </div>

            {profileSwitchPreview.added_missing_decisions.length > 0 && (
              <div>
                <p className="font-medium text-slate-800">New Missing Decisions (+{profileSwitchPreview.added_missing_decisions.length}):</p>
                <ul className="list-disc pl-4 text-slate-700">
                  {profileSwitchPreview.added_missing_decisions.map((m) => (
                    <li key={m.id}>
                      {m.label} ({m.priority})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {profileSwitchPreview.removed_missing_decisions.length > 0 && (
              <div>
                <p className="font-medium text-slate-800">Removed Missing Decisions (-{profileSwitchPreview.removed_missing_decisions.length}):</p>
                <ul className="list-disc pl-4 text-slate-600">
                  {profileSwitchPreview.removed_missing_decisions.map((m) => (
                    <li key={m.id}>{m.label}</li>
                  ))}
                </ul>
              </div>
            )}

            {profileSwitchPreview.added_questions.length > 0 && (
              <div>
                <p className="font-medium text-slate-800">New Questions (+{profileSwitchPreview.added_questions.length}):</p>
                <ul className="list-disc pl-4 text-slate-700">
                  {profileSwitchPreview.added_questions.map((q) => (
                    <li key={q.id}>
                      [{q.priority}] {q.question}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-brand-200 pt-3 space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={handleApplyDeterministic}>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Apply Profile &amp; Checks (Preserve Evidence)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={cancelProfileSwitchPreview}
                >
                  Cancel Preview
                </Button>
              </div>

              <div className="rounded border border-slate-200 bg-white p-2.5 space-y-2">
                <label className="flex items-start gap-2 text-[11px] text-slate-700">
                  <input
                    type="checkbox"
                    checked={confirmReanalysis && acknowledgeHostedProcessing}
                    onChange={(e) => {
                      setConfirmReanalysis(e.target.checked);
                      if (e.target.checked) setAcknowledgeHostedProcessing(true);
                    }}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                  />
                  <span>
                    Optional: Confirm full hosted AI re-analysis under{" "}
                    <strong>{profileSwitchPreview.target_profile_name}</strong> (preserves client
                    replies, history, and manual brief edits).
                  </span>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!confirmReanalysis || !acknowledgeHostedProcessing || profileSwitchStatus === "loading"}
                  onClick={() => void handleReanalyze()}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Re-run Full AI Analysis
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
