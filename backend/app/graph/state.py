from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, TypedDict

from app.models.llm import ExtractionResult
from app.models.pipeline import ModelUsage, RuleEvaluation, RunMeta, StoredRun
from app.models.submission import (
    BusinessResearch,
    ReportBlock,
    Submission,
    SubmissionDocument,
)
from app.providers.opencode import LLMProvider
from app.providers.tinyfish import SearchProvider
from app.store import RunStore
from app.trace import CallTrace, ResearchTraceData


def default_clock() -> datetime:
    return datetime.now(timezone.utc)


def utc_time(clock: Callable[[], datetime]) -> datetime:
    now = clock()
    if now.tzinfo is None:
        return now.replace(tzinfo=timezone.utc)
    return now.astimezone(timezone.utc)


def iso_time(clock: Callable[[], datetime]) -> str:
    return utc_time(clock).isoformat()


@dataclass(frozen=True)
class PipelineDeps:
    llm: LLMProvider
    search: SearchProvider
    store: RunStore
    fixtures_dir: Path
    clock: Callable[[], datetime] = default_clock


class PipelineState(TypedDict, total=False):
    packet_id: str
    run_id: str
    started_at: str
    documents: list[SubmissionDocument]
    parsed_documents: dict[str, str]
    intake_at: str
    extraction: ExtractionResult
    extraction_at: str
    extraction_trace: CallTrace
    research: BusinessResearch
    research_trace: ResearchTraceData
    rules: RuleEvaluation
    checks_at: str
    report_blocks: list[ReportBlock]
    prepared_at: str
    report_trace: CallTrace
    submission: Submission
    meta: RunMeta
    stored_run: StoredRun
    models_used: list[ModelUsage]
    timings_ms: dict[str, int]
