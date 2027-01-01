# Acceptance Criteria — BriefReady

This document defines the verifiable pass/fail criteria required to complete each phase and satisfy all mandatory requirements.

---

## 1. Phase 0 Acceptance Criteria (Foundational Documentation)

- [x] Existing workspace inspected (`Problem_statement.txt`, `BriefRead_Dhurandhar_Krishna_Marathe.pdf`).
- [x] All 10 foundational docs created (`AGENTS.md`, `README.md`, and 8 files in `docs/`).
- [x] Requirements strictly separated into Tiers A–E.
- [x] No application code, mock functionality, or unapproved dependencies added.
- [x] No fabricated benchmarks or test results claimed.

---

## 2. Round 2 Core MVP Acceptance Criteria (Tiers A, B, D)

### Functional (Tier A & B)
- **AC-01**: User can paste one project request and submit it; empty (`< 10` chars) or oversized (`> 20,000` chars) inputs are rejected with clear inline errors.
- **AC-02**: Original request text is displayed verbatim alongside the review and remains unchanged during editing.
- **AC-03**: Extracted items are classified into `Confirmed`, `Unclear`, or `Missing` with exact `RequirementCategory` tags.
- **AC-04**: `100%` of `Confirmed` and `Unclear` items include a verbatim `quote` verified to exist in `raw_text`.
- **AC-05**: Vague terms (e.g., `"modern"`, `"simple"`, `"ASAP"`, `"quickly"`) are flagged and NEVER enter `Confirmed` scope.
- **AC-06**: Project Brief is generated exclusively from `Confirmed` items; any unresolved section displays `"To be confirmed"`.
- **AC-07**: Deliverables checklist contains only validated `Confirmed` deliverables/features.
- **AC-08**: Prioritised client questions (`P1` / `P2` / `P3`) are generated and linked to `Unclear`/`Missing` items.
- **AC-09**: User can inline-edit brief sections, adjust item status/notes (tracked with `user_edited` / `user_added` origin), and copy the Brief, Checklist, or Questions to clipboard.
- **AC-10**: Application operates completely standalone without requiring Slack, Notion, Jira, email, or any external integration.

### Engineering & Reliability (Tier D)
- **AC-11**: Simulated LLM timeout (`504`), rate limit (`429`), or invalid JSON (`502`) produces an honest, structured error banner—never fabricated analysis.
- **AC-12**: Backend API keys are absent from frontend build artifacts and API responses.
- **AC-13**: `pytest`, `vitest`, and `playwright` smoke tests pass in CI, and Docker containers build cleanly.

---

## 3. Round 3 Final Product Acceptance Criteria (Tier C — Improvement Commitments)

1. **Improvement 1 — Interactive Evidence Navigator (`AC-14`)**: Clicking any `Confirmed` or `Unclear` requirement card (including multi-span items) scrolls to and highlights the exact `[start_offset, end_offset)` span(s) in `OriginalSourcePanel` using UTF-16 offset conversion.
2. **Improvement 2 — Conflict Intelligence and Resolution (`AC-15`)**: Contradictory requirements, deadlines, responsibilities, and scope inclusions/exclusions are surfaced in side-by-side conflict cards with both citations and a transparent resolution workflow.
3. **Improvement 3 — Interactive Clarification Loop (`AC-16`)**: `POST /api/v1/revalidate` records client answers as separate `client_clarification` sources, revalidates affected requirements, preserves original `raw_text` and provenance, and regenerates the brief and readiness state.
- **AC-17 (Readiness Assessment)**: Readiness indicator accurately reflects `p1_blocker_count`, `unclear_count`, and `confirmed_count`.
- **AC-18 (Evaluation & Pilot)**: Live hosted LLM evaluation runs on the 30-request test corpus and pilot feedback from ≥ 5 users is documented without inventing metrics.
- **AC-19 (Accessibility)**: Full keyboard navigation, visible focus rings, ARIA labels on interactive controls, and non-color-only status badges verified.


## Phase 5C Acceptance Criteria
- **AC-20 (Baseline & Approval Separation)**: User-reviewed baselines are explicitly distinguished from `client_approval_recorded` until separate client approval evidence is recorded.
- **AC-21 (Semantic Scope Comparison)**: `POST /api/v1/compare-scope` classifies `added`, `modified`, `explicit_removal_requested`, `unchanged`, `duplicate`, `conflicting`, and `unclear` changes without dropping omitted baseline items or inventing prices/hours/dates.
- **AC-22 (Immutable Version History & Migration)**: Version snapshots (`v1`, `v2`, `v3`, ...) remain immutable, support side-by-side comparison and draft restoration without deleting history, and safely migrate `v1` local drafts to `v2`.


## Phase 5D Acceptance Criteria
- **AC-23 (Multi-Project Dashboard & Consent)**: Users can create, rename, archive, delete (with confirmation), search, filter, and sort projects using real stored counts, gated by explicit local storage opt-in.
- **AC-24 (Traceability & Acceptance Criteria)**: Requirements link to source citations, deliverables, questions, and versions; CSV exports block formula injection; proposed acceptance criteria stay unconfirmed until client confirmation evidence is recorded.
- **AC-25 (Professional Exports & Backup/Restore)**: PDF, Markdown, Plain Text, CSV, and JSON backups work client-side across 3 report modes, exclude internal notes by default, never falsely mark unapproved briefs as client-approved, and safely migrate `v1/v2` drafts to `v3`.


## Phase 5E Acceptance Criteria
- **AC-26 (Multi-Format & OCR Intake)**: TXT, PDF, DOCX, EML, Markdown, and PNG/JPEG/WebP OCR extract editable text locally with size/page/dimension limits and explicit user review before Adaption submission.
- **AC-27 (Multilingual & Unified Evidence)**: English, Hindi, Marathi, Hinglish, and mixed requests preserve verbatim original-script quotes and offsets; Unified Source Evidence navigates across initial requests, replies, and approvals.
- **AC-28 (Unicode PDF, Landing & Theme)**: PDF export warns clearly on non-WinAnsi scripts and offers lossless Print/Markdown alternatives; landing page includes an interactive deterministic demo; Light/Dark theme persists in `localStorage`.
