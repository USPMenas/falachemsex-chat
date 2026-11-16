"""Pydantic mirrors of frontend/src/types/api.ts. Field names are camelCase on the wire."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.alias_generators import to_camel

from app.language import DEFAULT_LANGUAGE, Language

UserProfile = Literal["user", "health-professional"]
SafetyLevel = Literal["normal", "attention", "urgent"]

MAX_MESSAGE_CHARS = 2000
MAX_HISTORY_ITEMS = 10
MAX_HISTORY_CHARS = 12_000


class _Wire(BaseModel):
    # Unknown fields are ignored; both camelCase and snake_case are accepted on input.
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class HistoryItem(_Wire):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(max_length=MAX_HISTORY_CHARS)]


class ChatRequest(_Wire):
    # Accepted for contract compatibility; never used or logged.
    conversation_id: Annotated[str, StringConstraints(max_length=64)] = ""
    message: Annotated[str, StringConstraints(max_length=MAX_MESSAGE_CHARS)]
    profile: UserProfile
    # The interface language. Optional so older clients keep working (they get pt-BR).
    language: Language = DEFAULT_LANGUAGE
    history: Annotated[list[HistoryItem], Field(max_length=MAX_HISTORY_ITEMS)] = []

    @field_validator("message")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("empty message")
        return value

    @field_validator("history")
    @classmethod
    def _history_size(cls, value: list[HistoryItem]) -> list[HistoryItem]:
        if sum(len(item.content) for item in value) > MAX_HISTORY_CHARS:
            raise ValueError("history too long")
        return value


class Citation(_Wire):
    id: str
    title: str
    authors: list[str] | None = None
    year: int | None = None
    publisher: str | None = None
    url: str | None = None
    document_id: str | None = None
    chunk_id: str | None = None
    # The text the model read for this source (Markdown), already filtered for the profile:
    # the user profile never gets the clinical parts here either.
    excerpt: str | None = None


class ChatResponse(_Wire):
    message_id: str
    content: str
    citations: list[Citation] = []
    safety_level: SafetyLevel
    reviewed_at: str | None = None  # ISO YYYY-MM-DD
    # APP_ENV=dev only: the pipeline trace, for the presentation. Omitted otherwise.
    debug: dict | None = None
