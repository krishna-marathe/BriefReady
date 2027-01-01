"""Prioritised, deduplicated client clarification question generator."""

from pydantic import BaseModel, Field

from app.schemas.clarification import ClarificationQuestion
from app.schemas.common import Classification, PriorityLevel, RequirementCategory
from app.schemas.requirement import MissingDecision, Requirement

_DEFAULT_PRIMARY_LIMIT = 7

_FIELD_QUESTION_TEMPLATES: dict[str, str] = {
    "required_pages": (
        "Which specific pages or sections should be included "
        "(e.g., Home, About, Services, Contact)?"
    ),
    "functional_features": "What exact interactive features or user workflows are needed?",
    "content_ownership": (
        "Who will provide the written copy, images, and brand assets, and when will they be ready?"
    ),
    "design_requirements": (
        "Do you have existing brand guidelines or reference websites for the visual style?"
    ),
    "timeline": "What is your target launch date or preferred delivery milestone?",
    "budget": "Do you have an allocated budget range or commercial constraint for this project?",
    "hosting_responsibility": "Who will manage domain registration, hosting, and deployment?",
    "acceptance_criteria": "What criteria or sign-off steps will define project completion?",
    "product_catalogue": (
        "How many products/variants will the store launch with, and are they physical or digital?"
    ),
    "checkout_workflow": "Should checkout support guest users, accounts, taxes, or discount codes?",
    "payment_requirements": "Which payment gateways and currencies need to be supported?",
    "delivery": "What shipping zones, rates, or fulfillment methods are required?",
    "order_management": "What order notifications, invoicing, or return workflows are needed?",
    "target_platforms": (
        "Which mobile platforms (iOS, Android, or both) and minimum OS versions are targeted?"
    ),
    "user_roles_auth": "What user roles, permissions, and login methods are required?",
    "core_workflows": (
        "What are the primary user workflows and data entities the application must support?"
    ),
    "integrations_apis": "Which third-party APIs or external systems must be integrated?",
    "design_deliverables": (
        "Which design deliverables are expected (wireframes, Figma files, prototypes, brand guide)?"
    ),
    "screen_or_asset_count": "Approximately how many screens or brand assets are in scope?",
    "revision_rounds": (
        "How many feedback/revision rounds should be included, and who is the final approver?"
    ),
    "maintenance_support": (
        "What post-launch maintenance, bug-fix window, or ongoing support SLA is expected?"
    ),
    "accessibility": (
        "Are there specific accessibility requirements (e.g., WCAG 2.1 AA or keyboard navigation)?"
    ),
    "deployment_responsibility": (
        "Who will handle production deployment, environment configuration, and final handover?"
    ),
}


class QuestionGenerationResult(BaseModel):
    """Primary prioritised questions plus secondary backlog."""

    primary_questions: list[ClarificationQuestion] = Field(default_factory=list)
    secondary_questions: list[ClarificationQuestion] = Field(default_factory=list)


def _priority_for_unclear_req(req: Requirement, profile_id: str) -> PriorityLevel:
    if req.category in {RequirementCategory.DEADLINE, RequirementCategory.DELIVERABLE}:
        return PriorityLevel.P1
    if req.category == RequirementCategory.FEATURE:
        return PriorityLevel.P1
    if req.category == RequirementCategory.CONSTRAINT and profile_id == "ui_ux_design":
        return PriorityLevel.P1
    return PriorityLevel.P2


def _question_for_unclear_req(req: Requirement) -> str:
    quote = req.evidence_spans[0].quote if req.evidence_spans else req.statement
    if req.category == RequirementCategory.DEADLINE:
        return (
            f"You mentioned '{quote}'—what is the specific target date or "
            "timeframe you are aiming for?"
        )
    if req.category == RequirementCategory.FEATURE:
        return (
            f"For '{quote}', what specific workflow, user actions, "
            "or integrations should it support?"
        )
    if req.category == RequirementCategory.RESPONSIBILITY:
        return (
            f"Regarding '{quote}', can you confirm who owns this deliverable "
            "and when it will be provided?"
        )
    return (
        f"Could you clarify what '{quote}' means in concrete terms "
        "(e.g., examples or measurable criteria)?"
    )


def generate_questions(
    *,
    requirements: list[Requirement],
    missing_decisions: list[MissingDecision],
    profile_id: str,
    primary_limit: int = _DEFAULT_PRIMARY_LIMIT,
) -> QuestionGenerationResult:
    """Generate concise, deduplicated, prioritised questions from Unclear + Missing items."""
    all_questions: list[ClarificationQuestion] = []
    seen_topics: set[str] = set()
    counter = 1

    # 1. Questions for Unclear requirements
    for req in requirements:
        if req.classification != Classification.UNCLEAR:
            continue
        q_text = _question_for_unclear_req(req)
        topic_key = q_text.lower()
        if topic_key in seen_topics:
            continue
        seen_topics.add(topic_key)

        prio = _priority_for_unclear_req(req, profile_id)
        all_questions.append(
            ClarificationQuestion(
                id=f"q_{counter:03d}",
                priority=prio,
                question=q_text,
                reason=req.ambiguity_reason or "Clarifies an ambiguous requirement in the request.",
                linked_item_ids=[req.id],
            )
        )
        counter += 1

    # 2. Questions for Missing decisions (deduplicated against unclear topics)
    for gap in missing_decisions:
        q_text = _FIELD_QUESTION_TEMPLATES.get(
            gap.field_key,
            f"Could you clarify your requirements regarding {gap.label.lower()}?",
        )
        topic_key = gap.label.lower()
        if topic_key in seen_topics or q_text.lower() in seen_topics:
            continue
        seen_topics.add(topic_key)
        seen_topics.add(q_text.lower())

        all_questions.append(
            ClarificationQuestion(
                id=f"q_{counter:03d}",
                priority=gap.priority,
                question=q_text,
                reason=gap.relevance,
                linked_item_ids=[gap.id],
            )
        )
        counter += 1

    prio_rank = {"P1": 0, "P2": 1, "P3": 2}
    all_questions.sort(key=lambda q: (prio_rank.get(q.priority.value, 9), q.id))

    return QuestionGenerationResult(
        primary_questions=all_questions[:primary_limit],
        secondary_questions=all_questions[primary_limit:],
    )
