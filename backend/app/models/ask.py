from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

from app.models.submission import AuthorityLevel, CamelModel

MAX_QUESTION_CHARS = 500
MAX_HISTORY_TURNS = 4
MAX_HISTORY_ANSWER_CHARS = 4000

CheckState = Literal["pass", "action", "referral"]


def _clean_line(text: str) -> str:
    return " ".join(text.split())


class AskHistoryTurn(CamelModel):
    question: str
    answer: str

    @field_validator("question", mode="before")
    @classmethod
    def _clean_question(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = _clean_line(value)
            if not cleaned:
                raise ValueError("question must not be blank.")
            if len(cleaned) > MAX_QUESTION_CHARS:
                raise ValueError(f"question must be at most {MAX_QUESTION_CHARS} characters.")
            return cleaned
        return value

    @field_validator("answer", mode="before")
    @classmethod
    def _clean_answer(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = _clean_line(value)
            if not cleaned:
                raise ValueError("answer must not be blank.")
            if len(cleaned) > MAX_HISTORY_ANSWER_CHARS:
                raise ValueError(
                    f"answer must be at most {MAX_HISTORY_ANSWER_CHARS} characters."
                )
            return cleaned
        return value


class AskBroker(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    name: str = ""
    firm: str = ""
    email: str = ""
    phone: str = ""


class AskBuilding(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    construction: str | None = None
    stories: int | None = None
    year_built: int | None = None
    sprinklered: bool | None = None
    area_sq_ft: int | None = None
    roof_age_years: int | None = None


class AskLocationValues(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    building: int | float = 0
    contents: int | float = 0
    business_income: int | float = 0
    total: int | float = 0


class AskLocation(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    id: str
    label: str = ""
    address: str = ""
    city: str = ""
    state: str = ""
    zip: str = ""
    occupancy: str = ""
    building: AskBuilding = Field(default_factory=AskBuilding)
    values: AskLocationValues = Field(default_factory=AskLocationValues)


class AskClaim(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    date_of_loss: str = ""
    cause: str = ""
    status: str = ""
    total_incurred: int | float = 0


class AskClaims(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    status: str = "missing"
    issue_date: str | None = None
    period_start: str | None = None
    period_end: str | None = None
    years_provided: int | None = None
    age_days: int | None = None
    claim_count: int | None = None
    open_claims: int | None = None
    total_incurred: int | float | None = None
    note: str = ""
    items: list[AskClaim] = Field(default_factory=list)


class AskOverview(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    legal_name: str = ""
    industry: str = ""
    entity_type: str = ""
    year_founded: int | None = None
    annual_revenue: int | float | None = None
    employees: int | None = None
    operations: str = ""
    locations: list[AskLocation] = Field(default_factory=list)
    value_source: str = ""
    claims: AskClaims = Field(default_factory=AskClaims)


class AskDocument(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    id: str
    kind: str = ""
    kind_label: str = ""
    name: str | None = None
    format: str = ""
    page_count: int | None = None
    size_label: str | None = None
    received_at: str = ""
    parse_status: str = ""
    status_note: str = ""


class AskSourceRef(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    label: str = ""
    locator: str = ""


class AskMissingItem(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    id: str = ""
    kind: str = ""
    title: str = ""
    detail: str = ""
    broker_question: str = ""
    sources: list[AskSourceRef] = Field(default_factory=list)


class AskConflictSide(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    label: str = ""
    value: str = ""


class AskConflict(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    id: str = ""
    field: str = ""
    form: AskConflictSide = Field(default_factory=AskConflictSide)
    schedule: AskConflictSide = Field(default_factory=AskConflictSide)
    difference: str = ""
    note: str = ""
    broker_question: str = ""


class AskGuideRef(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    label: str = ""
    locator: str = ""


class AskAppetiteFinding(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    id: str = ""
    dimension: str = ""
    subject: str = ""
    status: str = ""
    finding: str = ""
    guide_ref: AskGuideRef = Field(default_factory=AskGuideRef)


class AskResearchQuery(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    query: str = ""
    note: str = ""


class AskResearchFinding(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    title: str = ""
    url: str = ""
    site_name: str = ""
    summary: str = ""
    matched_on: list[str] = Field(default_factory=list)
    conflict_note: str | None = None


class AskRejectedMatch(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    title: str = ""
    url: str = ""
    site_name: str = ""
    reason: str = ""


class AskResearch(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    status: str = "not_run"
    searched_at: str = ""
    provider: str = ""
    summary: str = ""
    queries: list[AskResearchQuery] = Field(default_factory=list)
    findings: list[AskResearchFinding] = Field(default_factory=list)
    rejected: list[AskRejectedMatch] = Field(default_factory=list)


class AskReportBlock(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    type: str
    body: str | None = None


class AskReport(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    prepared_at: str = ""
    blocks: list[AskReportBlock] = Field(default_factory=list)


class AskSubmission(CamelModel):
    """Compact, validated view of a file. Unknown fields are dropped, so raw
    document text, HTML, and trace data never reach the ask prompt."""

    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    id: str = Field(min_length=1)
    subject: str = ""
    business_name: str = ""
    broker: AskBroker = Field(default_factory=AskBroker)
    industry: str = ""
    city: str = ""
    state: str = ""
    state_name: str = ""
    received_at: str = ""
    status: str = ""
    readiness: str = ""
    insured_value: int | float = 0
    disputed_form_value: int | float | None = None
    location_count: int = 0
    headline: str = ""
    documents: list[AskDocument] = Field(default_factory=list)
    overview: AskOverview = Field(default_factory=AskOverview)
    missing_items: list[AskMissingItem] = Field(default_factory=list)
    conflicts: list[AskConflict] = Field(default_factory=list)
    appetite: list[AskAppetiteFinding] = Field(default_factory=list)
    report: AskReport = Field(default_factory=AskReport)
    research: AskResearch = Field(default_factory=AskResearch)


class AskCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    label: str
    state: CheckState
    detail: str


class AskRouting(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="ignore"
    )
    value_authority: AuthorityLevel
    required_authority: AuthorityLevel
    has_appetite_exception: bool


class AskRequest(CamelModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="forbid"
    )
    submission: AskSubmission
    checks: list[AskCheck]
    routing: AskRouting
    question: str
    history: list[AskHistoryTurn] = Field(
        default_factory=list, max_length=MAX_HISTORY_TURNS
    )

    @field_validator("question", mode="before")
    @classmethod
    def _clean_question(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = _clean_line(value)
            if not cleaned:
                raise ValueError("question must not be blank.")
            if len(cleaned) > MAX_QUESTION_CHARS:
                raise ValueError(f"question must be at most {MAX_QUESTION_CHARS} characters.")
            return cleaned
        return value


class AskResult(BaseModel):
    answer: str
    citations: list[str]
    visual: dict[str, str] | None
    model: str
    fallback_used: bool
    timings_ms: dict[str, int]
