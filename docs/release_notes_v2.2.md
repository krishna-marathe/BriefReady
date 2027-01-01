# BriefReady `v2.2.0` — Release Notes

**Release Tag**: `v2.2.0`  
**Branch**: `master` (merged from `feature/v2.2-phase6b-enhancements`)  
**Live Frontend**: https://briefready-chi-amber.vercel.app (`dpl_3sa7betn3yyQieSrp8KNKDY6cExJ`)  
**Live Backend**: https://briefready-feo3.onrender.com (`/api/v1/health` → `app_version: "2.2.0"`)  
**Hosted AI Provider**: Adaption (`qwen4-35b-a3b`)  
**Preserved Rollback Tags**: `v2.1.0`, `v2.0.0`, `v0.1.0-round2`

---

## What's New in `v2.2.0` (Phase 6B)

1. **Interactive Sandbox Demo (`sandboxDemo.ts`)**
   - Launch a clearly labelled synthetic sample project (`[SANDBOX DEMO] Horizon Bakery Website`) directly from the landing page or intake panel with **zero hosted LLM calls**.
   - Showcases evidence highlighting, client replies, clarification history, readiness progression (`55/100 -> 76/100`), version snapshots, baseline, acceptance criteria, and exports.
   - Strictly isolated from user `localStorage` drafts (`DraftsDrawer` blocks saving demo data) with **Reset Demo** and **Exit Demo** controls.

2. **Evidence-Grounded Definition of Ready Engine (`definitionOfReady.ts`, `DefinitionOfReadyCard.tsx`)**
   - Deterministically evaluates kickoff readiness (`Ready for Kickoff Review`, `Needs Clarification`, or `Blocked for Kickoff`) from actual conflicts, P1 missing decisions, high-severity risks, unclear P1 requirements, and confirmed deliverables.
   - Keeps **Specification Readiness** strictly separate from **Recorded Client Approval** and explicitly disclaims legal approval or guaranteed readiness.

3. **Requirement Evolution Timeline (`evolutionTimeline.ts`, `RequirementEvolutionTimeline.tsx`)**
   - Visualizes actual immutable version snapshots (`v1`, `v2`, ...) with historical readiness scores, score deltas, resolved decisions, remaining blockers, and explicit profile-change indicators. Never fabricates historical scores.

4. **First-Time User Experience (FTUX)**
   - Clear landing & intake entry points to the Interactive Sandbox Demo and a 3-step quick workflow guide for judges and first-time users.

---

## Verification & Known Limitations

- **Backend**: `89 passed, 0 failed` (`pytest`), `ruff check` clean.
- **Frontend**: `9 test files, 35 passed, 0 failed` (`vitest`), `eslint .`, `tsc -b && vite build` clean.
- **Live Production E2E**: `PROD_V22_E2E_OK | healthVersion=2.2.0 | score=65 / 100 | dorStatus=Blocked for Kickoff | dorApproval=No Client Approval Recorded | pdf=untitled-project-confirmed_scope.pdf | mobileOverflow=false | consoleErrors=0 | pageErrors=0`.
- **Known Limitations**: Held-out 10-case Adaption `qwen4-35b-a3b` confirmed precision is `85.71%` (`12/14`), scope comparison accuracy on 2 held-out cases is `50%` (`1/2`), Devanagari PDF export uses Print-to-PDF/Markdown fallbacks, Render free-tier cold starts take ~30–50s after idle, and the **five-user pilot remains pending** until real participant feedback is collected.
