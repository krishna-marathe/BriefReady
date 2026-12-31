# Product Requirements Document — BriefReady

## 1. Purpose & Vision

BriefReady is an **Evidence-Grounded Requirements Intelligence Platform** designed for freelancers, small agencies, and project leads who receive informal project requests via chat or email. Its core purpose is to convert one pasted natural-language request into an editable project brief, a confirmed deliverables checklist, and a prioritised list of client clarification questions—while strictly separating verified facts from assumptions.

---

## 2. Target Users

| Persona | Primary Pain Point | Core Need |
|---|---|---|
| **Freelancers** (developers, designers, consultants) | Unpaid revisions, scope creep, inaccurate effort estimates | Confirmed deliverables list and clear open questions before quoting |
| **Small Teams & Agencies** (project leads, devs, designers) | Uncertain handoffs, hidden assumptions, planning delays | Actionable scope boundary and prioritised unresolved decisions |
| **Clients / Requesters** (SMEs, founders, business owners) | Unexpected costs and mismatched final deliverables | Transparent, focused questions to align expectations early |

---

## 3. Tiered Requirement Classification

To prevent scope creep and maintain strict alignment with the problem statement and hackathon timeline, all requirements are partitioned into five tiers:

- **Tier A**: Mandatory Problem Statement Requirements
- **Tier B**: Round 2 Core Functional MVP (31 Dec 2026 – 3 Jan 2027)
- **Tier C**: Proposed Round 3 Advanced Improvements (5–8 Jan 2027)
- **Tier D**: Production Engineering Requirements
- **Tier E**: Post-Hackathon Future Scope (Explicitly Out of Scope for MVP)

---

### Tier A — Mandatory Problem Statement Requirements

Derived directly from `Problem_statement.txt`:

| ID | Requirement | Verification Summary |
|---|---|---|
| **REQ-A01** | Accept one pasted natural-language project request as the core input. | Single intake text area with validation for empty/oversized input. |
| **REQ-A02** | Preserve and display the original request wording alongside the review. | Immutable original text panel visible during review. |
| **REQ-A03** | Extract explicit deliverables, features, constraints, deadlines, and responsibilities when stated. | Structured extraction output categorized by requirement type. |
| **REQ-A04** | Classify every extracted/evaluated record as `Confirmed`, `Unclear`, or `Missing`. | Mutually exclusive status label on every requirement/gap item. |
| **REQ-A05** | Provide exact original source quotations for `Confirmed` and `Unclear` records. | Verbatim substring verified against the original input. |
| **REQ-A06** | Flag vague wording (e.g., `"modern"`, `"simple"`, `"ASAP"`) and identify important missing decisions. | Deterministic + semantic vagueness flags and profile-driven gap items. |
| **REQ-A07** | Generate an editable project brief using `Confirmed` information only. | Brief builder consumes only validated `Confirmed` items (and explicit user edits). |
| **REQ-A08** | Mark unresolved information as `"To be confirmed"` in the brief. | Every unresolved or missing brief section explicitly displays `"To be confirmed"`. |
| **REQ-A09** | Generate a confirmed deliverables checklist. | Checklist populated strictly from validated `Confirmed` deliverables/features. |
| **REQ-A10** | Generate a short, prioritised list of relevant client questions. | Questions ranked by scope/estimate impact (`P1`, `P2`, `P3`). |
| **REQ-A11** | Allow users to review, edit, and copy all outputs (brief, checklist, questions). | Inline editing + one-click copy to clipboard with visual feedback. |
| **REQ-A12** | Operate standalone without required client-tool integrations. | Zero external OAuth/webhook/workspace integrations required. |

---

### Tier B — Round 2 Core Functional MVP

Extends Tier A into a cohesive, reliable web application for Round 2 submission:

| ID | Requirement |
|---|---|
| **REQ-B01** | **Input Preprocessing & Privacy Warning**: Trim/normalize line endings without mutating original display text; detect empty/non-project input; warn users before submitting if obvious PII/secrets (emails, phone numbers, API keys) are detected in pasted text. |
| **REQ-B02** | **Context-Aware Project Profile Selection**: Automatically identify project type (e.g., `website`, `web_app`, `mobile_app`, `design_branding`, `general_software`) or allow manual override, loading relevant expected decision fields from bundled YAML/JSON profiles. |
| **REQ-B03** | **Atomic Requirement Extraction**: Extract atomic records preserving quantities, dates, modality (`mandatory`, `optional`, `conditional`), explicit exclusions (`excluded: true`), and owner/responsibility (`client`, `builder`, `shared`, `unspecified`). |
| **REQ-B04** | **Deterministic Evidence & Hallucination Gate**: Validate LLM output against strict Pydantic schemas; verify that every `Confirmed` or `Unclear` quote exists verbatim in the source text; downgrade or reject unsupported claims. |
| **REQ-B05** | **Separate Attribution of Edits**: Track origin of every item (`source_extracted`, `user_edited`, `user_added`, `clarification_resolved`) so human edits are never confused with original client statements. |
| **REQ-B06** | **Optional Local Draft Persistence**: Allow users to save/restore their current review session in browser storage (`localStorage`) without sending history to a persistent server database. |
| **REQ-B07** | **Responsive Workspace UI**: Clean, accessible split/tabbed workspace showing Original Request, Classified Requirements & Gaps, Editable Brief & Checklist, and Prioritised Questions. |

---

### Tier C — Proposed Round 3 Advanced Improvements

Three targeted improvements committed in Round 2 and delivered in Round 3:

| ID | Improvement | Description |
|---|---|---|
| **REQ-C01** | **Clickable Source Evidence Highlighting** | Clicking any `Confirmed` or `Unclear` item scrolls to and highlights the exact character span(s) in the Original Request panel. |
| **REQ-C02** | **Contradiction & Conflict Detection** | Detect mutually inconsistent statements (e.g., `"minimal one-page site"` vs. `"15-page portal with multi-role dashboard"`, or `"launch tomorrow"` vs. `"custom payment & ERP integration"`) and surface them as `Unclear` with conflict explanations. |
| **REQ-C03** | **Interactive Clarification & Revalidation Loop** | Allow the user to enter client answers to `P1`/`P2`/`P3` questions, record them separately from the original request, revalidate affected items, and refresh the brief and checklist while preserving full provenance. |
| **REQ-C04** | **Transparent Readiness Assessment** | Compute an explainable readiness indicator (e.g., `Not Ready`, `Needs Clarification`, `Ready for Estimate`) based on unresolved `P1` blockers and confirmed scope ratio—never an opaque black-box score. |

---

### Tier D — Production Engineering Requirements

Non-functional and operational standards required across Round 2, Round 3, and deployment:

| ID | Category | Requirement |
|---|---|---|
| **REQ-D01** | **Security** | Backend-only LLM API keys; prompt-injection isolation for untrusted client text; strict payload size limits; CORS restrictions; security headers; no sensitive text in server logs. |
| **REQ-D02** | **Reliability** | Explicit error handling for LLM timeouts, rate limits, and malformed JSON; no fabricated fallback analysis; request IDs for tracing. |
| **REQ-D03** | **Statelessness & Privacy** | Stateless backend processing (`POST /api/v1/analyze`); zero persistent server-side storage of client requests by default. |
| **REQ-D04** | **Concurrency & Performance** | Async FastAPI endpoints capable of handling concurrent analysis requests cleanly with bounded timeouts. |
| **REQ-D05** | **Accessibility (a11y)** | Keyboard navigation, semantic HTML, ARIA labels, sufficient color contrast, and status indicators that do not rely solely on color. |
| **REQ-D06** | **Testing & CI/CD** | Automated `pytest`, `vitest`, and `playwright` suites executed in GitHub Actions; reproducible Docker container builds. |

---

### Tier E — Post-Hackathon Future Scope (Out of Scope for MVP)

Explicitly deferred beyond the hackathon (from Proposal Slide 12):

- **Near Term (0–3 months post-event)**: Expanded domain templates, uploaded document parsing (PDF/DOCX), multilingual request support, brief version diffing/history.
- **Mid Term (3–6 months post-event)**: Shared team workspaces, collaborative commenting, RBAC, client approval links, optional integrations (Email, Slack, Notion, Jira, Trello).
- **Long Term (6–12 months post-event)**: Persistent PostgreSQL storage, async job queues, multi-model routing, tenant isolation, audit logs, and free/paid commercial tiers.

---

## 4. Non-Goals (MVP)

- No custom LLM fine-tuning or training.
- No vector databases or RAG pipelines.
- No microservices, Kafka, or Kubernetes.
- No mandatory user accounts or authentication for the standalone reviewer.
- No automatic sending of emails or messages to clients on the user's behalf.
