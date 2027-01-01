import type { ProjectProfile } from "@/types/contracts";

export interface LiveHintSignal {
  category: "ambiguity" | "date" | "constraint" | "responsibility";
  phrase: string;
  note: string;
}

export interface LivePreAnalysisResult {
  vaguePhrases: LiveHintSignal[];
  detectedSignals: LiveHintSignal[];
  missingProfileDecisions: Array<{ key: string; label: string; priority: string }>;
  inferredProfileId: string;
}

const VAGUE_TERMS: Array<{ pattern: RegExp; note: string; allowlist?: RegExp }> = [
  { pattern: /\b(modern|clean|sleek|beautiful|attractive|premium|professional|minimalist|achha|accha|sundar|badhiya|chhaan)\b|(?:आकर्षक|सुंदर|छान|चांगले|अच्छा)/gi, note: "Subjective design adjective—needs visual or functional examples." },
  { pattern: /\b(fast|scalable|secure|user-friendly|seamless|robust)\b/gi, note: "Vague quality/performance term—specify measurable targets.", allowlist: /\bfastapi\b/i },
  { pattern: /\b(asap|quickly|soon|urgent(?:ly)?|right away|jaldi|lavkar|turant)\b|(?:लवकर|जल्दी|तुरंत)/gi, note: "Vague timeline wording—replace with a target date or milestone." },
  { pattern: /\b(few|several|some|many|various|etc\.?|kuch|thoda|bahut)\b|(?:काही|थोडे|खूप|कुछ)/gi, note: "Vague quantity—specify exact counts or bounds." },
  { pattern: /\b(like the existing|similar to|same as discussed)\b/gi, note: "Unresolved external reference—attach links or exact specs." },
];

const DATE_PATTERNS = [
  /\b\d{4}-\d{2}-\d{2}\b/g,
  /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?\b/gi,
  /\b(?:within|in)\s+\d+\s+(?:days?|weeks?|months?)\b/gi,
];

const CONSTRAINT_PATTERNS = [
  /\b(?:no|without|exclude|excluding|outside scope)\s+[a-z][a-z0-9\s-]{2,30}/gi,
  /(?:\$|₹|€|usd|inr|eur)\s*\d[\d,]*(?:\.\d+)?/gi,
  /\bup to\s+\d+\s+[a-z]+/gi,
  /\bif\s+(?:the\s+)?(?:budget|time|approval)\s+allows\b/gi,
];

const RESPONSIBILITY_PATTERNS = [
  /\b(?:client|we|you|developer|team)\s+(?:will|must|shall)\s+(?:provide|supply|handle|manage|host)\b/gi,
];

const PROFILE_KEYWORDS: Array<{ id: string; pattern: RegExp }> = [
  { id: "ecommerce", pattern: /\b(e-?commerce|cart|checkout|catalog|catalogue|products|stripe|shop)\b/i },
  { id: "mobile_app", pattern: /\b(ios|android|mobile app|push notifications|app store)\b/i },
  { id: "ui_ux_design", pattern: /\b(logo|brand identity|branding|figma|wireframe|ui\/ux)\b/i },
  { id: "web_app", pattern: /\b(saas|dashboard|login|authentication|multi-tenant|api)\b/i },
  { id: "website", pattern: /\b(website|landing page|contact form|pages)\b/i },
];

const FIELD_COVERAGE_HINTS: Record<string, RegExp> = {
  required_pages: /\b(\d+|one|two|three|four|five|ten)\s+pages?\b|\b(home|about|contact|landing)\s+page\b/i,
  functional_features: /\b(form|booking|search|login|dashboard|cart|checkout|chat|notifications?)\b/i,
  content_ownership: /\b(client|we|you|developer)\s+(?:will|must|shall)\s+(?:provide|supply)\b|\bcontent\b/i,
  design_requirements: /\b(design|logo|brand|theme|figma|wireframe|modern|minimalist)\b/i,
  timeline: /\b(\d{4}-\d{2}-\d{2}|weeks?|months?|days?|deadline|launch|asap|by\s+[a-z]+)\b/i,
  budget: /\b(budget|cost|price|\$|₹|€|usd|inr)\b/i,
  hosting: /\b(host|hosting|vercel|render|aws|domain|deploy)\b/i,
  acceptance_criteria: /\b(acceptance|sign-?off|criteria|definition of done|qa)\b/i,
  product_catalogue: /\b(product|catalogue|catalog|sku|inventory)\b/i,
  checkout_workflow: /\b(checkout|cart|order)\b/i,
  payment_requirements: /\b(payment|stripe|paypal|gateway|billing)\b/i,
  platforms: /\b(ios|android|cross-platform|web)\b/i,
};

/**
 * Instant client-side deterministic pre-analysis while typing.
 * Never calls any hosted LLM and labels all outputs as preliminary hints.
 */
export function runLivePreAnalysis(
  rawText: string,
  profiles: ProjectProfile[],
  selectedProfileId: string | null,
): LivePreAnalysisResult {
  const trimmed = rawText.trim();
  if (trimmed.length < 3) {
    return {
      vaguePhrases: [],
      detectedSignals: [],
      missingProfileDecisions: [],
      inferredProfileId: selectedProfileId ?? "general",
    };
  }

  const vaguePhrases: LiveHintSignal[] = [];
  const seenVague = new Set<string>();
  for (const rule of VAGUE_TERMS) {
    const matches = rawText.matchAll(rule.pattern);
    for (const m of matches) {
      const phrase = m[0];
      const idx = m.index ?? 0;
      const contextSlice = rawText.slice(Math.max(0, idx - 2), Math.min(rawText.length, idx + 12));
      if (rule.allowlist && rule.allowlist.test(contextSlice)) {
        continue;
      }
      const key = phrase.toLowerCase();
      if (!seenVague.has(key)) {
        seenVague.add(key);
        vaguePhrases.push({ category: "ambiguity", phrase, note: rule.note });
      }
    }
  }

  const detectedSignals: LiveHintSignal[] = [];
  const addSignals = (patterns: RegExp[], category: LiveHintSignal["category"], note: string) => {
    const seen = new Set<string>();
    for (const re of patterns) {
      for (const m of rawText.matchAll(re)) {
        const phrase = m[0].trim();
        const key = `${category}:${phrase.toLowerCase()}`;
        if (phrase && !seen.has(key)) {
          seen.add(key);
          detectedSignals.push({ category, phrase, note });
        }
      }
    }
  };

  addSignals(DATE_PATTERNS, "date", "Possible timeline or date reference");
  addSignals(CONSTRAINT_PATTERNS, "constraint", "Possible constraint, budget, exclusion, or condition");
  addSignals(RESPONSIBILITY_PATTERNS, "responsibility", "Possible ownership or responsibility statement");

  let inferredId = selectedProfileId ?? "general";
  if (!selectedProfileId) {
    for (const pk of PROFILE_KEYWORDS) {
      if (pk.pattern.test(rawText)) {
        inferredId = pk.id;
        break;
      }
    }
  }

  const activeProfile =
    profiles.find((p) => p.profile_id === inferredId) ??
    profiles.find((p) => p.is_fallback) ??
    profiles[0];

  const missingProfileDecisions: Array<{ key: string; label: string; priority: string }> = [];
  if (activeProfile) {
    for (const field of activeProfile.decision_fields) {
      if (!field.applicable_by_default) continue;
      const hintRe = FIELD_COVERAGE_HINTS[field.key];
      if (!hintRe || !hintRe.test(rawText)) {
        missingProfileDecisions.push({
          key: field.key,
          label: field.label,
          priority: field.priority,
        });
      }
    }
  }

  return {
    vaguePhrases: vaguePhrases.slice(0, 8),
    detectedSignals: detectedSignals.slice(0, 8),
    missingProfileDecisions: missingProfileDecisions.slice(0, 6),
    inferredProfileId: inferredId,
  };
}
