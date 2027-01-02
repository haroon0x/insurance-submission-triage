from __future__ import annotations

import json
import re
import time
from typing import Callable, TypeVar

from pydantic import ValidationError

from app.documents.parsers import format_file_size, parse_document_file
from app.formatting import (
    REPORT_BLOCK_TYPE_ORDER,
    format_currency,
    pluralize,
    report_block_labels,
    research_audit_log,
    research_headline,
    research_info_line,
)
from app.graph.state import PipelineDeps, PipelineState, iso_time
from app.models.llm import (
    AppetiteBlockDraft,
    BusinessContextBlockDraft,
    ConflictsBlockDraft,
    ExtractedFactsBlockDraft,
    ExtractionResult,
    ReportBlockDraft,
    ReportDraft,
    ResearchJudgement,
    ResearchPlan,
    SummaryBlockDraft,
)
from app.models.pipeline import (
    CheckRow,
    ModelUsage,
    RoutingResult,
    RuleEvaluation,
    RunMeta,
    StoredRun,
)
from app.models.trace import TraceMessage
from app.models.submission import (
    AppetiteBlock,
    AppetiteFinding,
    AuditEntry,
    Broker,
    BusinessContextBlock,
    BusinessResearch,
    ConflictsBlock,
    DocumentSource,
    ExtractedFactsBlock,
    ExtractedOverview,
    OpenItemsBlock,
    PreparationReport,
    ReportBlock,
    Submission,
    SubmissionDocument,
    SummaryBlock,
)
from app.packets import PacketDefinition, get_packet
from app.providers.opencode import ChatMessage
from app.rules.checks import (
    AUTHORITY_LABELS,
    AUTHORITY_LIMITS,
    evaluate_rules,
    state_name_for,
)
from app.rules.research import (
    CollectedCandidate,
    ResearchQueryResult,
    VerificationAnchors,
    anchors_from_extraction,
    assemble_research,
)
from app.trace import (
    CallTrace,
    build_agent_trace,
    build_checks_step,
    build_extraction_step,
    build_intake_step,
    build_report_step,
    build_research_step,
    trace_messages,
)

Validated = TypeVar("Validated")

MAX_CANDIDATES_PER_QUERY = 8
CANONICAL_BLOCK_IDS = {
    "summary": "summary",
    "extracted_facts": "extracted-facts",
    "business_context": "business-context",
    "appetite": "appetite",
    "conflicts": "conflicts",
    "open_items": "open-items",
}
REQUIRED_BLOCK_TYPES = ("summary", "extracted_facts", "business_context", "appetite")
FORBIDDEN_DECISION_PATTERN = re.compile(
    r"\b(?:recommend\w*|suggest\w*|approv\w*|declin\w*|quot\w*|refer(?:s|red|ring|ral|rals)?|decid\w*|decision\w*)\b",
    re.IGNORECASE,
)

EXTRACTION_SYSTEM_PROMPT = """You extract facts from commercial insurance broker submissions for a human underwriter.

Rules:
- Read only the supplied documents. Do not use outside knowledge and do not guess.
- Copy values exactly as they appear. Use null for any field that is not present. Optional contact fields such as website, phone, email, or fax are never missing items.
- Dates must use ISO format YYYY-MM-DD. Use true or false for sprinklered. Use "closed" or "open" for claim status.
- When two documents disagree, record both figures in conflicts. Never choose one.
- Record a missing or stale item in missing_items only for a core requirement supported by the documents: the application form, the schedule of locations and values, a five-year claims history issued within 90 days, building details for a location, or core insured values. Never list optional fields.
- Never recommend, suggest, approve, decline, quote, or refer. Do not make decisions.
- Return only JSON that matches the requested shape."""

EXTRACTION_SCHEMA = """{
  "business": {
    "business_name": "string or null",
    "legal_name": "string or null",
    "industry": "string or null",
    "entity_type": "string or null",
    "year_founded": "integer or null",
    "annual_revenue": "integer or null",
    "employees": "integer or null",
    "operations": "string or null",
    "website": "string or null",
    "phone": "string or null"
  },
  "broker": {
    "name": "string or null",
    "firm": "string or null",
    "email": "string or null",
    "phone": "string or null"
  },
  "locations": [
    {
      "label": "string",
      "address": "string",
      "city": "string",
      "state": "two-letter state code",
      "zip": "string",
      "occupancy": "string",
      "building": {
        "construction": "string or null",
        "stories": "integer or null",
        "year_built": "integer or null",
        "sprinklered": "boolean or null",
        "area_sq_ft": "integer or null",
        "roof_age_years": "integer or null"
      },
      "values": {
        "building": "integer",
        "contents": "integer",
        "business_income": "integer",
        "total": "integer"
      }
    }
  ],
  "claims": {
    "received": "boolean",
    "issue_date": "YYYY-MM-DD or null",
    "period_start": "YYYY-MM-DD or null",
    "period_end": "YYYY-MM-DD or null",
    "years_provided": "integer or null",
    "claim_count": "integer or null",
    "open_claims": "integer or null",
    "total_incurred": "integer or null",
    "items": [
      {
        "date_of_loss": "YYYY-MM-DD",
        "cause": "string",
        "status": "closed or open",
        "total_incurred": "integer"
      }
    ]
  },
  "conflicts": [
    {
      "field": "string",
      "application_form": "string",
      "schedule": "string",
      "note": "string or null",
      "broker_question": "string or null",
      "source_locator": "string or null"
    }
  ],
  "missing_items": [
    {
      "kind": "missing or stale",
      "title": "string",
      "detail": "string",
      "broker_question": "string or null",
      "source_label": "string or null",
      "source_locator": "string or null"
    }
  ]
}"""

RESEARCH_QUERY_SYSTEM_PROMPT = """You plan public web searches for a commercial insurance submission.

Rules:
- Produce 1 to 3 short search queries that could find the business's own website or public business records.
- Use the business name with city and state in one query, and the street address in another query.
- Never recommend, suggest, approve, decline, quote, or refer.
- Return only JSON in this shape: {"queries": [{"query": "...", "purpose": "..."}]}"""

RESEARCH_SYSTEM_PROMPT = """You verify public web search results for a commercial insurance submission.

Rules:
- A result is a finding only when it matches both the business name and at least one location anchor from the packet: city and state, street address, phone, or an owned domain.
- Reject directory pages, category pages, sitemaps, and companies that share only a word or a surname. List every rejected near match with a short reason.
- Base the answer only on the supplied search results. Do not invent sources or facts.
- External research never changes submission facts and never triggers a decision, referral, or routing change.
- Never recommend, suggest, approve, decline, quote, or refer.
- Return only JSON that matches the requested shape."""

REPORT_SYSTEM_PROMPT = """You prepare a submission report for a human underwriter.

Rules:
- Allowed block types: summary, extracted_facts, business_context, appetite, conflicts, open_items.
- summary, extracted_facts, business_context, and appetite are always present. Include conflicts only when the application form and schedule disagree. Include open_items only when a missing or stale item is open.
- The summary block describes the file in plain text. It never grades the file, recommends an outcome, or points to a decision.
- In the summary, never use these words or their variants: recommend, suggest, approve, decline, quote, refer, decide, decision. Describe routing as requiring the named authority level.
- Use the supplied facts, checks, routing, open items, conflicts, and research as they are. Do not change them.
- Never recommend, suggest, approve, decline, quote, or refer. The agent makes no decision.
- Return only JSON with this shape: { "blocks": [ ... ] }. Every block has "type". Only the summary block has "body" with your summary text. Do not add other fields."""


class OutputValidationError(Exception):
    pass


class ModelOutputError(Exception):
    code = "invalid_model_output"

    def __init__(self, step: str, message: str) -> None:
        super().__init__(message)
        self.step = step
        self.message = message


def parse_json_object(text: str) -> dict[str, object]:
    stripped = text.strip()
    if stripped.startswith("```"):
        fenced = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", stripped, re.DOTALL)
        if fenced:
            stripped = fenced.group(1).strip()
    try:
        value = json.loads(stripped)
    except json.JSONDecodeError as exc:
        raise OutputValidationError(
            f"Response was not valid JSON: {exc.msg} (line {exc.lineno}, column {exc.colno})."
        ) from None
    if not isinstance(value, dict):
        raise OutputValidationError("Response JSON must be an object.")
    return value


def _format_validation_error(exc: ValidationError) -> str:
    parts: list[str] = []
    for error in exc.errors()[:5]:
        location = ".".join(str(piece) for piece in error["loc"]) or "body"
        parts.append(f"{location}: {error['msg']}")
    return "; ".join(parts)


def _complete_validated(
    deps: PipelineDeps,
    *,
    step: str,
    messages: list[ChatMessage],
    validator: Callable[[str], Validated],
    usage_sink: list[ModelUsage],
) -> tuple[Validated, CallTrace]:
    completion = deps.llm.complete(messages, allow_fallback=True)
    usage_sink.append(
        ModelUsage(step=step, model=completion.model, fallback_used=completion.fallback_used)
    )
    traced_messages = list(trace_messages(messages))
    raw_outputs = [completion.text]
    try:
        validated = validator(completion.text)
    except OutputValidationError as first_error:
        retry_note = (
            f"Your previous response failed validation: {first_error} "
            "Return only corrected JSON that matches the required shape."
        )
        retry_messages: list[ChatMessage] = [
            *messages,
            {"role": "assistant", "content": completion.text},
            {"role": "user", "content": retry_note},
        ]
        retry = deps.llm.complete(retry_messages, allow_fallback=False)
        usage_sink.append(
            ModelUsage(step=step, model=retry.model, fallback_used=retry.fallback_used)
        )
        raw_outputs.append(retry.text)
        traced_messages.append(TraceMessage(role="user", content=retry_note))
        try:
            validated = validator(retry.text)
        except OutputValidationError as second_error:
            raise ModelOutputError(
                step,
                f"{step} returned invalid output after one retry: {second_error}",
            ) from None
    return validated, CallTrace(
        messages=tuple(traced_messages),
        raw_outputs=tuple(raw_outputs),
    )


def validate_extraction(text: str) -> ExtractionResult:
    payload = parse_json_object(text)
    try:
        return ExtractionResult.model_validate(payload)
    except ValidationError as exc:
        raise OutputValidationError(_format_validation_error(exc)) from None


def validate_research_plan(text: str) -> ResearchPlan:
    payload = parse_json_object(text)
    try:
        plan = ResearchPlan.model_validate(payload)
    except ValidationError as exc:
        raise OutputValidationError(_format_validation_error(exc)) from None
    for item in plan.queries:
        if not item.query.strip() or not item.purpose.strip():
            raise OutputValidationError("Each query and purpose must be non-blank.")
    return plan


def validate_research_judgement(text: str) -> ResearchJudgement:
    payload = parse_json_object(text)
    try:
        judgement = ResearchJudgement.model_validate(payload)
    except ValidationError as exc:
        raise OutputValidationError(_format_validation_error(exc)) from None
    if not judgement.summary.strip():
        raise OutputValidationError("summary must not be blank.")
    return judgement


def _output_block(block: ReportBlockDraft) -> ReportBlock:
    canonical_id = CANONICAL_BLOCK_IDS[block.type]
    if isinstance(block, SummaryBlockDraft):
        return SummaryBlock(id=canonical_id, type="summary", body=block.body.strip())
    if isinstance(block, ExtractedFactsBlockDraft):
        return ExtractedFactsBlock(id=canonical_id, type="extracted_facts")
    if isinstance(block, BusinessContextBlockDraft):
        return BusinessContextBlock(id=canonical_id, type="business_context")
    if isinstance(block, AppetiteBlockDraft):
        return AppetiteBlock(id=canonical_id, type="appetite")
    if isinstance(block, ConflictsBlockDraft):
        return ConflictsBlock(id=canonical_id, type="conflicts")
    return OpenItemsBlock(id=canonical_id, type="open_items")


def make_report_validator(
    *, has_conflicts: bool, has_open_items: bool
) -> Callable[[str], list[ReportBlock]]:
    def validate(text: str) -> list[ReportBlock]:
        payload = parse_json_object(text)
        try:
            draft = ReportDraft.model_validate(payload)
        except ValidationError as exc:
            raise OutputValidationError(_format_validation_error(exc)) from None

        types = [block.type for block in draft.blocks]
        if len(types) != len(set(types)):
            raise OutputValidationError("Report contains duplicate block types.")
        missing_required = [kind for kind in REQUIRED_BLOCK_TYPES if kind not in types]
        if missing_required:
            raise OutputValidationError(
                f"Report is missing required block type(s): {', '.join(missing_required)}."
            )
        includes_conflicts = "conflicts" in types
        if includes_conflicts and not has_conflicts:
            raise OutputValidationError(
                "Report includes a conflicts block but no conflicts exist."
            )
        if not includes_conflicts and has_conflicts:
            raise OutputValidationError(
                "Report must include a conflicts block because conflicts exist."
            )
        includes_open_items = "open_items" in types
        if includes_open_items and not has_open_items:
            raise OutputValidationError(
                "Report includes an open_items block but no missing or stale items are open."
            )
        if not includes_open_items and has_open_items:
            raise OutputValidationError(
                "Report must include an open_items block because missing or stale items are open."
            )
        summary = next(block for block in draft.blocks if isinstance(block, SummaryBlockDraft))
        forbidden = FORBIDDEN_DECISION_PATTERN.search(summary.body)
        if forbidden:
            raise OutputValidationError(
                "Summary contains forbidden decision or recommendation wording: "
                f"'{forbidden.group(0)}'."
            )
        return [_output_block(block) for block in draft.blocks]

    return validate


def _extend_models(state: PipelineState, usage: list[ModelUsage]) -> list[ModelUsage]:
    return [*state.get("models_used", []), *usage]


def _updated_timings(state: PipelineState, node: str, started: float) -> dict[str, int]:
    elapsed_ms = max(0, int(round((time.perf_counter() - started) * 1000)))
    return {**state.get("timings_ms", {}), node: elapsed_ms}


def _short(text: str, limit: int) -> str:
    cleaned = " ".join(text.split())
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: limit - 3].rstrip() + "..."


def _extraction_user_prompt(state: PipelineState) -> str:
    documents = state.get("documents", [])
    parsed_documents = state.get("parsed_documents", {})
    sections: list[str] = []
    missing: list[str] = []
    for index, doc in enumerate(documents, start=1):
        text = parsed_documents.get(doc.id, "")
        if doc.parse_status == "missing" or not text.strip():
            missing.append(f"- {doc.kind_label}: {doc.status_note}")
            continue
        meta_parts = [doc.format]
        if doc.page_count:
            meta_parts.append(pluralize(doc.page_count, "page"))
        sections.append(
            f"### {index}. {doc.kind_label}: {doc.name} ({', '.join(meta_parts)})\n{text}"
        )
    prompt = "Extract the submission facts from the broker documents below.\n\n" + "\n\n".join(
        sections
    )
    if missing:
        prompt += "\n\nNot included or not readable in the packet:\n" + "\n".join(missing)
    prompt += (
        "\n\nReturn JSON only with this exact shape. Every key shown is required unless the "
        "type says null. Use snake_case keys.\n"
        f"{EXTRACTION_SCHEMA}"
    )
    return prompt


def _research_query_user_prompt(extraction: ExtractionResult, state_name: str) -> str:
    business = extraction.business
    primary = extraction.locations[0]
    addresses = "; ".join(
        f"{location.address}, {location.city}, {location.state} {location.zip}"
        for location in extraction.locations
    )
    lines = [
        "Plan 1 to 3 public web search queries for this business.",
        f"Business: {business.business_name or business.legal_name or 'Not provided'}",
        f"Legal name: {business.legal_name or 'Not provided'}",
        f"Location: {primary.city}, {primary.state} ({state_name})",
        f"Street address anchors: {addresses}",
    ]
    if business.phone:
        lines.append(f"Phone: {business.phone}")
    if business.website:
        lines.append(f"Website: {business.website}")
    lines.append(
        'Return JSON only in this shape: {"queries": [{"query": "search query text", '
        '"purpose": "why this search helps verify the business"}]}'
    )
    return "\n".join(lines)


def _research_judgement_user_prompt(
    extraction: ExtractionResult,
    state_name: str,
    anchors: VerificationAnchors,
    query_results: list[ResearchQueryResult],
) -> str:
    searches = []
    for result in query_results:
        searches.append(
            {
                "query_id": result.query_id,
                "query": result.query,
                "available": result.ok,
                "results": [
                    {
                        "candidate_id": item.candidate_id,
                        "position": item.position,
                        "title": item.title,
                        "url": item.url,
                        "site_name": item.site_name,
                        "snippet": _short(item.snippet, 400),
                    }
                    for item in result.candidates
                ],
            }
        )
    business = extraction.business
    context = {
        "business": {
            "business_name": business.business_name,
            "legal_name": business.legal_name,
            "city": anchors.city,
            "state": f"{anchors.state_code} ({state_name})",
        },
        "verification_anchors": {
            "business_names": list(anchors.business_names),
            "city_and_state": f"{anchors.city}, {anchors.state_code} ({anchors.state_name})",
            "street_addresses": list(anchors.street_addresses),
            "phones": list(anchors.phones),
            "owned_domains": list(anchors.domains),
        },
        "searches": searches,
    }
    return (
        "Verify these public web search results for the business. Apply the verification rule "
        "to every candidate. Return only JSON in this shape:\n"
        '{"summary": "one or two plain sentences about what the searches found", '
        '"findings": [{"candidate_id": "...", "summary": "...", "conflict_note": null}], '
        '"rejected": [{"candidate_id": "...", "reason": "short reason"}]}\n\n'
        "Search context:\n" + json.dumps(context, indent=2)
    )


def _report_user_prompt(
    packet: PacketDefinition,
    extraction: ExtractionResult,
    rules: RuleEvaluation,
    research: BusinessResearch,
) -> str:
    routing: RoutingResult = rules.routing
    checks: list[CheckRow] = rules.checks
    context = {
        "submission": {
            "reference": packet.id,
            "received_at": packet.received_at,
            "broker": f"{packet.broker.name}, {packet.broker.firm}",
            "subject": packet.subject,
        },
        "extracted_facts": extraction.model_dump(mode="json"),
        "fixed_checks": [check.model_dump(mode="json") for check in checks],
        "routing": {
            "insured_value": routing.insured_value,
            "insured_value_display": format_currency(routing.insured_value),
            "value_authority": AUTHORITY_LABELS[routing.value_authority],
            "value_authority_limit": AUTHORITY_LIMITS[routing.value_authority],
            "required_authority": AUTHORITY_LABELS[routing.required_authority],
            "required_authority_limit": AUTHORITY_LIMITS[routing.required_authority],
            "appetite_exception": routing.has_appetite_exception,
            "appetite_status": routing.appetite_status,
            "readiness": routing.readiness,
            "open_items": routing.open_items,
        },
        "open_items": [item.model_dump(mode="json") for item in rules.missing_items],
        "conflicts": [item.model_dump(mode="json") for item in rules.conflicts],
        "research": research.model_dump(mode="json"),
        "allowed_block_types": list(REPORT_BLOCK_TYPE_ORDER),
        "block_contract": {
            "summary": "Always present. Plain-text description of the file. No decision wording.",
            "extracted_facts": "Always present.",
            "business_context": "Always present.",
            "appetite": "Always present.",
            "conflicts": "Present only when conflicts exist.",
            "open_items": "Present only when missing or stale items are open.",
        },
    }
    return (
        "Prepare the submission report for a human underwriter from this context. "
        "Return only JSON in this shape:\n"
        '{"blocks": [{"type": "summary", "body": "..."}, {"type": "extracted_facts"}, '
        '{"type": "business_context"}, {"type": "appetite"}]}\n\n'
        "Context:\n" + json.dumps(context, indent=2)
    )


def intake_node(state: PipelineState, deps: PipelineDeps) -> dict[str, object]:
    started = time.perf_counter()
    intake_at = iso_time(deps.clock)
    packet = get_packet(state["packet_id"])
    fixture_dir = packet.fixture_dir(deps.fixtures_dir)
    documents: list[SubmissionDocument] = []
    parsed_documents: dict[str, str] = {}

    for item in packet.files:
        path = fixture_dir / item.filename
        size_label = format_file_size(path)
        source = DocumentSource(
            connector="Mock Microsoft 365 shared inbox",
            message_id=packet.inbox_message_id,
            subject=packet.subject,
            attachment_index=item.attachment_index,
            attachment_count=len(packet.files),
        )
        if not path.exists():
            documents.append(
                SubmissionDocument(
                    id=item.document_id,
                    kind=item.kind,
                    kind_label=item.kind_label,
                    name=None,
                    format=item.format,
                    page_count=None,
                    size_label=None,
                    received_at=packet.received_at,
                    parse_status="missing",
                    status_note=f"{item.kind_label} was not received.",
                    source=source,
                )
            )
            continue

        parsed = parse_document_file(path, item.kind, item.kind_label, item.format)
        documents.append(
            SubmissionDocument(
                id=item.document_id,
                kind=item.kind,
                kind_label=item.kind_label,
                name=item.filename,
                format=item.format,
                page_count=parsed.page_count,
                size_label=size_label,
                received_at=packet.received_at,
                parse_status=parsed.parse_status,
                status_note=parsed.status_note,
                source=source,
            )
        )
        if parsed.parse_status != "missing" and parsed.text.strip():
            parsed_documents[item.document_id] = parsed.text

    return {
        "documents": documents,
        "parsed_documents": parsed_documents,
        "intake_at": intake_at,
        "timings_ms": _updated_timings(state, "intake", started),
    }


def extraction_node(state: PipelineState, deps: PipelineDeps) -> dict[str, object]:
    started = time.perf_counter()
    usage: list[ModelUsage] = []
    messages: list[ChatMessage] = [
        {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
        {"role": "user", "content": _extraction_user_prompt(state)},
    ]
    extraction, trace = _complete_validated(
        deps,
        step="extraction",
        messages=messages,
        validator=validate_extraction,
        usage_sink=usage,
    )
    return {
        "extraction": extraction,
        "extraction_at": iso_time(deps.clock),
        "extraction_trace": trace,
        "models_used": _extend_models(state, usage),
        "timings_ms": _updated_timings(state, "extraction", started),
    }


def checks_routing_node(state: PipelineState, deps: PipelineDeps) -> dict[str, object]:
    started = time.perf_counter()
    checks_at = iso_time(deps.clock)
    packet = get_packet(state["packet_id"])
    rules = evaluate_rules(
        packet.id,
        state["documents"],
        state["extraction"],
        fallback_state_name=packet.state_name,
    )
    return {
        "rules": rules,
        "checks_at": checks_at,
        "timings_ms": _updated_timings(state, "checks_routing", started),
    }


def compose_report_node(state: PipelineState, deps: PipelineDeps) -> dict[str, object]:
    started = time.perf_counter()
    packet = get_packet(state["packet_id"])
    rules = state["rules"]
    extraction = state["extraction"]
    research = state["research"]
    usage: list[ModelUsage] = []
    validator = make_report_validator(
        has_conflicts=bool(rules.conflicts),
        has_open_items=bool(rules.missing_items),
    )
    messages: list[ChatMessage] = [
        {"role": "system", "content": REPORT_SYSTEM_PROMPT},
        {"role": "user", "content": _report_user_prompt(packet, extraction, rules, research)},
    ]
    blocks, trace = _complete_validated(
        deps,
        step="report_composition",
        messages=messages,
        validator=validator,
        usage_sink=usage,
    )
    return {
        "report_blocks": blocks,
        "prepared_at": iso_time(deps.clock),
        "report_trace": trace,
        "models_used": _extend_models(state, usage),
        "timings_ms": _updated_timings(state, "compose_report", started),
    }


def _build_audit(
    *,
    packet: PacketDefinition,
    documents: list[SubmissionDocument],
    rules: RuleEvaluation,
    research: BusinessResearch,
    report_blocks: list[ReportBlock],
    started_at: str,
    extraction_at: str,
    prepared_at: str,
) -> list[AuditEntry]:
    missing_items = rules.missing_items
    conflicts = rules.conflicts
    locations = rules.locations
    appetite: list[AppetiteFinding] = rules.appetite

    base_info = [
        f"{doc.kind_label}: {doc.name}"
        for doc in documents
        if doc.parse_status != "missing" and doc.name
    ]
    parsed_count = sum(
        1 for doc in documents if doc.parse_status in {"parsed", "parsed_scan"}
    )
    preparation_detail = (
        f"{parsed_count} of {len(documents)} documents parsed. "
        f"{pluralize(len(locations), 'location')} mapped; "
        f"{pluralize(len(missing_items), 'missing item')} and "
        f"{pluralize(len(conflicts), 'conflict')} recorded."
    )
    exceptions = [finding for finding in appetite if finding.status == "exception"]
    if exceptions:
        preparation_detail += (
            f" {pluralize(len(exceptions), 'appetite exception')} identified."
        )

    return [
        AuditEntry(
            id=f"{packet.id}-A1",
            at=started_at,
            actor="Shared inbox connector",
            actor_role="Mock Microsoft 365",
            type="intake",
            title="Submission received and grouped",
            detail=(
                f"Covering note and {pluralize(len(documents), 'attachment')} from "
                f"{packet.broker.name} ({packet.broker.firm}) grouped into one submission packet."
            ),
        ),
        AuditEntry(
            id=f"{packet.id}-A2",
            at=extraction_at,
            actor="Triage agent",
            actor_role="Preparation",
            type="preparation",
            title="Documents read and information extracted",
            detail=preparation_detail,
            info_used=base_info,
        ),
        AuditEntry(
            id=f"{packet.id}-A3",
            at=research.searched_at,
            actor="Triage agent",
            actor_role="Research",
            type="research",
            title=f"Business research: {research_headline(research)}",
            detail=(
                f"{pluralize(len(research.queries), 'live web search', 'live web searches')} run; "
                f"{pluralize(len(research.findings), 'verified source', 'verified sources')} accepted "
                f"and {pluralize(len(research.rejected), 'near match', 'near matches')} rejected. "
                "External context only; research never changes submission facts or triggers a decision."
            ),
            research_log=research_audit_log(research),
        ),
        AuditEntry(
            id=f"{packet.id}-A4",
            at=prepared_at,
            actor="Triage agent",
            actor_role="Preparation",
            type="report",
            title="Preparation report composed",
            detail=(
                f"Blocks: {report_block_labels(report_blocks)}. "
                "The agent makes no decision; a person decides and records the outcome."
            ),
            info_used=[*base_info, research_info_line(research)],
        ),
    ]


def _assemble_submission(
    state: PipelineState,
    packet: PacketDefinition,
    timings: dict[str, int],
) -> tuple[Submission, RunMeta]:
    extraction = state["extraction"]
    rules = state["rules"]
    research = state["research"]
    documents = state["documents"]
    business = extraction.business
    primary_location = rules.locations[0]
    broker_facts = extraction.broker

    broker = Broker(
        name=broker_facts.name or packet.broker.name,
        firm=broker_facts.firm or packet.broker.firm,
        email=broker_facts.email or packet.broker.email,
        phone=broker_facts.phone or packet.broker.phone,
    )
    overview = ExtractedOverview(
        legal_name=business.legal_name or packet.business_name,
        industry=(business.industry or "Not provided").strip(),
        entity_type=business.entity_type or "Not provided",
        year_founded=business.year_founded if business.year_founded is not None else 0,
        annual_revenue=business.annual_revenue if business.annual_revenue is not None else 0,
        employees=business.employees if business.employees is not None else 0,
        operations=business.operations or "Not provided",
        locations=rules.locations,
        value_source=rules.value_source,
        claims=rules.claims,
    )
    report_blocks = state["report_blocks"]
    audit = _build_audit(
        packet=packet,
        documents=documents,
        rules=rules,
        research=research,
        report_blocks=report_blocks,
        started_at=state["started_at"],
        extraction_at=state.get("extraction_at") or state["started_at"],
        prepared_at=state["prepared_at"],
    )
    submission = Submission(
        id=packet.id,
        inbox_message_id=packet.inbox_message_id,
        subject=packet.subject,
        business_name=(business.business_name or packet.business_name).strip(),
        broker=broker,
        industry=overview.industry,
        city=primary_location.city or packet.city,
        state=primary_location.state or packet.state,
        state_name=rules.state_name or packet.state_name,
        received_at=packet.received_at,
        status="new",
        readiness=rules.routing.readiness,
        insured_value=rules.insured_value,
        disputed_form_value=rules.disputed_form_value,
        location_count=len(rules.locations),
        headline=packet.headline,
        documents=documents,
        overview=overview,
        missing_items=rules.missing_items,
        conflicts=rules.conflicts,
        appetite=rules.appetite,
        report=PreparationReport(prepared_at=state["prepared_at"], blocks=report_blocks),
        research=research,
        audit=audit,
    )
    meta = RunMeta(
        models_used=state.get("models_used", []),
        timings_ms=timings,
        checks=rules.checks,
        routing=rules.routing,
    )
    return submission, meta


def finalize_node(state: PipelineState, deps: PipelineDeps) -> dict[str, object]:
    started = time.perf_counter()
    packet = get_packet(state["packet_id"])
    timings = _updated_timings(state, "finalize", started)
    submission, meta = _assemble_submission(state, packet, timings)
    saved_at = iso_time(deps.clock)
    trace = build_agent_trace(
        submission_id=submission.id,
        saved_at=saved_at,
        model_usages=meta.models_used,
        intake=build_intake_step(
            packet=packet,
            documents=state["documents"],
            parsed_documents=state.get("parsed_documents", {}),
            at=state["intake_at"],
        ),
        extraction=build_extraction_step(
            extraction=state["extraction"],
            call=state["extraction_trace"],
            at=state["extraction_at"],
        ),
        research=build_research_step(
            research=state["research"],
            trace=state["research_trace"],
        ),
        checks=build_checks_step(
            extraction=state["extraction"],
            rules=state["rules"],
            at=state["checks_at"],
        ),
        report=build_report_step(
            blocks=state["report_blocks"],
            call=state["report_trace"],
            at=state["prepared_at"],
        ),
    )
    stored = StoredRun(
        run_id=state["run_id"],
        submission=submission,
        meta=meta,
        trace=trace,
    )
    deps.store.save(stored)
    return {"submission": submission, "meta": meta, "stored_run": stored}
