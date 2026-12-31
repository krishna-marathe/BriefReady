"""Versioned prompt metadata for contextual gap analysis (deterministic-first in Phase 3)."""

PROMPT_VERSION = "gaps-v1"

GAP_ANALYSIS_GUIDANCE = (
    "Evaluate profile decision fields strictly against validated client facts, "
    "suppressing fields that are already covered, explicitly excluded, or irrelevant."
)
