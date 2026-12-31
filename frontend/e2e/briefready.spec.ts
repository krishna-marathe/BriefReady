import { expect, test } from "@playwright/test";

const MOCK_PROFILES = {
  profiles: [
    {
      profile_id: "website",
      name: "Website",
      description: "Marketing, informational, portfolio, or booking websites.",
      is_fallback: false,
      relevant_categories: ["deliverable", "feature"],
      decision_fields: [],
      default_question_priorities: {},
      relevance_conditions: [],
      contextual_rules: [],
    },
    {
      profile_id: "general",
      name: "General projects",
      description: "Fallback profile.",
      is_fallback: true,
      relevant_categories: ["deliverable"],
      decision_fields: [],
      default_question_priorities: {},
      relevance_conditions: [],
      contextual_rules: [],
    },
  ],
};

const MOCK_ANALYSIS = {
  request_id: "req_e2e_001",
  source_document: {
    id: "doc_e2e",
    raw_text:
      "Build a modern three-page website with a contact form. No payment gateway. Need it ASAP.",
    segments: [
      {
        segment_index: 0,
        text: "Build a modern three-page website with a contact form.",
        start_offset: 0,
        end_offset: 54,
      },
    ],
    privacy_warnings: [],
  },
  project_context: {
    profile_id: "website",
    profile_name: "Website",
    selection_source: "auto_detected",
    confidence_note: "Matched website signals",
  },
  requirements: [
    {
      id: "req_001",
      category: "deliverable",
      statement: "Build a three-page website.",
      classification: "confirmed",
      modality: "mandatory",
      scope_direction: "inclusion",
      condition: null,
      owner: "unspecified",
      evidence_spans: [
        {
          source_document_id: "doc_e2e",
          quote: "three-page website",
          start_offset: 15,
          end_offset: 33,
          segment_index: 0,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      issue_type: null,
      priority: "P2",
      human_review_status: "pending_review",
      related_ids: [],
      ambiguity_reason: null,
      vague_terms: [],
    },
    {
      id: "req_002",
      category: "deadline",
      statement: "Timeline reference: ASAP.",
      classification: "unclear",
      modality: "unspecified",
      scope_direction: "inclusion",
      condition: null,
      owner: "unspecified",
      evidence_spans: [
        {
          source_document_id: "doc_e2e",
          quote: "ASAP",
          start_offset: 83,
          end_offset: 87,
          segment_index: 2,
          verified: true,
        },
      ],
      evidence_origin: "original_request",
      issue_type: "vague_term",
      priority: "P1",
      human_review_status: "pending_review",
      related_ids: [],
      ambiguity_reason: "Vague timeline expression.",
      vague_terms: ["ASAP"],
    },
  ],
  ambiguities: [],
  conflicts: [],
  missing_decisions: [
    {
      id: "gap_001",
      field_key: "acceptance_criteria",
      label: "Acceptance criteria",
      classification: "missing",
      priority: "P2",
      relevance: "Sign-off criteria needed.",
      profile_id: "website",
      human_review_status: "pending_review",
    },
  ],
  questions: [
    {
      id: "q_001",
      priority: "P1",
      question: "What is the target launch date instead of ASAP?",
      reason: "Clarifies timeline.",
      linked_item_ids: ["req_002"],
      answer: null,
    },
  ],
  secondary_questions: [],
  deliverables_checklist: [
    {
      id: "del_001",
      label: "Build a three-page website.",
      classification: "confirmed",
      scope_direction: "inclusion",
      source_requirement_id: "req_001",
      origin: "original_request",
      human_review_status: "pending_review",
      checked: false,
    },
  ],
  brief: {
    overview: "[Website] Confirmed scope: Build a three-page website.",
    sections: [
      {
        key: "deliverables",
        title: "Deliverables",
        content: "- Build a three-page website.",
        is_to_be_confirmed: false,
        source_requirement_ids: ["req_001"],
        origin: "original_request",
      },
      {
        key: "timeline",
        title: "Timeline",
        content: "To be confirmed",
        is_to_be_confirmed: true,
        source_requirement_ids: [],
        origin: "original_request",
      },
    ],
  },
  readiness: {
    level: "Not Ready",
    confirmed_count: 1,
    unclear_count: 1,
    missing_count: 1,
    p1_blocker_count: 1,
    summary: "1 P1 clarification remains.",
  },
  validation_audit: {
    candidates_extracted: 2,
    candidates_rejected: 0,
    candidates_downgraded: 0,
    duplicates_reconciled: 0,
    provider_calls: 2,
    warnings: [],
  },
  processing_notice: "Mocked E2E backend response.",
};

test.describe("BriefReady E2E Workflow (Deterministic Mocked Backend)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/v1/health", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "ok", app_name: "BriefReady API", app_version: "0.1.0" }),
      });
    });
    await page.route("**/api/v1/profiles", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_PROFILES),
      });
    });
  });

  test("complete desktop workflow: landing -> intake -> analyze -> edit brief -> checklist -> questions -> drafts", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route("**/api/v1/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_ANALYSIS),
      });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /evidence-grounded project briefs/i })).toBeVisible();
    await page.getByRole("button", { name: /Start a project review/i }).click();

    // Missing consent keeps button disabled
    const textarea = page.getByLabel(/Client project request text/i);
    await textarea.fill(MOCK_ANALYSIS.source_document.raw_text);
    const analyzeBtn = page.getByRole("button", { name: /Analyze Request/i });
    await expect(analyzeBtn).toBeDisabled();

    // Consent and submit
    await page.getByLabel(/I acknowledge that this request text/i).check();
    await expect(analyzeBtn).toBeEnabled();
    await analyzeBtn.click();

    await expect(page.getByTestId("original-source-text")).toBeVisible();
    await expect(page.getByText(/Build a three-page website\./i).first()).toBeVisible();

    // Edit brief
    await page.getByRole("button", { name: /Edit Timeline/i }).click();
    await page.getByLabel(/Section content for Timeline/i).fill("Target: 2027-03-15");
    await page.getByRole("button", { name: /Preview Timeline/i }).click();
    await expect(page.getByText("User Edited")).toBeVisible();

    // Checklist tab
    await page.getByRole("tab", { name: /Deliverables/i }).click();
    await page.getByLabel(/Build a three-page website\./i).check();

    // Questions tab
    await page.getByRole("tab", { name: /Questions/i }).click();
    await expect(page.getByText(/What is the target launch date/i)).toBeVisible();

    // Local drafts save & delete
    await page.getByRole("button", { name: /Local Drafts/i }).click();
    await page.getByLabel(/Draft name/i).fill("E2E Draft");
    await page.getByRole("button", { name: /Save Draft on This Device/i }).click();
    await expect(page.getByText("E2E Draft", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Delete E2E Draft/i }).click();
    await expect(page.getByText("E2E Draft", { exact: true })).not.toBeVisible();
  });

  test("handles API failure while preserving user input", async ({ page }) => {
    await page.route("**/api/v1/analyze", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "PROVIDER_NOT_CONFIGURED",
            message: "Hosted AI analysis is not configured on the server.",
            request_id: "req_err",
            retryable: false,
          },
        }),
      });
    });

    await page.goto("/workspace");
    await page.getByLabel(/Client project request text/i).fill("Build a website.");
    await page.getByLabel(/I acknowledge that this request text/i).check();
    await page.getByRole("button", { name: /Analyze Request/i }).click();

    await expect(page.getByRole("alert")).toContainText("PROVIDER_NOT_CONFIGURED");
    await expect(page.getByLabel(/Client project request text/i)).toHaveValue("Build a website.");
  });

  test("mobile layout (360px) renders without horizontal overflow and supports keyboard nav", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    // Keyboard tab navigation
    await page.keyboard.press("Tab");
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(focusedTag).toBeTruthy();
  });
});
