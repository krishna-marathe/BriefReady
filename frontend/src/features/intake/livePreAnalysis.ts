import type { ProjectProfile } from "@/types/contracts";

export type InputQualityStatus = "valid" | "warning" | "invalid";

export interface InputQualityReport {
  status: InputQualityStatus;
  category:
    | "empty"
    | "too_short"
    | "repeated_characters"
    | "placeholder_text"
    | "greeting_only"
    | "keyboard_mash"
    | "insufficient_context"
    | "brief_request"
    | "valid";
  message: string | null;
  suggestion: string | null;
}

const TECH_ALLOWLIST = new Set([
  "https",
  "http",
  "localhost",
  "postgresql",
  "graphql",
  "html",
  "css",
  "scss",
  "jsx",
  "tsx",
  "pdf",
  "docx",
  "api",
  "sdk",
  "jwt",
  "oauth",
  "mvp",
  "ui",
  "ux",
  "ios",
  "crm",
  "erp",
  "saas",
  "b2b",
  "b2c",
  "cms",
  "lms",
  "pos",
  "sso",
  "crud",
  "rbac",
  "sql",
  "nosql",
  "grpc",
  "nextjs",
  "fastapi",
  "typescript",
  "javascript",
]);

const PLACEHOLDER_EXACT = new Set([
  "test",
  "testing",
  "testing 123",
  "test 123",
  "sample",
  "sample text",
  "placeholder",
  "insert text here",
  "enter text here",
  "todo",
  "tbd",
  "foo bar",
  "foobar",
  "asdf",
  "12345",
  "123456",
  "none",
  "n/a",
  "na",
]);

const GREETING_WORDS = new Set([
  "hi",
  "hello",
  "hey",
  "helo",
  "hii",
  "hiii",
  "good",
  "morning",
  "afternoon",
  "evening",
  "night",
  "namaste",
  "namaskar",
  "greetings",
  "sir",
  "madam",
  "team",
  "there",
  "how",
  "are",
  "you",
  "bro",
  "dear",
]);

const KEYBOARD_RUNS = ["qwerty", "asdfg", "zxcvb", "qwertz", "azerty", "asdfjkl", "hjkl", "yuiop"];

const PROJECT_HINT_WORDS = [
  "build",
  "create",
  "develop",
  "design",
  "make",
  "need",
  "want",
  "website",
  "web",
  "app",
  "application",
  "store",
  "shop",
  "ecommerce",
  "e-commerce",
  "page",
  "portal",
  "dashboard",
  "logo",
  "brand",
  "software",
  "api",
  "script",
  "campaign",
  "redesign",
  "feature",
  "booking",
  "project",
  "platform",
  "system",
  "mvp",
  "mobile",
  "ios",
  "android",
  "saas",
  "crm",
  "erp",
  "cms",
  "lms",
  "pos",
  "sso",
  "chatbot",
  "landing",
  "storefront",
  "chahiye",
  "banana",
  "banwana",
  "banvani",
  "karwana",
  "banao",
  "dukaan",
  "वेबसाइट",
  "अॅप",
  "ॲप",
  "बनवा",
  "बनवायची",
  "हवी",
  "पाहिजे",
  "डिझाइन",
  "डिजाइन",
  "लोगो",
  "दुकान",
  "प्रोजेक्ट",
  "सॉफ्टवेअर",
  "पोर्टल",
];

function isAsciiText(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 127) return false;
  }
  return true;
}

function hasProjectHint(stripped: string, lowered: string): boolean {
  for (const hint of PROJECT_HINT_WORDS) {
    if (isAsciiText(hint)) {
      const re = new RegExp(`\\b${hint.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i");
      if (re.test(lowered)) return true;
    } else if (stripped.includes(hint)) {
      return true;
    }
  }
  return false;
}

/**
 * Lightweight deterministic input quality check.
 * Blocks clearly invalid input locally before calling hosted AI, while treating
 * uncertain cases (e.g., unfamiliar languages, project names, brief requests) as warnings.
 */
export function evaluateInputQuality(rawText: string): InputQualityReport {
  const stripped = rawText.trim();
  if (!stripped) {
    return {
      status: "invalid",
      category: "empty",
      message: "Project request cannot be empty or whitespace-only.",
      suggestion:
        "Paste the client's email, chat message, or project notes describing what needs to be built.",
    };
  }

  const words = stripped.match(/[\p{L}\p{N}]+/gu) ?? [];
  const wordCount = words.length;
  if (stripped.length < 5 || wordCount === 0) {
    return {
      status: "invalid",
      category: "too_short",
      message: "Project request is too short to contain meaningful text.",
      suggestion: "Describe at least the deliverable or goal (e.g., 'Build a 3-page website').",
    };
  }

  const lowered = stripped.toLowerCase();
  const compactNoSpace = lowered.replace(/\s+/g, "");
  const uniqueChars = new Set(compactNoSpace).size;
  if (/(.)\1{14,}/.test(stripped) || (compactNoSpace.length >= 8 && uniqueChars <= 2)) {
    return {
      status: "invalid",
      category: "repeated_characters",
      message: "Input appears to contain meaningless repeated characters.",
      suggestion: "Replace repeated characters with an actual client project request.",
    };
  }

  if (wordCount >= 8 && new Set(words.map((w) => w.toLowerCase())).size <= 1) {
    return {
      status: "invalid",
      category: "placeholder_text",
      message: "Input appears to be repetitive placeholder text.",
      suggestion: "Paste a real project description instead of repeated placeholder words.",
    };
  }

  const normalizedPhrase = words.map((w) => w.toLowerCase()).join(" ");
  if ((wordCount <= 6 && PLACEHOLDER_EXACT.has(normalizedPhrase)) || lowered.startsWith("lorem ipsum")) {
    return {
      status: "invalid",
      category: "placeholder_text",
      message: "Input appears to be placeholder or test text without project requirements.",
      suggestion: "Replace placeholder text with actual client deliverables, features, or goals.",
    };
  }

  const hasHint = hasProjectHint(stripped, lowered);
  if (!hasHint && wordCount <= 6 && words.every((w) => GREETING_WORDS.has(w.toLowerCase()))) {
    return {
      status: "invalid",
      category: "greeting_only",
      message: "Input looks like a greeting without any project requirements.",
      suggestion: "Add what the client wants built, designed, or delivered after the greeting.",
    };
  }

  const isAscii = isAsciiText(stripped);
  if (!hasHint && isAscii) {
    const compactLetters = lowered.replace(/[^a-z]/g, "");
    const isRun = wordCount <= 4 && KEYBOARD_RUNS.some((r) => compactLetters.includes(r));
    const isConsonantMash =
      wordCount <= 3 &&
      words.some((w) => !TECH_ALLOWLIST.has(w.toLowerCase()) && /^[bcdfghjklmnpqrstvwxz]{7,}$/i.test(w));
    if (isRun || isConsonantMash) {
      return {
        status: "invalid",
        category: "keyboard_mash",
        message: "Input looks like accidental keyboard typing rather than a project request.",
        suggestion: "Enter a valid project description in any language.",
      };
    }
  }

  if (!hasHint) {
    return {
      status: "warning",
      category: "insufficient_context",
      message: "This text does not clearly mention a deliverable or build request.",
      suggestion:
        "If this is a project name or another language, you can still analyze it after confirming relevance.",
    };
  }

  if (wordCount < 6) {
    return {
      status: "warning",
      category: "brief_request",
      message: "Very brief request — key project decisions may be missing.",
      suggestion: "You can analyze now, or add features, timeline, or budget if known.",
    };
  }

  return { status: "valid", category: "valid", message: null, suggestion: null };
}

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
