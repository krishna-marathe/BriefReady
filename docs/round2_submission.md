# BriefReady — Round 2 Final Submission (`v0.1.0-round2`)

**Team**: Dhurandhar (Team Leader: Krishna Marathe)  
**Release Tag**: `v0.1.0-round2`  
**Repository**: https://github.com/krishna-marathe/BriefReady (`master`)

---

## 1. Live Public Deployment

- **Frontend (Vercel Hobby)**: https://briefready-chi-amber.vercel.app
- **Backend API (Render Free Docker Web Service)**: https://briefready-feo3.onrender.com
- **Health Endpoint**: https://briefready-feo3.onrender.com/api/v1/health
- **Hosted AI Provider & Model**: Adaption (`qwen4-35b-a3b`)

> [!NOTE]
> Render Free Web Services spin down after 15 minutes of inactivity. The first request after an idle period may take 30–50 seconds while the container wakes up. The frontend uses `VITE_API_TIMEOUT_MS=75000` and displays a cold-start notice after 10 seconds.

---

## 2. Feature Summary (Round 2 MVP)

BriefReady transforms one pasted natural-language client project request into a structured, evidence-grounded review without presenting assumptions as facts:

1. **Verbatim Request Preservation**: Preserves and displays the original client text unchanged alongside every extracted record.
2. **Privacy & Consent Gate**:
   - Deterministic pre-flight scanner detects potentially sensitive data (emails, phone numbers, API keys, tokens, private key markers) and blocks high-severity credential leaks before any hosted AI call.
   - Requires explicit user acknowledgment (`acknowledge_hosted_processing`) before transmitting text to the hosted AI provider.
3. **Hybrid Extraction & Hallucination Prevention Gate**:
   - Combines deterministic Python NLP signal extraction (dates, quantities, modality, exclusions, ownership, ambiguities) with structured JSON extraction from Adaption (`qwen4-35b-a3b`).
   - Validates every AI candidate against the source text for verbatim quotation accuracy and semantic support before allowing it into confirmed scope.
   - Unverified or unsupported AI claims are rejected or downgraded—never silently promoted to `Confirmed`.
4. **Three-Way Classification**:
   - `Confirmed`: Explicitly stated in the source with verbatim quotation and semantic support.
   - `Unclear`: Grounded in a real source phrase whose meaning, scope, or details remain ambiguous or conflicting.
   - `Missing`: Contextually relevant project decision not addressed by the client (never fabricated with fake quotes).
5. **Context-Aware Domain Profiles (8 Bundled YAML Profiles)**:
   - `website`, `web_app`, `ecommerce`, `mobile_app`, `ui_ux_design`, `general_software`, `marketing_creative`, and `general` fallback (plus Auto-detect).
   - Profiles guide gap detection and question prioritisation without inventing client facts.
6. **Editable Confirmed-Only Project Brief**:
   - Builds an editable brief strictly from confirmed details and marks unresolved fields as `"To be confirmed"`.
   - Tracks human reviewer edits separately from original client facts (distinct provenance).
7. **Deliverables Checklist & Prioritised Client Questions**:
   - Generates a confirmed deliverables checklist (excluding explicitly excluded items and keeping conditional items marked conditional).
   - Produces deduplicated, prioritised (`P1` / `P2` / `P3`) clarification questions ready to copy to the client.
8. **Standalone Operation & Opt-In Local Drafts**:
   - Works with zero external client-tool integrations (no Slack, Notion, Jira, or email required).
   - Stateless backend processing (no server-side request history stored by default) with optional browser `localStorage` drafts.

---

## 3. Live Demo Script (3–5 Minutes)

1. **Open the Landing Page**: Visit https://briefready-chi-amber.vercel.app. Highlight the problem statement (vague client requests leading to scope creep) and click **Start a project review**.
2. **Pre-Warm / Profile Selection**: On `/workspace`, show the 8 domain profiles loaded live from `GET /api/v1/profiles` (plus Auto-detect).
3. **Privacy & Consent Guardrail**: Paste Sample Request #2 below. Point out that the hosted-processing acknowledgment checkbox is **not** preselected and submission is disabled until acknowledged.
4. **Run Live Analysis**: Check the acknowledgment box and click **Analyze Request**. Wait for Adaption (`qwen4-35b-a3b`) + the validation gate to return results (typically ~4–8s warm, or ~30–50s on Render cold start).
5. **Inspect Evidence-Grounded Output**:
   - Show the **Original Request** panel preserved verbatim.
   - Review **Confirmed** items (`three-page website`, `contact form`, `Client will provide the logo`), **Conditional** (`booking if the budget allows`), **Excluded** (`No payment gateway`), **Unclear** (`ASAP`), and **Missing** decisions.
   - Point out that every `Confirmed` and `Unclear` item carries an exact verbatim source quote, while `Missing` items have no fabricated quotes.
6. **Edit, Copy & Export**:
   - Switch to **Project Brief**, edit a section, and show user-edit provenance plus `"To be confirmed"` placeholders.
   - Switch to **Deliverables** and **Client Questions**, toggle checklist items, and click **Copy** on the prioritised `P1`/`P2`/`P3` client questions.

---

## 4. Sample Project Requests

### Sample 1 — Basic Vague Request
```text
Build a modern website quickly.
```
*Expected behavior*: Identifies website development, flags `modern` and `quickly` as `Unclear`, does not invent a deadline, and surfaces relevant website missing decisions.

### Sample 2 — Structured Request with Condition, Exclusion & Ownership (Recommended Demo)
```text
Build a three-page website with a contact form. Client will provide the logo. Add booking if the budget allows. No payment gateway. Need it ASAP.
```
*Expected behavior*: Preserves `three-page` quantity, `contact form`, and `Client will provide the logo` as `Confirmed`; keeps `booking` as `conditional`; keeps `payment gateway` as `exclusion`; flags `ASAP` as `Unclear` without inventing a calendar date.

### Sample 3 — Contextual Relevance (Branding / Design)
```text
Design a minimalist brand identity and logo for a new restaurant.
```
*Expected behavior*: Selects `ui_ux_design` context and generates design-relevant missing decisions without irrelevant software/payment/hosting gaps.

### Sample 4 — Conflicting Requirements
```text
The website must include a payment gateway. Payment integration is not part of this project.
```
*Expected behavior*: Detects the contradiction and withholds an unsupported confirmed payment commitment pending human review.

---

## 5. Verified Test Results

All checks below were executed against the frozen Round 2 codebase:

| Verification Suite | Scope | Result |
|---|---|---|
| **Backend Unit & Integration (`pytest`)** | Intake, NLP, evidence gate, schemas, profiles, API routes, mocked provider contracts | **74 passed, 0 failed** |
| **Frontend Unit & Component (`vitest`)** | Landing/navigation, API error handling, workspace ack & draft persistence | **6 passed, 0 failed** |
| **Live Production Backend (`Render`)** | `GET /api/v1/health`, `GET /api/v1/profiles`, CORS preflight (`https://briefready-chi-amber.vercel.app`), `POST /api/v1/analyze` with Adaption `qwen4-35b-a3b` | **Passed** (`200` in `4511 ms`, `provider_calls=2`, `Confirmed=6`, `Unclear=4`, `Missing=3`, `Questions=7`; `422` on unacknowledged request) |
| **Live Production E2E (`Playwright` vs Vercel + Render)** | Full user journey on `https://briefready-chi-amber.vercel.app` + `360x800` mobile viewport | **Passed** (`0` console errors, `0` page errors, `0` mobile horizontal overflow) |

---

## 6. Known Limitations

1. **Render Free-Tier Cold Starts**: The backend spins down after 15 minutes of inactivity, causing a ~30–50s delay on the first request after idle.
2. **Single-Instance In-Memory Rate Limiting**: Rate limiting is enforced in-memory on a single Render instance (`numInstances: 1`); multi-instance scaling would require a shared rate-limit store or gateway.
3. **LLM Dependency & Latency**: Live extraction/semantic verification depends on external Adaption API availability and rate limits.
4. **Language & Rule Coverage**: Deterministic NLP patterns are primarily English-focused; complex domain-specific jargon may require human review.
5. **Round 3 Scope Deferred to Phase 5**: Interactive clickable source-span highlighting, full conflict-resolution UI, and multi-turn clarification revalidation loops are intentionally deferred to Phase 5.
