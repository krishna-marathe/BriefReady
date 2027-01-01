# Development Plan — BriefReady

## 1. Hackathon Timeline & Phase Alignment

Aligned with the **MeetAndHack Hackathon 2026–27** schedule (all times IST):
- **Round 1 (The Plan)**: 29–30 Dec 2026 — Problem validation, solution architecture, proposal submission.
- **Round 2 (Functional Product Development)**: 31 Dec 2026 – 3 Jan 2027 — Core MVP build, integration, testing, deployment, and naming 3 Round 3 improvements.
- **Round 3 (Final Product Improvement)**: 5–8 Jan 2027 — Complete core features, deliver the 3 improvements, validate reliability/UX/privacy/a11y, submit final product & report.
- **Post-Hackathon**: Optional iterative expansion based on user validation.

---

## 2. Phase-Wise Implementation Roadmap

### Phase 0: Foundational Documentation *(Current Phase — Complete)*
- Inspect workspace (`Problem_statement.txt`, `BriefRead_Dhurandhar_Krishna_Marathe.pdf`).
- Establish `AGENTS.md`, `README.md`, and `docs/*` specifications.
- **Exit Gate**: Human approval of Phase 0 documentation before writing application code.

### Phase 1: Project Scaffolding, Contracts & Profiles *(Implemented)*
- Initialized Git repository with `.gitignore` (excluding `.env`, build artifacts, and private proposal PDF).
- Implemented `backend/` (FastAPI, Pydantic v2, Pydantic Settings, structured JSON logging, middleware, error handlers, `LLMProvider` boundary).
- Implemented all 16 typed data contracts in `backend/app/schemas/` and matching TypeScript types in `frontend/src/types/contracts.ts`, including Python code-point ↔ JS UTF-16 offset conversion.
- Created 8 bundled YAML domain profiles (`website`, `web_app`, `ecommerce`, `mobile_app`, `ui_ux_design`, `general_software`, `marketing_creative`, `general` fallback) with startup validation.
- Implemented `GET /api/v1/health` and `GET /api/v1/profiles`.
- Scaffolded `frontend/` (React, TypeScript strict mode, Vite, Tailwind CSS, shadcn/ui-style primitives, React Router, Zustand, typed API client).
- Added Pytest, Vitest, Dockerfiles, `docker-compose.yml`, and `.github/workflows/ci.yml`.
- **Exit Gate**: Human approval of Phase 1 before beginning Phase 2.

### Phase 2: Intake, Deterministic NLP & Evidence Gate *(Implemented)*
- Implemented `engines/intake/` (`validator.py`, `privacy.py`, `segmentation.py`, `preprocessing.py`) with immutable `raw_text`, exact Python code-point segment offsets, and non-leaking PII/secret warnings.
- Implemented `engines/context/classifier.py` for explainable rule-based classification across the 8 YAML profiles + `general` fallback.
- Implemented `engines/nlp/` (`patterns.py`, `entities.py`, `modality.py`, `scope.py`, `scanner.py`) and `engines/ambiguity/` (`taxonomy.py`, `detector.py`) with context-aware allowlists (`FastAPI` ≠ vague `fast`), upper-bound quantity preservation, condition preservation, and clause-level inclusion/exclusion.
- Implemented `engines/extraction/deterministic.py` (conservative `CandidateRequirement` extraction) and `engines/evidence/` (`locator.py`, `validator.py`, `consistency.py`, `semantic.py`, `gate.py`) with fail-closed `accepted` / `requires_review` / `rejected` dispositions and honest `not_evaluated` semantic boundary for Phase 3.
- Implemented stateless `services/deterministic_analysis.py` orchestrator; verified with 55 Pytest tests and bounded 20,000-char stress test.
- **Exit Gate**: Human approval of Phase 2 before beginning Phase 3.

### Phase 3: LLM Adapter, Gap Engine & Brief Builder *(Implemented)*
- Implemented `HostedOpenAICompatibleProvider` (`httpx.AsyncClient` supporting OpenAI and Gemini OpenAI-compatible endpoints) + `factory.py` + typed provider exceptions (`502`/`503`/`504`/`429`).
- Implemented versioned prompts in `app/prompts/` (`extraction.py`, `semantic_verification.py`, `gap_analysis.py`, `questions.py`).
- Implemented `ai_extractor.py`, `reconciler.py`, batched `verify_semantic_batch`, `gap_detection/detector.py`, `questions/generator.py`, `brief_builder/builder.py`, `services/analysis_service.py`, `InMemoryRateLimiter`, and `POST /api/v1/analyze`.
- Verified with mocked provider integration tests and synthetic evaluation corpus; **live hosted LLM inference remains pending authorization/credentials**.
- **Exit Gate**: Human approval of Phase 3 before beginning Phase 4.

### Phase 4: Frontend Workspace & Round 2 MVP Integration *(Implemented)*
- Built complete responsive React + TypeScript + Tailwind UI:
  - Landing page (`HomePage.tsx`), Help (`HelpPage.tsx`), Privacy (`PrivacyPage.tsx`), and full `WorkspacePage.tsx`.
  - Intake panel with paste, char counter, 8-profile selector from `GET /api/v1/profiles`, sample library, and explicit hosted-processing acknowledgment.
  - Real `POST /api/v1/analyze` integration with `AbortController` cancellation, stale-response protection, and honest `400`/`413`/`422`/`429`/`502`/`503`/`504` error handling.
  - Immutable `OriginalSourcePanel`, filterable `RequirementsReviewPanel`, inline `BriefEditorPanel` (`User Edited` provenance + `"To be confirmed"`), `ChecklistPanel`, `QuestionsPanel`, `DraftsDrawer` (`localStorage` opt-in), and copy/Markdown/print export.
- Added Vitest component/integration tests and Playwright E2E tests (desktop 1440px & mobile 360px), plus `docs/deployment.md`.
- **Exit Gate**: Human approval of Phase 4 before beginning Phase 5 (Round 3 improvements).

### Phase 5: Intelligent Requirement Lifecycle Platform *(Round 3 — 5–8 Jan 2027)*

Phase 5 evolves BriefReady from an Evidence-Grounded Project Brief Generator into an Intelligent Requirement Lifecycle Platform across six structured sub-phases:

- **Phase 5A — Intelligent Review Workspace** *(Current Iteration)*:
  - Interactive evidence highlighting in the immutable original request (code-point accurate, repeated/overlapping spans, accessible color-independent indicators, click-to-locate).
  - Instant client-side deterministic live pre-analysis hints while typing (vague wording, dates/constraints/responsibilities, missing profile decisions—zero LLM calls).
  - Explainable deterministic project readiness scoring (profile-weighted categories, irrelevant category exclusion, blocking decisions, recommended actions, distinct from AI confidence).
  - Rule-based project risk analysis (missing deadline, undefined budget, vague requirements, scope contradictions, unassigned responsibilities, missing acceptance criteria, conditional features, unresolved dependencies).
- **Phase 5B — Interactive Client Clarification**:
  - Client clarification answer input workflow, `POST /api/v1/revalidate`, and source-attributed revalidation of `Unclear`/`Missing` items.
- **Phase 5C — Semantic Scope Change Intelligence**:
  - Version-to-version requirement diffing, scope change impact highlights, and contradiction resolution workflows.
- **Phase 5D — Project Management and Professional Exports**:
  - Enhanced brief/deliverable export formats, structured handoff summaries, and review sign-off checklists.
- **Phase 5E — Advanced Input and UX**:
  - Keyboard shortcuts, multi-request comparison helpers, and refined intake ergonomics.
- **Phase 5F — Evaluation and Release**:
  - Execute 30-request evaluation & 5-user pilot test (`docs/evaluation_plan.md`), accessibility audit, security review, and final Round 3 release.

### Phase 6: Post-Hackathon Evolution *(Tier E — Future)*
- Only after hackathon completion and user validation: file uploads, multilingual support, optional PostgreSQL persistence, team workspaces, and optional external integrations.

---

## 3. Dependencies & Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **LLM Hallucinated Quotes** | High | Critical | Deterministic verbatim quote + span verifier rejects/downgrades ungrounded claims before brief assembly. |
| **LLM JSON Malformed / Timeout** | Medium | High | Strict Pydantic validation, bounded retries, explicit `502`/`504` error UI with retry—never fabricate results. |
| **Prompt Injection in Client Text** | Medium | High | XML/delimiter isolation, system-level untrusted-data framing, output schema & quote-grounding enforcement. |
| **Scope Creep During Hackathon** | High | Medium | Strict Tier A–E separation; no DB, auth, or external integrations in MVP. |
| **Vague Terms Marked Confirmed** | Medium | High | Deterministic NLP vague-term scanner overrides LLM `Confirmed` status to `Unclear`. |
