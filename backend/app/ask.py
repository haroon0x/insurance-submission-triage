"""Read-only "Ask this file" service.

One bounded OpenCode call answers a question from the submitted file context,
with at most one primary-only validation retry. The service never calls tools,
never calls TinyFish, and never changes submission or decision state. Successful
exchanges are appended to a JSON Lines log.
"""

from __future__ import annotations

import json
import time
from datetime import datetime
from pathlib import Path
from typing import Callable

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from app.config import BACKEND_ROOT
from app.graph.nodes import ModelOutputError, OutputValidationError, parse_json_object
from app.graph.state import default_clock, iso_time
from app.models.ask import AskHistoryTurn, AskRequest, AskResult
from app.providers.opencode import ChatMessage, LLMProvider
from app.rules.checks import AUTHORITY_LABELS, AUTHORITY_LIMITS

DEFAULT_ASK_LOG_PATH = BACKEND_ROOT / "trials" / "ask-log.jsonl"

CITATION_LABELS = (
    "Overview",
    "Documents",
    "Review checks",
    "Flags",
    "Appetite",
    "Research",
    "Report",
    "Authority path",
    "Exposure",
)
_CITATIONS_BY_KEY = {label.casefold(): label for label in CITATION_LABELS}

ASK_SYSTEM_PROMPT = """You answer a human underwriter's questions about one commercial insurance submission file.

Rules:
- Use only the supplied file context. Do not use outside knowledge and do not guess.
- If the file context does not contain the answer, say that the file does not contain the answer.
- Be concise: 1 to 3 plain sentences. No lists, no markdown, and no HTML.
- Never recommend, suggest, approve, decline, quote, refer, or decide. Do not describe an outcome.
- Citations must use only these section labels: Overview, Documents, Review checks, Flags, Appetite, Research, Report, Authority path, Exposure.
- Context keys map to citation sections: file, overview, claims, and locations are Overview; location values are Exposure; documents are Documents; checks are Review checks; flags are Flags; appetite is Appetite; research is Research; report is Report; routing is Authority path.
- Set visual to null unless the underwriter asks to show, see, draw, or visualize something, or explicitly asks for the authority path or exposure.
- Use {"type": "authority_path"} for authority or routing.
- Use {"type": "exposure_bar", "locationId": "<id>"} for one location's exposure, using a locationId from the locations list.
- Never invent a visual type, a citation label, or a location id.
- Return only JSON in this shape:
{"answer": "string", "citations": ["section label"], "visual": null}"""


class AskDraft(BaseModel):
    model_config = ConfigDict(extra="ignore")

    answer: str
    citations: list[str] = Field(default_factory=list)
    visual: object | None = None

    @field_validator("citations", mode="before")
    @classmethod
    def _null_citations(cls, value: object) -> object:
        return [] if value is None else value


def _elapsed_ms(started: float) -> int:
    return max(0, int(round((time.perf_counter() - started) * 1000)))


def _format_validation_error(exc: ValidationError) -> str:
    parts: list[str] = []
    for error in exc.errors()[:5]:
        location = ".".join(str(piece) for piece in error["loc"]) or "body"
        parts.append(f"{location}: {error['msg']}")
    return "; ".join(parts)


def build_ask_context(request: AskRequest) -> dict[str, object]:
    submission = request.submission
    routing = request.routing
    missing_items = [
        item.model_dump(mode="json", by_alias=True) for item in submission.missing_items
    ]
    conflicts = [
        item.model_dump(mode="json", by_alias=True) for item in submission.conflicts
    ]
    blocks: list[dict[str, object]] = []
    for block in submission.report.blocks:
        entry: dict[str, object] = {"type": block.type}
        if block.body is not None:
            entry["body"] = block.body
        blocks.append(entry)

    return {
        "file": {
            "id": submission.id,
            "subject": submission.subject,
            "businessName": submission.business_name,
            "broker": submission.broker.model_dump(mode="json", by_alias=True),
            "industry": submission.industry,
            "city": submission.city,
            "state": submission.state,
            "stateName": submission.state_name,
            "receivedAt": submission.received_at,
            "status": submission.status,
            "readiness": submission.readiness,
            "insuredValue": submission.insured_value,
            "disputedFormValue": submission.disputed_form_value,
            "locationCount": submission.location_count,
            "headline": submission.headline,
        },
        "overview": submission.overview.model_dump(mode="json", by_alias=True),
        "locations": [
            {
                "locationId": location.id,
                "label": location.label,
                "address": location.address,
            }
            for location in submission.overview.locations
        ],
        "documents": [
            document.model_dump(mode="json", by_alias=True)
            for document in submission.documents
        ],
        "checks": [check.model_dump(mode="json") for check in request.checks],
        "flags": {
            "openItemCount": len(missing_items) + len(conflicts),
            "missingItems": missing_items,
            "conflicts": conflicts,
        },
        "appetite": [
            finding.model_dump(mode="json", by_alias=True)
            for finding in submission.appetite
        ],
        "research": submission.research.model_dump(mode="json", by_alias=True),
        "report": {"preparedAt": submission.report.prepared_at, "blocks": blocks},
        "routing": {
            "valueAuthority": AUTHORITY_LABELS[routing.value_authority],
            "valueAuthorityLimit": AUTHORITY_LIMITS[routing.value_authority],
            "requiredAuthority": AUTHORITY_LABELS[routing.required_authority],
            "requiredAuthorityLimit": AUTHORITY_LIMITS[routing.required_authority],
            "hasAppetiteException": routing.has_appetite_exception,
        },
    }


def build_ask_user_prompt(
    context: dict[str, object],
    question: str,
    history: list[AskHistoryTurn],
) -> str:
    parts = [
        "Answer the underwriter's question from this structured file context only.",
        "File context (JSON):\n" + json.dumps(context, indent=2, ensure_ascii=False),
    ]
    if history:
        turns = "\n\n".join(
            f"Q: {turn.question}\nA: {turn.answer}" for turn in history
        )
        parts.append(
            "Previous exchanges in this conversation (context only, do not repeat):\n"
            + turns
        )
    parts.append(f"Question: {question}")
    parts.append(
        "Return only JSON in this shape: "
        '{"answer": "...", "citations": ["..."], "visual": null | '
        '{"type": "authority_path"} | '
        '{"type": "exposure_bar", "locationId": "..."}}'
    )
    return "\n\n".join(parts)


def validate_ask_draft(text: str) -> AskDraft:
    payload = parse_json_object(text)
    try:
        draft = AskDraft.model_validate(payload)
    except ValidationError as exc:
        raise OutputValidationError(_format_validation_error(exc)) from None
    if not draft.answer.strip():
        raise OutputValidationError("answer must not be blank.")
    return draft


def normalize_citations(raw: list[str]) -> list[str]:
    citations: list[str] = []
    for item in raw:
        canonical = _CITATIONS_BY_KEY.get(" ".join(item.split()).casefold())
        if canonical is not None and canonical not in citations:
            citations.append(canonical)
    return citations


def normalize_visual(raw: object | None, location_ids: set[str]) -> dict[str, str] | None:
    if not isinstance(raw, dict):
        return None
    kind = raw.get("type")
    if kind == "authority_path":
        return {"type": "authority_path"}
    if kind == "exposure_bar":
        candidate = raw.get("locationId")
        if not isinstance(candidate, str) or not candidate.strip():
            candidate = raw.get("location_id")
        if isinstance(candidate, str) and candidate.strip() in location_ids:
            return {"type": "exposure_bar", "locationId": candidate.strip()}
    return None


def _append_log(path: Path, entry: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(entry, ensure_ascii=False) + "\n")


def ask_file(
    *,
    llm: LLMProvider,
    request: AskRequest,
    log_path: Path,
    clock: Callable[[], datetime] = default_clock,
) -> AskResult:
    started = time.perf_counter()
    context = build_ask_context(request)
    location_ids = {
        location.id for location in request.submission.overview.locations if location.id
    }
    messages: list[ChatMessage] = [
        {"role": "system", "content": ASK_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": build_ask_user_prompt(context, request.question, request.history),
        },
    ]

    model_ms = 0
    call_started = time.perf_counter()
    completion = llm.complete(messages, allow_fallback=True)
    model_ms += _elapsed_ms(call_started)
    model = completion.model
    fallback_used = completion.fallback_used
    raw = completion.text

    try:
        draft = validate_ask_draft(raw)
    except OutputValidationError as first_error:
        retry_note = (
            f"Your previous response failed validation: {first_error} "
            "Return only corrected JSON that matches the required shape."
        )
        retry_messages: list[ChatMessage] = [
            *messages,
            {"role": "assistant", "content": raw},
            {"role": "user", "content": retry_note},
        ]
        retry_started = time.perf_counter()
        retry = llm.complete(retry_messages, allow_fallback=False)
        model_ms += _elapsed_ms(retry_started)
        model = retry.model
        fallback_used = retry.fallback_used
        try:
            draft = validate_ask_draft(retry.text)
        except OutputValidationError as second_error:
            raise ModelOutputError(
                "ask",
                f"ask returned invalid output after one retry: {second_error}",
            ) from None

    answer = " ".join(draft.answer.split())
    citations = normalize_citations(draft.citations)
    visual = normalize_visual(draft.visual, location_ids)
    timings_ms = {"model": model_ms, "total": _elapsed_ms(started)}

    entry: dict[str, object] = {
        "timestamp": iso_time(clock),
        "submission_id": request.submission.id,
        "question": request.question,
        "answer": answer,
        "citations": citations,
        "visual": visual,
        "model": model,
        "fallback_used": fallback_used,
        "timings_ms": timings_ms,
    }
    _append_log(log_path, entry)

    return AskResult(
        answer=answer,
        citations=citations,
        visual=visual,
        model=model,
        fallback_used=fallback_used,
        timings_ms=timings_ms,
    )
