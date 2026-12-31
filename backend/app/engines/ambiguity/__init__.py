"""Structured ambiguity taxonomy and context-aware detector."""

from app.engines.ambiguity.detector import AmbiguityFinding, detect_ambiguities
from app.engines.ambiguity.taxonomy import AmbiguityCategory

__all__ = ["AmbiguityCategory", "AmbiguityFinding", "detect_ambiguities"]
