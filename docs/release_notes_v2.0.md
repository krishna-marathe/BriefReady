# BriefReady 2.0 — Release Notes & Readiness Summary

**Branch**: `feature/phase5-intelligent-workspace` (pending merge approval; stable Round 2 baseline preserved at `v0.1.0-round2` on `master`)  
**AI Provider**: Adaption (`qwen4-35b-a3b`)

---

## Highlights Across Phase 5 (5A–5E)

- **5A — Intelligent Review Workspace**:
  - Interactive Unicode code-point evidence highlighting (`OriginalSourcePanel`) with click-to-locate from Requirements, Risks, Questions, and Traceability.
  - Instant client-side deterministic live pre-analysis hints while typing (zero LLM calls).
  - Explainable profile-weighted Project Readiness scoring (`0–100`) and 8-category Project Risk Analysis.
- **5B — Interactive Client Clarification**:
  - Edit, add, dismiss, and draft suggested answers for `P1`/`P2`/`P3` questions; copy in Plain Text, Professional Email, WhatsApp, or Checklist formats.
  - Stateless `POST /api/v1/revalidate` with privacy/consent gates, Review-Before-Applying diff preview, brief/readiness regeneration, and Clarification History.
- **5C — Semantic Scope Change Intelligence**:
  - User-reviewed Project Baselines (distinct from client approval), `POST /api/v1/compare-scope`, qualitative impact assessments, side-by-side Change Review, Client Approval Evidence records, and Immutable Version History (`v1`, `v2`, `v3`, ...) with `v1 -> v2` draft migration.
- **5D — Project Management, Traceability & Exports**:
  - Opt-in Multi-Project Dashboard (create, open, rename, archive, delete, search, filter, sort) with `v3` local storage & JSON Backup/Restore.
  - Requirement Traceability Matrix with formula-safe CSV export, deterministic Acceptance Criteria suggestions, and multi-mode PDF/Markdown/Plain-Text exports.
- **5E — Advanced Input, Multilingual & UX**:
  - Browser-local document import (TXT, PDF, DOCX, EML, Markdown), Screenshot OCR (`tesseract.js`), optional browser Voice Dictation, Hindi/Marathi/Hinglish ambiguity detection & Unified Source Evidence switcher, Unicode PDF script warning + Print/Markdown fallback, interactive Landing Page demo, and Dark/Light theme toggle.

---

## Deployment & Rollback Plan

- **Target Hosting**: Vercel Hobby (Frontend static Vite SPA) + Render Free Docker Web Service (FastAPI backend) + Adaption (`qwen4-35b-a3b`).
- **Rollback**: `master` and tag `v0.1.0-round2` remain untouched. If any regression appears after merging, redeploying `v0.1.0-round2` restores the Round 2 production state immediately.
