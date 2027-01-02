from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import BACKEND_ROOT, Settings
from app.main import create_app
from app.models.pipeline import StoredRun
from app.providers.opencode import ProviderError
from app.store import RunStore
from tests.fakes import (
    SABLE_SUMMARY,
    FakeLLM,
    FakeSearch,
    assert_halstead_submission,
    assert_sable_submission,
    halstead_llm,
    halstead_llm_responses,
    halstead_search,
    halstead_search_candidates,
    sable_extraction_payload,
    sable_llm,
    sable_llm_responses,
    sable_report_payload,
    sable_search,
    sable_search_candidates,
)

TRACE_NOTICE = "Live trial trace, saved from real calls."
TRACE_NOTICE_DETAIL = (
    "Prompts, raw outputs, and TinyFish search results are recorded for this run. "
    "The free model is tried first; OpenCode Go is used only on quota or availability errors."
)


def make_client(
    tmp_path: Path,
    test_settings: Settings,
    *,
    llm: object | None = None,
    search: object | None = None,
) -> tuple[TestClient, RunStore]:
    store = RunStore(tmp_path / "trials")
    app = create_app(
        settings=test_settings,
        llm=llm or sable_llm(),
        search=search or sable_search(),
        store=store,
    )
    return TestClient(app), store


def test_health_reports_models_without_secrets(
    tmp_path: Path, test_settings: Settings
) -> None:
    client, _ = make_client(tmp_path, test_settings)
    response = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "primary_model": "deepseek-v4.1-flash-free",
        "paid_fallback_enabled": True,
    }
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert test_settings.opencode_api_key not in response.text
    assert test_settings.tinyfish_api_key not in response.text


def test_packets_endpoint_lists_both_fixture_packets(
    tmp_path: Path, test_settings: Settings
) -> None:
    client, _ = make_client(tmp_path, test_settings)
    response = client.get("/api/demo/packets")
    assert response.status_code == 200
    payload = response.json()
    assert payload["packets"] == [
        {
            "id": "TAR-2026-0124",
            "business_name": "Halstead Precision Metalworks",
            "filenames": [
                "TAR-2026-0124-AF.pdf",
                "TAR-2026-0124-Schedule.xlsx",
                "TAR-2026-0124-LossRuns.pdf",
                "TAR-2026-0124-CoveringNote.pdf",
            ],
            "available": True,
        },
        {
            "id": "TAR-2026-0125",
            "business_name": "Sable Palm Marine Supply",
            "filenames": [
                "TAR-2026-0125-Application.pdf",
                "TAR-2026-0125-StatementOfValues.xlsx",
                "TAR-2026-0125-LossRuns.pdf",
                "TAR-2026-0125-CoveringNote.pdf",
            ],
            "available": True,
        },
    ]
    assert test_settings.opencode_api_key not in response.text


def test_intake_runs_pipeline_and_returns_persisted_run(
    tmp_path: Path, test_settings: Settings
) -> None:
    client, store = make_client(tmp_path, test_settings)
    response = client.post("/api/demo/intake")
    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {"run_id", "submission", "meta", "trace"}
    stored = StoredRun.model_validate(payload)
    assert_sable_submission(stored)
    assert stored.trace is not None
    assert payload["submission"]["businessName"] == "Sable Palm Marine Supply"
    assert payload["submission"]["inboxMessageId"] == "MSG-7076"
    assert payload["submission"]["stateName"] == "Florida"
    assert payload["submission"]["report"]["preparedAt"]
    assert payload["submission"]["report"]["blocks"][0]["type"] == "summary"
    assert payload["meta"]["models_used"][0]["model"] == "fake-primary"
    assert [check["state"] for check in payload["meta"]["checks"]] == [
        "pass",
        "pass",
        "pass",
        "pass",
        "referral",
    ]
    assert payload["meta"]["routing"]["required_authority"] == "cuo"
    assert payload["meta"]["routing"]["value_authority"] == "underwriter"
    assert payload["meta"]["timings_ms"]

    assert store.get(stored.run_id) is not None

    fetched = client.get(f"/api/runs/{stored.run_id}")
    assert fetched.status_code == 200
    assert fetched.json() == payload


def test_intake_accepts_explicit_packet_body_and_rejects_unknown_packet(
    tmp_path: Path, test_settings: Settings
) -> None:
    llm = FakeLLM([*sable_llm_responses(), *sable_llm_responses()])
    client, _ = make_client(tmp_path, test_settings, llm=llm)
    explicit = client.post("/api/demo/intake", json={"packet_id": "TAR-2026-0125"})
    assert explicit.status_code == 200

    missing = client.post("/api/demo/intake", json={"packet_id": "TAR-9999-0000"})
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "packet_not_found"
    assert len(llm.calls) == 4


def test_intake_runs_halstead_pipeline_and_returns_persisted_run(
    tmp_path: Path, test_settings: Settings
) -> None:
    client, store = make_client(
        tmp_path, test_settings, llm=halstead_llm(), search=halstead_search()
    )
    response = client.post("/api/demo/intake", json={"packet_id": "TAR-2026-0124"})
    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {"run_id", "submission", "meta", "trace"}
    stored = StoredRun.model_validate(payload)
    assert_halstead_submission(stored)
    assert stored.trace is not None
    assert stored.trace.submission_id == "TAR-2026-0124"
    assert payload["submission"]["businessName"] == "Halstead Precision Metalworks"
    assert payload["submission"]["inboxMessageId"] == "MSG-7072"
    assert payload["submission"]["city"] == "Green Bay"
    assert payload["submission"]["stateName"] == "Wisconsin"
    assert payload["submission"]["documents"][0]["name"] == "TAR-2026-0124-AF.pdf"
    assert payload["submission"]["documents"][1]["name"] == "TAR-2026-0124-Schedule.xlsx"
    assert payload["submission"]["documents"][2]["name"] == "TAR-2026-0124-LossRuns.pdf"
    assert payload["submission"]["documents"][3]["name"] == "TAR-2026-0124-CoveringNote.pdf"
    assert payload["submission"]["report"]["preparedAt"]
    assert payload["submission"]["report"]["blocks"][0]["type"] == "summary"
    assert payload["meta"]["models_used"][0]["model"] == "fake-primary"
    assert [check["state"] for check in payload["meta"]["checks"]] == [
        "pass",
        "pass",
        "pass",
        "pass",
        "pass",
    ]
    assert payload["meta"]["routing"]["value_authority"] == "underwriter"
    assert payload["meta"]["routing"]["required_authority"] == "underwriter"
    assert payload["meta"]["routing"]["has_appetite_exception"] is False
    assert payload["meta"]["routing"]["readiness"] == "ready"
    assert payload["meta"]["timings_ms"]
    assert payload["submission"]["missingItems"] == []
    assert payload["submission"]["conflicts"] == []

    assert store.get(stored.run_id) is not None
    fetched = client.get(f"/api/runs/{stored.run_id}")
    assert fetched.status_code == 200
    assert fetched.json() == payload

    latest = client.get("/api/trials/latest")
    assert latest.status_code == 200
    assert latest.json()["run_id"] == stored.run_id


def test_unknown_run_returns_404(tmp_path: Path, test_settings: Settings) -> None:
    client, _ = make_client(tmp_path, test_settings)
    response = client.get("/api/runs/run-does-not-exist")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "run_not_found"


def test_provider_failure_maps_to_503_with_sanitized_error(
    tmp_path: Path, test_settings: Settings
) -> None:
    failure = ProviderError(
        code="fallback_failed",
        status_code=403,
        message=(
            "Primary call failed. OpenCode model deepseek-v4.1-flash-free returned HTTP 429: "
            "FreeUsageLimitError. Fallback call failed. OpenCode model deepseek-v4.1-flash "
            "returned HTTP 403: Model access disabled."
        ),
    )
    client, store = make_client(
        tmp_path, test_settings, llm=FakeLLM([failure])
    )
    response = client.post("/api/demo/intake")
    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "fallback_failed"
    assert "HTTP 429" in body["error"]["message"]
    assert "HTTP 403" in body["error"]["message"]
    assert "Traceback" not in response.text
    assert test_settings.opencode_api_key not in response.text
    assert test_settings.tinyfish_api_key not in response.text
    assert store.runs_dir.exists() is False or list(store.runs_dir.glob("*.json")) == []


def test_invalid_model_output_maps_to_503(tmp_path: Path, test_settings: Settings) -> None:
    client, store = make_client(
        tmp_path, test_settings, llm=FakeLLM(["not json", "still not json"])
    )
    response = client.post("/api/demo/intake")
    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "invalid_model_output"
    assert "after one retry" in body["error"]["message"]
    assert "Traceback" not in response.text
    assert test_settings.opencode_api_key not in response.text
    assert list(store.runs_dir.glob("*.json")) == []


def test_trace_records_complete_live_run(
    tmp_path: Path, test_settings: Settings
) -> None:
    llm = sable_llm()
    search = sable_search()
    client, store = make_client(tmp_path, test_settings, llm=llm, search=search)
    response = client.post("/api/demo/intake")
    assert response.status_code == 200
    payload = response.json()
    trace = payload["trace"]

    assert trace["submissionId"] == "TAR-2026-0125"
    assert trace["savedAt"]
    assert datetime.fromisoformat(trace["savedAt"]).tzinfo is not None
    assert trace["notice"] == TRACE_NOTICE
    assert trace["noticeDetail"] == TRACE_NOTICE_DETAIL
    assert trace["providerLabel"] == "OpenCode"
    assert trace["modelLabel"] == "fake-primary"

    steps = trace["steps"]
    assert [step["id"] for step in steps] == [
        "intake",
        "extraction",
        "research",
        "checks",
        "report",
    ]
    assert [step["kind"] for step in steps] == ["code", "llm", "llm", "code", "llm"]
    assert [step["title"] for step in steps] == [
        "Intake",
        "Extraction",
        "Research",
        "Checks and routing",
        "Report",
    ]
    step_times = [datetime.fromisoformat(step["at"]) for step in steps]
    assert all(value.tzinfo is not None for value in step_times)
    assert step_times == sorted(step_times)
    assert datetime.fromisoformat(trace["savedAt"]) >= step_times[-1]
    for step in steps:
        assert step["summary"]
        assert step["result"]

    intake, extraction, research, checks, report = steps

    assert set(intake) == {"id", "kind", "title", "summary", "at", "input", "result"}
    assert "TAR-2026-0125" in intake["input"]
    for filename in (
        "TAR-2026-0125-Application.pdf",
        "TAR-2026-0125-StatementOfValues.xlsx",
        "TAR-2026-0125-LossRuns.pdf",
        "TAR-2026-0125-CoveringNote.pdf",
    ):
        assert filename in intake["input"]
    assert "Standard application form parsed" in intake["result"]
    assert "3902 West Kennedy Boulevard" in intake["result"]
    assert "Tropical storm wind damage to storefront and signage" in intake["result"]

    assert set(extraction) == {
        "id",
        "kind",
        "title",
        "summary",
        "at",
        "messages",
        "rawOutput",
        "result",
    }
    assert [message["role"] for message in extraction["messages"]] == ["system", "user"]
    assert "Rules:" in extraction["messages"][0]["content"]
    extraction_user = extraction["messages"][1]["content"]
    assert "TAR-2026-0125-Application.pdf" in extraction_user
    assert "3902 West Kennedy Boulevard" in extraction_user
    assert "Tropical storm wind damage to storefront and signage" in extraction_user
    assert json.loads(extraction["rawOutput"]) == sable_extraction_payload()
    assert "Validated extraction" in extraction["result"]
    assert "1 location" in extraction["result"]
    assert "claims received" in extraction["result"]

    assert set(research) == {
        "id",
        "kind",
        "title",
        "summary",
        "at",
        "messages",
        "toolCalls",
        "rawOutput",
        "result",
    }
    assert [message["role"] for message in research["messages"]] == [
        "system",
        "user",
        "system",
        "user",
    ]
    assert "Plan 1 to 3 public web search queries" in research["messages"][1]["content"]
    assert "Verify these public web search results" in research["messages"][3]["content"]
    assert len(research["toolCalls"]) == 2
    first_call, second_call = research["toolCalls"]
    for call in research["toolCalls"]:
        assert call["name"] == "search_web"
    first_arguments = json.loads(first_call["arguments"])
    assert first_arguments == {
        "query": '"Sable Palm Marine Supply" Tampa FL',
        "purpose": "Find the business website or public listings",
        "params": {"location": "US", "language": "en"},
    }
    first_result = json.loads(first_call["result"])
    assert first_result["status"] == "ok"
    assert first_result["error"] is None
    assert [candidate["url"] for candidate in first_result["candidates"]] == [
        "https://www.yellowpages.com/tampa-fl/marine-equipment-supplies",
        "https://firstchoicemarinesupply.com",
    ]
    second_arguments = json.loads(second_call["arguments"])
    assert second_arguments["query"] == '"3902 West Kennedy Boulevard" Tampa FL marine supply'
    second_result = json.loads(second_call["result"])
    assert second_result["status"] == "ok"
    assert [candidate["title"] for candidate in second_result["candidates"]] == [
        "T.A. Mahoney Co."
    ]
    assert "[Query planning model output]" in research["rawOutput"]
    assert "[Verification model output]" in research["rawOutput"]
    assert '"queries"' in research["rawOutput"]
    assert '"rejected"' in research["rawOutput"]
    research_result = json.loads(research["result"])
    assert research_result["status"] == "no_verified_match"
    assert len(research_result["queries"]) == 2
    assert len(research_result["rejected"]) == 3

    assert set(checks) == {"id", "kind", "title", "summary", "at", "input", "result"}
    assert "Business: Sable Palm Marine Supply" in checks["input"]
    assert "Annual revenue: $9,800,000" in checks["input"]
    assert "Claims: received" in checks["input"]
    assert "[referral] Appetite exception found" in checks["result"]
    assert (
        "Required authority: Chief Underwriting Officer (appetite exception, always referred)"
        in checks["result"]
    )
    assert "Readiness: ready" in checks["result"]
    assert "Open items: 0" in checks["result"]
    assert "Conflicts: 0" in checks["result"]

    assert set(report) == {
        "id",
        "kind",
        "title",
        "summary",
        "at",
        "messages",
        "rawOutput",
        "result",
    }
    assert [message["role"] for message in report["messages"]] == ["system", "user"]
    assert json.loads(report["rawOutput"]) == sable_report_payload()
    assert "Validated blocks: summary, extracted_facts, business_context, appetite" in report["result"]
    assert SABLE_SUMMARY in report["result"]

    assert len(llm.calls) == 4
    assert len(search.calls) == 2
    assert test_settings.opencode_api_key not in response.text
    assert test_settings.tinyfish_api_key not in response.text

    run_file = store.runs_dir / f"{payload['run_id']}.json"
    raw = json.loads(run_file.read_text(encoding="utf-8"))
    assert raw["trace"]["steps"][1]["rawOutput"]
    assert "raw_output" not in raw["trace"]["steps"][1]
    assert "messages" not in raw["trace"]["steps"][0]
    assert "input" not in raw["trace"]["steps"][1]
    assert test_settings.opencode_api_key not in run_file.read_text(encoding="utf-8")
    assert test_settings.tinyfish_api_key not in run_file.read_text(encoding="utf-8")


def test_trials_endpoints_list_summaries_and_return_latest(
    tmp_path: Path, test_settings: Settings
) -> None:
    client, store = make_client(tmp_path, test_settings)
    empty_list = client.get("/api/trials")
    assert empty_list.status_code == 200
    assert empty_list.json() == {"trials": []}
    empty_latest = client.get("/api/trials/latest")
    assert empty_latest.status_code == 404
    assert empty_latest.json()["error"]["code"] == "trial_not_found"

    response = client.post("/api/demo/intake")
    assert response.status_code == 200
    stored = StoredRun.model_validate(response.json())
    assert stored.trace is not None
    (store.runs_dir / f"{stored.run_id}.json").unlink()

    old_id = "run-20261231T120000Z-aaaaaaaa"
    new_id = "run-20270101T120000Z-bbbbbbbb"
    old_payload = stored.model_dump(mode="json", by_alias=True)
    old_payload["run_id"] = old_id
    old_payload.pop("trace", None)
    (store.runs_dir / f"{old_id}.json").write_text(
        json.dumps(old_payload), encoding="utf-8"
    )
    store.save(stored.model_copy(update={"run_id": new_id}))

    listing = client.get("/api/trials")
    assert listing.status_code == 200
    trials = listing.json()["trials"]
    assert [trial["run_id"] for trial in trials] == [old_id, new_id]
    assert trials[0] == {
        "run_id": old_id,
        "submission_id": "TAR-2026-0125",
        "business_name": "Sable Palm Marine Supply",
        "saved_at": stored.submission.report.prepared_at,
        "models": ["fake-primary"],
        "trace_available": False,
        "file": f"{old_id}.json",
    }
    assert trials[1] == {
        "run_id": new_id,
        "submission_id": "TAR-2026-0125",
        "business_name": "Sable Palm Marine Supply",
        "saved_at": stored.trace.saved_at,
        "models": ["fake-primary"],
        "trace_available": True,
        "file": f"{new_id}.json",
    }

    latest = client.get("/api/trials/latest")
    assert latest.status_code == 200
    latest_payload = latest.json()
    assert latest_payload["run_id"] == new_id
    assert [step["id"] for step in latest_payload["trace"]["steps"]] == [
        "intake",
        "extraction",
        "research",
        "checks",
        "report",
    ]
    assert client.get(f"/api/runs/{new_id}").json() == latest_payload

    legacy = client.get(f"/api/runs/{old_id}")
    assert legacy.status_code == 200
    assert legacy.json()["run_id"] == old_id
    assert legacy.json()["trace"] is None


def test_latest_trials_by_submission_returns_newest_run_per_submission(
    tmp_path: Path, test_settings: Settings
) -> None:
    search = FakeSearch({**sable_search_candidates(), **halstead_search_candidates()})
    llm = FakeLLM([*halstead_llm_responses(), *sable_llm_responses()])
    client, store = make_client(tmp_path, test_settings, llm=llm, search=search)

    empty = client.get("/api/trials/latest-by-submission")
    assert empty.status_code == 200
    assert empty.json() == {"trials": []}

    halstead_response = client.post("/api/demo/intake", json={"packet_id": "TAR-2026-0124"})
    assert halstead_response.status_code == 200
    halstead_run = StoredRun.model_validate(halstead_response.json())
    sable_response = client.post("/api/demo/intake", json={"packet_id": "TAR-2026-0125"})
    assert sable_response.status_code == 200
    sable_run = StoredRun.model_validate(sable_response.json())
    for run in (halstead_run, sable_run):
        (store.runs_dir / f"{run.run_id}.json").unlink()

    def save_with_id(run: StoredRun, run_id: str, *, drop_trace: bool = False) -> StoredRun:
        payload = run.model_dump(mode="json", by_alias=True)
        payload["run_id"] = run_id
        if drop_trace:
            payload.pop("trace", None)
        saved = StoredRun.model_validate(payload)
        store.save(saved)
        return saved

    halstead_old = save_with_id(
        halstead_run, "run-20261231T120000Z-aaaa0001", drop_trace=True
    )
    sable_old = save_with_id(sable_run, "run-20261231T130000Z-bbbb0001", drop_trace=True)
    halstead_new = save_with_id(halstead_run, "run-20270101T100000Z-aaaa0002")
    sable_new = save_with_id(sable_run, "run-20270101T110000Z-bbbb0002")

    response = client.get("/api/trials/latest-by-submission")
    assert response.status_code == 200
    trials = response.json()["trials"]
    assert [trial["run_id"] for trial in trials] == [
        halstead_new.run_id,
        sable_new.run_id,
    ]
    assert [trial["submission"]["id"] for trial in trials] == [
        "TAR-2026-0124",
        "TAR-2026-0125",
    ]
    assert [trial["trace"]["submissionId"] for trial in trials] == [
        "TAR-2026-0124",
        "TAR-2026-0125",
    ]
    assert trials[0] == halstead_new.model_dump(mode="json", by_alias=True)
    assert trials[1] == sable_new.model_dump(mode="json", by_alias=True)

    listing = client.get("/api/trials")
    assert [trial["run_id"] for trial in listing.json()["trials"]] == [
        halstead_old.run_id,
        sable_old.run_id,
        halstead_new.run_id,
        sable_new.run_id,
    ]
    assert listing.json()["trials"][0]["trace_available"] is False
    assert listing.json()["trials"][2]["trace_available"] is True
    assert client.get("/api/trials/latest").json()["run_id"] == sable_new.run_id


def test_old_run_without_trace_validates_and_default_store_uses_trials(
    tmp_path: Path, test_settings: Settings
) -> None:
    client, store = make_client(tmp_path, test_settings)
    response = client.post("/api/demo/intake")
    payload = response.json()
    (store.runs_dir / f"{payload['run_id']}.json").unlink()
    payload.pop("trace")
    payload["run_id"] = "run-20261231T120000Z-legacy01"
    legacy = StoredRun.model_validate(payload)
    assert legacy.trace is None

    (store.runs_dir / f"{legacy.run_id}.json").write_text(
        json.dumps(payload), encoding="utf-8"
    )
    fetched = client.get(f"/api/runs/{legacy.run_id}")
    assert fetched.status_code == 200
    assert fetched.json()["trace"] is None
    assert client.get("/api/trials/latest").json()["run_id"] == legacy.run_id

    default_store = RunStore()
    assert default_store.runs_dir == BACKEND_ROOT / "trials"
    moved = default_store.get("run-20270101T191548Z-1a6cebb9")
    assert moved is not None
    assert moved.trace is None
    assert moved.submission.id == "TAR-2026-0125"
    assert moved.run_id == "run-20270101T191548Z-1a6cebb9"
