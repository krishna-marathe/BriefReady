import type { EvidenceSpan, Requirement } from "@/types/contracts";

export interface HighlightedSegment {
  key: string;
  text: string;
  startOffset: number;
  endOffset: number;
  classification: "confirmed" | "unclear" | "none";
  isActive: boolean;
  requirementIds: string[];
  spanKey: string | null;
}

export function makeEvidenceKey(span: Pick<EvidenceSpan, "start_offset" | "end_offset">): string {
  return `${span.start_offset}:${span.end_offset}`;
}

interface VerifiedSpanEntry {
  start: number;
  end: number;
  classification: "confirmed" | "unclear";
  reqId: string;
  spanKey: string;
  isActive: boolean;
}

/**
 * Split immutable rawText into non-overlapping Unicode code-point intervals
 * anchored to verified EvidenceSpan offsets. Never fabricates offsets.
 */
export function buildHighlightedSegments(
  rawText: string,
  requirements: Requirement[],
  selectedRequirementId: string | null,
  activeEvidenceKey: string | null,
): HighlightedSegment[] {
  if (!rawText) return [];
  const codePoints = Array.from(rawText);
  const totalCp = codePoints.length;

  const entries: VerifiedSpanEntry[] = [];
  for (const req of requirements) {
    if (req.classification !== "confirmed" && req.classification !== "unclear") {
      continue;
    }
    for (const span of req.evidence_spans) {
      if (!span.verified) continue;
      if (span.start_offset < 0 || span.end_offset <= span.start_offset || span.end_offset > totalCp) {
        continue;
      }
      const slice = codePoints.slice(span.start_offset, span.end_offset).join("");
      if (slice !== span.quote) {
        continue;
      }
      const spanKey = makeEvidenceKey(span);
      const isActive =
        (activeEvidenceKey !== null && activeEvidenceKey === spanKey) ||
        (activeEvidenceKey === null && selectedRequirementId === req.id);
      entries.push({
        start: span.start_offset,
        end: span.end_offset,
        classification: req.classification,
        reqId: req.id,
        spanKey,
        isActive,
      });
    }
  }

  if (entries.length === 0) {
    return [
      {
        key: `0:${totalCp}`,
        text: rawText,
        startOffset: 0,
        endOffset: totalCp,
        classification: "none",
        isActive: false,
        requirementIds: [],
        spanKey: null,
      },
    ];
  }

  const boundaries = new Set<number>([0, totalCp]);
  for (const e of entries) {
    boundaries.add(e.start);
    boundaries.add(e.end);
  }
  const sortedBounds = Array.from(boundaries).sort((a, b) => a - b);

  const segments: HighlightedSegment[] = [];
  for (let i = 0; i < sortedBounds.length - 1; i++) {
    const start = sortedBounds[i];
    const end = sortedBounds[i + 1];
    if (start === undefined || end === undefined || start >= end) continue;

    const covering = entries.filter((e) => e.start <= start && e.end >= end);
    const text = codePoints.slice(start, end).join("");

    if (covering.length === 0) {
      segments.push({
        key: `${start}:${end}`,
        text,
        startOffset: start,
        endOffset: end,
        classification: "none",
        isActive: false,
        requirementIds: [],
        spanKey: null,
      });
      continue;
    }

    const hasActive = covering.some((e) => e.isActive);
    const hasUnclear = covering.some((e) => e.classification === "unclear");
    const classification: "confirmed" | "unclear" = hasUnclear ? "unclear" : "confirmed";
    const reqIds = Array.from(new Set(covering.map((e) => e.reqId)));
    const primarySpanKey =
      covering.find((e) => e.isActive)?.spanKey ?? covering[0]?.spanKey ?? null;

    segments.push({
      key: `${start}:${end}`,
      text,
      startOffset: start,
      endOffset: end,
      classification,
      isActive: hasActive,
      requirementIds: reqIds,
      spanKey: primarySpanKey,
    });
  }

  return segments;
}
