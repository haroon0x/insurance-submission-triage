from __future__ import annotations

import json

from app.models.pipeline import StoredRun
from app.providers.opencode import ChatMessage, Completion, ProviderError
from app.providers.tinyfish import SearchAttempt, SearchCandidate


def sable_extraction_payload() -> dict:
    return {
        "business": {
            "business_name": "Sable Palm Marine Supply",
            "legal_name": "Sable Palm Marine Supply, Inc.",
            "industry": "Retail trade, non-hazardous",
            "entity_type": "S-corporation",
            "year_founded": 2007,
            "annual_revenue": 9800000,
            "employees": 41,
            "operations": (
                "Retail and wholesale supplier of boat maintenance parts, dockside hardware, "
                "and marine electronics. No fuel sales and no boat storage on site. The store "
                "and warehouse sit one block inland from Tampa Bay."
            ),
            "website": None,
            "phone": None,
        },
        "broker": {
            "name": "Lucia Ferrante",
            "firm": "Ferrante Risk Partners",
            "email": "lferrante@ferrante-risk.com",
            "phone": "(813) 555-0147",
        },
        "locations": [
            {
                "label": "Location 1",
                "address": "3902 West Kennedy Boulevard",
                "city": "Tampa",
                "state": "FL",
                "zip": "33609",
                "occupancy": "Marine supply retail store and wholesale parts warehouse",
                "building": {
                    "construction": "Masonry, protected",
                    "stories": 1,
                    "year_built": 2004,
                    "sprinklered": True,
                    "area_sq_ft": 31500,
                    "roof_age_years": 9,
                },
                "values": {
                    "building": 3600000,
                    "contents": 1650000,
                    "business_income": 650000,
                    "total": 5900000,
                },
            }
        ],
        "claims": {
            "received": True,
            "issue_date": "2026-12-09",
            "period_start": "2021-12-01",
            "period_end": "2026-11-30",
            "years_provided": 5,
            "claim_count": 1,
            "open_claims": 0,
            "total_incurred": 22800,
            "items": [
                {
                    "date_of_loss": "2024-09-26",
                    "cause": "Tropical storm wind damage to storefront and signage",
                    "status": "closed",
                    "total_incurred": 22800,
                }
            ],
        },
        "conflicts": [],
        "missing_items": [],
    }


def sable_plan_payload() -> dict:
    return {
        "queries": [
            {
                "query": '"Sable Palm Marine Supply" Tampa FL',
                "purpose": "Find the business website or public listings",
            },
            {
                "query": '"3902 West Kennedy Boulevard" Tampa FL marine supply',
                "purpose": "Find business records at the packet street address",
            },
        ]
    }


def sable_judgement_payload() -> dict:
    return {
        "summary": (
            "Two live searches for Sable Palm Marine Supply in Tampa, FL returned no result "
            "that matched both the business name and a location anchor. Three near matches "
            "were rejected and are listed below."
        ),
        "findings": [],
        "rejected": [
            {
                "candidate_id": "q1-c1",
                "reason": "Directory category page for Tampa marine suppliers, not a listing for this business.",
            },
            {
                "candidate_id": "q1-c2",
                "reason": "Tampa marine supplier with a different business name; no shared address, phone, or domain.",
            },
            {
                "candidate_id": "q2-c1",
                "reason": "Different business name; no shared address, phone, or domain.",
            },
        ],
    }


SABLE_SUMMARY = (
    "Sable Palm Marine Supply is a marine parts retailer and wholesaler in Tampa, Florida, "
    "applying for property coverage on one location at $5.9M total insured value.\n\n"
    "The packet is complete and the values agree. The industry and building type fall within "
    "the demo appetite guide. Florida is outside the accepted states list because of coastal "
    "wind exposure, and the guide requires Chief Underwriting Officer authority for any "
    "appetite exception, whatever the insured value.\n\n"
    "External research found no verified public record of this business."
)


def sable_report_payload(*, conflicts: bool = False, open_items: bool = False) -> dict:
    blocks: list[dict] = [
        {"type": "summary", "body": SABLE_SUMMARY},
        {"type": "extracted_facts"},
        {"type": "business_context"},
        {"type": "appetite"},
    ]
    if conflicts:
        blocks.append({"type": "conflicts"})
    if open_items:
        blocks.append({"type": "open_items"})
    return {"blocks": blocks}


def sable_search_candidates() -> dict[str, tuple[SearchCandidate, ...]]:
    return {
        "Sable Palm": (
            SearchCandidate(
                position=1,
                title="Marine Equipment Supplies in Tampa, FL",
                url="https://www.yellowpages.com/tampa-fl/marine-equipment-supplies",
                site_name="yellowpages.com",
                snippet="Directory of marine equipment suppliers in Tampa, FL.",
            ),
            SearchCandidate(
                position=2,
                title="First Choice Marine Supply",
                url="https://firstchoicemarinesupply.com",
                site_name="firstchoicemarinesupply.com",
                snippet="Tampa marine supply store serving boaters in Tampa, Florida.",
            ),
        ),
        "3902": (
            SearchCandidate(
                position=1,
                title="T.A. Mahoney Co.",
                url="https://tamahoney.com/contact-us",
                site_name="tamahoney.com",
                snippet="Contact us. Marine products in Tampa, FL.",
            ),
        ),
    }


def halstead_extraction_payload() -> dict:
    return {
        "business": {
            "business_name": "Halstead Precision Metalworks",
            "legal_name": "Halstead Precision Metalworks, Inc.",
            "industry": "Metal fabrication and machine shops",
            "entity_type": "S-corporation",
            "year_founded": 1988,
            "annual_revenue": 14200000,
            "employees": 64,
            "operations": (
                "Contract machining and light metal fabrication for industrial equipment makers. "
                "Cutting, forming, welding, and powder coating happen under one roof. Flammable "
                "liquids are limited to small daily quantities kept in rated cabinets."
            ),
            "website": None,
            "phone": None,
        },
        "broker": {
            "name": "Allison Voss",
            "firm": "Voss & Kettering Risk Advisors",
            "email": "avoss@vosskettering.com",
            "phone": "(414) 555-0182",
        },
        "locations": [
            {
                "label": "Location 1",
                "address": "1420 Velp Avenue",
                "city": "Green Bay",
                "state": "WI",
                "zip": "54303",
                "occupancy": "Metal fabrication and assembly, one shift",
                "building": {
                    "construction": "Masonry, protected",
                    "stories": 1,
                    "year_built": 1996,
                    "sprinklered": True,
                    "area_sq_ft": 48000,
                    "roof_age_years": 7,
                },
                "values": {
                    "building": 3400000,
                    "contents": 2150000,
                    "business_income": 1250000,
                    "total": 6800000,
                },
            }
        ],
        "claims": {
            "received": True,
            "issue_date": "2026-12-12",
            "period_start": "2021-12-01",
            "period_end": "2026-11-30",
            "years_provided": 5,
            "claim_count": 2,
            "open_claims": 0,
            "total_incurred": 31500,
            "items": [
                {
                    "date_of_loss": "2023-04-18",
                    "cause": "Forklift damaged overhead door",
                    "status": "closed",
                    "total_incurred": 12400,
                },
                {
                    "date_of_loss": "2025-02-06",
                    "cause": "Roof leak damaged stored tooling",
                    "status": "closed",
                    "total_incurred": 19100,
                },
            ],
        },
        "conflicts": [],
        "missing_items": [],
    }


def halstead_plan_payload() -> dict:
    return {
        "queries": [
            {
                "query": '"Halstead Precision Metalworks" Green Bay WI',
                "purpose": "Find the business website or public listings",
            },
            {
                "query": '"1420 Velp Avenue" Green Bay WI metal fabrication',
                "purpose": "Find business records at the packet street address",
            },
        ]
    }


def halstead_judgement_payload() -> dict:
    return {
        "summary": (
            "Two live searches for Halstead Precision Metalworks in Green Bay, WI returned no "
            "result that matched both the business name and a location anchor. Three near "
            "matches were rejected and are listed below."
        ),
        "findings": [],
        "rejected": [
            {
                "candidate_id": "q1-c1",
                "reason": (
                    "Metal fabricator with a different business name; no shared address, "
                    "phone, or domain."
                ),
            },
            {
                "candidate_id": "q1-c2",
                "reason": "Different business name and no Wisconsin location anchor.",
            },
            {
                "candidate_id": "q1-c3",
                "reason": (
                    "Green Bay metal fabricator, but a different business name and no shared "
                    "address or phone."
                ),
            },
        ],
    }


HALSTEAD_SUMMARY = (
    "Halstead Precision Metalworks is a contract machining and light metal fabrication shop in "
    "Green Bay, Wisconsin, applying for property coverage on one owned location at $6.8M total "
    "insured value.\n\n"
    "The packet is complete. The application form and schedule agree on values, building "
    "details are present, five-year loss runs were issued Dec 12, 2026, and the operations, "
    "building, and state fall within the demo appetite guide.\n\n"
    "External research found no verified public record of this business."
)


def halstead_report_payload(*, conflicts: bool = False, open_items: bool = False) -> dict:
    blocks: list[dict] = [
        {"type": "summary", "body": HALSTEAD_SUMMARY},
        {"type": "extracted_facts"},
        {"type": "business_context"},
        {"type": "appetite"},
    ]
    if conflicts:
        blocks.append({"type": "conflicts"})
    if open_items:
        blocks.append({"type": "open_items"})
    return {"blocks": blocks}


def halstead_search_candidates() -> dict[str, tuple[SearchCandidate, ...]]:
    return {
        "Halstead Precision": (
            SearchCandidate(
                position=1,
                title="American Alloy Fabricators",
                url="https://american-alloy.com/about/",
                site_name="american-alloy.com",
                snippet="Metal fabricator serving industrial customers.",
            ),
            SearchCandidate(
                position=2,
                title="American Custom Metal Fabrication",
                url="https://acmfi.com/about-us",
                site_name="acmfi.com",
                snippet="Custom metal fabrication and machining.",
            ),
            SearchCandidate(
                position=3,
                title="5 Point Fabrication",
                url="https://5pointfab.com",
                site_name="5pointfab.com",
                snippet="Metal fabrication shop in Green Bay, Wisconsin.",
            ),
        ),
    }


class FakeLLM:
    def __init__(self, responses: list[object] | None = None) -> None:
        self.responses = list(responses or [])
        self.calls: list[dict] = []

    def complete(
        self, messages: list[ChatMessage], *, allow_fallback: bool = True
    ) -> Completion:
        self.calls.append({"messages": list(messages), "allow_fallback": allow_fallback})
        if not self.responses:
            raise ProviderError(
                code="quota_limited",
                message="Fake LLM has no queued response.",
                status_code=429,
            )
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        if callable(response):
            response = response(messages)
        text = response if isinstance(response, str) else json.dumps(response)
        return Completion(text=text, model="fake-primary", fallback_used=False)


class FakeSearch:
    provider_name = "Fake Search"

    def __init__(
        self,
        candidates_by_query: dict[str, tuple[SearchCandidate, ...]] | None = None,
        errors_by_query: dict[str, SearchAttempt] | None = None,
    ) -> None:
        self.candidates_by_query = candidates_by_query or {}
        self.errors_by_query = errors_by_query or {}
        self.calls: list[dict] = []

    def search(self, query: str, purpose: str) -> SearchAttempt:
        self.calls.append({"query": query, "purpose": purpose})
        if query in self.errors_by_query:
            return self.errors_by_query[query]
        for key, candidates in self.candidates_by_query.items():
            if key in query:
                return SearchAttempt(ok=True, candidates=candidates)
        return SearchAttempt(ok=True, candidates=())


def sable_llm_responses() -> list[str]:
    return [
        json.dumps(sable_extraction_payload()),
        json.dumps(sable_plan_payload()),
        json.dumps(sable_judgement_payload()),
        json.dumps(sable_report_payload()),
    ]


def sable_llm() -> FakeLLM:
    return FakeLLM(sable_llm_responses())


def sable_search() -> FakeSearch:
    return FakeSearch(sable_search_candidates())


def assert_sable_submission(run: StoredRun, *, expect_fallback: bool = False) -> None:
    submission = run.submission
    assert submission.id == "TAR-2026-0125"
    assert submission.inbox_message_id == "MSG-7076"
    assert submission.business_name == "Sable Palm Marine Supply"
    assert submission.broker.name == "Lucia Ferrante"
    assert submission.broker.firm == "Ferrante Risk Partners"
    assert submission.industry == "Retail trade, non-hazardous"
    assert submission.city == "Tampa"
    assert submission.state == "FL"
    assert submission.state_name == "Florida"
    assert submission.status == "new"
    assert submission.readiness == "ready"
    assert submission.insured_value == 5900000
    assert submission.location_count == 1
    assert submission.missing_items == []
    assert submission.conflicts == []
    assert [doc.parse_status for doc in submission.documents] == [
        "parsed",
        "parsed",
        "parsed",
        "parsed",
    ]
    assert submission.overview.legal_name == "Sable Palm Marine Supply, Inc."
    assert submission.overview.claims.status == "current"
    assert submission.overview.claims.age_days == 21
    assert submission.overview.claims.total_incurred == 22800
    assert submission.overview.locations[0].building.area_sq_ft == 31500
    assert submission.overview.locations[0].values.total == 5900000
    assert [block.type for block in submission.report.blocks] == [
        "summary",
        "extracted_facts",
        "business_context",
        "appetite",
    ]
    assert submission.report.blocks[0].body.startswith("Sable Palm Marine Supply is")
    assert submission.research.status == "no_verified_match"
    assert len(submission.research.queries) == 2
    assert len(submission.research.rejected) == 3
    assert submission.research.findings == []
    assert [entry.type for entry in submission.audit] == [
        "intake",
        "preparation",
        "research",
        "report",
    ]
    assert [check.id for check in run.meta.checks] == [
        "packet",
        "claims",
        "building",
        "values",
        "appetite",
    ]
    assert [check.state for check in run.meta.checks] == [
        "pass",
        "pass",
        "pass",
        "pass",
        "referral",
    ]
    assert run.meta.routing.value_authority == "underwriter"
    assert run.meta.routing.required_authority == "cuo"
    assert run.meta.routing.has_appetite_exception is True
    assert run.meta.routing.readiness == "ready"
    steps: list[str] = []
    for usage in run.meta.models_used:
        if not steps or steps[-1] != usage.step:
            steps.append(usage.step)
    assert steps == [
        "extraction",
        "research_queries",
        "research_judgement",
        "report_composition",
    ]
    assert all(usage.fallback_used is expect_fallback for usage in run.meta.models_used)


def halstead_llm_responses() -> list[str]:
    return [
        json.dumps(halstead_extraction_payload()),
        json.dumps(halstead_plan_payload()),
        json.dumps(halstead_judgement_payload()),
        json.dumps(halstead_report_payload()),
    ]


def halstead_llm() -> FakeLLM:
    return FakeLLM(halstead_llm_responses())


def halstead_search() -> FakeSearch:
    return FakeSearch(halstead_search_candidates())


def assert_halstead_submission(run: StoredRun, *, expect_fallback: bool = False) -> None:
    submission = run.submission
    assert submission.id == "TAR-2026-0124"
    assert submission.inbox_message_id == "MSG-7072"
    assert submission.subject == "New submission: Halstead Precision Metalworks, Green Bay WI"
    assert submission.business_name == "Halstead Precision Metalworks"
    assert submission.broker.name == "Allison Voss"
    assert submission.broker.firm == "Voss & Kettering Risk Advisors"
    assert submission.broker.email == "avoss@vosskettering.com"
    assert submission.broker.phone == "(414) 555-0182"
    assert submission.industry == "Metal fabrication and machine shops"
    assert submission.city == "Green Bay"
    assert submission.state == "WI"
    assert submission.state_name == "Wisconsin"
    assert submission.headline == "Contract machining and light metal fabrication, one location"
    assert submission.status == "new"
    assert submission.readiness == "ready"
    assert submission.insured_value == 6800000
    assert submission.location_count == 1
    assert submission.missing_items == []
    assert submission.conflicts == []
    assert [doc.name for doc in submission.documents] == [
        "TAR-2026-0124-AF.pdf",
        "TAR-2026-0124-Schedule.xlsx",
        "TAR-2026-0124-LossRuns.pdf",
        "TAR-2026-0124-CoveringNote.pdf",
    ]
    assert [doc.parse_status for doc in submission.documents] == [
        "parsed",
        "parsed",
        "parsed",
        "parsed",
    ]
    assert submission.overview.legal_name == "Halstead Precision Metalworks, Inc."
    assert submission.overview.industry == "Metal fabrication and machine shops"
    assert submission.overview.entity_type == "S-corporation"
    assert submission.overview.year_founded == 1988
    assert submission.overview.annual_revenue == 14200000
    assert submission.overview.employees == 64
    assert submission.overview.value_source == (
        "Application form and schedule agree (total insured value)"
    )
    claims = submission.overview.claims
    assert claims.status == "current"
    assert claims.issue_date == "2026-12-12"
    assert claims.age_days == 18
    assert claims.years_provided == 5
    assert claims.claim_count == 2
    assert claims.open_claims == 0
    assert claims.total_incurred == 31500
    assert [(item.date_of_loss, item.cause, item.status, item.total_incurred) for item in claims.items] == [
        ("2023-04-18", "Forklift damaged overhead door", "closed", 12400),
        ("2025-02-06", "Roof leak damaged stored tooling", "closed", 19100),
    ]
    location = submission.overview.locations[0]
    assert location.address == "1420 Velp Avenue"
    assert location.zip == "54303"
    assert location.occupancy == "Metal fabrication and assembly, one shift"
    assert location.building.construction == "Masonry, protected"
    assert location.building.stories == 1
    assert location.building.year_built == 1996
    assert location.building.sprinklered is True
    assert location.building.area_sq_ft == 48000
    assert location.building.roof_age_years == 7
    assert location.values.building == 3400000
    assert location.values.contents == 2150000
    assert location.values.business_income == 1250000
    assert location.values.total == 6800000
    assert [block.type for block in submission.report.blocks] == [
        "summary",
        "extracted_facts",
        "business_context",
        "appetite",
    ]
    assert submission.report.blocks[0].body.startswith("Halstead Precision Metalworks is")
    assert submission.research.status == "no_verified_match"
    assert len(submission.research.queries) == 2
    assert len(submission.research.rejected) == 3
    assert submission.research.findings == []
    assert [entry.type for entry in submission.audit] == [
        "intake",
        "preparation",
        "research",
        "report",
    ]
    assert [check.id for check in run.meta.checks] == [
        "packet",
        "claims",
        "building",
        "values",
        "appetite",
    ]
    assert [check.state for check in run.meta.checks] == [
        "pass",
        "pass",
        "pass",
        "pass",
        "pass",
    ]
    assert run.meta.routing.value_authority == "underwriter"
    assert run.meta.routing.required_authority == "underwriter"
    assert run.meta.routing.has_appetite_exception is False
    assert run.meta.routing.appetite_status == "within"
    assert run.meta.routing.readiness == "ready"
    assert run.meta.routing.open_items == 0
    steps: list[str] = []
    for usage in run.meta.models_used:
        if not steps or steps[-1] != usage.step:
            steps.append(usage.step)
    assert steps == [
        "extraction",
        "research_queries",
        "research_judgement",
        "report_composition",
    ]
    assert all(usage.fallback_used is expect_fallback for usage in run.meta.models_used)
