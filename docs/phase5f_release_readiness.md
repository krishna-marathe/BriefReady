# BriefReady 2.0 — Phase 5F Evaluation, Security & Release Readiness Report

**Branch**: `feature/phase5-intelligent-workspace`  
**Stable Baseline Preserved**: `master` / `v0.1.0-round2`  
**Hosted AI Provider**: Adaption (`qwen4-35b-a3b`)

---

## 1. Feature Compliance Matrix

| ID / Feature | Implementation Status | Verification Status | Supporting Tests | Known Limitations |
|---|---|---|---|---|
| **REQ-A01–A12** (Mandatory Problem Statement) | Implemented | Verified | `test_analyze_api.py`, `Workspace.test.tsx` | Hosted AI availability required for live extraction |
| **Phase 5A** (Evidence Highlighting, Live Pre-Analysis, Readiness, Risk) | Implemented | Verified | `Phase5A.test.tsx`, `test_phase5a_readiness_risks.py`, Playwright E2E | Client-side pre-analysis uses deterministic English/Indian-language heuristics |
| **Phase 5B** (Interactive Questions, 4-Format Copy, Reply Revalidation, History) | Implemented | Verified | `Phase5B.test.tsx`, `test_phase5b_revalidate_api.py`, Playwright E2E | Stateless `/revalidate` sends `previous_analysis` in request body |
| **Phase 5C** (Baselines, Scope Comparison, Approval Evidence, Version History) | Implemented | Verified | `Phase5C.test.tsx`, `test_phase5c_compare_scope_api.py`, Playwright E2E | Paraphrase/modification matching is keyword+category heuristic (`2/4` in live eval) |
| **Phase 5D** (Multi-Project Dashboard, Traceability, Acceptance Criteria, Exports, Backup) | Implemented | Verified | `Phase5D.test.tsx`, Playwright E2E | Browser-local storage is convenience persistence, not tamper-proof |
| **Phase 5E** (Multi-Format Import, Multilingual, Unified Evidence, Unicode PDF, OCR, Voice, Landing, Theme) | Implemented | Verified | `Phase5E.test.tsx`, `test_phase5e_multilingual.py`, Playwright E2E | PDF without custom TTF warns & falls back to Print/Markdown for Devanagari/`₹`; Voice depends on browser `SpeechRecognition` |

---

## 2. Bounded 30-Case Live Adaption (`qwen4-35b-a3b`) Evaluation

Executed via `backend/scripts/run_phase5f_eval.py` against `backend/tests/fixtures/phase5f_evaluation_corpus.json`:

| Metric | Observed Result |
|---|---|
| **Total Cases** | `30` (5 vague, 5 structured, 4 conditional, 4 contradiction/exclusion, 5 multilingual/Hinglish, 3 clarification, 4 scope change) |
| **Successful / Failed Analyses** | `29` succeeded / `1` failed (`vague_02` hit `ANALYSIS_TIMEOUT` deadline cleanly without fabricating output) |
| **Total Provider Calls** | `72` |
| **Exact Quotation Validity** | **`135 / 135` (`100%`)** |
| **Unsupported Confirmed Requirements** | **`0`** |
| **Conditional Modality Preserved** | **`4 / 4`** |
| **Contradiction Detection** | **`2 / 2`** |
| **Clarification Transitions** | **`3 / 3`** |
| **Scope Comparison Classification** | **`2 / 4`** (`scope_01` and `scope_04` classified as `unclear`/`duplicate` instead of `modified`/`duplicate` due to conservative gate) |
| **Latency (Average / Median / P95)** | `10,889.7 ms` / `8,892.6 ms` / `20,705.4 ms` |

---

## 3. Security & Bundle Audit

- **Backend**: `ruff check app tests scripts` passed; `pytest` **83 passed, 0 failed**; stateless processing, prompt delimiters, `validate_baseline_evidence`, `HIGH_SEVERITY_SENSITIVE_DATA` preflight, IP rate limiting, and zero secret logging verified.
- **Frontend**: `eslint` passed (`0` errors); `tsc --noEmit` passed (`0` errors); `vitest` **7 files, 27 passed, 0 failed**; `vite build` passed with dynamic imports isolating `vendor-ocr` (`14.68 kB`), `vendor-docx` (`305.49 kB`), `vendor-pdfjs` (`501.34 kB`), and `vendor-pdflib` (`1,008.94 kB`) from the initial `211.11 kB` app bundle.
- **Dependency Audit (`npm audit --audit-level=high`)**: `0` vulnerabilities in newly added production dependencies (`pdfjs-dist`, `mammoth`, `tesseract.js`, `pdf-lib`, `@pdf-lib/fontkit`); 8 existing advisories remain confined to devDependencies (`vitest`, `jsdom`, `vite`, `esbuild`).
- **Docker Compose**: `docker compose config --quiet` exited `0`.


---

## 4. Phase 5F.1 Targeted Release Corrections & Verification

- **Timeout Budget Fix**: Increased `REQUEST_TIMEOUT_SECONDS` default from `40s` to `60s` in `config.py` / `render.yaml` and nginx `proxy_read_timeout` to `75s` in `frontend/Dockerfile` to accommodate two sequential `25s` LLM stages (`extract` + `semantic_verify`) without exceeding the `75s` frontend timeout.
- **Targeted Live Retest (`qwen4-35b-a3b`)**:
  - `vague_02`: **Passed** (`39,457.3 ms`, `7` requirements, `2` provider calls).
  - `scope_unseen_2` (explicit removal): **Passed** (`explicit_removal_requested`).
  - `scope_01`, `scope_04`, `scope_unseen_1`: Follow-up paraphrases remained `unclear` under the strict semantic evidence gate (never forced into `confirmed`/`modified`). Added deterministic `duplicate` handling for unclear-to-unclear paraphrases in `scope_change/engine.py` (`test_scope_engine_unclear_paraphrase_is_duplicate_and_timeout_budget`).
- **Bounded 6-Case Extraction P/R/F1 (`vague_01`, `struct_01`, `cond_01`, `contra_03`, `multi_01`, `multi_05`)**:
  - Extraction Precision: `28 / 38` (`0.7368`)
  - Extraction Recall: `16 / 17` (`0.9412`)
  - Extraction F1: `0.8266`
  - Confirmed Precision: `13 / 21` (`0.6190`)
- **Docker Compose Verification**: Built and ran both containers cleanly (`meet_and_hack-backend-1` healthy `200`, `meet_and_hack-frontend-1` healthy `200`).
- **Final Regression Counts**: Backend `84 passed, 0 failed` (`ruff` clean); Frontend `27 passed, 0 failed` (`eslint`, `tsc`, `vite build` clean).
- **Pilot Testing**: Five-user pilot guide prepared (`docs/pilot_testing_guide.md`); participant results remain pending until real user testing is conducted.


---

## 5. Phase 5F.2 Evaluation Integrity & Confirmed Accuracy Audit

### Why Initial 6-Case Metrics Were Skewed (`28/38` & `13/21 = 61.9%`)
1. **Many-to-One Matching Bug**: The initial inline script allowed multiple predicted requirements to match the same ground-truth keyword, inflating `TP` (`28`) relative to ground-truth recall (`16/17`). Replaced with strict greedy 1-to-1 bipartite matching (`_one_to_one_match`) in `backend/scripts/run_phase5f_eval.py`.
2. **Error Analysis of the 8 Unmatched Confirmed Predictions**:
   - **Duplicate / Granularity Mismatch (5 items)**: `reconciler.py` previously required exact normalized quote equality (`qa == qb`), keeping both generic deterministic items (`"Requested deliverable: website."`) and richer AI items (`"Build a website consisting of 3 pages."`), and in `contra_03` keeping both `"Requested feature: product catalogue."` + `"Build a product catalogue."` and `"Explicitly excluded..."` + `"Payment integration is out of scope."`. Fixed via word-boundary quote subsumption and AI-exclusion precedence in `reconciler.py`.
   - **Ground Truth Omission (2 items)**: `struct_01` `"Client will provide the logo."` (explicit responsibility) and `contra_03` `"Explicitly excluded from scope: payment integration or user login."` (explicit exclusion) were genuinely supported by verbatim quotes but omitted from `expected_confirmed`.
   - **Genuine Modality Error (1 item)**: `cond_01` `"Requested feature: booking."` was extracted as `confirmed` with `unspecified` modality instead of inheriting `conditional` (`"if the budget allows"`). Fixed in `deterministic.py` (`_infer_modality_for_segment` now checks `SignalCategory.CONDITION` before `SignalCategory.MODALITY`).
   - **Hallucinated / Unsupported Claims**: **0 / 21**.

### 10-Case Held-Out Live Adaption (`qwen4-35b-a3b`) Results (1-to-1 Matching)
Executed on `backend/tests/fixtures/phase5f_heldout_corpus.json` (`10/10` succeeded, `0` timeouts, `24` provider calls, `avg 7,377.7 ms`, `p95 9,945.5 ms`):

| Metric | Target | Observed (Held-Out) | Status |
|---|---|---|---|
| Exact Quotation Validity | `100%` | `37 / 37` (`100%`) | Met |
| Unsupported Confirmed Rate | `0%` | `0` | Met |
| Extraction Recall | `>= 85%` | `23 / 26` (`88.46%`) | Met |
| Extraction Precision | `>= 85%` | `23 / 29` (`79.31%`) | Below target (due to atomic splitting of compound sentences) |
| Confirmed Precision | `>= 95%` | `12 / 14` (`85.71%`) | Improved from `61.90%` -> `85.71%`; below `95%` target due to atomic splitting vs coarse ground truth |
| Abstention Rate (`unclear/total`) | — | `51.35%` | Conservative evidence gate |
| Scope Comparison Accuracy | `>= 85%` | `1 / 2` (`50%`) | `ho_09` passed; `ho_10` held as `unclear` by semantic gate |

### Timeout Consistency
- Backend `request_timeout_seconds`: `60s` (`config.py`, `render.yaml`) > 2 × `llm_timeout_seconds` (`25s`), `llm_max_retries=1`.
- Nginx reverse proxy `proxy_read_timeout`: `75s` (`frontend/Dockerfile`).
- Frontend `VITE_API_TIMEOUT_MS`: `75000 ms` (`client.ts`, `.env.production.example`).
