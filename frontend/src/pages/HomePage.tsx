import { useEffect } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileSearch,
  Lock,
  MessageSquareMore,
  ShieldCheck,
} from "lucide-react";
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
    <div className="space-y-10">
      {/* Hero */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              No account required · Standalone review
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Turn vague client requests into evidence-grounded project briefs.
            </h1>
            <p className="text-base leading-relaxed text-slate-600">
              Paste one informal chat or email request. BriefReady separates{" "}
              <strong className="font-semibold text-slate-800">Confirmed</strong> requirements from{" "}
              <strong className="font-semibold text-slate-800">Unclear</strong> wording and{" "}
              <strong className="font-semibold text-slate-800">Missing</strong> decisions—quoting
              the original request and marking unresolved fields as{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">To be confirmed</code>.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/workspace">
                <Button size="lg">
                  Start a project review
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/help">
                <Button variant="outline" size="lg">
                  How classification works
                </Button>
              </Link>
            </div>
          </div>

          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Illustrative Example (Static Preview)
            </p>
            <p className="mt-2 rounded border border-slate-200 bg-white p-3 italic text-slate-700">
              &ldquo;Build a modern website with booking functionality. Need it ASAP.&rdquo;
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-700">
              <li className="flex items-center justify-between gap-2">
                <span>Website &amp; booking requested</span>
                <StatusBadge status="confirmed" />
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>&ldquo;Modern&rdquo; design &amp; &ldquo;ASAP&rdquo; deadline</span>
                <StatusBadge status="unclear" />
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>Page count, content ownership, acceptance criteria</span>
                <StatusBadge status="missing" />
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-it-works-heading" className="space-y-4">
        <h2 id="how-it-works-heading" className="text-xl font-semibold text-slate-900">
          How BriefReady Works
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <FileSearch className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <CardTitle className="pt-1">1. Paste &amp; Validate Evidence</CardTitle>
              <CardDescription>
                Original client wording is preserved verbatim. Every Confirmed or Unclear item must
                cite an exact source quotation.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <ClipboardList className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <CardTitle className="pt-1">2. Review Brief &amp; Checklist</CardTitle>
              <CardDescription>
                Confirmed requirements populate an editable brief and deliverables checklist.
                Unresolved details stay marked &ldquo;To be confirmed&rdquo;.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <MessageSquareMore className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <CardTitle className="pt-1">3. Copy Prioritised Questions</CardTitle>
              <CardDescription>
                Focus client follow-ups on P1/P2/P3 open decisions before committing to scope, cost,
                or delivery dates.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      {/* Privacy & Backend Status */}
      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Privacy &amp; Human Review
            </CardTitle>
            <CardDescription>Transparent AI boundaries by design</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>
              BriefReady checks pasted text for potential credentials before sending it to the
              configured hosted AI provider and requires explicit acknowledgment first.
            </p>
            <p>
              No server-side request history is stored by default. Final scope approval always
              remains a human decision.{" "}
              <Link to="/privacy" className="font-medium text-brand-700 underline">
                Read privacy details
              </Link>
              .
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Backend Connectivity
            </CardTitle>
            <CardDescription>
              Live status from{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET /api/v1/health</code>{" "}
              &amp;{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET /api/v1/profiles</code>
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
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-emerald-700 font-medium">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {health.app_name} v{health.app_version} ({health.status.toUpperCase()})
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {profiles.length} domain profiles loaded:{" "}
                  {profiles.map((p) => p.name).join(", ")}.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
