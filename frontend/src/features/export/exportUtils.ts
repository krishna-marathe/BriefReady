import type { EditedBriefSection, UserChecklistItem } from "@/features/drafts/draftStorage";
import type { AnalysisResult, ClarificationQuestion } from "@/types/contracts";

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function formatBriefMarkdown(
  analysis: AnalysisResult,
  editedSections: Record<string, EditedBriefSection>,
): string {
  const lines: string[] = [
    "# Project Brief",
    "",
    `**Project Type:** ${analysis.project_context.profile_name}`,
    `**Readiness:** ${analysis.readiness.level}`,
    "",
    "## Overview",
    analysis.brief.overview,
    "",
  ];

  for (const sec of analysis.brief.sections) {
    const edited = editedSections[sec.key];
    const title = edited?.isEdited ? `${edited.title} [User Edited]` : sec.title;
    const content = edited ? edited.content : sec.content;
    lines.push(`## ${title}`);
    lines.push(content);
    lines.push("");
  }

  return lines.join("\n").trim();
}

export function formatChecklistText(
  analysis: AnalysisResult,
  checklistState: Record<string, boolean>,
  userItems: UserChecklistItem[],
): string {
  const lines: string[] = ["# Confirmed Deliverables Checklist", ""];
  for (const item of analysis.deliverables_checklist) {
    const checked = checklistState[item.id] ?? item.checked;
    lines.push(`- [${checked ? "x" : " "}] ${item.label}`);
  }
  if (userItems.length > 0) {
    lines.push("", "## User-Added Items");
    for (const u of userItems) {
      lines.push(`- [${u.checked ? "x" : " "}] ${u.label} (User-added)`);
    }
  }
  return lines.join("\n");
}

export function formatQuestionsText(
  questions: ClarificationQuestion[],
  editedQuestions: Record<string, string>,
): string {
  return questions
    .map((q, idx) => {
      const text = editedQuestions[q.id] ?? q.question;
      return `${idx + 1}. [${q.priority}] ${text}`;
    })
    .join("\n");
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
