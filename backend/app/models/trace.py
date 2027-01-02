from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, model_serializer
from pydantic.alias_generators import to_camel

TraceStepId = Literal["intake", "extraction", "research", "report", "checks"]
TraceStepKind = Literal["code", "llm"]
TraceRole = Literal["system", "user"]


class TraceModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class TraceMessage(TraceModel):
    role: TraceRole
    content: str


class TraceToolCall(TraceModel):
    name: str
    arguments: str
    result: str


class TraceStep(TraceModel):
    id: TraceStepId
    kind: TraceStepKind
    title: str
    summary: str
    at: str
    messages: list[TraceMessage] | None = None
    tool_calls: list[TraceToolCall] | None = None
    input: str | None = None
    raw_output: str | None = None
    result: str

    @model_serializer(mode="wrap")
    def _omit_empty_fields(self, handler):
        data = handler(self)
        return {key: value for key, value in data.items() if value is not None}


class AgentTrace(TraceModel):
    submission_id: str
    saved_at: str
    notice: str
    notice_detail: str
    provider_label: str
    model_label: str
    steps: list[TraceStep]
