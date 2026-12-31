"""Explainable deterministic project context classifier over bundled profiles."""

import re

from pydantic import BaseModel, Field

from app.schemas.project import ProjectContext, ProjectProfile


class ProfileMatchScore(BaseModel):
    """Non-probabilistic rule match summary for a candidate profile."""

    profile_id: str
    profile_name: str
    matched_signals: list[str] = Field(default_factory=list)


class ContextClassificationResult(BaseModel):
    """Explainable result of deterministic project type classification."""

    selected_profile_id: str
    selected_profile_name: str
    matched_signals: list[str] = Field(default_factory=list)
    alternative_profiles: list[ProfileMatchScore] = Field(default_factory=list)
    classification_reason: str
    manual_selection_recommended: bool = False
    context: ProjectContext


_PROFILE_SIGNALS: dict[str, tuple[str, ...]] = {
    "ecommerce": (
        "ecommerce",
        "e-commerce",
        "online store",
        "storefront",
        "product catalogue",
        "product catalog",
        "shopping cart",
        "cart",
        "checkout",
        "payment gateway",
        "stripe",
        "shopify",
        "woocommerce",
        "inventory",
        "sku",
        "shipping",
        "order management",
    ),
    "mobile_app": (
        "mobile app",
        "ios",
        "android",
        "react native",
        "flutter",
        "app store",
        "play store",
        "testflight",
        "push notification",
        "offline mode",
    ),
    "web_app": (
        "web app",
        "web application",
        "saas",
        "dashboard",
        "admin panel",
        "portal",
        "user roles",
        "multi-tenant",
        "authentication",
        "login",
        "crud",
        "workflow",
    ),
    "ui_ux_design": (
        "ui/ux",
        "ui design",
        "ux design",
        "wireframe",
        "wireframes",
        "figma",
        "prototype",
        "mockup",
        "mockups",
        "brand identity",
        "branding",
        "logo",
        "style guide",
        "design system",
    ),
    "marketing_creative": (
        "marketing",
        "campaign",
        "copywriting",
        "seo",
        "social media",
        "ad spend",
        "newsletter",
        "video production",
        "launch assets",
        "content calendar",
    ),
    "general_software": (
        "cli",
        "command-line",
        "automation script",
        "python script",
        "backend service",
        "microservice",
        "rest api",
        "graphql",
        "fastapi",
        "data pipeline",
        "etl",
        "sdk",
        "integration script",
    ),
    "website": (
        "website",
        "landing page",
        "brochure site",
        "portfolio site",
        "company site",
        "marketing site",
        "pages",
        "contact form",
        "booking",
        "wordpress",
        "webflow",
    ),
}


def _find_signals(lowered_text: str, keywords: tuple[str, ...]) -> list[str]:
    matched: list[str] = []
    for kw in keywords:
        if re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", lowered_text):
            matched.append(kw)
    return matched


def classify_project_context(
    raw_text: str,
    profiles: list[ProjectProfile],
    *,
    manual_profile_id: str | None = None,
) -> ContextClassificationResult:
    """Classify project type conservatively using keyword signals or manual override."""
    by_id = {p.profile_id: p for p in profiles}
    fallback = next((p for p in profiles if p.is_fallback), profiles[-1])

    if manual_profile_id is not None:
        chosen = by_id.get(manual_profile_id)
        if chosen is None:
            raise ValueError(f"Unknown manual profile_id '{manual_profile_id}'.")
        return ContextClassificationResult(
            selected_profile_id=chosen.profile_id,
            selected_profile_name=chosen.name,
            matched_signals=[],
            alternative_profiles=[],
            classification_reason=f"Explicitly selected by user ('{chosen.profile_id}').",
            manual_selection_recommended=False,
            context=ProjectContext(
                profile_id=chosen.profile_id,
                profile_name=chosen.name,
                selection_source="user_selected",
                confidence_note="User manually specified project profile.",
            ),
        )

    lowered = raw_text.lower()
    candidates: list[ProfileMatchScore] = []

    for profile in profiles:
        if profile.is_fallback:
            continue
        keywords = _PROFILE_SIGNALS.get(profile.profile_id, ())
        hits = _find_signals(lowered, keywords)
        if hits:
            candidates.append(
                ProfileMatchScore(
                    profile_id=profile.profile_id,
                    profile_name=profile.name,
                    matched_signals=hits,
                )
            )

    if not candidates:
        return ContextClassificationResult(
            selected_profile_id=fallback.profile_id,
            selected_profile_name=fallback.name,
            matched_signals=[],
            alternative_profiles=[],
            classification_reason=(
                "No specialized domain signals matched; using general fallback profile."
            ),
            manual_selection_recommended=True,
            context=ProjectContext(
                profile_id=fallback.profile_id,
                profile_name=fallback.name,
                selection_source="fallback",
                confidence_note="Fallback profile applied; manual confirmation recommended.",
            ),
        )

    # Sort deterministically: most distinct matched signals, then specificity priority
    specificity_order = [
        "ecommerce",
        "mobile_app",
        "ui_ux_design",
        "web_app",
        "general_software",
        "marketing_creative",
        "website",
    ]
    candidates.sort(
        key=lambda c: (
            -len(c.matched_signals),
            specificity_order.index(c.profile_id)
            if c.profile_id in specificity_order
            else 99,
        )
    )

    top = candidates[0]
    alternatives = candidates[1:]
    is_ambiguous = bool(
        alternatives and len(alternatives[0].matched_signals) == len(top.matched_signals)
    )

    reason = (
        f"Matched {len(top.matched_signals)} signal(s) for '{top.profile_id}': "
        + ", ".join(top.matched_signals[:5])
    )
    if is_ambiguous:
        reason += " (tied with alternative profile; manual confirmation recommended)."

    return ContextClassificationResult(
        selected_profile_id=top.profile_id,
        selected_profile_name=top.profile_name,
        matched_signals=top.matched_signals,
        alternative_profiles=alternatives,
        classification_reason=reason,
        manual_selection_recommended=is_ambiguous,
        context=ProjectContext(
            profile_id=top.profile_id,
            profile_name=top.profile_name,
            selection_source="auto_detected",
            confidence_note=reason,
        ),
    )
