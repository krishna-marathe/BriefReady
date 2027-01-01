"""Clarification question and client answer contracts."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import EvidenceOrigin, PriorityLevel


class ClarificationQuestion(BaseModel):
    """Prioritised, copy-ready question for the client."""

    id: str = Field(..., min_length=1, max_length=64)
    priority: PriorityLevel
    question: str = Field(..., min_length=1, max_length=600)
    reason: str = Field(..., min_length=1, max_length=400)
    linked_item_ids: list[str] = Field(..., min_length=1)
    answer: str | None = Field(default=None, max_length=2000)


class ClarificationAnswer(BaseModel):
    """Client response recorded separately from the original request."""

    question_id: str = Field(..., min_length=1, max_length=64)
    question_text: str = Field(..., min_length=1, max_length=600)
    answer_text: str = Field(..., min_length=1, max_length=2000)
    origin: EvidenceOrigin = EvidenceOrigin.CLIENT_CLARIFICATION


class ClientReplyRecord(BaseModel):
    """Immutable client reply recorded during Phase 5B clarification."""

    id: str = Field(..., min_length=1, max_length=64)
    reply_text: str = Field(..., min_length=1, max_length=10000)
    source_type: Literal["email", "chat", "meeting_notes", "other"] = "email"
    reply_date: str = Field(..., min_length=1, max_length=64)
    related_question_ids: list[str] = Field(default_factory=list)
    source_document_id: str | None = Field(default=None, max_length=128)
