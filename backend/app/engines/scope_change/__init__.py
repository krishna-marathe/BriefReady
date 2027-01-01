"""Phase 5C semantic scope comparison & impact assessment engine."""

from app.engines.scope_change.engine import (
    compare_follow_up_to_baseline,
    validate_baseline_evidence,
)

__all__ = ["compare_follow_up_to_baseline", "validate_baseline_evidence"]
