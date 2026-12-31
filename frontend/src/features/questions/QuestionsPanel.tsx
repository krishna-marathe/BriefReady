import { useState } from "react";
import { Check, Copy, Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyToClipboard, formatQuestionsText } from "@/features/export/exportUtils";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import type { AnalysisResult, ClarificationQuestion } from "@/types/contracts";

export interface QuestionsPanelProps {
  analysis: AnalysisResult;
}

const PRIO_CLASSES: Record<string, string> = {
  P1: "bg-rose-100 text-rose-800 border-rose-200",
  P2: "bg-amber-100 text-amber-800 border-amber-200",
  P3: "bg-slate-100 text-slate-700 border-slate-200",
};

export function QuestionsPanel({ analysis }: QuestionsPanelProps) {
  const { editedQuestions, selectedQuestionIds, updateQuestionText, toggleQuestionSelect } =
    useWorkspaceStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showSecondary, setShowSecondary] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const handleCopyList = async (list: ClarificationQuestion[], label: string) => {
    const text = formatQuestionsText(list, editedQuestions);
    const ok = await copyToClipboard(text);
    setCopiedMsg(ok ? `Copied ${label}!` : "Clipboard unavailable.");
    globalThis.setTimeout(() => setCopiedMsg(null), 2000);
  };

  const selectedList = [...analysis.questions, ...analysis.secondary_questions].filter((q) =>
    selectedQuestionIds.includes(q.id),
  );

  const renderQuestion = (q: ClarificationQuestion) => {
    const currentText = editedQuestions[q.id] ?? q.question;
    const isEditing = editingId === q.id;
    const isSelected = selectedQuestionIds.includes(q.id);

    return (
      <li key={q.id} className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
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
            <span className="text-[11px] text-slate-400">
              Links: {q.linked_item_ids.join(", ")}
            </span>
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
              onClick={() => void handleCopyList([q], "question")}
              aria-label={`Copy question ${q.id}`}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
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
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => void handleCopyList(analysis.questions, "primary questions")}
            disabled={analysis.questions.length === 0}
          >
            {copiedMsg ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            Copy All Primary ({analysis.questions.length})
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

      {analysis.questions.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          No critical clarification questions generated.
        </p>
      ) : (
        <ul className="space-y-2.5">{analysis.questions.map(renderQuestion)}</ul>
      )}

      {analysis.secondary_questions.length > 0 && (
        <div className="space-y-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowSecondary((v) => !v)}
          >
            {showSecondary ? "Hide" : "Show"} Secondary Questions (
            {analysis.secondary_questions.length})
          </Button>
          {showSecondary && (
            <ul className="space-y-2.5">{analysis.secondary_questions.map(renderQuestion)}</ul>
          )}
        </div>
      )}
    </div>
  );
}
