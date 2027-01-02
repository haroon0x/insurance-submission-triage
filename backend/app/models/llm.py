from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.submission import BuildingDetails, LocationValues


class LLMOutputModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class BusinessFacts(LLMOutputModel):
    business_name: str | None = None
    legal_name: str | None = None
    industry: str | None = None
    entity_type: str | None = None
    year_founded: int | None = None
    annual_revenue: int | None = None
    employees: int | None = None
    operations: str | None = None
    website: str | None = None
    phone: str | None = None


class BrokerFacts(LLMOutputModel):
    name: str | None = None
    firm: str | None = None
    email: str | None = None
    phone: str | None = None


class LocationExtract(LLMOutputModel):
    label: str
    address: str
    city: str
    state: str
    zip: str
    occupancy: str
    building: BuildingDetails
    values: LocationValues

    @field_validator("zip", mode="before")
    @classmethod
    def _coerce_zip(cls, value: object) -> object:
        if isinstance(value, int):
            return str(value)
        return value

    @field_validator("state", mode="before")
    @classmethod
    def _coerce_state(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class ClaimItemExtract(LLMOutputModel):
    date_of_loss: date
    cause: str
    status: Literal["closed", "open"]
    total_incurred: int


class ClaimsExtract(LLMOutputModel):
    received: bool
    issue_date: date | None = None
    period_start: date | None = None
    period_end: date | None = None
    years_provided: int | None = None
    claim_count: int | None = None
    open_claims: int | None = None
    total_incurred: int | None = None
    items: list[ClaimItemExtract] = Field(default_factory=list)


class ExtractedConflict(LLMOutputModel):
    field: str
    application_form: str
    schedule: str
    note: str | None = None
    broker_question: str | None = None
    source_locator: str | None = None


class ExtractedMissingItem(LLMOutputModel):
    kind: Literal["missing", "stale"]
    title: str
    detail: str
    broker_question: str | None = None
    source_label: str | None = None
    source_locator: str | None = None


class ExtractionResult(LLMOutputModel):
    business: BusinessFacts
    broker: BrokerFacts
    locations: list[LocationExtract] = Field(min_length=1)
    claims: ClaimsExtract
    conflicts: list[ExtractedConflict] = Field(default_factory=list)
    missing_items: list[ExtractedMissingItem] = Field(default_factory=list)


class ResearchQueryPlan(LLMOutputModel):
    query: str = Field(min_length=1)
    purpose: str = Field(min_length=1)


class ResearchPlan(LLMOutputModel):
    queries: list[ResearchQueryPlan] = Field(min_length=1, max_length=3)


class JudgedFinding(LLMOutputModel):
    candidate_id: str
    summary: str = Field(min_length=1)
    conflict_note: str | None = None


class JudgedRejection(LLMOutputModel):
    candidate_id: str
    reason: str = Field(min_length=1)


class ResearchJudgement(LLMOutputModel):
    summary: str = Field(min_length=1)
    findings: list[JudgedFinding] = Field(default_factory=list)
    rejected: list[JudgedRejection] = Field(default_factory=list)


class SummaryBlockDraft(LLMOutputModel):
    id: str | None = None
    type: Literal["summary"] = "summary"
    body: str = Field(min_length=1)

    @field_validator("body")
    @classmethod
    def _body_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("summary body must not be blank")
        return value


class ExtractedFactsBlockDraft(LLMOutputModel):
    id: str | None = None
    type: Literal["extracted_facts"] = "extracted_facts"


class BusinessContextBlockDraft(LLMOutputModel):
    id: str | None = None
    type: Literal["business_context"] = "business_context"


class AppetiteBlockDraft(LLMOutputModel):
    id: str | None = None
    type: Literal["appetite"] = "appetite"


class ConflictsBlockDraft(LLMOutputModel):
    id: str | None = None
    type: Literal["conflicts"] = "conflicts"


class OpenItemsBlockDraft(LLMOutputModel):
    id: str | None = None
    type: Literal["open_items"] = "open_items"


ReportBlockDraft = Annotated[
    SummaryBlockDraft
    | ExtractedFactsBlockDraft
    | BusinessContextBlockDraft
    | AppetiteBlockDraft
    | ConflictsBlockDraft
    | OpenItemsBlockDraft,
    Field(discriminator="type"),
]


class ReportDraft(LLMOutputModel):
    blocks: list[ReportBlockDraft] = Field(min_length=1)
