from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence

from app.formatting import format_currency, pluralize
from app.models.llm import ExtractionResult
from app.models.pipeline import ModelUsage, RuleEvaluation
from app.models.submission import (
    BusinessResearch,
    ReportBlock,
    SubmissionDocument,
    SummaryBlock,
)
from app.models.trace import (
    AgentTrace,
    TraceMessage,
    TraceStep,
    TraceToolCall,
)
from app.packets import PacketDefinition
from app.providers.opencode import ChatMessage
from app.providers.tinyfish import SearchAttempt
from app.rules.checks import AUTHORITY_LABELS, AUTHORITY_LIMITS

TRACE_NOTICE = "Live trial trace, saved from real calls."
TRACE_NOTICE_DETAIL = (
    "Prompts, raw outputs, and TinyFish search results are recorded for this run. "
    "The free model is tried first; OpenCode Go is used only on quota or availability errors."
)
TRACE_PROVIDER_LABEL = "OpenCode"
OUTPUT_SEPARATOR = "\n\n" + ("-" * 32) + "\n\n"


@dataclass(frozen=True)
class CallTrace:
    messages: tuple[TraceMessage, ...]
    raw_outputs: tuple[str, ...]


@dataclass(frozen=True)
class ResearchTraceData:
    at: str
    plan: CallTrace
    search_calls: tuple[TraceToolCall, ...]
    verify: CallTrace | None = None


def trace_messages(messages: Sequence[ChatMessage]) -> tuple[TraceMessage, ...]:
    traced: list[TraceMessage] = []
    for message in messages:
        role = message.get("role", "")
        if role not in {"system", "user"}:
            continue
        traced.append(TraceMessage(role=role, content=message.get("content", "")))
    return tuple(traced)


def format_completion_outputs(outputs: Sequence[str]) -> str:
    if not outputs:
        return ""
    if len(outputs) == 1:
        return outputs[0]
    sections: list[str] = []
    for index, text in enumerate(outputs, start=1):
        if index == 1:
            heading = "First model output"
        elif index == 2:
            heading = "Retry model output"
        else:
            heading = f"Model output {index}"
        sections.append(f"[{heading}]\n{text}")
    return OUTPUT_SEPARATOR.join(sections)


def format_research_output(label: str, call: CallTrace) -> str:
    sections: list[str] = []
    for index, text in enumerate(call.raw_outputs, start=1):
        if index == 1:
            heading = f"{label} model output"
        else:
            heading = f"{label} retry model output {index - 1}"
        sections.append(f"[{heading}]\n{text}")
    return OUTPUT_SEPARATOR.join(sections)


def model_label_from_usage(usages: Iterable[ModelUsage]) -> str:
    primary: list[str] = []
    fallback: list[str] = []
    for usage in usages:
        model = usage.model.strip()
        if not model:
            continue
        bucket = fallback if usage.fallback_used else primary
        if model not in bucket:
            bucket.append(model)
    labels: list[str] = list(primary)
    for model in fallback:
        label = f"{model} (OpenCode Go fallback)"
        if label not in labels:
            labels.append(label)
    return " + ".join(labels) if labels else "No model calls recorded"


def search_tool_call(query: str, purpose: str, attempt: SearchAttempt) -> TraceToolCall:
    arguments = {
        "query": query,
        "purpose": purpose,
        "params": {"location": "US", "language": "en"},
    }
    result = {
        "status": "ok" if attempt.ok else "error",
        "error": attempt.error,
        "candidates": [
            {
                "position": candidate.position,
                "title": candidate.title,
                "url": candidate.url,
                "site_name": candidate.site_name,
                "snippet": candidate.snippet,
            }
            for candidate in attempt.candidates
        ],
    }
    return TraceToolCall(
        name="search_web",
        arguments=json.dumps(arguments, indent=2),
        result=json.dumps(result, indent=2),
    )


def build_intake_step(
    *,
    packet: PacketDefinition,
    documents: Sequence[SubmissionDocument],
    parsed_documents: Mapping[str, str],
    at: str,
) -> TraceStep:
    fixture_lines = [
        f"- {item.filename} ({item.kind_label}, {item.format}, document id {item.document_id})"
        for item in packet.files
    ]
    input_text = f"Packet: {packet.id}\nFixtures:\n" + "\n".join(fixture_lines)
    sections: list[str] = []
    parsed_count = 0
    for document in documents:
        text = parsed_documents.get(document.id, "")
        page_text = (
            f", {pluralize(document.page_count, 'page')}" if document.page_count else ""
        )
        name_text = document.name or "not received"
        header = (
            f"{document.kind_label}: {name_text} ({document.format}{page_text}) "
            f"[{document.parse_status}] {document.status_note}"
        )
        if document.parse_status != "missing" and text.strip():
            parsed_count += 1
            sections.append(f"{header}\n{text.strip()}")
        else:
            sections.append(f"{header}\nUnparseable or missing: {document.status_note}")
    result = "\n\n".join(sections) if sections else "No documents in the packet."
    unparsed = len(documents) - parsed_count
    if unparsed:
        summary = (
            f"Grouped {pluralize(len(documents), 'document')}; parsed {parsed_count}, "
            f"{unparsed} unparseable or missing. No model call."
        )
    else:
        summary = (
            f"Grouped {pluralize(len(documents), 'document')}; parsed all {len(documents)}. "
            "No model call."
        )
    return TraceStep(
        id="intake",
        kind="code",
        title="Intake",
        summary=summary,
        at=at,
        input=input_text,
        result=result,
    )


def build_extraction_step(
    *, extraction: ExtractionResult, call: CallTrace, at: str
) -> TraceStep:
    claims_note = "claims received" if extraction.claims.received else "claims not received"
    business_name = (
        extraction.business.business_name
        or extraction.business.legal_name
        or "unknown business"
    )
    counts = (
        f"{pluralize(len(extraction.locations), 'location')}, "
        f"{pluralize(len(extraction.conflicts), 'conflict')}, "
        f"{pluralize(len(extraction.missing_items), 'missing or stale item')}"
    )
    return TraceStep(
        id="extraction",
        kind="llm",
        title="Extraction",
        summary=f"Model extracted validated facts: {counts}.",
        at=at,
        messages=list(call.messages),
        raw_output=format_completion_outputs(call.raw_outputs),
        result=(
            f"Validated extraction for {business_name}: {counts}; {claims_note}."
        ),
    )


def build_research_step(
    *, research: BusinessResearch, trace: ResearchTraceData
) -> TraceStep:
    messages: list[TraceMessage] = list(trace.plan.messages)
    raw_sections: list[str] = [format_research_output("Query planning", trace.plan)]
    if trace.verify is not None:
        messages.extend(trace.verify.messages)
        raw_sections.append(format_research_output("Verification", trace.verify))
    raw_output = OUTPUT_SEPARATOR.join(section for section in raw_sections if section)
    if research.status == "unavailable":
        summary = (
            f"Planned {pluralize(len(research.queries), 'search', 'searches')}; "
            "TinyFish returned no usable result. No verification call."
        )
    else:
        summary = (
            f"Planned and ran {pluralize(len(trace.search_calls), 'TinyFish search', 'TinyFish searches')}; "
            f"model verified candidates and returned {research.status.replace('_', ' ')}."
        )
    return TraceStep(
        id="research",
        kind="llm",
        title="Research",
        summary=summary,
        at=trace.at,
        messages=messages,
        tool_calls=list(trace.search_calls),
        raw_output=raw_output,
        result=json.dumps(research.model_dump(mode="json", by_alias=True), indent=2),
    )


def _facts_summary(extraction: ExtractionResult) -> str:
    business = extraction.business
    name_text = business.business_name or "Unknown business"
    if business.legal_name and business.legal_name != business.business_name:
        name_text += f" (legal name: {business.legal_name})"
    lines = [
        f"Business: {name_text}",
        f"Industry: {business.industry or 'not provided'}",
        f"Entity type: {business.entity_type or 'not provided'}",
        f"Year founded: {business.year_founded if business.year_founded is not None else 'not provided'}",
        (
            f"Annual revenue: {format_currency(business.annual_revenue)}"
            if business.annual_revenue is not None
            else "Annual revenue: not provided"
        ),
        f"Employees: {business.employees if business.employees is not None else 'not provided'}",
        f"Locations: {len(extraction.locations)}",
    ]
    for index, location in enumerate(extraction.locations, start=1):
        building = location.building
        if building.sprinklered is None:
            sprinklered = "sprinkler status not provided"
        elif building.sprinklered:
            sprinklered = "sprinklered"
        else:
            sprinklered = "not sprinklered"
        building_parts = [
            building.construction or "construction not provided",
            f"{building.stories} stories" if building.stories is not None else "stories not provided",
            f"built {building.year_built}" if building.year_built is not None else "year built not provided",
            sprinklered,
            f"{building.area_sq_ft:,} sq ft" if building.area_sq_ft is not None else "area not provided",
            (
                f"roof age {building.roof_age_years} years"
                if building.roof_age_years is not None
                else "roof age not provided"
            ),
        ]
        values = location.values
        label = f" ({location.label})" if location.label and location.label != f"Location {index}" else ""
        lines.append(
            f"- Location {index}{label}: {location.address}, {location.city}, "
            f"{location.state} {location.zip}; occupancy: {location.occupancy}; "
            f"building: {', '.join(building_parts)}; values: building "
            f"{format_currency(values.building)}, contents {format_currency(values.contents)}, "
            f"business income {format_currency(values.business_income)}, total "
            f"{format_currency(values.total)}"
        )
    claims = extraction.claims
    total_incurred = (
        format_currency(claims.total_incurred) if claims.total_incurred is not None else "not provided"
    )
    lines.append(
        f"Claims: {'received' if claims.received else 'not received'}; issue date "
        f"{claims.issue_date or 'not provided'}; period {claims.period_start or 'not provided'} to "
        f"{claims.period_end or 'not provided'}; years provided "
        f"{claims.years_provided if claims.years_provided is not None else 'not provided'}; "
        f"claims reported {claims.claim_count if claims.claim_count is not None else 'not provided'}, "
        f"open {claims.open_claims if claims.open_claims is not None else 'not provided'}; "
        f"total incurred {total_incurred}"
    )
    lines.append(f"Conflicts: {len(extraction.conflicts)}")
    lines.append(f"Missing or stale items: {len(extraction.missing_items)}")
    return "\n".join(lines)


def build_checks_step(
    *, extraction: ExtractionResult, rules: RuleEvaluation, at: str
) -> TraceStep:
    routing = rules.routing
    required_note = ""
    if routing.has_appetite_exception:
        required_note = (
            " (appetite exception, always referred)"
            if routing.required_authority == "cuo"
            else " (appetite exception)"
        )
    lines = ["Fixed review checks"]
    for check in rules.checks:
        lines.append(f"[{check.state}] {check.label}: {check.detail}")
    lines.extend(
        [
            "",
            "Authority and routing",
            f"Insured value: {format_currency(routing.insured_value)}",
            (
                f"Value authority: {AUTHORITY_LABELS[routing.value_authority]} "
                f"({AUTHORITY_LIMITS[routing.value_authority]})"
            ),
            (
                f"Required authority: {AUTHORITY_LABELS[routing.required_authority]}"
                f"{required_note}"
            ),
            f"Appetite exception: {'Yes' if routing.has_appetite_exception else 'No'}",
            f"Appetite status: {routing.appetite_status}",
            f"Readiness: {routing.readiness}",
            f"Open items: {routing.open_items}",
        ]
    )
    if rules.missing_items:
        for item in rules.missing_items:
            lines.append(f"- [{item.kind}] {item.title}: {item.detail}")
    else:
        lines.append("- None")
    lines.append(f"Conflicts: {len(rules.conflicts)}")
    for conflict in rules.conflicts:
        lines.append(
            f"- {conflict.field}: {conflict.form.value} vs {conflict.schedule.value}"
        )
    return TraceStep(
        id="checks",
        kind="code",
        title="Checks and routing",
        summary="Computed the fixed checks, routing, and readiness. No model call.",
        at=at,
        input=_facts_summary(extraction),
        result="\n".join(lines),
    )


def build_report_step(
    *, blocks: Sequence[ReportBlock], call: CallTrace, at: str
) -> TraceStep:
    block_types = ", ".join(block.type for block in blocks)
    summary_block = next((block for block in blocks if isinstance(block, SummaryBlock)), None)
    result = f"Validated blocks: {block_types}"
    if summary_block is not None:
        result += f"\n\nSummary:\n{summary_block.body}"
    return TraceStep(
        id="report",
        kind="llm",
        title="Report",
        summary=f"Model composed {pluralize(len(blocks), 'report block')}. It made no decision.",
        at=at,
        messages=list(call.messages),
        raw_output=format_completion_outputs(call.raw_outputs),
        result=result,
    )


def build_agent_trace(
    *,
    submission_id: str,
    saved_at: str,
    model_usages: Iterable[ModelUsage],
    intake: TraceStep,
    extraction: TraceStep,
    research: TraceStep,
    checks: TraceStep,
    report: TraceStep,
) -> AgentTrace:
    return AgentTrace(
        submission_id=submission_id,
        saved_at=saved_at,
        notice=TRACE_NOTICE,
        notice_detail=TRACE_NOTICE_DETAIL,
        provider_label=TRACE_PROVIDER_LABEL,
        model_label=model_label_from_usage(model_usages),
        steps=[intake, extraction, research, checks, report],
    )
