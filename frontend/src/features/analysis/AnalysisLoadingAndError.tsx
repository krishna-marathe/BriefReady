import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

export function AnalysisLoadingAndError() {
  const { status, error, cancelAnalysis, submitAnalysis } = useWorkspaceStore();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (status !== "loading") {
      setElapsedSeconds(0);
      return;
    }
    const interval = globalThis.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => globalThis.clearInterval(interval);
  }, [status]);

  if (status === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col gap-3 rounded-lg border border-brand-200 bg-brand-50 p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-brand-700" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-brand-900">
              Analysing and validating your project request...
            </p>
            <p className="text-xs text-brand-700">
              Elapsed: {elapsedSeconds}s
              {elapsedSeconds >= 10 &&
                " · Free-tier backend cold starts can take up to ~50s on first request."}
            </p>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={cancelAnalysis}>
          <XCircle className="h-4 w-4" aria-hidden="true" />
          Cancel
        </Button>
      </div>
    );
  }

  if (status === "error" && error) {
    const isRelevancePrompt = error.code === "RELEVANCE_CONFIRMATION_REQUIRED";
    return (
      <div
        role="alert"
        className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                Analysis could not be completed ({error.code})
              </p>
              <p className="text-rose-800">{error.message}</p>
              {error.requestId && (
                <p className="text-xs text-rose-700">Request ID: {error.requestId}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isRelevancePrompt && (
              <Button
                type="button"
                size="sm"
                onClick={() => void submitAnalysis({ confirmRelevance: true })}
              >
                Confirm &amp; Proceed
              </Button>
            )}
            {error.retryable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void submitAnalysis()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
