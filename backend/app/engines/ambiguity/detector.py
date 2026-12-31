"""Context-aware ambiguity detection preserving explicit facts."""

from pydantic import BaseModel, Field

from app.engines.ambiguity.taxonomy import (
    AMBIGUITY_RULES,
    TECHNICAL_ALLOWLIST_RE,
    AmbiguityCategory,
)
from app.schemas.common import IssueType
from app.schemas.evidence import EvidenceSpan
from app.schemas.requirement import AmbiguityIssue


class AmbiguityFinding(BaseModel):
    """Detected ambiguity anchored to exact source offsets."""

    finding_id: str
    category: AmbiguityCategory
    phrase: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., gt=0)
    explanation: str
    related_requirement_id: str | None = None

    def to_ambiguity_issue(self, source_document_id: str) -> AmbiguityIssue:
        """Convert to public AmbiguityIssue schema."""
        issue_type = (
            IssueType.UNDERSPECIFIED_WORKFLOW
            if self.category == AmbiguityCategory.UNCLEAR_REFERENCE
            else IssueType.VAGUE_TERM
        )
        return AmbiguityIssue(
            id=self.finding_id,
            issue_type=issue_type,
            summary=f"{self.category.value.replace('_', ' ').title()}: '{self.phrase}'",
            explanation=self.explanation,
            flagged_terms=[self.phrase],
            evidence_spans=[
                EvidenceSpan(
                    source_document_id=source_document_id,
                    quote=self.phrase,
                    start_offset=self.start_offset,
                    end_offset=self.end_offset,
                    verified=True,
                )
            ],
            related_requirement_ids=(
                [self.related_requirement_id] if self.related_requirement_id else []
            ),
        )


def detect_ambiguities(raw_text: str) -> list[AmbiguityFinding]:
    """Detect vague wording and unclear references while respecting technical allowlists."""
    allow_spans = [(m.start(), m.end()) for m in TECHNICAL_ALLOWLIST_RE.finditer(raw_text)]
    findings: list[AmbiguityFinding] = []
    counter = 1

    def _inside_allowlist(start: int, end: int) -> bool:
        return any(s <= start and end <= e for s, e in allow_spans)

    for category, pattern, explanation in AMBIGUITY_RULES:
        for m in pattern.finditer(raw_text):
            if _inside_allowlist(m.start(), m.end()):
                continue
            findings.append(
                AmbiguityFinding(
                    finding_id=f"amb_{counter:03d}",
                    category=category,
                    phrase=m.group(0),
                    start_offset=m.start(),
                    end_offset=m.end(),
                    explanation=explanation,
                )
            )
            counter += 1

    findings.sort(key=lambda f: (f.start_offset, f.end_offset))
    return findings
