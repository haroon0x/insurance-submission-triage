from __future__ import annotations

from app.models.llm import ResearchJudgement
from app.providers.tinyfish import SearchCandidate
from app.rules.research import (
    CollectedCandidate,
    ResearchQueryResult,
    VerificationAnchors,
    assemble_research,
    verify_candidate,
)

ANCHORS = VerificationAnchors(
    business_names=("Sable Palm Marine Supply", "Sable Palm Marine Supply, Inc."),
    street_addresses=("3902 West Kennedy Boulevard",),
    city="Tampa",
    state_code="FL",
    state_name="Florida",
)


def candidate(
    *,
    title: str = "",
    snippet: str = "",
    url: str = "https://example.com/page",
    site_name: str = "example.com",
) -> SearchCandidate:
    return SearchCandidate(position=1, title=title, url=url, site_name=site_name, snippet=snippet)


def test_accepts_business_name_with_street_address() -> None:
    result = verify_candidate(
        candidate(
            title="Sable Palm Marine Supply",
            snippet="Visit us at 3902 W Kennedy Blvd, Tampa, FL 33609.",
            url="https://sablepalmmarine.com/contact",
            site_name="sablepalmmarine.com",
        ),
        ANCHORS,
    )
    assert result.accepted is True
    assert result.reason is None
    assert "business name" in result.matched_on
    assert "street address" in result.matched_on


def test_accepts_business_name_with_city_and_state() -> None:
    result = verify_candidate(
        candidate(
            title="Sable Palm Marine Supply",
            snippet="Marine parts retailer serving boaters in Tampa, Florida.",
            url="https://sablepalmmarine.com",
            site_name="sablepalmmarine.com",
        ),
        ANCHORS,
    )
    assert result.accepted is True
    assert result.matched_on == ("business name", "city and state")


def test_accepts_legal_name_and_phone_anchor() -> None:
    anchors = VerificationAnchors(
        business_names=("Sable Palm Marine Supply", "Sable Palm Marine Supply, Inc."),
        street_addresses=("3902 West Kennedy Boulevard",),
        city="Tampa",
        state_code="FL",
        state_name="Florida",
        phones=("(813) 555-0147",),
    )
    result = verify_candidate(
        candidate(
            title="Sable Palm Marine Supply, Inc.",
            snippet="Call our parts desk at (813) 555-0147.",
        ),
        anchors,
    )
    assert result.accepted is True
    assert result.matched_on == ("business name", "phone")


def test_accepts_business_name_with_owned_domain() -> None:
    anchors = VerificationAnchors(
        business_names=("Sable Palm Marine Supply",),
        street_addresses=("3902 West Kennedy Boulevard",),
        city="Tampa",
        state_code="FL",
        state_name="Florida",
        domains=("sablepalmmarine.com",),
    )
    result = verify_candidate(
        candidate(
            title="Parts catalog",
            snippet="Sable Palm Marine Supply stocks dockside hardware.",
            url="https://www.sablepalmmarine.com/catalog",
            site_name="www.sablepalmmarine.com",
        ),
        anchors,
    )
    assert result.accepted is True
    assert "owned domain" in result.matched_on


def test_rejects_business_name_without_location_anchor() -> None:
    result = verify_candidate(
        candidate(
            title="Sable Palm Marine Supply",
            snippet="A marine parts company with a long history of service.",
            url="https://sablepalmmarine.com",
            site_name="sablepalmmarine.com",
        ),
        ANCHORS,
    )
    assert result.accepted is False
    assert result.reason == "Business name matches but no location anchor from the packet matches."


def test_rejects_wrong_business_name_even_with_city_and_state() -> None:
    result = verify_candidate(
        candidate(
            title="First Choice Marine Supply",
            snippet="Tampa marine supplier serving Tampa, FL boaters.",
            url="https://firstchoicemarinesupply.com",
            site_name="firstchoicemarinesupply.com",
        ),
        ANCHORS,
    )
    assert result.accepted is False
    assert result.reason == "Business name does not match."


def test_rejects_directory_page_even_when_text_names_the_business_and_address() -> None:
    result = verify_candidate(
        candidate(
            title="Sable Palm Marine Supply - Tampa, FL",
            snippet="3902 West Kennedy Boulevard, Tampa, FL listings on Yellow Pages.",
            url="https://www.yellowpages.com/tampa-fl/marine-supply",
            site_name="yellowpages.com",
        ),
        ANCHORS,
    )
    assert result.accepted is False
    assert result.reason == "Directory or index page, not a business source."


def collected(candidate_id: str, query_id: str, item: SearchCandidate) -> CollectedCandidate:
    return CollectedCandidate(
        candidate_id=candidate_id,
        query_id=query_id,
        position=item.position,
        title=item.title,
        url=item.url,
        site_name=item.site_name,
        snippet=item.snippet,
    )


def test_assemble_research_accepts_only_verified_candidates() -> None:
    verified = candidate(
        title="Sable Palm Marine Supply",
        snippet="Marine parts store at 3902 West Kennedy Boulevard, Tampa, FL.",
        url="https://sablepalmmarine.com",
        site_name="sablepalmmarine.com",
    )
    near_match = candidate(
        title="First Choice Marine Supply",
        snippet="Tampa marine supplier.",
        url="https://firstchoicemarinesupply.com",
        site_name="firstchoicemarinesupply.com",
    )
    judgement = ResearchJudgement.model_validate(
        {
            "summary": "One public source verified and one near match rejected.",
            "findings": [
                {
                    "candidate_id": "q1-c1",
                    "summary": "Sable Palm Marine Supply lists its Tampa storefront online.",
                    "conflict_note": "The application lists 41 employees; the source does not state a count.",
                },
                {
                    "candidate_id": "q1-c2",
                    "summary": "Model wrongly accepted a near match.",
                },
            ],
            "rejected": [
                {"candidate_id": "q1-c1", "reason": "Model wrongly rejected the verified source."},
                {"candidate_id": "q1-c2", "reason": "Different business name in Tampa."},
            ],
        }
    )
    queries = [
        ResearchQueryResult(
            query_id="q1",
            query="Sable Palm Marine Supply Tampa FL",
            ok=True,
            candidates=(
                collected("q1-c1", "q1", verified),
                collected("q1-c2", "q1", near_match),
            ),
        ),
        ResearchQueryResult(query_id="q2", query="3902 West Kennedy Boulevard", ok=True),
    ]
    research = assemble_research(
        searched_at="2026-12-30T16:39:00+00:00",
        provider="Fake Search",
        queries=queries,
        judgement=judgement,
        anchors=ANCHORS,
    )
    assert research.status == "verified_findings"
    assert research.summary == "One public source verified and one near match rejected."
    assert len(research.findings) == 1
    finding = research.findings[0]
    assert finding.id == "f1"
    assert finding.title == "Sable Palm Marine Supply"
    assert finding.url == "https://sablepalmmarine.com"
    assert finding.matched_on == ["business name", "city and state", "street address"]
    assert finding.summary == "Sable Palm Marine Supply lists its Tampa storefront online."
    assert finding.conflict_note is not None
    assert finding.accessed_at == "2026-12-30T16:39:00+00:00"
    assert len(research.rejected) == 1
    rejected = research.rejected[0]
    assert rejected.query_id == "q1"
    assert rejected.title == "First Choice Marine Supply"
    assert rejected.reason == "Different business name in Tampa."
    assert research.queries[0].note == "1 verified source; 1 result rejected."
    assert research.queries[1].note == "No results returned."


def test_assemble_research_marks_no_verified_match_and_keeps_all_rejections() -> None:
    judgement = ResearchJudgement.model_validate(
        {
            "summary": "No search result matched both the name and a location anchor.",
            "findings": [],
            "rejected": [],
        }
    )
    item = candidate(
        title="Marine Equipment Supplies in Tampa, FL",
        snippet="Directory category page for Tampa marine suppliers.",
        url="https://www.yellowpages.com/tampa-fl/marine-equipment-supplies",
        site_name="yellowpages.com",
    )
    queries = [
        ResearchQueryResult(
            query_id="q1",
            query="Sable Palm Marine Supply Tampa FL",
            ok=True,
            candidates=(collected("q1-c1", "q1", item),),
        )
    ]
    research = assemble_research(
        searched_at="2026-12-30T16:39:00+00:00",
        provider="Fake Search",
        queries=queries,
        judgement=judgement,
        anchors=ANCHORS,
    )
    assert research.status == "no_verified_match"
    assert research.findings == []
    assert len(research.rejected) == 1
    assert research.rejected[0].reason == "Directory or index page, not a business source."
    assert research.queries[0].note == "No verified match. 1 result rejected."


def test_assemble_research_returns_unavailable_when_no_search_succeeded() -> None:
    queries = [
        ResearchQueryResult(query_id="q1", query="Sable Palm Marine Supply Tampa FL", ok=False),
        ResearchQueryResult(query_id="q2", query="3902 West Kennedy Boulevard", ok=False),
    ]
    research = assemble_research(
        searched_at="2026-12-30T16:39:00+00:00",
        provider="Fake Search",
        queries=queries,
        judgement=None,
        anchors=ANCHORS,
    )
    assert research.status == "unavailable"
    assert research.summary == "Live web research was unavailable."
    assert research.findings == []
    assert research.rejected == []
    assert [query.note for query in research.queries] == [
        "Search unavailable.",
        "Search unavailable.",
    ]
