# Evaluation Plan — BriefReady

> [!IMPORTANT]
> All metrics and sample sizes in this document are **planned evaluation targets** from `BriefRead_Dhurandhar_Krishna_Marathe.pdf` (Slide 11). No benchmarks or user studies have been executed in Phase 0.

---

## 1. Planned Success Metrics & Targets

| Metric | Planned Target | Measurement Method |
|---|---|---|
| **Confirmed Requirement Precision** | `≥ 90%` | Compare AI-validated `Confirmed` items against human-annotated ground truth on held-out requests. |
| **Exact Source Quote Validity** | `100%` | Automated check verifying every `Confirmed` and `Unclear` quote exists verbatim in `raw_text` with valid `start_char..end_char`. |
| **Important Gap Detection Recall** | `≥ 80%` | Compare flagged `Missing` + `Unclear` items against a human-labelled checklist of critical scope decisions. |
| **Brief Preparation Time Reduction** | `≥ 40% less time` | Compare median time to produce a reviewable brief + questions using BriefReady vs. manual preparation. |
| **Ease of Use (Pilot Rating)** | `≥ 4.0 / 5.0` | Post-task rating from pilot users on the paste → review → edit → copy workflow. |

---

## 2. Evaluation Dataset & Pilot Protocol (Rounds 2–3)

### Test Corpus (Implemented: `backend/tests/fixtures/evaluation_corpus.json`)
- **Size**: `30` synthetic project requests (`5` clear, `6` vague, `6` incomplete, `5` conflicting, `4` conditional, `4` adversarial/invalid) across all `8` domain profiles, with `14` marked `held_out: true`.
- **Reproducible Runner**: `python backend/scripts/run_evaluation.py` (measures offline deterministic pipeline; live hosted LLM evaluation requires authorized credentials).
- **Ground Truth**: Manual annotations for expected profile, confirmed quotes, unclear phrases, exclusions, conditional quotes, suppressed gaps, and `must_not_confirm` invariants.

### Pilot User Study (Planned — Not Yet Executed)
- **Participants**: At least `5` pilot users (freelancers, student developers, or small-team leads).
- **Procedure**: Each participant reviews 3–5 sample requests, inspects source quotes, edits the generated brief, toggles deliverables, and copies client questions while timing completion and recording ease-of-use (`1–5`) and friction points. No pilot data has been collected yet.

---

## 3. Automated Regression & Verification Suites

| Suite | Tool | What It Verifies |
|---|---|---|
| **Backend Unit & Gate Tests** | `pytest` | Intake validation, vague-term rules, verbatim quote verifier, fail-closed rejection, `"To be confirmed"` brief assembly, error handling on mocked LLM failures. |
| **API Contract Tests** | `pytest` + `TestClient` | Schema compliance for `/health`, `/profiles`, `/analyze`, `/revalidate`, and standard error responses. |
| **Frontend Unit & Component Tests** | `vitest` + Testing Library | Status badges, inline brief editing, clipboard copy actions, privacy warning display, `localStorage` draft persistence. |
| **End-to-End Workflow Tests** | `playwright` | Full paste → analyze → review → edit → copy flow (and Round 3 evidence highlight + clarification loop) against a mocked/test backend. |
