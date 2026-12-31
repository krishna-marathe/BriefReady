"""Context-aware missing decision detection over validated requirements."""

from app.schemas.common import Classification, RequirementCategory, ScopeDirection
from app.schemas.project import DecisionField, ProjectProfile
from app.schemas.requirement import MissingDecision, Requirement

_FIELD_COVERAGE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "required_pages": ("page", "pages", "screen", "screens", "home", "about", "contact"),
    "functional_features": ("booking", "form", "search", "login", "auth", "cms", "blog", "cart"),
    "content_ownership": ("logo", "content", "copy", "photos", "images", "assets"),
    "design_requirements": (
        "design",
        "modern",
        "minimalist",
        "figma",
        "mockup",
        "wireframe",
        "brand",
    ),
    "timeline": ("asap", "soon", "quickly", "week", "month", "friday", "202", "deadline", "launch"),
    "budget": ("$", "€", "£", "₹", "usd", "eur", "budget", "cost", "price"),
    "hosting_responsibility": (
        "hosting",
        "host",
        "domain",
        "dns",
        "ssl",
        "deploy",
        "vercel",
        "aws",
    ),
    "acceptance_criteria": (
        "acceptance",
        "definition of done",
        "sign-off",
        "signoff",
        "uat",
        "test",
    ),
    "product_catalogue": ("catalogue", "catalog", "product", "sku", "inventory"),
    "checkout_workflow": ("checkout", "cart"),
    "payment_requirements": ("payment", "stripe", "paypal", "razorpay"),
    "delivery": ("shipping", "delivery", "fulfillment"),
    "order_management": ("order", "invoice", "refund"),
    "target_platforms": ("ios", "android", "cross-platform", "react native", "flutter"),
    "user_roles_auth": ("role", "roles", "auth", "authentication", "login", "permission"),
    "core_workflows": ("workflow", "dashboard", "portal", "crud"),
    "integrations_apis": ("api", "integration", "webhook", "sync"),
    "design_deliverables": ("figma", "wireframe", "mockup", "prototype", "brand"),
    "screen_or_asset_count": ("screen", "screens", "page", "pages", "asset", "logo"),
    "revision_rounds": ("revision", "revisions", "round", "rounds", "feedback"),
    "core_deliverables": ("website", "app", "portal", "dashboard", "api", "script", "logo"),
    "scope_boundaries": ("no ", "exclude", "out of scope", "without"),
    "client_responsibilities": ("client will", "we will", "provide", "supply"),
}


def _is_field_covered_or_excluded(
    field: DecisionField,
    requirements: list[Requirement],
    raw_text_lower: str,
) -> bool:
    """Return True if field is already addressed (confirmed/unclear) or explicitly excluded."""
    keywords = _FIELD_COVERAGE_KEYWORDS.get(field.key, (field.key.replace("_", " "),))

    for req in requirements:
        req_text = f"{req.statement} {' '.join(sp.quote for sp in req.evidence_spans)}".lower()
        if any(kw in req_text for kw in keywords):
            # Covered by confirmed/unclear item, OR explicitly excluded by client
            if req.classification in {Classification.CONFIRMED, Classification.UNCLEAR}:
                return True
            if req.scope_direction == ScopeDirection.EXCLUSION:
                return True

    # Special case: timeline handled if any deadline requirement exists
    if field.key == "timeline" and any(
        r.category == RequirementCategory.DEADLINE for r in requirements
    ):
        return True

    # Special case: budget only applicable if triggered when applicable_by_default is False
    if not field.applicable_by_default:
        trigger_hints = ("budget", "quote", "price", "cost", "paid", "ad spend", "compliance")
        if not any(h in raw_text_lower for h in trigger_hints):
            return True

    return False


def detect_missing_decisions(
    *,
    profile: ProjectProfile,
    requirements: list[Requirement],
    raw_text: str,
) -> list[MissingDecision]:
    """Identify genuinely unresolved profile decision fields without inventing client facts."""
    raw_lower = raw_text.lower()
    missing: list[MissingDecision] = []
    counter = 1

    for field in profile.decision_fields:
        if _is_field_covered_or_excluded(field, requirements, raw_lower):
            continue

        priority = profile.default_question_priorities.get(field.key, field.priority)
        missing.append(
            MissingDecision(
                id=f"gap_{counter:03d}",
                field_key=field.key,
                label=field.label,
                classification=Classification.MISSING,
                priority=priority,
                relevance=field.description,
                profile_id=profile.profile_id,
            )
        )
        counter += 1

    # Sort P1 -> P2 -> P3
    prio_rank = {"P1": 0, "P2": 1, "P3": 2}
    missing.sort(key=lambda m: (prio_rank.get(m.priority.value, 9), m.id))
    return missing
