# BriefReady v2.1 (Phase 6A) — Intelligent Workflow & UX Enhancements

**Branch:** `master` (merged from `feature/v2.1-workflow-enhancements`)  
**Release Tag:** `v2.1.0`  
**Status:** Released & verified in production (Vercel + Render + Adaption `qwen4-35b-a3b`)

---

## Implemented Features

1. **Inline Requirement & Risk Resolution (`InlineClarificationBox.tsx`)**
   - Unclear requirements, missing decisions, and risk cards provide an inline **Record clarification** action.
   - Supports inline answer input, source type (`email`, `chat`, `meeting_notes`, `other`), reply date, supporting client quote/evidence, edit/discard draft actions, and **Draft (Unverified)** / **Pending verification** badges.
   - Manual drafts are never auto-promoted to `confirmed`. Submitting for verification invokes `POST /api/v1/revalidate` and opens a **Review Before Applying** banner (`Apply Verified Changes` / `Cancel`), updating requirements, project brief, deliverables, readiness, risks, remaining questions, and clarification history.

2. **Intelligent Input Quality Detection (`validator.py`, `livePreAnalysis.ts`)**
   - Lightweight deterministic checks detect empty/whitespace-only input, meaningless repeated characters, accidental keyboard input, greetings without project information, placeholder text, and insufficient context.
   - Clearly invalid inputs are blocked locally and on the backend (`400 INVALID_INPUT`) before consuming hosted AI calls.
   - Valid short requests, Hindi/Marathi Devanagari requests, Hinglish requests, technical abbreviations, unfamiliar languages, and legitimate project names are never falsely rejected (uncertain inputs produce warnings with optional relevance confirmation).

3. **Context-Aware Next Actions (`recommendedActions.ts`, `RecommendedActionsPanel.tsx`)**
   - Deterministic, zero-LLM **Recommended Next Actions** panel prioritized by `P1 -> P2 -> P3` and source rank (`scope_change` > `conflict/P1 blocker` > `risk` > `unclear requirement` > `question`).
   - Clicking any action navigates directly to the linked requirement, missing decision, risk, clarification question, or scope change, and updates automatically after verified changes.

4. **Customizable Project Checks (`CustomChecksPanel.tsx`, `detector.py`, `scorer.py`)**
   - Supports toggling 11 optional checks (`budget`, `timeline`, `revision_rounds`, `content_ownership`, `hosting_responsibility`, `maintenance_support`, `user_roles_auth`, `accessibility`, `integrations_apis`, `acceptance_criteria`, `deployment_responsibility`) plus project-specific custom decision checks and **Reset to profile defaults**.
   - Preserves essential problem-statement requirements, generates corresponding missing decisions and clarification questions when unresolved, and updates readiness transparently without counting disabled optional checks.

5. **Post-Analysis Profile Switching (`ProfileSwitchPanel.tsx`, `POST /api/v1/profiles/preview-switch`)**
   - Allows switching the project profile after initial analysis with a deterministic, zero-LLM impact preview showing added/removed missing decisions, questions, readiness score delta, and risk count delta.
   - Preserves original request, all confirmed requirements and verified evidence, client replies, clarification history, and manual brief edits. Supports explicit confirmation before applying deterministically or re-running full AI analysis.

6. **Health Endpoint Version Metadata**
   - Updated default `app_version` in `backend/app/core/config.py` (and `docker-compose.yml`, `render.yaml`, `backend/.env.example`) to `2.1.0` so `GET /api/v1/health` reports `"app_version": "2.1.0"`.

---

## Production Verification & Known Limitations

- **Vercel Production Deployment**: `dpl_8YS2RU9R7BheCcJqb5JhevuSTfCY` (`https://briefready-chi-amber.vercel.app`)
- **Render Health Check**: `GET https://briefready-feo3.onrender.com/api/v1/health` -> `{"status":"ok","app_name":"BriefReady API","app_version":"2.1.0"}`
- **Automated Suites**: Backend `89 passed` (`pytest`, `ruff` clean); Frontend `8 files, 32 passed` (`vitest`, `eslint`, `tsc --noEmit`, `vite build` clean).
- **Production Playwright E2E**: `PROD_V21_E2E_OK | healthVersion=2.1.0 | initScore=24 / 100 | updatedScore=24 / 100 | pdf=untitled-project-confirmed_scope.pdf | mobileOverflow=false | consoleErrors=0 | pageErrors=0`.
- **Known Limitations**: Held-out 10-case Adaption `qwen4-35b-a3b` confirmed precision is `85.71%` (`12/14`), scope comparison accuracy on 2 held-out cases is `50%` (`1/2`), Devanagari PDF export uses Print-to-PDF/Markdown fallbacks, and the five-user pilot remains explicitly **pending** until real participant feedback is collected.
