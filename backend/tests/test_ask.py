from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers.opencode import Completion, ProviderError
from app.store import RunStore
from tests.fakes import (
    FakeLLM,
    FakeSearch,
    sable_llm_responses,
    sable_search,
)


def sable_checks() -> list[dict[str, str]]:
    return [
        {
            "id": "packet",
            "label": "Application and schedule received",
            "state": "pass",
            "detail": "Both documents are in the packet and parsed.",
        },
        {
            "id": "claims",
            "label": "Claims history current",
            "state": "pass",
            "detail": "Issued Dec 9, 2026, within the 90-day rule.",
        },
        {
            "id": "building",
            "label": "Building details complete",
            "state": "pass",
            "detail": "Construction, age, sprinklers, area, and roof age are on file.",
        },
        {
            "id": "values",
            "label": "Form agrees with schedule",
            "state": "pass",
            "detail": "Core values match across the application and schedule.",
        },
        {
            "id": "appetite",
            "label": "Appetite exception found",
            "state": "referral",
            "detail": "Exceptions are always referred to the Chief Underwriting Officer.",
        },
    ]


def sable_routing() -> dict[str, object]:
    return {
        "valueAuthority": "underwriter",
        "requiredAuthority": "cuo",
        "hasAppetiteException": True,
    }


def sable_submission() -> dict[str, Any]:
    return {
        "id": "TAR-2026-0125",
        "inboxMessageId": "MSG-7076",
        "subject": "New submission: Sable Palm Marine Supply, Tampa FL",
        "businessName": "Sable Palm Marine Supply",
        "broker": {
            "name": "Lucia Ferrante",
            "firm": "Ferrante Risk Partners",
            "email": "lferrante@ferrante-risk.com",
            "phone": "(813) 555-0147",
        },
        "industry": "Retail trade, non-hazardous",
        "city": "Tampa",
        "state": "FL",
        "stateName": "Florida",
        "receivedAt": "2026-12-30T10:26:00-06:00",
        "status": "new",
        "readiness": "ready",
        "insuredValue": 5900000,
        "disputedFormValue": None,
        "locationCount": 1,
        "headline": "Marine supply retailer and wholesaler, one location",
        "documents": [
            {
                "id": "TAR-2026-0125-AF",
                "kind": "application",
                "kindLabel": "Application form",
                "name": "TAR-2026-0125-Application.pdf",
                "format": "PDF",
                "pageCount": 4,
                "sizeLabel": "402 KB",
                "receivedAt": "2026-12-30T10:26:00-06:00",
                "parseStatus": "parsed",
                "statusNote": "Standard application form parsed",
            },
            {
                "id": "TAR-2026-0125-SCH",
                "kind": "schedule",
                "kindLabel": "Schedule of locations and values",
                "name": "TAR-2026-0125-StatementOfValues.xlsx",
                "format": "Excel",
                "pageCount": None,
                "sizeLabel": "71 KB",
                "receivedAt": "2026-12-30T10:26:00-06:00",
                "parseStatus": "parsed",
                "statusNote": "1 location and 6 building fields mapped from broker layout",
            },
        ],
        "overview": {
            "legalName": "Sable Palm Marine Supply, Inc.",
            "industry": "Retail trade, non-hazardous",
            "entityType": "S-corporation",
            "yearFounded": 2007,
            "annualRevenue": 9800000,
            "employees": 41,
            "operations": "Retail and wholesale supplier of boat maintenance parts.",
            "valueSource": "Application form and schedule agree (total insured value)",
            "locations": [
                {
                    "id": "sable-loc-1",
                    "label": "Location 1",
                    "address": "3902 West Kennedy Boulevard",
                    "city": "Tampa",
                    "state": "FL",
                    "zip": "33609",
                    "occupancy": "Marine supply retail store and wholesale parts warehouse",
                    "building": {
                        "construction": "Masonry, protected",
                        "stories": 1,
                        "yearBuilt": 2004,
                        "sprinklered": True,
                        "areaSqFt": 31500,
                        "roofAgeYears": 9,
                    },
                    "values": {
                        "building": 3600000,
                        "contents": 1650000,
                        "businessIncome": 650000,
                        "total": 5900000,
                    },
                }
            ],
            "claims": {
                "status": "current",
                "issueDate": "2026-12-09",
                "periodStart": "2021-12-01",
                "periodEnd": "2026-11-30",
                "yearsProvided": 5,
                "ageDays": 21,
                "claimCount": 1,
                "openClaims": 0,
                "totalIncurred": 22800,
                "note": "Five years of loss runs, issued Dec 9, 2026. One claim reported, 0 open.",
                "items": [
                    {
                        "id": "sable-c1",
                        "dateOfLoss": "2024-09-26T12:00:00-04:00",
                        "cause": "Tropical storm wind damage to storefront and signage",
                        "status": "closed",
                        "totalIncurred": 22800,
                    }
                ],
            },
        },
        "missingItems": [],
        "conflicts": [],
        "appetite": [
            {
                "id": "appetite-industry",
                "dimension": "Industry",
                "subject": "Retail trade, non-hazardous",
                "status": "within",
                "finding": "Retail trade, non-hazardous is within the accepted industries list.",
                "guideRef": {
                    "label": "Demo Appetite Guide (Q4 2026 demo edition)",
                    "locator": "Section 1: Industries, pp. 4-5",
                },
            },
            {
                "id": "appetite-building",
                "dimension": "Building",
                "subject": "Masonry, protected",
                "status": "within",
                "finding": "The building type is within the accepted list (Masonry, protected).",
                "guideRef": {
                    "label": "Demo Appetite Guide (Q4 2026 demo edition)",
                    "locator": "Section 2: Building types, pp. 6-8",
                },
            },
            {
                "id": "appetite-state",
                "dimension": "State",
                "subject": "Florida",
                "status": "exception",
                "finding": "Florida is outside the accepted states list because of coastal wind exposure.",
                "guideRef": {
                    "label": "Demo Appetite Guide (Q4 2026 demo edition)",
                    "locator": "Section 3: States, pp. 9-11",
                },
            },
        ],
        "report": {
            "preparedAt": "2026-12-30T10:41:00-06:00",
            "blocks": [
                {
                    "id": "summary",
                    "type": "summary",
                    "body": "Sable Palm Marine Supply is a marine parts retailer and wholesaler in Tampa, Florida.",
                },
                {"id": "extracted-facts", "type": "extracted_facts"},
                {"id": "business-context", "type": "business_context"},
                {"id": "appetite", "type": "appetite"},
            ],
        },
        "research": {
            "status": "no_verified_match",
            "searchedAt": "2026-12-30T10:40:00-06:00",
            "provider": "Live web search (saved demo snapshot)",
            "summary": "Two live searches returned no verified match for the business.",
            "queries": [{"id": "q1", "query": '"Sable Palm Marine Supply" Tampa FL', "note": "No verified match."}],
            "findings": [],
            "rejected": [
                {
                    "id": "r1",
                    "queryId": "q1",
                    "title": "First Choice Marine Supply",
                    "url": "https://firstchoicemarinesupply.com",
                    "siteName": "firstchoicemarinesupply.com",
                    "reason": "Different business name; no shared address, phone, or domain.",
                }
            ],
        },
        "audit": [
            {
                "id": "TAR-2026-0125-A1",
                "at": "2026-12-30T10:26:00-06:00",
                "actor": "Shared inbox connector",
                "actorRole": "Mock Microsoft 365",
                "type": "intake",
                "title": "Submission received and grouped",
                "detail": "Covering note and 4 attachments grouped into one packet.",
            }
        ],
    }


def seed_submission() -> dict[str, Any]:
    return {
        "id": "TAR-2026-0123",
        "inboxMessageId": "MSG-7061",
        "subject": "Submission: Sycamore & Salt Provisions, Lexington KY",
        "businessName": "Sycamore & Salt Provisions",
        "broker": {
            "name": "Darnell Price",
            "firm": "Bluegrass Commercial Insurance",
            "email": "dprice@bluegrassci.com",
            "phone": "(859) 555-0114",
        },
        "industry": "Food and beverage manufacturing",
        "city": "Lexington",
        "state": "KY",
        "stateName": "Kentucky",
        "receivedAt": "2026-12-29T15:10:00-06:00",
        "status": "new",
        "readiness": "needs_clarification",
        "insuredValue": 4300000,
        "locationCount": 2,
        "headline": "Small-batch sauce and condiment producer, two locations",
        "documents": [
            {
                "id": "TAR-2026-0123-AF",
                "kind": "application",
                "kindLabel": "Application form",
                "name": "TAR-2026-0123-AF.pdf",
                "format": "PDF",
                "pageCount": 3,
                "sizeLabel": "310 KB",
                "receivedAt": "2026-12-29T15:10:00-06:00",
                "parseStatus": "parsed",
                "statusNote": "Standard application form parsed",
                "source": {
                    "connector": "Mock Microsoft 365 shared inbox",
                    "messageId": "MSG-7061",
                    "subject": "Submission: Sycamore & Salt Provisions, Lexington KY",
                    "attachmentIndex": 1,
                    "attachmentCount": 4,
                },
            },
            {
                "id": "TAR-2026-0123-SCH",
                "kind": "schedule",
                "kindLabel": "Schedule of locations and values",
                "name": "TAR-2026-0123-SCH.xlsx",
                "format": "Excel",
                "pageCount": None,
                "sizeLabel": "48 KB",
                "receivedAt": "2026-12-29T15:10:00-06:00",
                "parseStatus": "parsed",
                "statusNote": "2 locations mapped from broker layout",
                "source": {
                    "connector": "Mock Microsoft 365 shared inbox",
                    "messageId": "MSG-7061",
                    "subject": "Submission: Sycamore & Salt Provisions, Lexington KY",
                    "attachmentIndex": 2,
                    "attachmentCount": 4,
                },
            },
        ],
        "overview": {
            "legalName": "Sycamore & Salt Provisions, LLC",
            "industry": "Food and beverage manufacturing",
            "entityType": "Limited liability company",
            "yearFounded": 2016,
            "annualRevenue": 5200000,
            "employees": 28,
            "operations": "Small-batch sauce and condiment production with a leased dry goods warehouse.",
            "valueSource": "Application form and schedule agree (total insured value)",
            "locations": [
                {
                    "id": "sycamore-loc-1",
                    "label": "Location 1",
                    "address": "640 Manchester Street",
                    "city": "Lexington",
                    "state": "KY",
                    "zip": "40508",
                    "occupancy": "Food production kitchen and packaging",
                    "building": {
                        "construction": "Masonry, protected",
                        "stories": 1,
                        "yearBuilt": 1978,
                        "sprinklered": True,
                        "areaSqFt": 22000,
                        "roofAgeYears": 5,
                    },
                    "values": {
                        "building": 1650000,
                        "contents": 1050000,
                        "businessIncome": 700000,
                        "total": 3400000,
                    },
                },
                {
                    "id": "sycamore-loc-2",
                    "label": "Location 2",
                    "address": "1187 Russell Cave Road",
                    "city": "Lexington",
                    "state": "KY",
                    "zip": "40505",
                    "occupancy": "Leased dry goods warehouse",
                    "building": {
                        "construction": None,
                        "stories": None,
                        "yearBuilt": None,
                        "sprinklered": None,
                        "areaSqFt": None,
                        "roofAgeYears": None,
                    },
                    "values": {
                        "building": 0,
                        "contents": 600000,
                        "businessIncome": 300000,
                        "total": 900000,
                    },
                },
            ],
            "claims": {
                "status": "current",
                "issueDate": "2026-12-16",
                "periodStart": "2021-12-01",
                "periodEnd": "2026-11-30",
                "yearsProvided": 5,
                "ageDays": 13,
                "claimCount": 1,
                "openClaims": 0,
                "totalIncurred": 8900,
                "note": "Five years of loss runs, issued Dec 16, 2026. One small closed claim; no open claims.",
                "items": [
                    {
                        "id": "sycamore-c1",
                        "dateOfLoss": "2024-02-19T12:00:00-06:00",
                        "cause": "Employee slip and fall in packaging area",
                        "status": "closed",
                        "totalIncurred": 8900,
                    }
                ],
            },
        },
        "missingItems": [
            {
                "id": "sycamore-building-details",
                "kind": "missing",
                "title": "Building details missing for Location 2",
                "detail": "The schedule leaves construction class, stories, year built, sprinkler status, building area, and roof age blank.",
                "sources": [
                    {
                        "documentId": "TAR-2026-0123-SCH",
                        "label": "Schedule of locations and values",
                        "locator": 'Sheet "Locations", Location 2, columns F-K',
                    }
                ],
                "brokerQuestion": "For Location 2, please confirm the construction class and the other building details.",
            }
        ],
        "conflicts": [],
        "appetite": [
            {
                "id": "appetite-industry",
                "dimension": "Industry",
                "subject": "Food and beverage manufacturing",
                "status": "within",
                "finding": "Food and beverage manufacturing is within the accepted industries list.",
                "guideRef": {"label": "Demo Appetite Guide (Q4 2026 demo edition)", "locator": "Section 1: Industries, pp. 4-5"},
            },
            {
                "id": "appetite-building",
                "dimension": "Building",
                "subject": "Construction class not provided",
                "status": "unclear",
                "finding": "Building details are incomplete for Location 2.",
                "guideRef": {"label": "Demo Appetite Guide (Q4 2026 demo edition)", "locator": "Section 2: Building types, pp. 6-8"},
            },
            {
                "id": "appetite-state",
                "dimension": "State",
                "subject": "Kentucky",
                "status": "within",
                "finding": "Kentucky is within the accepted states list.",
                "guideRef": {"label": "Demo Appetite Guide (Q4 2026 demo edition)", "locator": "Section 3: States, pp. 9-11"},
            },
        ],
        "report": {
            "preparedAt": "2026-12-29T15:22:00-06:00",
            "blocks": [
                {
                    "id": "summary",
                    "type": "summary",
                    "body": "Sycamore & Salt Provisions is a small-batch sauce and condiment producer in Lexington, Kentucky.",
                },
                {"id": "extracted-facts", "type": "extracted_facts"},
                {"id": "business-context", "type": "business_context"},
                {"id": "appetite", "type": "appetite"},
                {"id": "open-items", "type": "open_items"},
            ],
        },
        "research": {
            "status": "no_verified_match",
            "searchedAt": "2026-12-29T15:21:00-06:00",
            "provider": "Live web search (saved demo snapshot)",
            "summary": "Two live searches returned no verified match for the business.",
            "queries": [{"id": "q1", "query": '"Sycamore & Salt Provisions" Lexington KY', "note": "No verified match."}],
            "findings": [],
            "rejected": [
                {
                    "id": "r1",
                    "queryId": "q1",
                    "title": "Kentucky Sauce Works",
                    "url": "https://example.com/sauce",
                    "siteName": "example.com",
                    "reason": "Different business name and no shared address.",
                }
            ],
        },
        "audit": [
            {
                "id": "TAR-2026-0123-A1",
                "at": "2026-12-29T15:10:00-06:00",
                "actor": "Shared inbox connector",
                "actorRole": "Mock Microsoft 365",
                "type": "intake",
                "title": "Submission received and grouped",
                "detail": "Covering note and 4 attachments grouped into one packet.",
            }
        ],
    }


def seed_checks() -> list[dict[str, str]]:
    return [
        {
            "id": "packet",
            "label": "Application and schedule received",
            "state": "pass",
            "detail": "Both documents are in the packet and parsed.",
        },
        {
            "id": "claims",
            "label": "Claims history current",
            "state": "pass",
            "detail": "Issued Dec 16, 2026, within the 90-day rule.",
        },
        {
            "id": "building",
            "label": "Building details complete",
            "state": "action",
            "detail": "At least one location is missing building details.",
        },
        {
            "id": "values",
            "label": "Form agrees with schedule",
            "state": "pass",
            "detail": "Core values match across the application and schedule.",
        },
        {
            "id": "appetite",
            "label": "Appetite check incomplete",
            "state": "action",
            "detail": "Missing building details prevent a complete building check.",
        },
    ]


def seed_routing() -> dict[str, object]:
    return {
        "valueAuthority": "underwriter",
        "requiredAuthority": "underwriter",
        "hasAppetiteException": False,
    }


def make_ask_client(
    tmp_path: Path,
    test_settings: Settings,
    llm: object,
    *,
    search: object | None = None,
) -> tuple[TestClient, Path]:
    log_path = tmp_path / "trials" / "ask-log.jsonl"
    app = create_app(
        settings=test_settings,
        llm=llm,  # type: ignore[arg-type]
        search=search or FakeSearch(),  # type: ignore[arg-type]
        store=RunStore(tmp_path / "trials"),
        ask_log_path=log_path,
    )
    return TestClient(app), log_path


def ask_payload(
    *,
    question: str = "What is the insured value?",
    submission: dict[str, Any] | None = None,
    checks: list[dict[str, str]] | None = None,
    routing: dict[str, object] | None = None,
    history: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "submission": submission or sable_submission(),
        "checks": checks if checks is not None else sable_checks(),
        "routing": routing if routing is not None else sable_routing(),
        "question": question,
    }
    if history is not None:
        body["history"] = history
    return body


def read_log(path: Path) -> list[dict[str, Any]]:
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def test_valid_answer_with_citations_and_no_visual(
    tmp_path: Path, test_settings: Settings
) -> None:
    answer = {
        "answer": "The insured value is $5.9M on one location in Tampa, Florida.",
        "citations": ["Overview"],
        "visual": None,
    }
    llm = FakeLLM([answer])
    search = FakeSearch()
    client, log_path = make_ask_client(tmp_path, test_settings, llm, search=search)

    response = client.post("/api/ask", json=ask_payload())
    assert response.status_code == 200
    body = response.json()
    assert body["answer"] == answer["answer"]
    assert body["citations"] == ["Overview"]
    assert body["visual"] is None
    assert body["model"] == "fake-primary"
    assert body["fallback_used"] is False
    assert set(body["timings_ms"]) == {"model", "total"}
    assert all(isinstance(value, int) and value >= 0 for value in body["timings_ms"].values())

    assert search.calls == []
    assert len(llm.calls) == 1
    assert llm.calls[0]["allow_fallback"] is True
    messages = llm.calls[0]["messages"]
    assert [message["role"] for message in messages] == ["system", "user"]
    system = messages[0]["content"]
    assert "Use only the supplied file context" in system
    assert "1 to 3 plain sentences" in system
    assert "Never recommend, suggest, approve, decline, quote, refer, or decide" in system
    assert "Overview, Documents, Review checks, Flags, Appetite, Research, Report, Authority path, Exposure" in system
    assert "does not contain the answer" in system
    user = messages[1]["content"]
    assert "Sable Palm Marine Supply" in user
    assert '"insuredValue": 5900000' in user
    assert "sable-loc-1" in user
    assert "Appetite exception found" in user
    assert "Chief Underwriting Officer" in user
    assert "What is the insured value?" in user
    assert "Traceback" not in response.text
    assert test_settings.opencode_api_key not in response.text
    assert test_settings.tinyfish_api_key not in response.text

    entries = read_log(log_path)
    assert len(entries) == 1
    assert entries[0]["answer"] == answer["answer"]
    assert entries[0]["citations"] == ["Overview"]
    assert entries[0]["visual"] is None
    assert sorted(path.name for path in (tmp_path / "trials").iterdir()) == ["ask-log.jsonl"]


def test_authority_path_visual_and_unknown_citations_dropped(
    tmp_path: Path, test_settings: Settings
) -> None:
    answer = {
        "answer": "An appetite exception requires Chief Underwriting Officer authority.",
        "citations": ["Review checks", "Imaginary section", "appetite", "Authority path", "Appetite"],
        "visual": {"type": "authority_path", "locationId": "sable-loc-1", "extra": True},
    }
    client, log_path = make_ask_client(tmp_path, test_settings, FakeLLM([answer]))
    response = client.post("/api/ask", json=ask_payload(question="Show the authority path"))
    assert response.status_code == 200
    body = response.json()
    assert body["answer"] == answer["answer"]
    assert body["citations"] == ["Review checks", "Appetite", "Authority path"]
    assert body["visual"] == {"type": "authority_path"}
    assert read_log(log_path)[0]["visual"] == {"type": "authority_path"}
    assert read_log(log_path)[0]["citations"] == ["Review checks", "Appetite", "Authority path"]


def test_exposure_bar_visual_with_valid_location_id(
    tmp_path: Path, test_settings: Settings
) -> None:
    answer = {
        "answer": "Location 1 is 61 percent building, 28 percent contents, and 11 percent business income.",
        "citations": ["Exposure"],
        "visual": {"type": "exposure_bar", "locationId": "sable-loc-1"},
    }
    client, log_path = make_ask_client(tmp_path, test_settings, FakeLLM([answer]))
    response = client.post(
        "/api/ask", json=ask_payload(question="Show exposure for Location 1")
    )
    assert response.status_code == 200
    body = response.json()
    assert body["visual"] == {"type": "exposure_bar", "locationId": "sable-loc-1"}
    assert read_log(log_path)[0]["visual"] == {
        "type": "exposure_bar",
        "locationId": "sable-loc-1",
    }


def test_invalid_visual_type_or_unknown_location_is_dropped(
    tmp_path: Path, test_settings: Settings
) -> None:
    invalid_type = {
        "answer": "The file contains one location.",
        "citations": ["Overview"],
        "visual": {"type": "pie_chart", "locationId": "sable-loc-1"},
    }
    unknown_location = {
        "answer": "The file contains one location.",
        "citations": ["Exposure"],
        "visual": {"type": "exposure_bar", "locationId": "tar-2026-0125-loc-99"},
    }
    client, log_path = make_ask_client(
        tmp_path, test_settings, FakeLLM([invalid_type, unknown_location])
    )

    first = client.post("/api/ask", json=ask_payload())
    assert first.status_code == 200
    assert first.json()["answer"] == "The file contains one location."
    assert first.json()["visual"] is None
    assert first.json()["citations"] == ["Overview"]

    second = client.post("/api/ask", json=ask_payload())
    assert second.status_code == 200
    assert second.json()["answer"] == "The file contains one location."
    assert second.json()["visual"] is None
    assert second.json()["citations"] == ["Exposure"]

    entries = read_log(log_path)
    assert [entry["visual"] for entry in entries] == [None, None]


def test_unknown_citations_are_dropped_without_a_retry(
    tmp_path: Path, test_settings: Settings
) -> None:
    answer = {
        "answer": "All five review checks pass except the appetite referral.",
        "citations": ["  review   checks ", "Weather", "Appetite", "DOCUMENTS", "Report", "Nope"],
        "visual": None,
    }
    llm = FakeLLM([answer])
    client, _ = make_ask_client(tmp_path, test_settings, llm)
    response = client.post("/api/ask", json=ask_payload())
    assert response.status_code == 200
    assert response.json()["citations"] == ["Review checks", "Appetite", "Documents", "Report"]
    assert len(llm.calls) == 1


def test_invalid_json_retries_once_primary_only_and_recovers(
    tmp_path: Path, test_settings: Settings
) -> None:
    corrected = {
        "answer": "The file is ready with one appetite exception.",
        "citations": ["Review checks"],
        "visual": None,
    }
    llm = FakeLLM(["this is not json", corrected])
    client, log_path = make_ask_client(tmp_path, test_settings, llm)
    response = client.post("/api/ask", json=ask_payload())
    assert response.status_code == 200
    assert response.json()["answer"] == corrected["answer"]
    assert len(llm.calls) == 2
    assert llm.calls[0]["allow_fallback"] is True
    assert llm.calls[1]["allow_fallback"] is False
    retry_messages = llm.calls[1]["messages"]
    assert retry_messages[-2] == {"role": "assistant", "content": "this is not json"}
    assert "failed validation" in retry_messages[-1]["content"]
    assert "Return only corrected JSON" in retry_messages[-1]["content"]
    entries = read_log(log_path)
    assert len(entries) == 1
    assert entries[0]["answer"] == corrected["answer"]


def test_invalid_json_after_one_retry_returns_clear_503_without_log(
    tmp_path: Path, test_settings: Settings
) -> None:
    llm = FakeLLM(["not json", "still not json"])
    client, log_path = make_ask_client(tmp_path, test_settings, llm)
    response = client.post("/api/ask", json=ask_payload())
    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "invalid_model_output"
    assert "after one retry" in body["error"]["message"]
    assert "not valid JSON" in body["error"]["message"]
    assert len(llm.calls) == 2
    assert llm.calls[0]["allow_fallback"] is True
    assert llm.calls[1]["allow_fallback"] is False
    assert "Traceback" not in response.text
    assert test_settings.opencode_api_key not in response.text
    assert log_path.exists() is False


def test_empty_answer_is_retried_then_rejected_with_clear_503(
    tmp_path: Path, test_settings: Settings
) -> None:
    blank = {"answer": "   ", "citations": ["Overview"], "visual": None}
    llm = FakeLLM([blank, blank])
    client, log_path = make_ask_client(tmp_path, test_settings, llm)
    response = client.post("/api/ask", json=ask_payload())
    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "invalid_model_output"
    assert "answer must not be blank" in body["error"]["message"]
    assert "after one retry" in body["error"]["message"]
    assert len(llm.calls) == 2
    assert log_path.exists() is False


def test_provider_failure_maps_to_503_with_sanitized_message(
    tmp_path: Path, test_settings: Settings
) -> None:
    failure = ProviderError(
        code="quota_limited",
        status_code=429,
        message=(
            "OpenCode model deepseek-v4.1-flash-free returned HTTP 429: FreeUsageLimitError. "
            f"Bearer {test_settings.opencode_api_key} and {test_settings.tinyfish_api_key}."
        ),
    )
    client, log_path = make_ask_client(tmp_path, test_settings, FakeLLM([failure]))
    response = client.post("/api/ask", json=ask_payload())
    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "quota_limited"
    assert "HTTP 429" in body["error"]["message"]
    assert "[redacted]" in body["error"]["message"]
    assert test_settings.opencode_api_key not in response.text
    assert test_settings.tinyfish_api_key not in response.text
    assert "Traceback" not in response.text
    assert log_path.exists() is False


def test_question_and_history_validation(
    tmp_path: Path, test_settings: Settings
) -> None:
    empty_reply = {"answer": "The file is ready.", "citations": [], "visual": None}
    llm = FakeLLM([empty_reply] * 3)
    client, log_path = make_ask_client(tmp_path, test_settings, llm)

    blank = client.post("/api/ask", json=ask_payload(question="   "))
    assert blank.status_code == 422
    assert blank.json()["error"]["code"] == "invalid_request"
    assert "question" in blank.json()["error"]["message"]

    too_long = client.post("/api/ask", json=ask_payload(question="a" * 501))
    assert too_long.status_code == 422
    assert "500" in too_long.json()["error"]["message"]

    missing_question = ask_payload()
    missing_question.pop("question")
    missing = client.post("/api/ask", json=missing_question)
    assert missing.status_code == 422
    assert missing.json()["error"]["code"] == "invalid_request"

    too_much_history = [
        {"question": f"Question {index}", "answer": "Answer"} for index in range(5)
    ]
    history_error = client.post(
        "/api/ask", json=ask_payload(history=too_much_history)
    )
    assert history_error.status_code == 422
    assert "history" in history_error.json()["error"]["message"]
    assert len(llm.calls) == 0
    assert log_path.exists() is False

    at_limit = client.post("/api/ask", json=ask_payload(question="a" * 500))
    assert at_limit.status_code == 200

    history = [
        {"question": f"Question {index}", "answer": f"Answer {index}"} for index in range(4)
    ]
    with_history = client.post(
        "/api/ask",
        json=ask_payload(question="What is the insured value?", history=history),
    )
    assert with_history.status_code == 200
    user_prompt = llm.calls[-1]["messages"][1]["content"]
    assert "Previous exchanges" in user_prompt
    assert "Q: Question 0\nA: Answer 0" in user_prompt
    assert "Q: Question 3\nA: Answer 3" in user_prompt


class FallbackLLM(FakeLLM):
    def complete(self, messages, *, allow_fallback: bool = True) -> Completion:
        result = super().complete(messages, allow_fallback=allow_fallback)
        return Completion(
            text=result.text, model="deepseek-v4.1-flash", fallback_used=True
        )


def test_ask_log_appends_expected_fields_for_each_success(
    tmp_path: Path, test_settings: Settings
) -> None:
    first = {
        "answer": "The insured value is $5.9M.",
        "citations": ["Overview"],
        "visual": None,
    }
    second = {
        "answer": "An appetite exception requires Chief Underwriting Officer authority.",
        "citations": ["Appetite", "Authority path"],
        "visual": {"type": "authority_path"},
    }
    llm = FallbackLLM([first])
    client, log_path = make_ask_client(tmp_path, test_settings, llm)
    response = client.post(
        "/api/ask",
        json=ask_payload(question="What is the insured value?"),
    )
    assert response.status_code == 200
    assert response.json()["model"] == "deepseek-v4.1-flash"
    assert response.json()["fallback_used"] is True

    primary_client, _ = make_ask_client(tmp_path, test_settings, FakeLLM([second]))
    second_response = primary_client.post(
        "/api/ask", json=ask_payload(question="Show the authority path")
    )
    assert second_response.status_code == 200

    raw_lines = log_path.read_text(encoding="utf-8").splitlines()
    assert len(raw_lines) == 2
    entries = [json.loads(line) for line in raw_lines]
    expected_keys = {
        "timestamp",
        "submission_id",
        "question",
        "answer",
        "citations",
        "visual",
        "model",
        "fallback_used",
        "timings_ms",
    }
    for entry in entries:
        assert set(entry) == expected_keys
        assert datetime.fromisoformat(entry["timestamp"]).tzinfo is not None
        assert entry["submission_id"] == "TAR-2026-0125"
        assert isinstance(entry["question"], str) and entry["question"]
        assert isinstance(entry["answer"], str) and entry["answer"]
        assert isinstance(entry["citations"], list)
        assert entry["visual"] is None or isinstance(entry["visual"], dict)
        assert isinstance(entry["model"], str)
        assert isinstance(entry["fallback_used"], bool)
        assert set(entry["timings_ms"]) == {"model", "total"}
        assert all(isinstance(value, int) and value >= 0 for value in entry["timings_ms"].values())

    assert entries[0]["question"] == "What is the insured value?"
    assert entries[0]["answer"] == first["answer"]
    assert entries[0]["citations"] == ["Overview"]
    assert entries[0]["visual"] is None
    assert entries[0]["model"] == "deepseek-v4.1-flash"
    assert entries[0]["fallback_used"] is True

    assert entries[1]["question"] == "Show the authority path"
    assert entries[1]["answer"] == second["answer"]
    assert entries[1]["citations"] == ["Appetite", "Authority path"]
    assert entries[1]["visual"] == {"type": "authority_path"}
    assert entries[1]["model"] == "fake-primary"
    assert entries[1]["fallback_used"] is False


def test_live_shaped_payload_from_pipeline_works(
    tmp_path: Path, test_settings: Settings
) -> None:
    ask_answer = {
        "answer": "Florida is outside the accepted states list, so the file requires Chief Underwriting Officer authority.",
        "citations": ["Appetite", "Authority path"],
        "visual": {"type": "authority_path"},
    }
    llm = FakeLLM([*sable_llm_responses(), ask_answer])
    client, log_path = make_ask_client(
        tmp_path, test_settings, llm, search=sable_search()
    )

    intake = client.post("/api/demo/intake", json={"packet_id": "TAR-2026-0125"})
    assert intake.status_code == 200
    intake_payload = intake.json()
    submission = dict(intake_payload["submission"])
    submission["rawDocumentText"] = "SECRET RAW DOCUMENT TEXT THAT MUST NOT BE SENT"
    submission["documentHtml"] = "<div>SECRET HTML</div>"
    meta = intake_payload["meta"]
    routing = {
        "valueAuthority": meta["routing"]["value_authority"],
        "requiredAuthority": meta["routing"]["required_authority"],
        "hasAppetiteException": meta["routing"]["has_appetite_exception"],
    }

    response = client.post(
        "/api/ask",
        json=ask_payload(
            question="Why does this file need a higher authority?",
            submission=submission,
            checks=meta["checks"],
            routing=routing,
        ),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["answer"] == ask_answer["answer"]
    assert body["visual"] == {"type": "authority_path"}
    assert body["citations"] == ["Appetite", "Authority path"]

    assert len(llm.calls) == 5
    user_prompt = llm.calls[-1]["messages"][1]["content"]
    assert "Sable Palm Marine Supply" in user_prompt
    assert "tar-2026-0125-loc-1" in user_prompt
    assert "Florida" in user_prompt
    assert "Appetite exception found" in user_prompt
    assert "SECRET RAW DOCUMENT TEXT" not in user_prompt
    assert "SECRET HTML" not in user_prompt
    assert "rawDocumentText" not in user_prompt
    assert "documentHtml" not in user_prompt
    entries = read_log(log_path)
    assert entries[-1]["submission_id"] == "TAR-2026-0125"
    assert entries[-1]["visual"] == {"type": "authority_path"}


def test_seed_like_payload_works_with_its_location_id(
    tmp_path: Path, test_settings: Settings
) -> None:
    answer = {
        "answer": "Building details for Location 2 are missing from the schedule.",
        "citations": ["Flags", "Overview"],
        "visual": {"type": "exposure_bar", "locationId": "sycamore-loc-2"},
    }
    llm = FakeLLM([answer])
    client, log_path = make_ask_client(tmp_path, test_settings, llm)
    response = client.post(
        "/api/ask",
        json=ask_payload(
            question="What is missing on this file?",
            submission=seed_submission(),
            checks=seed_checks(),
            routing=seed_routing(),
        ),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["answer"] == answer["answer"]
    assert body["citations"] == ["Flags", "Overview"]
    assert body["visual"] == {"type": "exposure_bar", "locationId": "sycamore-loc-2"}

    user_prompt = llm.calls[0]["messages"][1]["content"]
    assert "Sycamore & Salt Provisions" in user_prompt
    assert "sycamore-loc-2" in user_prompt
    assert "Building details missing for Location 2" in user_prompt
    assert "Appetite check incomplete" in user_prompt
    assert "Construction class not provided" in user_prompt
    assert "2024-02-19T12:00:00-06:00" in user_prompt

    entries = read_log(log_path)
    assert len(entries) == 1
    assert entries[0]["submission_id"] == "TAR-2026-0123"
    assert entries[0]["visual"] == {
        "type": "exposure_bar",
        "locationId": "sycamore-loc-2",
    }


def test_seed_payload_with_unknown_location_drops_exposure_visual(
    tmp_path: Path, test_settings: Settings
) -> None:
    answer = {
        "answer": "The file has two locations.",
        "citations": ["Overview"],
        "visual": {"type": "exposure_bar", "locationId": "sable-loc-1"},
    }
    client, _ = make_ask_client(tmp_path, test_settings, FakeLLM([answer]))
    response = client.post(
        "/api/ask",
        json=ask_payload(
            submission=seed_submission(),
            checks=seed_checks(),
            routing=seed_routing(),
        ),
    )
    assert response.status_code == 200
    assert response.json()["answer"] == "The file has two locations."
    assert response.json()["visual"] is None
