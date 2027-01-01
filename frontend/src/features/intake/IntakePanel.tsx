import { useEffect, useMemo, useState } from "react";
import { ClipboardPaste, Lightbulb, RotateCcw, Send, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { runLivePreAnalysis } from "@/features/intake/livePreAnalysis";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { ProjectProfile } from "@/types/contracts";

const MAX_CHARS = 20000;
const MIN_CHARS = 5;

const EXAMPLE_REQUESTS = [
  {
    label: "3-page website + booking (vague + conditional)",
    text: "Build a modern three-page website with a contact form. Client will provide the logo. Add booking if the budget allows. No payment gateway. Need it ASAP.",
  },
  {
    label: "E-commerce storefront",
    text: "We need an online store with product catalogue, shopping cart, and Stripe checkout. Up to 50 products. Launch by 2027-04-15. No mobile app needed.",
  },
  {
    label: "Mobile app (optional offline)",
    text: "Build an iOS and Android mobile app for appointment reminders with push notifications. Offline mode is nice to have. Client will supply brand assets.",
  },
];

export interface IntakePanelProps {
  profiles: ProjectProfile[];
}

export function IntakePanel({ profiles }: IntakePanelProps) {
  const {
    rawText,
    selectedProfileId,
    acknowledgeHostedProcessing,
    status,
    setRawText,
    setSelectedProfileId,
    setAcknowledgeHostedProcessing,
    submitAnalysis,
    resetWorkspace,
  } = useWorkspaceStore();

  const charCount = rawText.length;
  const trimmedLen = rawText.trim().length;
  const [debouncedText, setDebouncedText] = useState(rawText);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedText(rawText), 120);
    return () => window.clearTimeout(timer);
  }, [rawText]);

  const liveHints = useMemo(
    () => runLivePreAnalysis(debouncedText, profiles, selectedProfileId),
    [debouncedText, profiles, selectedProfileId],
  );
  const showLiveHints =
    debouncedText.trim().length >= 5 &&
    (liveHints.vaguePhrases.length > 0 ||
      liveHints.detectedSignals.length > 0 ||
      liveHints.missingProfileDecisions.length > 0);
  const isTooShort = trimmedLen > 0 && trimmedLen < MIN_CHARS;
  const isTooLong = charCount > MAX_CHARS;
  const canSubmit =
    trimmedLen >= MIN_CHARS &&
    !isTooLong &&
    acknowledgeHostedProcessing &&
    status !== "loading";

  const handlePaste = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const clip = await navigator.clipboard.readText();
        if (clip) {
          setRawText(clip);
        }
      }
    } catch {
      // Browser permission denied; user can paste directly into textarea
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Paste Client Project Request</CardTitle>
            <CardDescription>
              Original wording is preserved verbatim. Remove unnecessary personal details or API
              keys before submitting.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void handlePaste()}>
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              Paste
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetWorkspace}
              disabled={!rawText && status === "idle"}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Example request chips */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-600">Sample requests:</span>
          {EXAMPLE_REQUESTS.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => setRawText(ex.text)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              {ex.label}
            </button>
          ))}
        </div>

        {/* Main textarea */}
        <div>
          <label htmlFor="client-request-input" className="sr-only">
            Client project request text
          </label>
          <textarea
            id="client-request-input"
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste one email or chat message from your client here..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            aria-describedby="char-counter-help"
          />
          <div
            id="char-counter-help"
            className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className={isTooShort || isTooLong ? "text-rose-700 font-medium" : "text-slate-500"}>
              {isTooShort && `Enter at least ${MIN_CHARS} characters.`}
              {isTooLong && `Exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`}
              {!isTooShort && !isTooLong && "Treated as untrusted data, never executed."}
            </span>
            <span className={isTooLong ? "font-semibold text-rose-700" : "text-slate-500"}>
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Live deterministic pre-analysis hints (zero LLM calls) */}
        {showLiveHints && (
          <section
            aria-label="Live preliminary pre-analysis hints"
            data-testid="live-pre-analysis"
            className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-xs space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Lightbulb className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                Preliminary Hints (Local Deterministic Preview — Not Verified Requirements)
              </p>
              <span className="rounded bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                Profile hint: {liveHints.inferredProfileId}
              </span>
            </div>

            {liveHints.vaguePhrases.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-amber-900">Vague wording:</span>
                {liveHints.vaguePhrases.map((v) => (
                  <span
                    key={v.phrase}
                    title={v.note}
                    className="rounded border border-amber-300 bg-amber-100/80 px-2 py-0.5 font-medium text-amber-950"
                  >
                    {v.phrase}
                  </span>
                ))}
              </div>
            )}

            {liveHints.detectedSignals.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-slate-700">Possible signals:</span>
                {liveHints.detectedSignals.map((s, idx) => (
                  <span
                    key={`${s.category}-${idx}`}
                    title={s.note}
                    className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-900"
                  >
                    {s.category}: &ldquo;{s.phrase}&rdquo;
                  </span>
                ))}
              </div>
            )}

            {liveHints.missingProfileDecisions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-slate-700">Decisions not yet mentioned:</span>
                {liveHints.missingProfileDecisions.map((m) => (
                  <span
                    key={m.key}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-slate-700"
                  >
                    {m.label} ({m.priority})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Profile selector + Consent */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="profile-select"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Project Profile
            </label>
            <select
              id="profile-select"
              value={selectedProfileId ?? ""}
              onChange={(e) => setSelectedProfileId(e.target.value || null)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            >
              <option value="">Auto-detect project type</option>
              {profiles.map((p) => (
                <option key={p.profile_id} value={p.profile_id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3">
            <input
              id="ack-hosted-ai"
              type="checkbox"
              checked={acknowledgeHostedProcessing}
              onChange={(e) => setAcknowledgeHostedProcessing(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
            />
            <label htmlFor="ack-hosted-ai" className="text-xs leading-relaxed text-slate-700">
              I acknowledge that this request text will be sent to the configured hosted AI
              provider for requirement extraction and verification, and contains no secrets.
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            Do not paste API keys, passwords, or private keys.
          </p>
          <Button
            type="button"
            onClick={() => void submitAnalysis()}
            disabled={!canSubmit}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Analyze Request
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
