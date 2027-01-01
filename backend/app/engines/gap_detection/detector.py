"""Context-aware missing decision detection over validated requirements."""

from app.schemas.analysis import ProjectCheckConfig
from app.schemas.common import Classification, PriorityLevel, RequirementCategory, ScopeDirection
from app.schemas.project import DecisionField, ProjectProfile
from app.schemas.requirement import MissingDecision, Requirement

_ESSENTIAL_FIELD_KEYS = {
    "timeline",
    "core_deliverables",
    "required_pages",
    "functional_features",
    "product_catalogue",
    "design_deliverables",
}

OPTIONAL_CHECK_CATALOG: dict[str, DecisionField] = {
    "budget": DecisionField(
        key="budget",
        label="Budget",
        description="Allocated budget range or commercial constraints.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "timeline": DecisionField(
        key="timeline",
        label="Timeline",
        description="Target launch date, milestones, or review windows.",
        priority=PriorityLevel.P1,
        applicable_by_default=True,
    ),
    "revision_rounds": DecisionField(
        key="revision_rounds",
        label="Revision limits",
        description="Number of included design/implementation revision rounds and approver.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "content_ownership": DecisionField(
        key="content_ownership",
        label="Content ownership",
        description="Who provides written copy, images, brand assets, and translations.",
        priority=PriorityLevel.P1,
        applicable_by_default=True,
    ),
    "hosting_responsibility": DecisionField(
        key="hosting_responsibility",
        label="Hosting and domain",
        description="Who owns domain registration, DNS, SSL, and hosting setup.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "maintenance_support": DecisionField(
        key="maintenance_support",
        label="Maintenance and support",
        description="Post-launch maintenance, SLA, backups, and ongoing support expectations.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "user_roles_auth": DecisionField(
        key="user_roles_auth",
        label="User authentication",
        description="User roles, permissions, login methods, and access control.",
        priority=PriorityLevel.P1,
        applicable_by_default=True,
    ),
    "accessibility": DecisionField(
        key="accessibility",
        label="Accessibility",
        description="Target accessibility standards (e.g., WCAG 2.1 AA, keyboard navigation).",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "integrations_apis": DecisionField(
        key="integrations_apis",
        label="Technical integrations",
        description="Required third-party APIs, webhooks, CRM, or payment integrations.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "acceptance_criteria": DecisionField(
        key="acceptance_criteria",
        label="Acceptance criteria",
        description="Definition of done, browser/device support, and sign-off process.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
    "deployment_responsibility": DecisionField(
        key="deployment_responsibility",
        label="Deployment responsibility",
        description="Who handles production deployment, CI/CD, environment setup, and handover.",
        priority=PriorityLevel.P2,
        applicable_by_default=True,
    ),
}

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
    "maintenance_support": ("maintenance", "support", "sla", "retainer", "post-launch", "backup"),
    "accessibility": ("accessibility", "wcag", "a11y", "screen reader", "aria"),
    "deployment_responsibility": (
        "deploy",
        "deployment",
        "ci/cd",
        "release",
        "handover",
        "handoff",
    ),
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


def _resolve_effective_fields(
    profile: ProjectProfile,
    check_config: ProjectCheckConfig | None,
) -> list[DecisionField]:
    """Combine profile decision fields with user-enabled optional and custom checks."""
    if check_config is None:
        return list(profile.decision_fields)

    enabled = set(check_config.enabled_checks)
    disabled = set(check_config.disabled_checks) - _ESSENTIAL_FIELD_KEYS

    effective: list[DecisionField] = []
    seen_keys: set[str] = set()

    for field in profile.decision_fields:
        if field.key in disabled:
            continue
        if field.key in enabled and not field.applicable_by_default:
            effective.append(field.model_copy(update={"applicable_by_default": True}))
        else:
            effective.append(field)
        seen_keys.add(field.key)

    for key in check_config.enabled_checks:
        if key in seen_keys or key in disabled:
            continue
        catalog_field = OPTIONAL_CHECK_CATALOG.get(key)
        if catalog_field is not None:
            effective.append(catalog_field)
            seen_keys.add(key)

    for custom in check_config.custom_checks:
        if custom.key in seen_keys or custom.key in disabled:
            continue
        effective.append(
            DecisionField(
                key=custom.key,
                label=custom.label,
                description=custom.description,
                priority=custom.priority,
                applicable_by_default=True,
            )
        )
        seen_keys.add(custom.key)

    return effective


def detect_missing_decisions(
    *,
    profile: ProjectProfile,
    requirements: list[Requirement],
    raw_text: str,
    check_config: ProjectCheckConfig | None = None,
) -> list[MissingDecision]:
    """Identify genuinely unresolved profile decision fields without inventing client facts."""
    raw_lower = raw_text.lower()
    missing: list[MissingDecision] = []
    counter = 1

    effective_fields = _resolve_effective_fields(profile, check_config)

    for field in effective_fields:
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
