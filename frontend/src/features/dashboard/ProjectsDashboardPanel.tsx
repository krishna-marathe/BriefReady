import { useMemo, useState } from "react";
import {
  Archive,
  Edit3,
  FolderKanban,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  computeProjectMetrics,
  CURRENT_DRAFT_SCHEMA_VERSION,
  getStorageOptIn,
  loadLocalDrafts,
  saveLocalDrafts,
  setStorageOptIn,
  validateAndImportProjectBackup,
  type LocalDraft,
} from "@/features/drafts/draftStorage";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ProjectLifecycleState, ProjectProfile } from "@/types/contracts";

export interface ProjectsDashboardPanelProps {
  profiles: ProjectProfile[];
  onOpenProject: () => void;
  onStartNewReview: () => void;
}

const STATE_BADGE: Record<ProjectLifecycleState, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "border-slate-200 bg-slate-100 text-slate-700" },
  clarification_pending: {
    label: "Clarification Pending",
    cls: "border-amber-200 bg-amber-100 text-amber-900",
  },
  reviewed: { label: "Reviewed", cls: "border-sky-200 bg-sky-100 text-sky-900" },
  client_approved: {
    label: "Client-Approved",
    cls: "border-emerald-200 bg-emerald-100 text-emerald-900",
  },
};

export function ProjectsDashboardPanel({
  profiles,
  onOpenProject,
  onStartNewReview,
}: ProjectsDashboardPanelProps) {
  const { resetWorkspace, setActiveProjectMeta, loadDraft } = useWorkspaceStore();

  const [optIn, setOptIn] = useState<boolean>(() => getStorageOptIn());
  const [projects, setProjects] = useState<LocalDraft[]>(() => loadLocalDrafts().drafts);
  const [search, setSearch] = useState("");
  const [filterView, setFilterView] = useState<
    "active" | "archived" | "all" | ProjectLifecycleState
  >("active");
  const [sortBy, setSortBy] = useState<"modified" | "readiness" | "name">("modified");

  const [newName, setNewName] = useState("");
  const [newClient, setNewClient] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const persist = (next: LocalDraft[]) => {
    setProjects(next);
    if (optIn) {
      saveLocalDrafts(next);
    }
  };

  const handleToggleOptIn = (checked: boolean) => {
    setStorageOptIn(checked);
    setOptIn(checked);
    if (checked) {
      saveLocalDrafts(projects);
      setStatusMsg("Local browser project storage enabled on this device.");
    } else {
      setStatusMsg("Local browser project storage paused (existing data not overwritten).");
    }
  };

  const handleCreateProject = () => {
    if (!newName.trim()) return;
    const created: LocalDraft = {
      id: `proj_${Date.now()}`,
      version: CURRENT_DRAFT_SCHEMA_VERSION,
      name: newName.trim(),
      clientLabel: newClient.trim() || undefined,
      projectCategory: newCategory || undefined,
      archived: false,
      savedAtIso: new Date().toISOString(),
      rawText: "",
      selectedProfileId: newCategory || null,
      analysisResult: null,
      editedSections: {},
      checklistState: {},
      userChecklistItems: [],
      editedQuestions: {},
      customQuestions: [],
      dismissedQuestionIds: [],
      questionDraftAnswers: {},
      clientReplies: [],
      clarificationHistory: [],
      baselines: [],
      versionSnapshots: [],
      approvalRecords: [],
      acceptanceCriteria: [],
      dismissedCriteriaIds: [],
    };
    persist([created, ...projects]);
    resetWorkspace();
    setActiveProjectMeta(created.name, created.clientLabel);
    loadDraft(created);
    setNewName("");
    setNewClient("");
    onStartNewReview();
  };

  const handleRename = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const nextName = globalThis.prompt("Enter new project name:", target.name);
    if (!nextName || !nextName.trim()) return;
    persist(
      projects.map((p) =>
        p.id === id ? { ...p, name: nextName.trim(), savedAtIso: new Date().toISOString() } : p,
      ),
    );
  };

  const handleToggleArchive = (id: string) => {
    persist(
      projects.map((p) =>
        p.id === id ? { ...p, archived: !p.archived, savedAtIso: new Date().toISOString() } : p,
      ),
    );
  };

  const handleDelete = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    if (!globalThis.confirm(`Delete project "${target.name}"? This cannot be undone.`)) {
      return;
    }
    persist(projects.filter((p) => p.id !== id));
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = validateAndImportProjectBackup(text);
    if (!res.ok) {
      setStatusMsg(`Import failed: ${res.error}`);
      return;
    }
    persist([res.project, ...projects]);
    setStatusMsg(`Imported "${res.project.name}" as a new project.`);
  };

  const visibleProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .map((p) => ({ project: p, metrics: computeProjectMetrics(p) }))
      .filter(({ project, metrics }) => {
        if (filterView === "active" && project.archived) return false;
        if (filterView === "archived" && !project.archived) return false;
        if (
          filterView !== "all" &&
          filterView !== "active" &&
          filterView !== "archived" &&
          metrics.projectState !== filterView
        ) {
          return false;
        }
        if (q) {
          const hay = `${project.name} ${project.clientLabel ?? ""} ${project.projectCategory ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.project.name.localeCompare(b.project.name);
        if (sortBy === "readiness") return b.metrics.readinessScore - a.metrics.readinessScore;
        return b.project.savedAtIso.localeCompare(a.project.savedAtIso);
      });
  }, [filterView, projects, search, sortBy]);

  return (
    <div className="space-y-6" data-testid="projects-dashboard">
      {/* Explicit Storage Consent Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={optIn}
            onChange={(e) => handleToggleOptIn(e.target.checked)}
            aria-label="Enable opt-in local browser project storage"
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
          />
          <span className="text-slate-700">
            <strong>Opt-in Local Storage:</strong> Save projects and version history in this
            browser&apos;s localStorage. BriefReady never stores project history on the server.
          </span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Import JSON Backup
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => void handleImport(e.target.files?.[0])}
          />
        </label>
      </div>

      {statusMsg && (
        <p role="status" className="rounded bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
          {statusMsg}
        </p>
      )}

      {/* Create New Project */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <FolderKanban className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Create New Project
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-4">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name (e.g., Acme Website)"
            aria-label="New project name"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
          />
          <input
            type="text"
            value={newClient}
            onChange={(e) => setNewClient(e.target.value)}
            placeholder="Client label (optional)"
            aria-label="Client label"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
          />
          <select
            aria-label="Project category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="">Auto-detect category</option>
            {profiles.map((p) => (
              <option key={p.profile_id} value={p.profile_id}>
                {p.name}
              </option>
            ))}
          </select>
          <Button type="button" size="sm" onClick={handleCreateProject} disabled={!newName.trim()}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Create &amp; Review
          </Button>
        </div>
      </section>

      {/* Search, Filter, Sort */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name, client, or category..."
            aria-label="Search projects"
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
        <select
          aria-label="Filter projects"
          value={filterView}
          onChange={(e) => setFilterView(e.target.value as typeof filterView)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="active">Active projects</option>
          <option value="archived">Archived</option>
          <option value="all">All projects</option>
          <option value="draft">Draft</option>
          <option value="clarification_pending">Clarification Pending</option>
          <option value="reviewed">Reviewed</option>
          <option value="client_approved">Client-Approved</option>
        </select>
        <select
          aria-label="Sort projects"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="modified">Last modified</option>
          <option value="readiness">Readiness score</option>
          <option value="name">Name (A-Z)</option>
        </select>
      </div>

      {/* Project Cards */}
      {visibleProjects.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          No stored projects match the current filter. Create a new project above or start a review.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibleProjects.map(({ project, metrics }) => {
            const badge = STATE_BADGE[metrics.projectState];
            return (
              <article
                key={project.id}
                className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{project.name}</h3>
                    <p className="text-[11px] text-slate-500">
                      {project.clientLabel ? `${project.clientLabel} · ` : ""}
                      {project.projectCategory ?? "General"} · v{metrics.currentVersion}
                    </p>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded bg-slate-50 p-2 text-[11px] text-slate-700">
                  <span>Confirmed: {metrics.confirmedCount}</span>
                  <span>Unclear: {metrics.unclearCount}</span>
                  <span>Missing: {metrics.missingCount}</span>
                  <span>Readiness: {metrics.readinessScore}/100</span>
                  <span>Questions: {metrics.pendingClarificationCount}</span>
                  <span>Open Items: {metrics.pendingScopeChangesCount}</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-slate-400">
                    Updated {new Date(project.savedAtIso).toLocaleDateString()}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        loadDraft(project);
                        onOpenProject();
                      }}
                    >
                      <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Open
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Rename ${project.name}`}
                      onClick={() => handleRename(project.id)}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`${project.archived ? "Unarchive" : "Archive"} ${project.name}`}
                      onClick={() => handleToggleArchive(project.id)}
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${project.name}`}
                      onClick={() => handleDelete(project.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
