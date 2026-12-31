import { useEffect } from "react";
import { Activity, AlertTriangle, Layers, RefreshCw, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePlatformStore } from "@/stores/usePlatformStore";

export function HomePage() {
  const { health, profiles, isLoading, error, loadPlatformStatus } = usePlatformStore();

  useEffect(() => {
    const controller = new AbortController();
    void loadPlatformStatus(controller.signal);
    return () => controller.abort();
  }, [loadPlatformStatus]);

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Phase 1: Foundation, Contracts & Domain Profiles
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Evidence-Grounded Project Brief Review
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              BriefReady turns one pasted client request into an editable project brief, a confirmed
              deliverables checklist, and prioritised clarification questions—without presenting
              assumptions as facts.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => void loadPlatformStatus()}
              disabled={isLoading}
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh Status
            </Button>
            <Link to="/workspace">
              <Button>Open Workspace</Button>
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
          <span className="font-medium text-slate-700">Evidence Status System:</span>
          <StatusBadge status="confirmed" />
          <StatusBadge status="unclear" />
          <StatusBadge status="missing" />
        </div>
      </section>

      <section aria-labelledby="backend-status-heading" className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle id="backend-status-heading" className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Backend Connectivity
            </CardTitle>
            <CardDescription>
              Live status from <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET /api/v1/health</code>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && (
              <p role="status" className="text-sm text-slate-600">
                Checking backend availability...
              </p>
            )}
            {!isLoading && error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium">Backend unavailable</p>
                  <p className="text-xs text-rose-700">{error}</p>
                </div>
              </div>
            )}
            {!isLoading && !error && health && (
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div className="rounded-md bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Status</dt>
                  <dd className="mt-1 font-semibold text-emerald-700 uppercase">{health.status}</dd>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Service</dt>
                  <dd className="mt-1 font-medium text-slate-900">{health.app_name}</dd>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Version</dt>
                  <dd className="mt-1 font-medium text-slate-900">{health.app_version}</dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Development State
            </CardTitle>
            <CardDescription>Honest phase boundary & scope notice</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>
              <strong>Active Phase:</strong> Phase 1 (Project Foundation, Typed Contracts & Domain
              Profiles).
            </p>
            <p>
              AI requirement extraction, deterministic evidence validation, gap detection, and
              editable brief generation are scheduled for <strong>Phases 2–4</strong>.
            </p>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="profiles-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="profiles-heading" className="text-lg font-semibold text-slate-900">
              Supported Domain Profiles ({profiles.length})
            </h2>
            <p className="text-sm text-slate-600">
              Loaded from <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET /api/v1/profiles</code>.
              Profiles guide gap detection and questions—never assumed as client facts.
            </p>
          </div>
        </div>

        {isLoading && (
          <p className="text-sm text-slate-600">Loading domain profiles...</p>
        )}

        {!isLoading && !error && profiles.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {profiles.map((profile) => (
              <Card key={profile.profile_id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm">{profile.name}</CardTitle>
                    {profile.is_fallback && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Fallback
                      </span>
                    )}
                  </div>
                  <CardDescription className="text-xs">{profile.description}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">
                  {profile.decision_fields.length} decision fields
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
