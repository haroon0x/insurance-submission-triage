from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.models.submission import (
    AppetiteFinding,
    AppetiteStatus,
    AuthorityLevel,
    ClaimsSummary,
    ConflictItem,
    LocationRecord,
    MissingItem,
    Readiness,
    Submission,
)
from app.models.trace import AgentTrace

CheckState = Literal["pass", "action", "referral"]


class CheckRow(BaseModel):
    id: str
    label: str
    state: CheckState
    detail: str


class RoutingResult(BaseModel):
    insured_value: int | float
    value_authority: AuthorityLevel
    required_authority: AuthorityLevel
    has_appetite_exception: bool
    appetite_status: AppetiteStatus
    readiness: Readiness
    open_items: int


class RuleEvaluation(BaseModel):
    locations: list[LocationRecord]
    claims: ClaimsSummary
    missing_items: list[MissingItem]
    conflicts: list[ConflictItem]
    appetite: list[AppetiteFinding]
    state_name: str
    insured_value: int | float
    disputed_form_value: int | float | None = None
    value_source: str
    checks: list[CheckRow]
    routing: RoutingResult


class ModelUsage(BaseModel):
    step: str
    model: str
    fallback_used: bool = False


class RunMeta(BaseModel):
    models_used: list[ModelUsage] = Field(default_factory=list)
    timings_ms: dict[str, int] = Field(default_factory=dict)
    checks: list[CheckRow]
    routing: RoutingResult


class StoredRun(BaseModel):
    run_id: str
    submission: Submission
    meta: RunMeta
    trace: AgentTrace | None = None
