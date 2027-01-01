# Feature Catalog — BriefReady

This document maps BriefReady's **8 core functional modules** and **advanced capabilities** to their tier (`A`–`E`), inputs, outputs, and behavioral rules.

---

## 1. Core Functional Modules (Tiers A & B)

### Module 01: Request Intake & Context Detection
- **Tier**: A + B
- **Purpose**: Capture one pasted client request, preserve its exact text, validate input quality, warn on potential PII, and select the matching project profile.
- **Inputs**: Raw pasted string (`raw_text`), optional user-selected `profile_id` override.
- **Behaviors**:
  - Reject empty, whitespace-only, or excessively short/oversized inputs with clear validation messages.
  - Preserve `raw_text` immutably; normalize line endings (`\r\n` → `\n`) only for offset indexing while keeping exact character mapping.
  - Run lightweight client/server regex scan for emails, phone numbers, URLs with tokens, or API-key patterns and display a non-blocking privacy notice.
  - Classify project type against bundled YAML/JSON profiles (e.g., `website`, `web_app`, `mobile_app`, `design_branding`, `general_software`).
- **Outputs**: `SourceDocument` (normalized text + segment index), `PrivacyWarning[]`, `ProjectProfile`.

### Module 02: Requirement Extraction
- **Tier**: A + B
- **Purpose**: Extract atomic, structured requirement candidates from the raw request.
- **Categories**:
  - `deliverable` (tangible output, e.g., "responsive website")
  - `feature` (functional capability, e.g., "booking functionality")
  - `constraint` (budget, tech stack, platform, compliance)
  - `deadline` (dates, milestones, urgency phrases)
  - `responsibility` (who provides content, hosting, assets, approvals)
  - `exclusion` (explicitly out-of-scope items, e.g., "no e-commerce")
- **Attributes Preserved**:
  - `modality`: `mandatory` | `optional` | `conditional`
  - `condition`: text of condition if conditional (e.g., "if budget allows")
  - `quantities` & `dates`: exact literal values preserved
  - `owner`: `client` | `builder` | `shared` | `unspecified`
  - `quote`: exact verbatim substring from `raw_text`
- **Outputs**: `CandidateRequirement[]`.

### Module 03: Ambiguity & Conflict Detection
- **Tier**: A + B (vagueness) / Tier C (conflict detection)
- **Purpose**: Identify subjective, vague, or contradictory language that prevents accurate estimation.
- **Behaviors**:
  - Deterministic NLP rule scanner flags known vague terms (e.g., `"modern"`, `"simple"`, `"clean"`, `"ASAP"`, `"quickly"`, `"fast"`, `"user-friendly"`, `"standard"`, `"etc."`, `"scalable"`).
  - LLM semantic pass flags underspecified workflows (e.g., `"booking functionality"` without specifying calendar sync, payments, notifications, or user accounts).
  - *(Tier C)* Conflict detector compares pairs of extracted candidates for timeline/scope/constraint contradictions and emits `ConflictItem[]`.
- **Outputs**: `Unclear` requirement records with `ambiguity_reason` and exact `quote`.

### Module 04: Missing Decision Analysis
- **Tier**: A + B
- **Purpose**: Identify critical project decisions omitted from the request using context-aware project profiles.
- **Behaviors**:
  - Load expected decision fields for the detected `ProjectProfile` (e.g., for `website`: page count, target audience, content ownership, hosting/domain, CMS, deadline, budget, acceptance criteria).
  - Compare expected fields against validated `Confirmed` and `Unclear` records.
  - Emit `Missing` records for unaddressed fields with a `relevance` explanation and priority (`P1` = blocks scope/estimate, `P2` = affects implementation details, `P3` = nice-to-clarify).
- **Outputs**: `MissingDecision[]`.

### Module 05: Evidence Validation & Hallucination Gate
- **Tier**: A + B
- **Purpose**: Enforce strict grounding so no unverified or hallucinated AI claim enters confirmed project scope.
- **Behaviors**:
  1. **Schema Gate**: Validate JSON structure via Pydantic.
  2. **Quote Verification Gate**: Check that every `Confirmed` or `Unclear` item's `quote` appears verbatim in `raw_text` (case-sensitive or whitespace-normalized fallback with exact span recording).
  3. **Semantic Support Gate**: Verify that the extracted claim does not over-reach the quote (e.g., `"website"` cannot become `"5-page Next.js e-commerce site"`).
  4. **Fail-Closed Rule**: If quote verification fails, the item is rejected from `Confirmed` and either downgraded to `Unclear` (if a partial span exists) or dropped/logged as a validation warning.
- **Outputs**: Validated `Confirmed` and `Unclear` lists + `ValidationAudit` metadata.

### Module 06: Question Intelligence
- **Tier**: A + B
- **Purpose**: Generate a concise, prioritised, copy-ready list of questions for the client.
- **Behaviors**:
  - Link every question to one or more `Unclear` or `Missing` records.
  - Rank by impact on scope, cost, and timeline (`P1` → `P2` → `P3`).
  - Cap default list length (e.g., top 5–8 questions, expandable) to avoid overwhelming the client.
  - Format cleanly for direct copy-paste into email or chat.
- **Outputs**: `ClarificationQuestion[]`.

### Module 07: Interactive Brief Builder
- **Tier**: A + B
- **Purpose**: Assemble a structured, editable project brief and deliverables checklist from `Confirmed` records only.
- **Brief Sections**:
  - Project Overview / Goal
  - Confirmed Deliverables & Features
  - Explicit Exclusions
  - Timeline & Deadlines
  - Budget & Commercial Constraints
  - Roles & Responsibilities (Client vs. Builder)
  - Technical / Design Constraints
  - Open Decisions / Acceptance Criteria
- **Strict Rule**: Any section without `Confirmed` evidence MUST default to `"To be confirmed"`.
- **Outputs**: `ProjectBrief` (structured sections + markdown representation) and `ChecklistItem[]`.

### Module 08: Human Review, Editing & Export
- **Tier**: A + B
- **Purpose**: Give the human user full control to inspect evidence, correct classifications, edit text, and copy outputs.
- **Behaviors**:
  - Edit brief section text inline.
  - Reclassify items (e.g., promote `Unclear` → `Confirmed` only with user confirmation/note, or demote `Confirmed` → `Unclear`).
  - Add manual items (tagged `origin: "user_added"`).
  - Copy Brief (Markdown/Plain Text), Deliverables Checklist, or Prioritised Questions with one click.
  - Download/export summary as Markdown (`.md`) if desired (client-side only).

---

## 2. Round 3 Advanced Capabilities (Tier C)

| Capability | Description |
|---|---|
| **Clickable Source Evidence** | Selecting any `Confirmed` or `Unclear` card highlights the exact `start_char..end_char` span in the Original Request view and scrolls it into view. |
| **Conflict & Contradiction Detection** | Flags contradictory statements within the same request (scope vs. timeline, feature vs. exclusion) with side-by-side citations. |
| **Interactive Clarification Loop** | User records client replies per question; backend revalidates only affected items/gaps and updates the brief while preserving `origin: "clarification_resolved"` and the original request intact. |
| **Transparent Readiness Assessment** | Displays readiness state (`Not Ready` / `Needs Clarification` / `Ready for Estimate`) with explicit counts of `P1` blockers, `Unclear` items, and `Confirmed` items. |

---

## 3. Feature Exclusion Matrix (MVP Guardrails)

| Capability | Status in MVP (Rounds 2–3) | Planned Tier |
|---|---|---|
| Single pasted request review | **Included** | Tier A / B |
| Clickable evidence highlighting | **Included (Round 3)** | Tier C |
| Clarification & revalidation loop | **Included (Round 3)** | Tier C |
| File upload (PDF/DOCX parsing) | **Excluded** | Tier E |
| Multilingual translation | **Excluded** | Tier E |
| Team collaboration / comments / RBAC | **Excluded** | Tier E |
| Slack / Notion / Jira / Email integrations | **Excluded** | Tier E |
| Server-side request history database | **Excluded** | Tier E |


## Phase 5D Features (Implemented)
- **Multi-Project Dashboard**: Opt-in browser storage (`v3` with `v1/v2` migration), create/rename/archive/delete, search/filter/sort, live readiness & clarification metrics.
- **Requirement Traceability Matrix**: Full provenance table with source/question navigation and formula-safe CSV export.
- **Acceptance Criteria Suggestions**: Deterministic criteria for confirmed deliverables/features with explicit separation between proposed suggestions and client-confirmed criteria.
- **Professional Exports & Backup/Restore**: Client-side PDF, Markdown, Plain Text, CSV, and JSON Backup/Restore across Editable Draft, Confirmed-Scope, and Full Audit modes.


## Phase 5E Features (Implemented)
- **Multi-Format Document Import**: Browser-local extraction for TXT, Markdown, EML, PDF (`pdfjs-dist`), and DOCX (`mammoth`) with drag-and-drop, size/page/char limits, and append/replace controls.
- **Multilingual Project Analysis**: Deterministic detection (`english`, `hindi`, `marathi`, `hinglish`, `mixed`) and multilingual ambiguity rules preserving verbatim Devanagari/Hinglish quotations and code-point offsets.
- **Unified Source Evidence Index**: Source switcher in `OriginalSourcePanel` covering Initial Request, Client Replies, and Approval Evidence with automatic source switching on citation click.
- **Unicode PDF Export**: `pdf-lib` PDF generation with explicit warning and lossless Print/Markdown/Plain-Text alternatives when Devanagari or non-WinAnsi characters are present without an embedded TTF font.
- **Screenshot OCR**: Browser-local `tesseract.js` extraction for PNG/JPEG/WebP with size/dimension limits, confidence indicator, and editable review before submission.
- **Optional Voice Dictation**: Browser `SpeechRecognition` integration with language selection, vendor disclosure, and clean fallback where unsupported.
- **Landing Page & Global UX**: Interactive deterministic preview demo, use cases, FAQ, and persisted Light/Dark theme toggle.

## Phase 6A Features (`v2.1.0` — Implemented)
- **Inline Requirement & Risk Resolution**: Record clarifications inline on unclear requirements, missing decisions, and risk cards with unverified draft status, source type, date, supporting quote, and Review-Before-Applying revalidation.
- **Intelligent Input Quality Detection**: Blocks empty, repeated-char, keyboard-mash, greeting-only, and placeholder inputs before hosted AI calls while preserving short, Hindi/Marathi, Hinglish, technical, and unfamiliar-language inputs.
- **Context-Aware Next Actions**: Deterministic `P1 -> P2 -> P3` prioritized Recommended Next Actions panel with direct navigation.
- **Customizable Project Checks**: Toggle 11 optional checks + add custom project checks + reset to profile defaults, updating gaps, questions, and readiness transparently.
- **Post-Analysis Profile Switching**: Zero-LLM `POST /api/v1/profiles/preview-switch` impact preview preserving confirmed requirements, evidence, client replies, and manual edits.

## Phase 6B Features (`v2.2.0` — Implemented)
- **Interactive Sandbox Demo**: Zero-LLM synthetic sample project showcasing the complete lifecycle (evidence, clarifications, readiness, timeline, exports) with strict `localStorage` isolation, Reset Demo, and Exit Demo controls.
- **Evidence-Grounded Definition of Ready Engine**: Deterministic kickoff readiness status (`Ready for Kickoff Review` / `Needs Clarification` / `Blocked for Kickoff`) with blocker breakdown and explicit separation from recorded client approval.
- **Requirement Evolution Timeline**: Snapshot-driven version timeline displaying historical readiness scores, deltas, resolved decisions, remaining blockers, and explicit profile-change indicators.
- **First-Time User Experience**: Clear landing and workspace entry points for the Sandbox Demo and 3-step quick workflow guidance.
