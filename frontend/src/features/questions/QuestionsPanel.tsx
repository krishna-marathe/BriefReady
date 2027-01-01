import { useState } from "react";
import { Check, Copy, Crosshair, Edit3, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  copyToClipboard,
  formatQuestionsByStyle,
  type QuestionCopyFormat,
} from "@/features/export/exportUtils";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, ClarificationQuestion, PriorityLevel } from "@/types/contracts";

export interface QuestionsPanelProps {
  analysis: AnalysisResult;
}

const PRIO_CLASSES: Record<string, string> = {
  P1: "bg-rose-100 text-rose-800 border-rose-200",
  P2: "bg-amber-100 text-amber-800 border-amber-200",
  P3: "bg-slate-100 text-slate-700 border-slate-200",
};

function getSuggestedOptions(question: string): string[] {
  const q = question.toLowerCase();
  if (q.includes("date") || q.includes("timeline") || q.includes("launch")) {
    return ["Within 4 weeks", "By end of next month", "Flexible / TBD"];
  }
  if (q.includes("budget") || q.includes("cost") || q.includes("price")) {
    return ["Fixed budget range", "Phased MVP first", "Flexible based on scope"];
  }
  if (q.includes("host") || q.includes("domain") || q.includes("content") || q.includes("logo")) {
    return ["Client will provide", "Builder to handle", "Shared responsibility"];
  }
  return ["Include in baseline scope", "Make optional / Phase 2", "Exclude from scope"];
}

export function QuestionsPanel({ analysis }: QuestionsPanelProps) {
  const {
    editedQuestions,
    selectedQuestionIds,
    customQuestions,
    dismissedQuestionIds,
    questionDraftAnswers,
    highlightedQuestionId,
    updateQuestionText,
    toggleQuestionSelect,
    addCustomQuestion,
    dismissQuestion,
    restoreQuestion,
    setQuestionDraftAnswer,
    selectRequirementEvidence,
  } = useWorkspaceStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showSecondary, setShowSecondary] = useState(false);
  const [showDismissed, setShowDismissed] = useState(false);
  const [copyFormat, setCopyFormat] = useState<QuestionCopyFormat>("plain");
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const [newQuestionText, setNewQuestionText] = useState("");
  const [newQuestionPrio, setNewQuestionPrio] = useState<PriorityLevel>("P2");

  const allPrimary = [...analysis.questions, ...customQuestions].filter(
    (q) => !dismissedQuestionIds.includes(q.id),
  );
  const activeSecondary = analysis.secondary_questions.filter(
    (q) => !dismissedQuestionIds.includes(q.id),
  );
  const dismissedList = [
    ...analysis.questions,
    ...analysis.secondary_questions,
    ...customQuestions,
  ].filter((q) => dismissedQuestionIds.includes(q.id));

  const handleCopyList = async (list: ClarificationQuestion[], label: string) => {
    const text = formatQuestionsByStyle(list, editedQuestions, copyFormat);
    const ok = await copyToClipboard(text);
    setCopiedMsg(ok ? `Copied ${label} (${copyFormat})!` : "Clipboard unavailable.");
    globalThis.setTimeout(() => setCopiedMsg(null), 2000);
  };

  const handleAddQuestion = () => {
    if (!newQuestionText.trim()) return;
    addCustomQuestion(newQuestionText, newQuestionPrio);
    setNewQuestionText("");
  };

  const selectedList = [...allPrimary, ...activeSecondary].filter((q) =>
    selectedQuestionIds.includes(q.id),
  );

  const renderQuestion = (q: ClarificationQuestion) => {
    const currentText = editedQuestions[q.id] ?? q.question;
    const isEditing = editingId === q.id;
    const isSelected = selectedQuestionIds.includes(q.id);
    const draftAnswer = questionDraftAnswers[q.id] ?? "";
    const suggestions = getSuggestedOptions(currentText);

    const isHighlighted = highlightedQuestionId === q.id;

    return (
      <li
        key={q.id}
        id={`question-card-${q.id}`}
        className={`rounded-lg border bg-white p-3.5 space-y-2.5 ${
          isHighlighted ? "border-brand-600 ring-2 ring-brand-600/20" : "border-slate-200"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => toggleQuestionSelect(q.id)}
              aria-label={`Select question ${q.id}`}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                PRIO_CLASSES[q.priority] ?? PRIO_CLASSES.P3
              }`}
            >
              {q.priority}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {q.linked_item_ids.map((lid) => {
                const linkedReq = analysis.requirements.find((r) => r.id === lid);
                return linkedReq ? (
                  <button
                    key={lid}
                    type="button"
                    onClick={() =>
                      selectRequirementEvidence(linkedReq.id, linkedReq.evidence_spans[0] ?? null)
                    }
                    className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-brand-700 hover:bg-brand-50"
                  >
                    <Crosshair className="h-2.5 w-2.5" aria-hidden="true" />
                    {lid}
                  </button>
                ) : (
                  <span key={lid} className="text-[10px] text-slate-400">
                    {lid}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditingId(isEditing ? null : q.id)}
              aria-label={`Edit question ${q.id}`}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              {isEditing ? "Done" : "Edit"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => dismissQuestion(q.id)}
              aria-label={`Dismiss question ${q.id}`}
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {isEditing ? (
          <textarea
            rows={2}
            value={currentText}
            onChange={(e) => updateQuestionText(q.id, e.target.value)}
            aria-label={`Question text for ${q.id}`}
            className="w-full rounded border border-slate-300 p-2 text-sm text-slate-900"
          />
        ) : (
          <p className="text-sm font-medium text-slate-900">{currentText}</p>
        )}
        <p className="text-xs text-slate-600">{q.reason}</p>

        {/* Suggested options & unconfirmed draft answer */}
        <div className="rounded-md border border-slate-100 bg-slate-50 p-2.5 space-y-2">
          <p className="text-[11px] font-medium text-slate-600">
            Suggested options / notes (unconfirmed until verified client reply):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setQuestionDraftAnswer(q.id, opt)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                  draftAnswer === opt
                    ? "border-brand-600 bg-brand-50 font-medium text-brand-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {opt}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setQuestionDraftAnswer(q.id, "Not sure / Still unresolved")}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                draftAnswer === "Not sure / Still unresolved"
                  ? "border-amber-600 bg-amber-50 font-medium text-amber-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              Not sure / Still unresolved
            </button>
          </div>
          <input
            type="text"
            value={draftAnswer}
            onChange={(e) => setQuestionDraftAnswer(q.id, e.target.value)}
            placeholder="Custom note or expected answer (stays unconfirmed)..."
            aria-label={`Draft answer note for ${q.id}`}
            className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400"
          />
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {/* Copy controls with format selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Copy format"
            value={copyFormat}
            onChange={(e) => setCopyFormat(e.target.value as QuestionCopyFormat)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800"
          >
            <option value="plain">Plain text</option>
            <option value="email">Professional email</option>
            <option value="whatsapp">WhatsApp-friendly</option>
            <option value="checklist">Prioritized checklist</option>
          </select>

          <Button
            type="button"
            size="sm"
            onClick={() => void handleCopyList(allPrimary, "primary questions")}
            disabled={allPrimary.length === 0}
          >
            {copiedMsg ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            Copy All Primary ({allPrimary.length})
          </Button>

          {selectedList.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyList(selectedList, "selected questions")}
            >
              Copy Selected ({selectedList.length})
            </Button>
          )}
        </div>

        {copiedMsg && (
          <span role="status" className="text-xs font-medium text-emerald-700">
            {copiedMsg}
          </span>
        )}
      </div>

      {/* Add custom question */}
      <div className="flex flex-wrap gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
        <select
          aria-label="New question priority"
          value={newQuestionPrio}
          onChange={(e) => setNewQuestionPrio(e.target.value as PriorityLevel)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
        >
          <option value="P1">P1</option>
          <option value="P2">P2</option>
          <option value="P3">P3</option>
        </select>
        <input
          type="text"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
          placeholder="Add a custom clarification question..."
          aria-label="Add custom clarification question"
          className="min-w-[180px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleAddQuestion}
          disabled={!newQuestionText.trim()}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </Button>
      </div>

      {allPrimary.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          No active clarification questions remaining.
        </p>
      ) : (
        <ul className="space-y-2.5">{allPrimary.map(renderQuestion)}</ul>
      )}

      {activeSecondary.length > 0 && (
        <div className="space-y-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowSecondary((v) => !v)}
          >
            {showSecondary ? "Hide" : "Show"} Secondary Questions ({activeSecondary.length})
          </Button>
          {showSecondary && <ul className="space-y-2.5">{activeSecondary.map(renderQuestion)}</ul>}
        </div>
      )}

      {dismissedList.length > 0 && (
        <div className="space-y-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowDismissed((v) => !v)}
          >
            {showDismissed ? "Hide" : "Show"} Dismissed ({dismissedList.length})
          </Button>
          {showDismissed && (
            <ul className="space-y-1.5">
              {dismissedList.map((q) => (
                <li
                  key={q.id}
                  className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
                >
                  <span className="truncate">{editedQuestions[q.id] ?? q.question}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => restoreQuestion(q.id)}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
