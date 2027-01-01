import { useState } from "react";
import { Plus, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  OPTIONAL_CHECKS_CATALOG,
  type OptionalCheckDefinition,
} from "@/features/intake/customChecksCatalog";
import type { PriorityLevel, ProjectCheckConfig, ProjectProfile } from "@/types/contracts";

export interface CustomChecksPanelProps {
  profile: ProjectProfile | undefined;
  checkConfig: ProjectCheckConfig;
  onToggleCheck: (key: string, currentlyEnabled: boolean) => void;
  onAddCustomCheck: (label: string, description: string, priority: PriorityLevel) => void;
  onRemoveCustomCheck: (key: string) => void;
  onResetDefaults: () => void;
  compact?: boolean;
}

export function CustomChecksPanel({
  profile,
  checkConfig,
  onToggleCheck,
  onAddCustomCheck,
  onRemoveCustomCheck,
  onResetDefaults,
  compact = false,
}: CustomChecksPanelProps) {
  const [customLabel, setCustomLabel] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customPriority, setCustomPriority] = useState<PriorityLevel>("P2");

  const profileDefaults = new Set(
    (profile?.decision_fields ?? []).filter((f) => f.applicable_by_default).map((f) => f.key),
  );

  const isCheckEnabled = (item: OptionalCheckDefinition): boolean => {
    if (item.essential) return true;
    if (checkConfig.disabled_checks.includes(item.key)) return false;
    if (checkConfig.enabled_checks.includes(item.key)) return true;
    return profileDefaults.has(item.key);
  };

  const handleAddCustom = () => {
    const label = customLabel.trim();
    if (!label) return;
    onAddCustomCheck(
      label,
      customDesc.trim() || `Project-specific decision check for ${label}.`,
      customPriority,
    );
    setCustomLabel("");
    setCustomDesc("");
    setCustomPriority("P2");
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-4 w-4 text-brand-700" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-900">
            Customizable Project Checks
            {profile ? ` (${profile.name} defaults)` : ""}
          </span>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onResetDefaults}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset to profile defaults
        </Button>
      </div>

      <p className="text-[11px] text-slate-600">
        Enable relevant checks to surface missing decisions and questions when unresolved. Essential
        problem-statement checks remain active.
      </p>

      <div className={`grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {OPTIONAL_CHECKS_CATALOG.map((item) => {
          const enabled = isCheckEnabled(item);
          return (
            <label
              key={item.key}
              className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                enabled
                  ? "border-brand-200 bg-white text-slate-900"
                  : "border-slate-200 bg-slate-100/60 text-slate-600"
              }`}
            >
              <input
                type="checkbox"
                checked={enabled}
                disabled={item.essential}
                onChange={() => onToggleCheck(item.key, enabled)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
              />
              <span>
                <span className="font-medium block">{item.label}</span>
                <span className="text-[11px] text-slate-500">{item.description}</span>
              </span>
            </label>
          );
        })}
      </div>

      {/* Custom project-specific checks */}
      <div className="border-t border-slate-200 pt-3 space-y-2">
        <p className="text-xs font-medium text-slate-800">Project-specific custom decisions</p>
        {checkConfig.custom_checks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {checkConfig.custom_checks.map((cc) => (
              <span
                key={cc.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white px-2.5 py-1 text-xs text-slate-800"
              >
                <span className="rounded bg-slate-800 px-1 py-0.5 text-[10px] font-semibold text-white">
                  {cc.priority}
                </span>
                <span>{cc.label}</span>
                <button
                  type="button"
                  onClick={() => onRemoveCustomCheck(cc.key)}
                  aria-label={`Remove custom check ${cc.label}`}
                  className="text-slate-400 hover:text-rose-700"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="Custom check (e.g., Multi-currency tax rules)"
            aria-label="Custom check label"
            className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
          <input
            type="text"
            value={customDesc}
            onChange={(e) => setCustomDesc(e.target.value)}
            placeholder="Optional reason / question context"
            aria-label="Custom check description"
            className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
          <select
            aria-label="Custom check priority"
            value={customPriority}
            onChange={(e) => setCustomPriority(e.target.value as PriorityLevel)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800"
          >
            <option value="P1">P1</option>
            <option value="P2">P2</option>
            <option value="P3">P3</option>
          </select>
          <Button type="button" variant="outline" size="sm" onClick={handleAddCustom} disabled={!customLabel.trim()}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Check
          </Button>
        </div>
      </div>
    </div>
  );
}
