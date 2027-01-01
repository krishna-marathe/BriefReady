import { useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardPaste,
  FileUp,
  Image as ImageIcon,
  Lightbulb,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { extractDocumentText } from "@/features/intake/documentImporter";
import { CustomChecksPanel } from "@/features/intake/CustomChecksPanel";
import { evaluateInputQuality, runLivePreAnalysis } from "@/features/intake/livePreAnalysis";
import { runScreenshotOcr } from "@/features/intake/screenshotOcr";
import {
  createVoiceRecognizer,
  isVoiceDictationSupported,
  type SpeechRecognitionLike,
  type VoiceLanguageCode,
} from "@/features/intake/voiceDictation";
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
    checkConfig,
    setRawText,
    setSelectedProfileId,
    setAcknowledgeHostedProcessing,
    toggleOptionalCheck,
    addCustomCheck,
    removeCustomCheck,
    resetCheckConfigToDefaults,
    submitAnalysis,
    enterSandboxDemo,
    resetWorkspace,
  } = useWorkspaceStore();

  const [showCustomChecks, setShowCustomChecks] = useState(false);

  const charCount = rawText.length;
  const trimmedLen = rawText.trim().length;
  const [debouncedText, setDebouncedText] = useState(rawText);
  const [importMode, setImportMode] = useState<"replace" | "append">("replace");
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [ocrUncertaintyNote, setOcrUncertaintyNote] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLanguageCode>("en-IN");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognizerRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceSupported = isVoiceDictationSupported();

  const applyImportedText = (newText: string, sourceNotice: string) => {
    const merged =
      importMode === "append" && rawText.trim() ? `${rawText.trim()}\n\n${newText}` : newText;
    setRawText(merged.slice(0, MAX_CHARS));
    setImportStatus(sourceNotice);
    setImportError(null);
  };

  const handleDocumentImport = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setOcrUncertaintyNote(null);
    try {
      const res = await extractDocumentText(file, (pct, msg) =>
        setImportStatus(`${msg} (${pct}%)`),
      );
      const pageLabel = res.metadata.pageCount ? `, ${res.metadata.pageCount} page(s)` : "";
      applyImportedText(
        res.text,
        `Imported "${res.metadata.filename}" (${res.metadata.format.toUpperCase()}${pageLabel}, ${res.metadata.charCount} chars). Review before submitting.`,
      );
    } catch (err) {
      setImportStatus(null);
      setImportError(err instanceof Error ? err.message : "Document extraction failed.");
    }
  };

  const handleScreenshotOcr = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setOcrUncertaintyNote(null);
    try {
      const res = await runScreenshotOcr(file, (pct, msg) =>
        setImportStatus(`${msg} (${pct}%)`),
      );
      applyImportedText(
        `[OCR Transcript from ${res.metadata.filename} — review & correct before submitting]\n${res.rawOcrText}`,
        `OCR extracted ${res.rawOcrText.length} chars from ${res.metadata.filename} (${res.metadata.width}x${res.metadata.height}, confidence ~${res.confidence}%).`,
      );
      if (res.lowConfidence) {
        setOcrUncertaintyNote(
          `OCR confidence is low (${res.confidence}%). Carefully verify names, numbers, and dates before analyzing.`,
        );
      }
    } catch (err) {
      setImportStatus(null);
      setImportError(err instanceof Error ? err.message : "Screenshot OCR failed.");
    }
  };

  const handleToggleVoice = () => {
    if (isListening) {
      recognizerRef.current?.stop();
      setIsListening(false);
      return;
    }
    const rec = createVoiceRecognizer(voiceLang);
    if (!rec) {
      setVoiceNotice("Voice dictation is not supported in this browser.");
      return;
    }
    recognizerRef.current = rec;
    rec.onresult = (ev) => {
      const parts: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res && res[0]) parts.push(res[0].transcript);
      }
      const transcript = parts.join(" ").trim();
      if (transcript) {
        setRawText(transcript.slice(0, MAX_CHARS));
      }
    };
    rec.onerror = (ev) => {
      setVoiceNotice(`Voice recognition error: ${ev.error ?? "unknown"}`);
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);
    rec.start();
    setIsListening(true);
    setVoiceNotice(
      "Listening via browser speech recognition (may use your browser vendor's speech service). Audio is not stored.",
    );
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedText(rawText), 120);
    return () => window.clearTimeout(timer);
  }, [rawText]);

  const liveHints = useMemo(
    () => runLivePreAnalysis(debouncedText, profiles, selectedProfileId),
    [debouncedText, profiles, selectedProfileId],
  );
  const inputQuality = useMemo(() => evaluateInputQuality(debouncedText), [debouncedText]);
  const liveQualityForSubmit = useMemo(() => evaluateInputQuality(rawText), [rawText]);
  const activeProfileForChecks =
    profiles.find((p) => p.profile_id === (selectedProfileId ?? liveHints.inferredProfileId)) ??
    profiles[0];
  const showLiveHints =
    debouncedText.trim().length >= 5 &&
    inputQuality.status !== "invalid" &&
    (liveHints.vaguePhrases.length > 0 ||
      liveHints.detectedSignals.length > 0 ||
      liveHints.missingProfileDecisions.length > 0);
  const isTooShort = trimmedLen > 0 && trimmedLen < MIN_CHARS;
  const isTooLong = charCount > MAX_CHARS;
  const canSubmit =
    trimmedLen >= MIN_CHARS &&
    !isTooLong &&
    liveQualityForSubmit.status !== "invalid" &&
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={enterSandboxDemo}
              data-testid="intake-sandbox-demo-btn"
            >
              Try Sandbox Demo (Zero AI)
            </Button>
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
        <div
          aria-label="First-time user quick workflow guide"
          className="rounded-md border border-brand-100 bg-brand-50/50 px-3 py-2 text-xs text-slate-700"
        >
          <strong>Quick workflow:</strong> 1) Paste or import a client request (or open the{" "}
          <button
            type="button"
            onClick={enterSandboxDemo}
            className="font-semibold text-brand-700 underline underline-offset-2"
          >
            Interactive Sandbox Demo
          </button>
          ) &rarr; 2) Review exact evidence, readiness &amp; blockers &rarr; 3) Record client
          clarifications and export your brief.
        </div>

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

        {/* Multi-format Document Import, Screenshot OCR & Optional Voice Dictation */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (!f) return;
            if (f.type.startsWith("image/")) {
              void handleScreenshotOcr(f);
            } else {
              void handleDocumentImport(f);
            }
          }}
          className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3 text-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-slate-700">
              Drop or import TXT, PDF, DOCX, EML, Markdown, or PNG/JPEG/WebP screenshot:
            </span>
            <select
              aria-label="Import insertion mode"
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as "replace" | "append")}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
            >
              <option value="replace">Replace text</option>
              <option value="append">Append to text</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100">
              <FileUp className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
              Import Document
              <input
                type="file"
                accept=".txt,.md,.markdown,.eml,.pdf,.docx"
                className="sr-only"
                onChange={(e) => void handleDocumentImport(e.target.files?.[0])}
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100">
              <ImageIcon className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
              Screenshot OCR
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => void handleScreenshotOcr(e.target.files?.[0])}
              />
            </label>

            {voiceSupported ? (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Voice dictation language"
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as VoiceLanguageCode)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                >
                  <option value="en-IN">English (India)</option>
                  <option value="en-US">English (US)</option>
                  <option value="hi-IN">Hindi</option>
                  <option value="mr-IN">Marathi</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant={isListening ? "default" : "outline"}
                  onClick={handleToggleVoice}
                >
                  {isListening ? (
                    <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isListening ? "Stop Dictation" : "Voice Dictate"}
                </Button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Voice dictation unavailable in this browser.
              </span>
            )}
          </div>

          {importStatus && <p className="text-emerald-800 font-medium">{importStatus}</p>}
          {ocrUncertaintyNote && <p className="text-amber-800 font-medium">{ocrUncertaintyNote}</p>}
          {voiceNotice && <p className="text-slate-600">{voiceNotice}</p>}
          {importError && (
            <p role="alert" className="text-rose-700 font-medium">
              {importError}
            </p>
          )}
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

        {/* Deterministic Input Quality Detection */}
        {trimmedLen > 0 && inputQuality.status !== "valid" && inputQuality.message && (
          <div
            role="status"
            data-testid="input-quality-banner"
            className={`rounded-md border px-3 py-2 text-xs space-y-1 ${
              inputQuality.status === "invalid"
                ? "border-rose-200 bg-rose-50 text-rose-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <p className="font-semibold">{inputQuality.message}</p>
            {inputQuality.suggestion && <p>{inputQuality.suggestion}</p>}
          </div>
        )}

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

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowCustomChecks((v) => !v)}
            aria-expanded={showCustomChecks}
            className="text-xs font-medium text-brand-700 hover:text-brand-800 underline underline-offset-2"
          >
            {showCustomChecks
              ? "Hide customizable project checks"
              : "Customize project checks (budget, timeline, accessibility, custom...)"}
          </button>
          {showCustomChecks && (
            <CustomChecksPanel
              profile={activeProfileForChecks}
              checkConfig={checkConfig}
              onToggleCheck={toggleOptionalCheck}
              onAddCustomCheck={addCustomCheck}
              onRemoveCustomCheck={removeCustomCheck}
              onResetDefaults={resetCheckConfigToDefaults}
            />
          )}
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
