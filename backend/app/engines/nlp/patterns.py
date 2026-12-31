"""Bounded, non-backtracking regex patterns for deterministic NLP signal extraction."""

import re

# A. Deliverables
DELIVERABLE_PATTERN = re.compile(
    r"\b(?:website|web\s+app(?:lication)?|mobile\s+app(?:lication)?|landing\s+page|"
    r"online\s+store|storefront|e-?commerce\s+(?:site|store|platform)|"
    r"dashboard|portal|logo|brand\s+identity|wireframes?|mockups?|prototype|"
    r"rest\s+api|backend\s+service|automation\s+script|marketing\s+campaign)\b",
    re.IGNORECASE,
)

# B. Functional features
FEATURE_PATTERN = re.compile(
    r"\b(?:booking(?:\s+functionality|\s+system|\s+flow)?|contact\s+form|"
    r"payment\s+(?:gateway|integration|processing)|checkout(?:\s+flow|\s+workflow)?|"
    r"product\s+catalog(?:ue)?|shopping\s+cart|user\s+(?:login|auth(?:entication)?|accounts?)|"
    r"search(?:\s+bar|\s+functionality)?|admin\s+panel|notifications?|cms|blog|"
    r"analytics|reporting|calendar\s+sync)\b",
    re.IGNORECASE,
)

# C. Non-functional constraints
CONSTRAINT_PATTERN = re.compile(
    r"\b(?:responsive|mobile[- ]friendly|wcag|accessible|accessibility|gdpr|hipaa|"
    r"ssl|https|seo[- ]friendly|cross[- ]browser|offline\s+support|"
    r"use\s+(?:react|next\.?js|fastapi|python|typescript|wordpress|shopify|tailwind))\b",
    re.IGNORECASE,
)

# G. Responsibilities and ownership
RESPONSIBILITY_PATTERN = re.compile(
    r"\b(?P<party>client|customer|we|our\s+team|you|developer|builder|agency|vendor)"
    r"\s+(?:will|must|shall|should|to)\s+"
    r"(?P<action>provide|supply|handle|manage|host|deliver|setup|set\s+up|own|review|approve)"
    r"(?:\s+the)?\s+(?P<object>[A-Za-z0-9][A-Za-z0-9\s/-]{1,50}?)"
    r"(?=[.,;\n]|$|\s+(?:and|but)\b)",
    re.IGNORECASE,
)

PASSIVE_RESPONSIBILITY_PATTERN = re.compile(
    r"\b(?P<object>content|copy|logo|images|photos|product\s+photos|hosting|domain|assets|branding)"
    r"\s+will\s+be\s+(?:provided|supplied|handled|managed)\s+by\s+"
    r"(?P<party>the\s+client|client|us|we|you|developer|builder|agency)\b",
    re.IGNORECASE,
)

DEFERRED_CONTENT_PATTERN = re.compile(
    r"\b(?:content|copy|logo|images|photos|assets)\s+will\s+be\s+provided\s+later\b",
    re.IGNORECASE,
)

# L. Unresolved references
UNRESOLVED_REFERENCE_PATTERN = re.compile(
    r"\b(?:like\s+the\s+existing\s+(?:website|site|app|system|portal)|"
    r"similar\s+to\s+the\s+previous\s+(?:design|version|site|app)|"
    r"same\s+as\s+(?:discussed|before|last\s+time)|"
    r"as\s+discussed\s+(?:earlier|previously|on\s+the\s+call)|"
    r"see\s+attached|attached\s+below)\b",
    re.IGNORECASE,
)
