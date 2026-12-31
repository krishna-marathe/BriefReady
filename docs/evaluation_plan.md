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

### Test Corpus (Planned)
- **Size**: `30` realistic sample project requests spanning:
  - Marketing / business websites
  - Web applications & dashboards
  - Mobile apps
  - Design / branding requests
  - Adversarial / edge-case requests (extremely vague 1-liners, contradictory constraints, explicit exclusions, prompt-injection attempts)
- **Ground Truth**: Human annotations marking expected `Confirmed` items, `Unclear` phrases, `Missing` `P1` decisions, and `Conflict` pairs.

### Pilot User Study (Planned)
- **Participants**: At least `5` pilot users (freelancers, student developers, or small-team leads).
- **Tasks**: Review sample requests, inspect evidence, edit the brief, and copy client questions.
- **Recorded Signals**: Completion time, manual corrections needed, UI friction points, error rates, and ease-of-use rating.

---

## 3. Automated Regression & Verification Suites

| Suite | Tool | What It Verifies |
|---|---|---|
| **Backend Unit & Gate Tests** | `pytest` | Intake validation, vague-term rules, verbatim quote verifier, fail-closed rejection, `"To be confirmed"` brief assembly, error handling on mocked LLM failures. |
| **API Contract Tests** | `pytest` + `TestClient` | Schema compliance for `/health`, `/profiles`, `/analyze`, `/revalidate`, and standard error responses. |
| **Frontend Unit & Component Tests** | `vitest` + Testing Library | Status badges, inline brief editing, clipboard copy actions, privacy warning display, `localStorage` draft persistence. |
| **End-to-End Workflow Tests** | `playwright` | Full paste → analyze → review → edit → copy flow (and Round 3 evidence highlight + clarification loop) against a mocked/test backend. |
