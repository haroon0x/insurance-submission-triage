from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

from app.config import Settings
from app.graph.nodes import (
    ModelOutputError,
    OutputValidationError,
    make_report_validator,
)
from app.graph.pipeline import PIPELINE_NODE_ORDER, run_pipeline
from app.graph.research import RESEARCH_NODE_ORDER, compile_research_subgraph
from app.graph.state import PipelineDeps
from app.models.llm import ExtractionResult
from app.models.pipeline import ModelUsage, StoredRun
from app.packets import FIXTURES_ROOT
from app.providers.tinyfish import SearchAttempt
from app.store import RunStore
from app.trace import model_label_from_usage
from tests.fakes import (
    HALSTEAD_SUMMARY,
    SABLE_SUMMARY,
    FakeLLM,
    FakeSearch,
    assert_halstead_submission,
    assert_sable_submission,
    halstead_llm,
    halstead_search,
    sable_extraction_payload,
    sable_judgement_payload,
    sable_llm,
    sable_llm_responses,
    sable_plan_payload,
    sable_report_payload,
    sable_search,
)


def make_deps(
    tmp_path: Path, llm: object, search: object
) -> PipelineDeps:
    return PipelineDeps(
        llm=llm,
        search=search,
        store=RunStore(tmp_path / "trials"),
        fixtures_dir=FIXTURES_ROOT,
    )


def test_research_is_a_nested_subgraph_with_its_own_state_and_nodes(tmp_path: Path) -> None:
    llm = FakeLLM(
        [json.dumps(sable_plan_payload()), json.dumps(sable_judgement_payload())]
    )
    deps = make_deps(tmp_path, llm, sable_search())
    subgraph = compile_research_subgraph(deps)
    node_names = set(subgraph.get_graph().nodes)
    assert set(RESEARCH_NODE_ORDER) <= node_names
    assert RESEARCH_NODE_ORDER == ("plan_queries", "search", "verify")

    extraction = ExtractionResult.model_validate(sable_extraction_payload())
    result = subgraph.invoke({"extraction": extraction, "models_used": []})
    assert result["research"].status == "no_verified_match"
    assert len(result["research"].queries) == 2
    assert len(result["research"].rejected) == 3
    assert [usage.step for usage in result["models_used"]] == [
        "research_queries",
        "research_judgement",
    ]


def test_pipeline_runs_end_to_end_with_fakes_and_persists_run(tmp_path: Path) -> None:
    llm = sable_llm()
    search = sable_search()
    deps = make_deps(tmp_path, llm, search)
    stored = run_pipeline("TAR-2026-0125", deps)
    assert isinstance(stored, StoredRun)
    assert_sable_submission(stored)

    assert stored.run_id.startswith("run-")
    assert stored.submission.research.provider == "Fake Search"
    assert [query.id for query in stored.submission.research.queries] == ["q1", "q2"]
    assert [query.note for query in stored.submission.research.queries] == [
        "No verified match. 2 results rejected.",
        "No verified match. 1 result rejected.",
    ]
    assert [item.id for item in stored.submission.research.rejected] == ["r1", "r2", "r3"]
    assert stored.submission.research.rejected[0].title == "Marine Equipment Supplies in Tampa, FL"
    assert stored.submission.overview.claims.note == (
        "Five years of loss runs, issued Dec 9, 2026. 1 claim reported, 0 open."
    )
    assert stored.submission.appetite[2].finding.startswith("Florida is outside")
    assert stored.submission.overview.value_source == (
        "Application form and schedule agree (total insured value)"
    )

    audit = stored.submission.audit
    assert [entry.id for entry in audit] == [
        "TAR-2026-0125-A1",
        "TAR-2026-0125-A2",
        "TAR-2026-0125-A3",
        "TAR-2026-0125-A4",
    ]
    timestamps = [
        entry.at for entry in audit
    ]
    parsed_times = [__import__("datetime").datetime.fromisoformat(value) for value in timestamps]
    assert parsed_times == sorted(parsed_times)
    assert audit[1].info_used == [
        "Application form: TAR-2026-0125-Application.pdf",
        "Schedule of locations and values: TAR-2026-0125-StatementOfValues.xlsx",
        "Claims history: TAR-2026-0125-LossRuns.pdf",
        "Covering note: TAR-2026-0125-CoveringNote.pdf",
    ]
    assert audit[2].research_log is not None
    assert any(line.startswith("Query: ") for line in audit[2].research_log)
    assert any(line.startswith("Rejected: ") for line in audit[2].research_log)
    assert audit[3].info_used is not None
    assert audit[3].info_used[-1] == "Business context: live web research (2 searches), no verified match"
    assert "Blocks: Summary, Extracted overview, Business context, Appetite check." in audit[3].detail

    assert set(stored.meta.timings_ms) == set(PIPELINE_NODE_ORDER)
    assert all(isinstance(value, int) and value >= 0 for value in stored.meta.timings_ms.values())

    assert len(llm.calls) == 4
    assert all(call["allow_fallback"] is True for call in llm.calls)
    extraction_prompt = llm.calls[0]["messages"][1]["content"]
    assert "TAR-2026-0125-Application.pdf" in extraction_prompt
    assert "TAR-2026-0125-StatementOfValues.xlsx" in extraction_prompt
    assert "TAR-2026-0125-LossRuns.pdf" in extraction_prompt
    assert "TAR-2026-0125-CoveringNote.pdf" in extraction_prompt
    assert "3902 West Kennedy Boulevard" in extraction_prompt
    assert "Tropical storm wind damage to storefront and signage" in extraction_prompt
    report_prompt = llm.calls[3]["messages"][1]["content"]
    assert '"fixed_checks"' in report_prompt
    assert '"required_authority": "Chief Underwriting Officer"' in report_prompt
    assert '"appetite_exception": true' in report_prompt
    assert '"allowed_block_types"' in report_prompt
    assert [call["query"] for call in search.calls] == [
        '"Sable Palm Marine Supply" Tampa FL',
        '"3902 West Kennedy Boulevard" Tampa FL marine supply',
    ]

    run_file = tmp_path / "trials" / f"{stored.run_id}.json"
    assert run_file.is_file()
    raw = json.loads(run_file.read_text(encoding="utf-8"))
    assert raw["run_id"] == stored.run_id
    assert raw["submission"]["businessName"] == "Sable Palm Marine Supply"
    assert raw["submission"]["inboxMessageId"] == "MSG-7076"
    assert raw["submission"]["insuredValue"] == 5900000
    assert raw["submission"]["stateName"] == "Florida"
    assert raw["submission"]["missingItems"] == []
    assert raw["submission"]["overview"]["legalName"] == "Sable Palm Marine Supply, Inc."
    assert raw["submission"]["overview"]["claims"]["issueDate"] == "2026-12-09"
    assert raw["submission"]["report"]["preparedAt"]
    assert raw["submission"]["report"]["blocks"][0]["type"] == "summary"
    assert raw["submission"]["research"]["searchedAt"]
    assert raw["submission"]["research"]["rejected"][0]["siteName"] == "yellowpages.com"
    assert raw["submission"]["audit"][1]["infoUsed"]
    assert "business_name" not in raw["submission"]
    assert raw["meta"]["models_used"][0]["step"] == "extraction"
    assert raw["trace"]["submissionId"] == "TAR-2026-0125"
    assert raw["trace"]["notice"] == "Live trial trace, saved from real calls."
    assert [step["id"] for step in raw["trace"]["steps"]] == [
        "intake",
        "extraction",
        "research",
        "checks",
        "report",
    ]
    assert raw["trace"]["steps"][1]["rawOutput"]
    assert raw["trace"]["steps"][2]["toolCalls"][0]["name"] == "search_web"
    assert "raw_output" not in raw["trace"]["steps"][1]
    assert "tool_calls" not in raw["trace"]["steps"][2]

    reloaded = RunStore(tmp_path / "trials").get(stored.run_id)
    assert reloaded is not None
    assert_sable_submission(reloaded)
    assert reloaded.submission.report.blocks[0].body == SABLE_SUMMARY
    assert reloaded.trace is not None
    assert reloaded.trace.model_label == "fake-primary"
    assert [step.id for step in reloaded.trace.steps] == [
        "intake",
        "extraction",
        "research",
        "checks",
        "report",
    ]


def test_halstead_pipeline_runs_end_to_end_with_fakes(tmp_path: Path) -> None:
    llm = halstead_llm()
    search = halstead_search()
    deps = make_deps(tmp_path, llm, search)
    stored = run_pipeline("TAR-2026-0124", deps)
    assert isinstance(stored, StoredRun)
    assert_halstead_submission(stored)

    assert stored.run_id.startswith("run-")
    assert stored.submission.research.provider == "Fake Search"
    assert [query.id for query in stored.submission.research.queries] == ["q1", "q2"]
    assert [query.query for query in stored.submission.research.queries] == [
        '"Halstead Precision Metalworks" Green Bay WI',
        '"1420 Velp Avenue" Green Bay WI metal fabrication',
    ]
    assert [query.note for query in stored.submission.research.queries] == [
        "No verified match. 3 results rejected.",
        "No results returned.",
    ]
    assert [item.id for item in stored.submission.research.rejected] == ["r1", "r2", "r3"]
    assert [item.title for item in stored.submission.research.rejected] == [
        "American Alloy Fabricators",
        "American Custom Metal Fabrication",
        "5 Point Fabrication",
    ]
    assert [item.site_name for item in stored.submission.research.rejected] == [
        "american-alloy.com",
        "acmfi.com",
        "5pointfab.com",
    ]
    assert stored.submission.overview.claims.note == (
        "Five years of loss runs, issued Dec 12, 2026. 2 claims reported, 0 open."
    )
    assert stored.submission.overview.claims.items[0].id == "tar-2026-0124-c1"
    assert stored.submission.overview.claims.items[1].id == "tar-2026-0124-c2"
    assert stored.submission.overview.value_source == (
        "Application form and schedule agree (total insured value)"
    )
    assert [finding.status for finding in stored.submission.appetite] == [
        "within",
        "within",
        "within",
    ]

    audit = stored.submission.audit
    assert [entry.id for entry in audit] == [
        "TAR-2026-0124-A1",
        "TAR-2026-0124-A2",
        "TAR-2026-0124-A3",
        "TAR-2026-0124-A4",
    ]
    assert audit[1].detail == (
        "4 of 4 documents parsed. 1 location mapped; 0 missing items and 0 conflicts recorded."
    )
    assert audit[1].info_used == [
        "Application form: TAR-2026-0124-AF.pdf",
        "Schedule of locations and values: TAR-2026-0124-Schedule.xlsx",
        "Claims history: TAR-2026-0124-LossRuns.pdf",
        "Covering note: TAR-2026-0124-CoveringNote.pdf",
    ]
    assert audit[2].research_log is not None
    assert any(line.startswith("Query: ") for line in audit[2].research_log)
    assert any(line.startswith("Rejected: ") for line in audit[2].research_log)
    assert audit[3].info_used is not None
    assert audit[3].info_used[-1] == (
        "Business context: live web research (2 searches), no verified match"
    )

    assert set(stored.meta.timings_ms) == set(PIPELINE_NODE_ORDER)
    assert all(isinstance(value, int) and value >= 0 for value in stored.meta.timings_ms.values())

    assert len(llm.calls) == 4
    assert all(call["allow_fallback"] is True for call in llm.calls)
    extraction_prompt = llm.calls[0]["messages"][1]["content"]
    for filename in (
        "TAR-2026-0124-AF.pdf",
        "TAR-2026-0124-Schedule.xlsx",
        "TAR-2026-0124-LossRuns.pdf",
        "TAR-2026-0124-CoveringNote.pdf",
    ):
        assert filename in extraction_prompt
    assert "1420 Velp Avenue" in extraction_prompt
    assert "Forklift damaged overhead door" in extraction_prompt
    assert "Roof leak damaged stored tooling" in extraction_prompt
    report_prompt = llm.calls[3]["messages"][1]["content"]
    assert '"fixed_checks"' in report_prompt
    assert '"value_authority": "Underwriter"' in report_prompt
    assert '"required_authority": "Underwriter"' in report_prompt
    assert '"appetite_exception": false' in report_prompt
    assert '"allowed_block_types"' in report_prompt
    assert [call["query"] for call in search.calls] == [
        '"Halstead Precision Metalworks" Green Bay WI',
        '"1420 Velp Avenue" Green Bay WI metal fabrication',
    ]

    run_file = tmp_path / "trials" / f"{stored.run_id}.json"
    assert run_file.is_file()
    raw = json.loads(run_file.read_text(encoding="utf-8"))
    assert raw["run_id"] == stored.run_id
    assert raw["submission"]["id"] == "TAR-2026-0124"
    assert raw["submission"]["businessName"] == "Halstead Precision Metalworks"
    assert raw["submission"]["inboxMessageId"] == "MSG-7072"
    assert raw["submission"]["insuredValue"] == 6800000
    assert raw["submission"]["stateName"] == "Wisconsin"
    assert raw["submission"]["missingItems"] == []
    assert raw["submission"]["conflicts"] == []
    assert raw["submission"]["overview"]["claims"]["totalIncurred"] == 31500
    assert raw["submission"]["report"]["blocks"][0]["type"] == "summary"
    assert raw["submission"]["research"]["rejected"][0]["siteName"] == "american-alloy.com"
    assert raw["meta"]["models_used"][0]["step"] == "extraction"
    assert raw["trace"]["submissionId"] == "TAR-2026-0124"
    assert [step["id"] for step in raw["trace"]["steps"]] == [
        "intake",
        "extraction",
        "research",
        "checks",
        "report",
    ]

    reloaded = RunStore(tmp_path / "trials").get(stored.run_id)
    assert reloaded is not None
    assert_halstead_submission(reloaded)
    assert reloaded.submission.report.blocks[0].body == HALSTEAD_SUMMARY
    assert reloaded.trace is not None
    assert reloaded.trace.model_label == "fake-primary"
    assert [step.id for step in reloaded.trace.steps] == [
        "intake",
        "extraction",
        "research",
        "checks",
        "report",
    ]


def completion_body(content: str) -> dict:
    return {"choices": [{"message": {"role": "assistant", "content": content}}]}


def test_extraction_schema_retry_uses_primary_only_and_never_paid(
    tmp_path: Path, test_settings: Settings
) -> None:
    responses = sable_llm_responses()
    queue = ["this is not JSON", *responses]
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        models.append(payload["model"])
        return httpx.Response(200, json=completion_body(queue.pop(0)))

    from app.providers.opencode import OpenCodeProvider

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    deps = make_deps(tmp_path, provider, sable_search())
    stored = run_pipeline("TAR-2026-0125", deps)
    assert_sable_submission(stored)
    assert len(models) == 5
    assert set(models) == {test_settings.opencode_model}
    assert test_settings.opencode_paid_fallback_model not in models
    assert stored.meta.models_used[0].step == "extraction"
    assert stored.meta.models_used[1].step == "extraction"
    assert all(not usage.fallback_used for usage in stored.meta.models_used)
    assert stored.trace is not None
    extraction_step = next(step for step in stored.trace.steps if step.id == "extraction")
    assert extraction_step.raw_output is not None
    assert "[First model output]" in extraction_step.raw_output
    assert "[Retry model output]" in extraction_step.raw_output
    assert "this is not JSON" in extraction_step.raw_output
    assert "----------" in extraction_step.raw_output
    retry_text = extraction_step.raw_output.split("[Retry model output]\n", 1)[1]
    assert json.loads(retry_text) == sable_extraction_payload()
    assert extraction_step.messages is not None
    assert [message.role for message in extraction_step.messages] == [
        "system",
        "user",
        "user",
    ]
    assert "failed validation" in extraction_step.messages[-1].content
    assert "Validated extraction" in extraction_step.result


def test_fallback_usage_is_recorded_in_meta(
    tmp_path: Path, test_settings: Settings
) -> None:
    queue = sable_llm_responses()
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        models.append(payload["model"])
        if payload["model"] == test_settings.opencode_model:
            return httpx.Response(
                429,
                json={"error": {"type": "FreeUsageLimitError", "message": "Free usage limit reached."}},
            )
        return httpx.Response(200, json=completion_body(queue.pop(0)))

    from app.providers.opencode import OpenCodeProvider

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    deps = make_deps(tmp_path, provider, sable_search())
    stored = run_pipeline("TAR-2026-0125", deps)
    assert_sable_submission(stored, expect_fallback=True)
    assert len(models) == 8
    assert models == [
        test_settings.opencode_model,
        test_settings.opencode_paid_fallback_model,
    ] * 4
    assert [usage.model for usage in stored.meta.models_used] == [
        test_settings.opencode_paid_fallback_model
    ] * 4
    assert all(usage.fallback_used is True for usage in stored.meta.models_used)
    assert stored.trace is not None
    assert stored.trace.model_label == (
        f"{test_settings.opencode_paid_fallback_model} (OpenCode Go fallback)"
    )
    raw = json.loads(
        (tmp_path / "trials" / f"{stored.run_id}.json").read_text(encoding="utf-8")
    )
    assert raw["meta"]["models_used"][0]["fallback_used"] is True
    assert raw["trace"]["modelLabel"] == (
        f"{test_settings.opencode_paid_fallback_model} (OpenCode Go fallback)"
    )


def test_trace_model_label_lists_primary_and_fallback_models() -> None:
    label = model_label_from_usage(
        [
            ModelUsage(
                step="extraction",
                model="deepseek-v4.1-flash-free",
                fallback_used=False,
            ),
            ModelUsage(
                step="research_queries",
                model="deepseek-v4.1-flash",
                fallback_used=True,
            ),
        ]
    )
    assert label == (
        "deepseek-v4.1-flash-free + deepseek-v4.1-flash (OpenCode Go fallback)"
    )


def test_second_invalid_extraction_output_fails_clearly(tmp_path: Path) -> None:
    llm = FakeLLM(["not json", "still not json"])
    deps = make_deps(tmp_path, llm, sable_search())
    with pytest.raises(ModelOutputError) as excinfo:
        run_pipeline("TAR-2026-0125", deps)
    assert excinfo.value.code == "invalid_model_output"
    assert "extraction returned invalid output after one retry" in excinfo.value.message
    assert len(llm.calls) == 2
    assert llm.calls[0]["allow_fallback"] is True
    assert llm.calls[1]["allow_fallback"] is False
    assert "failed validation" in llm.calls[1]["messages"][-1]["content"]
    assert list((tmp_path / "trials").glob("*.json")) == []


def test_report_forbidden_summary_triggers_one_retry_then_succeeds(tmp_path: Path) -> None:
    bad_report = sable_report_payload()
    bad_report["blocks"][0]["body"] = "We recommend quoting this submission with a decline fallback."
    llm = FakeLLM(
        [
            json.dumps(sable_extraction_payload()),
            json.dumps(sable_plan_payload()),
            json.dumps(sable_judgement_payload()),
            json.dumps(bad_report),
            json.dumps(sable_report_payload()),
        ]
    )
    deps = make_deps(tmp_path, llm, sable_search())
    stored = run_pipeline("TAR-2026-0125", deps)
    assert_sable_submission(stored)
    assert stored.submission.report.blocks[0].body == SABLE_SUMMARY
    assert len(llm.calls) == 5
    assert llm.calls[4]["allow_fallback"] is False
    retry_message = llm.calls[4]["messages"][-1]["content"]
    assert "failed validation" in retry_message
    assert "forbidden decision or recommendation wording" in retry_message
    assert stored.trace is not None
    report_step = next(step for step in stored.trace.steps if step.id == "report")
    assert report_step.raw_output is not None
    assert "[First model output]" in report_step.raw_output
    assert "[Retry model output]" in report_step.raw_output
    assert "We recommend quoting" in report_step.raw_output
    assert report_step.messages is not None
    assert [message.role for message in report_step.messages] == [
        "system",
        "user",
        "user",
    ]
    assert "forbidden decision or recommendation wording" in report_step.messages[-1].content
    assert "Validated blocks: summary, extracted_facts, business_context, appetite" in report_step.result
    assert SABLE_SUMMARY in report_step.result


def test_report_invalid_twice_fails_clearly(tmp_path: Path) -> None:
    bad_type = {"blocks": [{"type": "recommendation", "body": "quote it"}]}
    llm = FakeLLM(
        [
            json.dumps(sable_extraction_payload()),
            json.dumps(sable_plan_payload()),
            json.dumps(sable_judgement_payload()),
            json.dumps(bad_type),
            json.dumps(bad_type),
        ]
    )
    deps = make_deps(tmp_path, llm, sable_search())
    with pytest.raises(ModelOutputError) as excinfo:
        run_pipeline("TAR-2026-0125", deps)
    assert "report_composition returned invalid output after one retry" in excinfo.value.message
    assert len(llm.calls) == 5
    assert llm.calls[4]["allow_fallback"] is False
    assert list((tmp_path / "trials").glob("*.json")) == []


def test_research_unavailable_does_not_crash_pipeline(tmp_path: Path) -> None:
    llm = FakeLLM(
        [
            json.dumps(sable_extraction_payload()),
            json.dumps(sable_plan_payload()),
            json.dumps(sable_report_payload()),
        ]
    )
    search = FakeSearch(
        errors_by_query={
            '"Sable Palm Marine Supply" Tampa FL': SearchAttempt(
                ok=False, error="TinyFish search timed out after 2 seconds."
            ),
            '"3902 West Kennedy Boulevard" Tampa FL marine supply': SearchAttempt(
                ok=False, error="TinyFish search returned HTTP 503."
            ),
        }
    )
    deps = make_deps(tmp_path, llm, search)
    stored = run_pipeline("TAR-2026-0125", deps)
    assert stored.submission.research.status == "unavailable"
    assert stored.submission.research.summary == "Live web research was unavailable."
    assert stored.submission.research.findings == []
    assert stored.submission.research.rejected == []
    assert [query.note for query in stored.submission.research.queries] == [
        "Search unavailable.",
        "Search unavailable.",
    ]
    assert stored.submission.readiness == "ready"
    assert stored.meta.routing.required_authority == "cuo"
    assert [usage.step for usage in stored.meta.models_used] == [
        "extraction",
        "research_queries",
        "report_composition",
    ]
    assert len(llm.calls) == 3
    assert stored.submission.research.provider == "Fake Search"
    raw = json.loads(
        (tmp_path / "trials" / f"{stored.run_id}.json").read_text(encoding="utf-8")
    )
    assert raw["submission"]["research"]["status"] == "unavailable"
    assert stored.trace is not None
    research_step = next(step for step in stored.trace.steps if step.id == "research")
    assert research_step.raw_output is not None
    assert "[Query planning model output]" in research_step.raw_output
    assert "[Verification" not in research_step.raw_output
    assert research_step.messages is not None
    assert [message.role for message in research_step.messages] == ["system", "user"]
    assert research_step.tool_calls is not None
    assert len(research_step.tool_calls) == 2
    for call in research_step.tool_calls:
        assert call.name == "search_web"
        arguments = json.loads(call.arguments)
        assert set(arguments) == {"query", "purpose", "params"}
        result = json.loads(call.result)
        assert result["status"] == "error"
        assert result["candidates"] == []
        assert result["error"]
    assert "unavailable" in research_step.result
    assert "No verification call" in research_step.summary


def test_report_validator_enforces_contract() -> None:
    validator = make_report_validator(has_conflicts=False, has_open_items=False)
    blocks = validator(json.dumps(sable_report_payload()))
    assert [block.type for block in blocks] == [
        "summary",
        "extracted_facts",
        "business_context",
        "appetite",
    ]
    assert [block.id for block in blocks] == [
        "summary",
        "extracted-facts",
        "business-context",
        "appetite",
    ]

    with pytest.raises(OutputValidationError, match="does not match any of the expected tags"):
        validator(json.dumps({"blocks": [{"type": "recommendation"}]}))

    forbidden = sable_report_payload()
    forbidden["blocks"][0]["body"] = "The file should be referred and declined."
    with pytest.raises(OutputValidationError, match="forbidden decision or recommendation wording"):
        validator(json.dumps(forbidden))

    missing_required = {"blocks": [{"type": "summary", "body": SABLE_SUMMARY}]}
    with pytest.raises(OutputValidationError, match="missing required block type"):
        validator(json.dumps(missing_required))

    with pytest.raises(OutputValidationError, match="no conflicts exist"):
        validator(json.dumps(sable_report_payload(conflicts=True)))

    with pytest.raises(OutputValidationError, match="no missing or stale items are open"):
        validator(json.dumps(sable_report_payload(open_items=True)))

    duplicated = sable_report_payload()
    duplicated["blocks"].append({"type": "appetite"})
    with pytest.raises(OutputValidationError, match="duplicate block types"):
        validator(json.dumps(duplicated))

    needs_conflicts = make_report_validator(has_conflicts=True, has_open_items=True)
    with pytest.raises(OutputValidationError, match="must include a conflicts block"):
        needs_conflicts(json.dumps(sable_report_payload()))

    bad_extra = sable_report_payload()
    bad_extra["blocks"][3]["body"] = "Appetite blocks do not take a body."
    with pytest.raises(OutputValidationError):
        validator(json.dumps(bad_extra))
