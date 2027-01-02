from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


DocumentKind = Literal["application", "schedule", "claims", "cover"]
DocumentFormat = Literal["PDF", "Excel", "Scan", "Email"]
DocumentParseStatus = Literal["parsed", "parsed_scan", "missing", "stale"]
Readiness = Literal["ready", "needs_clarification"]
SubmissionStatus = Literal["new", "in_review", "awaiting_broker"]
AuthorityLevel = Literal["underwriter", "senior", "cuo"]
DecisionType = Literal["quote", "decline", "refer"]
AppetiteDimension = Literal["Industry", "Building", "State"]
AppetiteStatus = Literal["within", "exception", "unclear"]
ResearchStatus = Literal["verified_findings", "no_verified_match", "not_run", "unavailable"]
ReportBlockType = Literal[
    "summary",
    "extracted_facts",
    "business_context",
    "appetite",
    "conflicts",
    "open_items",
]


class Broker(CamelModel):
    name: str
    firm: str
    email: str
    phone: str


class DocumentSource(CamelModel):
    connector: str
    message_id: str
    subject: str
    attachment_index: int | None
    attachment_count: int


class SubmissionDocument(CamelModel):
    id: str
    kind: DocumentKind
    kind_label: str
    name: str | None
    format: DocumentFormat
    page_count: int | None
    size_label: str | None
    received_at: str
    parse_status: DocumentParseStatus
    status_note: str
    source: DocumentSource


class BuildingDetails(CamelModel):
    construction: str | None
    stories: int | None
    year_built: int | None
    sprinklered: bool | None
    area_sq_ft: int | None
    roof_age_years: int | None


class LocationValues(CamelModel):
    building: int
    contents: int
    business_income: int
    total: int


class LocationRecord(CamelModel):
    id: str
    label: str
    address: str
    city: str
    state: str
    zip: str
    occupancy: str
    building: BuildingDetails
    values: LocationValues


class ClaimRecord(CamelModel):
    id: str
    date_of_loss: str
    cause: str
    status: Literal["closed", "open"]
    total_incurred: int


class ClaimsSummary(CamelModel):
    status: Literal["current", "stale", "missing"]
    issue_date: str | None
    period_start: str | None
    period_end: str | None
    years_provided: int | None
    age_days: int | None
    claim_count: int | None
    open_claims: int | None
    total_incurred: int | None
    note: str
    items: list[ClaimRecord]


class ExtractedOverview(CamelModel):
    legal_name: str
    industry: str
    entity_type: str
    year_founded: int
    annual_revenue: int
    employees: int
    operations: str
    locations: list[LocationRecord]
    value_source: str
    claims: ClaimsSummary


class SourceRef(CamelModel):
    document_id: str | None = None
    label: str
    locator: str


class MissingItem(CamelModel):
    id: str
    kind: Literal["missing", "stale"]
    title: str
    detail: str
    sources: list[SourceRef]
    broker_question: str


class ConflictSide(CamelModel):
    label: str
    value: str
    source: SourceRef


class ConflictItem(CamelModel):
    id: str
    field: str
    form: ConflictSide
    schedule: ConflictSide
    difference: str
    note: str
    broker_question: str


class AppetiteFinding(CamelModel):
    id: str
    dimension: AppetiteDimension
    subject: str
    status: AppetiteStatus
    finding: str
    guide_ref: SourceRef


class SummaryBlock(CamelModel):
    id: str
    type: Literal["summary"] = "summary"
    body: str


class ExtractedFactsBlock(CamelModel):
    id: str
    type: Literal["extracted_facts"] = "extracted_facts"


class BusinessContextBlock(CamelModel):
    id: str
    type: Literal["business_context"] = "business_context"


class AppetiteBlock(CamelModel):
    id: str
    type: Literal["appetite"] = "appetite"


class ConflictsBlock(CamelModel):
    id: str
    type: Literal["conflicts"] = "conflicts"


class OpenItemsBlock(CamelModel):
    id: str
    type: Literal["open_items"] = "open_items"


ReportBlock = Annotated[
    SummaryBlock
    | ExtractedFactsBlock
    | BusinessContextBlock
    | AppetiteBlock
    | ConflictsBlock
    | OpenItemsBlock,
    Field(discriminator="type"),
]


class PreparationReport(CamelModel):
    prepared_at: str
    blocks: list[ReportBlock]


class ResearchQuery(CamelModel):
    id: str
    query: str
    note: str


class ResearchFinding(CamelModel):
    id: str
    title: str
    url: str
    site_name: str
    accessed_at: str
    summary: str
    matched_on: list[str]
    conflict_note: str | None = None


class RejectedMatch(CamelModel):
    id: str
    query_id: str
    title: str
    url: str
    site_name: str
    reason: str


class BusinessResearch(CamelModel):
    status: ResearchStatus
    searched_at: str
    provider: str
    summary: str
    queries: list[ResearchQuery]
    findings: list[ResearchFinding]
    rejected: list[RejectedMatch]


class AuditDecision(CamelModel):
    decision: DecisionType
    reason: str
    authority_check: str
    routed_to: str | None = None
    version: int = 1


class AuditEntry(CamelModel):
    id: str
    at: str
    actor: str
    actor_role: str
    type: Literal["intake", "preparation", "research", "report", "clarification", "decision"]
    title: str
    detail: str
    info_used: list[str] | None = None
    research_log: list[str] | None = None
    decision: AuditDecision | None = None


class Submission(CamelModel):
    id: str
    inbox_message_id: str
    subject: str
    business_name: str
    broker: Broker
    industry: str
    city: str
    state: str
    state_name: str
    received_at: str
    status: SubmissionStatus
    readiness: Readiness
    insured_value: int | float
    disputed_form_value: int | float | None = None
    location_count: int
    headline: str
    documents: list[SubmissionDocument]
    overview: ExtractedOverview
    missing_items: list[MissingItem]
    conflicts: list[ConflictItem]
    appetite: list[AppetiteFinding]
    report: PreparationReport
    research: BusinessResearch
    audit: list[AuditEntry]
