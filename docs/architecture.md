# System Architecture — BriefReady

## 1. Architectural Style & Guiding Constraints

BriefReady is designed as a **production-oriented modular monolith** with a **stateless Python/FastAPI backend** and a **React/TypeScript SPA frontend**.

### Core Constraints
- **Stateless Backend**: No server-side persistence of client requests or briefs by default. Every request carries the full context needed for analysis or revalidation.
- **No Unnecessary Infrastructure**: No custom model training, vector databases, RAG, microservices, message brokers (Kafka), or Kubernetes for the initial product.
- **Backend-Only AI Credentials**: All LLM provider keys, endpoints, and rate-limit handling reside exclusively in the backend.
- **Zero Required Client-Tool Integrations**: Standalone web application.

---

## 2. High-Level System Diagram

```mermaid
flowchart LR
    U["User (Freelancer / Team Lead)"] --> FE["React + TS + Vite SPA"]
    FE -->|"Optional Local Draft"| LS["Browser Storage (localStorage)"]
    FE -->|"POST /api/v1/analyze (HTTPS)"| API["FastAPI Backend"]

    subgraph Backend["FastAPI Modular Monolith (Stateless)"]
        IN["1. Intake & Preprocessor"] --> PROF["2. Profile & Rule Scanner"]
        PROF --> LLM["3. LLM Provider Adapter"]
        LLM --> GATE["4. Evidence & Hallucination Gate"]
        PROF --> GATE
        GATE --> GAP["5. Gap & Question Engine"]
        GAP --> BRIEF["6. Controlled Brief Builder"]
    end

    LLM -->|"Structured JSON Call"| EXT["Hosted LLM API (Configurable)"]
    PROF -.->|"Reads"| CFG["Bundled YAML/JSON Profiles"]
    BRIEF -->|"Validated ReviewResponse JSON"| FE
```

---

## 3. End-to-End Processing Pipeline

### Stage 1: Intake & Preprocessing (`intake/`)
- Validates payload size (e.g., min 10 chars, max 20,000 chars) and UTF-8 text integrity.
- Preserves `raw_text` verbatim.
- Builds character-indexed sentence/line segments (`SourceSegment[]`) for accurate span lookup.
- Runs deterministic regex privacy scan (emails, phone numbers, common token patterns) to emit non-blocking `PrivacyWarning[]`.

### Stage 2: Project Context & Deterministic NLP Signals (`profiles/`, `nlp/`)
- Loads bundled YAML/JSON domain profiles (`website`, `web_app`, `mobile_app`, `design_branding`, `general_software`).
- Selects profile via user override or deterministic keyword + LLM classification.
- Runs deterministic regex/rule scanners for:
  - **Vague terms**: `"modern"`, `"simple"`, `"clean"`, `"ASAP"`, `"quickly"`, `"fast"`, `"user-friendly"`, `"standard"`, `"scalable"`, `"etc."`.
  - **Explicit dates & quantities**: ISO dates, relative deadlines (`"in 2 weeks"`, `"by Friday"`), counts (`"5 pages"`, `"$2,000"`).
  - **Exclusion markers**: `"no "`, `"not needed"`, `"excluding"`, `"without "`, `"out of scope"`.

### Stage 3: Configurable LLM Extraction Adapter (`llm/`)
- Abstract `LLMProvider` interface supporting configurable hosted providers (e.g., OpenAI-compatible, Gemini, Anthropic) via environment variables.
- Wraps untrusted `raw_text` in strict XML/delimiter boundaries (`<client_request>...</client_request>`) with explicit system instructions to treat content as data only.
- Requests structured JSON output matching `LLMExtractionResult` (candidate requirements, candidate ambiguities, candidate conflicts, suggested profile).
- Enforces strict HTTP timeouts, bounded retries on transient 5xx/429 errors, and zero fabricated fallbacks if the provider fails.

### Stage 4: Evidence & Hallucination Gate (`validation/`)
The **non-negotiable core** of BriefReady:
1. **Pydantic Schema Validation**: Rejects malformed or missing fields from LLM output.
2. **Verbatim Quote Verification**: Searches `raw_text` for each candidate's `quote`.
   - Exact match → records `(start_char, end_char)`.
   - Whitespace-normalized match → maps back to original `(start_char, end_char)` in `raw_text`.
   - No match → **fails closed**. Candidate CANNOT enter `Confirmed` scope; it is either dropped or flagged in `validation_warnings`.
3. **Rule-Enforced Downgrade**: If a candidate's quote contains flagged vague terms (e.g., `"modern"`, `"ASAP"`) without concrete measurable bounds, it is automatically classified as `Unclear` even if the LLM marked it `Confirmed`.
4. **Conflict Verification** *(Tier C)*: Validates that both sides of a detected conflict have valid source spans.

### Stage 5: Gap & Question Engine (`gaps/`)
- Compares validated `Confirmed` and `Unclear` records against the active `ProjectProfile`'s expected decision fields.
- Unaddressed fields become `MissingDecision` records with `priority` (`P1` / `P2` / `P3`) and `relevance`.
- Generates concise, non-redundant `ClarificationQuestion[]` linked to `Unclear` and `Missing` IDs, sorted by priority (`P1` first).

### Stage 6: Controlled Brief & Checklist Builder (`brief/`)
- Populates `ProjectBrief` sections **exclusively** from `Confirmed` records.
- Any section with zero `Confirmed` items is set to `"To be confirmed"`.
- Populates `DeliverablesChecklist` strictly from `Confirmed` `deliverable` and `feature` items.
- Computes explainable `ReadinessAssessment` (`Not Ready` / `Needs Clarification` / `Ready for Estimate`) from deterministic counts (`p1_open_count`, `unclear_count`, `confirmed_count`).

---

## 4. Clarification & Revalidation Loop (Tier C)

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as FastAPI /revalidate

    U->>FE: Enters client answer for Question Q1
    FE->>API: POST /api/v1/revalidate (original_text + current_state + clarification_answers)
    API->>API: Validate answers as separate ClarificationSource
    API->>API: Re-run extraction/validation on Q1 answer + original context
    API->>API: Tag resolved items as origin="clarification_resolved"
    API->>API: Rebuild Brief, Checklist & Readiness
    API-->>FE: Updated ReviewResponse (original_text unchanged)
```

Key invariant: `original_text` is **never** mutated by clarification answers; resolved items carry `origin: "clarification_resolved"` and cite the specific `question_id` / answer text.

---

## 5. Proposed Backend & Frontend Module Layout

```text
Meet_and_Hack/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, lifespan profile validation
│   │   ├── core/                   # config.py, logging.py, exceptions.py, middleware.py
│   │   ├── schemas/                # 16 Pydantic v2 contracts & Unicode offset helpers
│   │   ├── profiles/               # bundled/*.yaml (8 profiles) + loader.py
│   │   ├── engines/                # Phase 2 implemented: intake, context, nlp, ambiguity, extraction, evidence; Phase 3+ pending: gap_detection, brief_builder, questions
│   │   ├── providers/              # base.py (LLMProvider abstract contract)
│   │   ├── services/               # profile_service.py, deterministic_analysis.py
│   │   └── api/                    # router.py + v1/ (health.py, profiles.py)
│   ├── tests/                      # Pytest unit & integration suites
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/                    # App.tsx, routes.tsx
│   │   ├── pages/                  # HomePage.tsx, WorkspacePage.tsx, NotFoundPage.tsx
│   │   ├── components/             # ui/, layout/, common/ (StatusBadge)
│   │   ├── services/api/           # client.ts, health.ts, profiles.ts
│   │   ├── stores/                 # usePlatformStore.ts (Zustand)
│   │   ├── types/                  # contracts.ts (mirrors backend Pydantic schemas)
│   │   └── utils/                  # cn.ts
│   ├── tests/                      # Vitest + React Testing Library
│   ├── Dockerfile
│   └── package.json
├── .github/workflows/ci.yml
├── docker-compose.yml
└── docs/                           # Project documentation
```

---

## 6. Key Technical Decisions & Open Decisions

### Proposed Decisions
| Decision | Choice | Rationale |
|---|---|---|
| Backend framework | FastAPI + Pydantic v2 | Strong typed contracts, async I/O, automatic OpenAPI docs |
| Frontend stack | React + TS + Vite + Tailwind + shadcn/ui | Fast iteration, accessible UI primitives, strict typing |
| Profile format | Bundled YAML/JSON | Human-editable, version-controlled, zero DB dependency |
| State persistence | Browser `localStorage` (optional) | Zero server-side PII retention by default |
| Deployment | Docker Compose (FE + BE) | Reproducible local & cloud deployment |

### Unresolved Decisions (To Be Finalised in Phase 1)
1. **Primary Hosted LLM Provider & Model**: Exact provider (e.g., Gemini vs. OpenAI vs. Anthropic) and model ID will be selected after Phase 1 latency/accuracy/JSON-reliability benchmarking.
2. **Semantic Support Check Mechanism**: Whether semantic over-reach detection uses a second lightweight LLM verification prompt, deterministic NLI/keyword rules, or a hybrid of both.
3. **Deployment Target**: Specific cloud host for the Round 2 live demo (e.g., Render, Railway, Fly.io, or Vercel + backend container).


---

## 7. Phase 5A–5C Evolution (Intelligent Requirement Lifecycle)
- **Phase 5A**: Added `engines/readiness/scorer.py` (profile-weighted completeness scoring), `engines/risk/detector.py` (8 deterministic delivery risk categories), client-side `livePreAnalysis.ts`, and interactive Unicode code-point evidence highlighting (`evidenceHighlighter.ts`).
- **Phase 5B**: Added `engines/revalidation/engine.py` and `POST /api/v1/revalidate` for stateless client reply revalidation with preview-before-apply, 4-format question export, and opt-in local clarification history.
- **Phase 5C**: Added `engines/scope_change/engine.py` (`POST /api/v1/compare-scope`) for semantic scope comparison (`added`, `modified`, `explicit_removal_requested`, `unchanged`, `duplicate`, `conflicting`, `unclear`), qualitative impact assessment, client approval evidence records, and immutable version snapshots with `v1 -> v2` local draft migration.
- **Phase 5D**: Added Multi-Project Dashboard (`ProjectsDashboardPanel.tsx`) with explicit opt-in `localStorage` persistence (`SCHEMA_VERSION = 3`, safe `v1/v2 -> v3` migration), Requirement Traceability Matrix (`TraceabilityMatrixPanel.tsx`) with formula-safe CSV export, deterministic Acceptance Criteria Suggestions (`AcceptanceCriteriaPanel.tsx`), and browser-side PDF/Markdown/Plain-Text/JSON Backup & Restore (`professionalExports.ts`, `ExportBackupPanel.tsx`).
- **Phase 6A (`v2.1.0`)**: Added Inline Requirement & Risk Clarification (`InlineClarificationBox.tsx`), deterministic Input Quality Detection (`validator.py`, `livePreAnalysis.ts`), deterministic Recommended Next Actions (`recommendedActions.ts`), Customizable Project Checks (`CustomChecksPanel.tsx`, `detector.py`, `scorer.py`), and zero-LLM Post-Analysis Profile Switching (`ProfileSwitchPanel.tsx`, `POST /api/v1/profiles/preview-switch`).
- **Phase 6B (`v2.2.0`)**: Added Interactive Sandbox Demo (`sandboxDemo.ts`, zero LLM calls, isolated from user `localStorage` drafts), deterministic Evidence-Grounded Definition of Ready Engine (`definitionOfReady.ts`, `DefinitionOfReadyCard.tsx` separating specification readiness from recorded client approval), Requirement Evolution Timeline (`evolutionTimeline.ts`, `RequirementEvolutionTimeline.tsx`), and first-time user quick workflow guidance.
