# API Contracts — BriefReady

All backend endpoints live under `/api/v1` and exchange JSON validated by Pydantic v2 schemas. TypeScript interfaces in `frontend/src/types/` MUST mirror these contracts exactly.

---

## 1. Endpoints Overview

| Method | Path | Purpose | Tier |
|---|---|---|---|
| `GET` | `/api/v1/health` | Liveness & configuration readiness check (never leaks secrets) | Tier B |
| `GET` | `/api/v1/profiles` | List available bundled project requirement profiles | Tier B |
| `POST` | `/api/v1/analyze` | Analyze one pasted project request and return a grounded review | Tier A/B |
| `POST` | `/api/v1/revalidate` | Apply client clarification answers and revalidate affected scope | Tier C |

---

## 2. Shared Data Types & Enums

### Enums
```json
RequirementStatus: "Confirmed" | "Unclear" | "Missing"
RequirementCategory: "deliverable" | "feature" | "constraint" | "deadline" | "responsibility" | "exclusion"
Modality: "mandatory" | "optional" | "conditional"
OwnerRole: "client" | "builder" | "shared" | "unspecified"
PriorityLevel: "P1" | "P2" | "P3"
ItemOrigin: "source_extracted" | "user_edited" | "user_added" | "clarification_resolved"
ReadinessLevel: "Not Ready" | "Needs Clarification" | "Ready for Estimate"
```

### `SourceEvidence`
```json
{
  "quote": "booking functionality",
  "start_char": 31,
  "end_char": 52,
  "segment_index": 0,
  "verified": true
}
```
- **Invariant**: If `status == "Confirmed"`, `evidence` MUST be non-null and `evidence.verified == true`.
- **Invariant**: `raw_text[start_char:end_char]` MUST match `quote` (or its whitespace-normalized equivalent).

### `RequirementItem`
```json
{
  "id": "req_01",
  "title": "Booking functionality",
  "description": "Website must include booking functionality.",
  "category": "feature",
  "status": "Unclear",
  "modality": "mandatory",
  "condition": null,
  "excluded": false,
  "owner": "unspecified",
  "origin": "source_extracted",
  "evidence": {
    "quote": "booking functionality",
    "start_char": 31,
    "end_char": 52,
    "segment_index": 0,
    "verified": true
  },
  "ambiguity_reason": "Booking workflow details (calendar sync, payments, notifications, user accounts) are not specified.",
  "vague_terms": []
}
```

### `MissingDecision`
```json
{
  "id": "gap_01",
  "field_key": "page_count",
  "label": "Number of pages / views",
  "status": "Missing",
  "priority": "P1",
  "relevance": "Page count directly determines design, development effort, and timeline.",
  "profile_id": "website"
}
```

### `ConflictItem` *(Tier C)*
```json
{
  "id": "conf_01",
  "summary": "Timeline vs. scope conflict",
  "explanation": "Request asks for immediate delivery ('ASAP') while requiring unspecified booking workflows.",
  "related_requirement_ids": ["req_01", "req_02"],
  "evidence": [
    { "quote": "booking functionality", "start_char": 31, "end_char": 52, "segment_index": 0, "verified": true },
    { "quote": "Need it ASAP.", "start_char": 54, "end_char": 67, "segment_index": 1, "verified": true }
  ]
}
```

### `ClarificationQuestion`
```json
{
  "id": "q_01",
  "priority": "P1",
  "question": "What should the booking functionality support (e.g., time-slot selection, calendar sync, payments, or email confirmations)?",
  "reason": "Clarifies core feature scope and third-party integration effort.",
  "linked_item_ids": ["req_01"],
  "answer": null
}
```

### `BriefSection` & `ProjectBrief`
```json
{
  "overview": "Build a website with booking functionality.",
  "sections": [
    {
      "key": "confirmed_deliverables",
      "title": "Confirmed Deliverables & Features",
      "content": "- Website\n- Booking functionality (workflow details to be confirmed)",
      "is_tbc": false,
      "source_requirement_ids": ["req_00", "req_01"]
    },
    {
      "key": "timeline",
      "title": "Timeline & Deadlines",
      "content": "To be confirmed",
      "is_tbc": true,
      "source_requirement_ids": []
    }
  ]
}
```
- **Invariant**: Whenever `source_requirement_ids` is empty (and no user edit overrides it), `content` MUST be `"To be confirmed"` and `is_tbc` MUST be `true`.

---

## 3. Endpoint Specifications

### `GET /api/v1/health`
**Response `200 OK`**:
```json
{
  "status": "ok",
  "version": "0.1.0",
  "llm_configured": true
}
```

### `GET /api/v1/profiles`
**Response `200 OK`**:
```json
{
  "profiles": [
    {
      "id": "website",
      "name": "Marketing / Business Website",
      "description": "Brochure, landing, or booking websites.",
      "expected_fields": ["page_count", "content_ownership", "design_references", "deadline", "budget", "hosting_domain", "acceptance_criteria"]
    }
  ]
}
```

### `POST /api/v1/analyze`
**Request Body**:
```json
{
  "raw_text": "Build a modern website with booking functionality. Need it ASAP.",
  "profile_id": null
}
```
- Validation: `raw_text` must be a non-empty string (`min_length=10`, `max_length=20000` after strip). `profile_id` is optional (`null` = auto-detect).

**Response `200 OK`** (`ReviewResponse`):
```json
{
  "request_id": "req_uuid_v4",
  "raw_text": "Build a modern website with booking functionality. Need it ASAP.",
  "detected_profile": {
    "id": "website",
    "name": "Marketing / Business Website",
    "confidence": "rule_matched"
  },
  "privacy_warnings": [],
  "requirements": [],
  "missing_decisions": [],
  "conflicts": [],
  "questions": [],
  "deliverables_checklist": [
    {
      "id": "chk_01",
      "label": "Website",
      "status": "Confirmed",
      "source_requirement_id": "req_00",
      "origin": "source_extracted",
      "checked": false
    }
  ],
  "brief": {
    "overview": "...",
    "sections": []
  },
  "readiness": {
    "level": "Not Ready",
    "confirmed_count": 2,
    "unclear_count": 3,
    "missing_count": 5,
    "p1_blocker_count": 4,
    "summary": "Readiness score 25/100: 4 critical (P1) clarification(s) and 3 unclear item(s) must be resolved before estimation.",
    "score": 25,
    "max_score": 100,
    "factors": [
      {
        "category": "deliverables",
        "label": "Deliverables",
        "weight": 25,
        "earned_points": 25,
        "status": "confirmed",
        "reason": "1 confirmed deliverable(s) with verified source evidence."
      }
    ],
    "excluded_categories": [],
    "blocking_decisions": ["Target launch date"],
    "recommended_actions": ["Send the 4 critical (P1) clarification question(s) to the client."],
    "confidence_disclaimer": "Readiness measures deterministic specification completeness, not AI model confidence."
  },
  "risks": [
    {
      "id": "risk_001",
      "risk_type": "missing_deadline",
      "title": "Unconfirmed or Vague Delivery Deadline",
      "reason": "Timeline uses vague wording (e.g., ASAP/quickly) without a concrete target date.",
      "severity": "high",
      "priority": "P1",
      "supporting_evidence": [],
      "related_requirement_ids": [],
      "recommended_action": "Ask the client for a concrete target launch date and any hard external milestones."
    }
  ],
  "validation_audit": {
    "candidates_extracted": 5,
    "candidates_rejected": 0,
    "candidates_downgraded": 1,
    "warnings": []
  }
}
```

### `POST /api/v1/revalidate` *(Phase 5B — Implemented)*
**Request Body** (`RevalidationRequest`):
```json
{
  "previous_analysis": { "...": "AnalysisResult from /analyze" },
  "client_replies": [
    {
      "id": "reply_001",
      "reply_text": "Launch by 2027-04-15. Client will handle hosting.",
      "source_type": "email",
      "reply_date": "2027-01-01",
      "related_question_ids": ["q_001"]
    }
  ],
  "acknowledge_hosted_processing": true
}
```
**Response `200 OK`** (`RevalidationPreviewResponse`): Returns `request_id`, `revalidation_token`, `transitions` (`RequirementTransition[]` with `change_type`, `previous_statement`, `proposed_statement`, `previous_classification`, `proposed_classification`, `supporting_evidence`, `explanation`), and `proposed_analysis` (`AnalysisResult` with regenerated brief, checklist, questions, readiness, and risks) for user review before applying. `previous_analysis.source_document` remains immutable.

### `POST /api/v1/compare-scope` *(Phase 5C — Implemented)*
**Request Body** (`ScopeComparisonRequest`):
```json
{
  "baseline": { "...": "ProjectBaseline (is_user_reviewed=true, is_client_approved=false)" },
  "follow_up": {
    "id": "fu_001",
    "message_text": "Please expand the website to 5 pages and add a blog section.",
    "source_type": "email",
    "message_date": "2027-01-01",
    "related_version": 1
  },
  "previous_analysis": { "...": "Current AnalysisResult" },
  "acknowledge_hosted_processing": true
}
```
**Response `200 OK`** (`ScopeComparisonResponse`): Validates `baseline.requirements` against `baseline.source_document.raw_text`, extracts and gates follow-up evidence, classifies changes (`added`, `modified`, `explicit_removal_requested`, `unchanged`, `duplicate`, `conflicting`, `unclear`), computes qualitative `impact_summary`, and returns `proposed_analysis` + `comparison_token` for side-by-side review before applying.

### `POST /api/v1/profiles/preview-switch` *(Phase 6A — Implemented)*
**Request Body** (`ProfileSwitchPreviewRequest`):
```json
{
  "previous_analysis": { "...": "Current AnalysisResult" },
  "target_profile_id": "ecommerce",
  "check_config": {
    "enabled_checks": ["budget", "accessibility"],
    "disabled_checks": [],
    "custom_checks": [
      {
        "key": "gdpr_consent",
        "label": "GDPR Cookie Consent",
        "description": "Whether EU cookie consent is required.",
        "priority": "P1"
      }
    ]
  }
}
```
**Response `200 OK`** (`ProfileSwitchPreviewResponse`): Deterministically (zero LLM calls) recomputes `missing_decisions`, `questions`, `risks`, `readiness`, `brief`, and `deliverables_checklist` under `target_profile_id` and `check_config` while preserving `source_document`, all verified `requirements` (including `confirmed` scope and `evidence_spans`), `conflicts`, and `ambiguities`. Also, `check_config` is accepted as an optional field on `POST /api/v1/analyze` and `POST /api/v1/revalidate`.

---

## 4. Standard Error Contract

All `4xx` and `5xx` responses return a consistent JSON structure:

```json
{
  "error": {
    "code": "LLM_PROVIDER_TIMEOUT",
    "message": "The AI analysis provider timed out. Please retry in a moment.",
    "request_id": "req_uuid_v4",
    "retryable": true
  }
}
```

| HTTP Status | Error Code | Meaning |
|---|---|---|
| `400` | `INVALID_INPUT` | Empty, whitespace-only, or malformed request |
| `413` | `PAYLOAD_TOO_LARGE` | Request exceeds `20,000` character limit |
| `422` | `VALIDATION_ERROR` | Pydantic request schema failure |
| `429` | `RATE_LIMITED` | Upstream LLM or API rate limit reached |
| `502` | `LLM_INVALID_RESPONSE` | LLM returned unparseable or schema-invalid output (never fabricated) |
| `504` | `LLM_PROVIDER_TIMEOUT` | Upstream LLM exceeded configured timeout |
| `500` | `INTERNAL_ERROR` | Unexpected server error (stack trace never exposed to client) |
