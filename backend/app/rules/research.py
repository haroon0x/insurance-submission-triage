from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import urlparse

from app.formatting import pluralize
from app.models.llm import ExtractionResult, ResearchJudgement
from app.models.submission import (
    BusinessResearch,
    RejectedMatch,
    ResearchFinding,
    ResearchQuery,
)
from app.providers.tinyfish import SearchCandidate
from app.rules.checks import normalize_state_code

LEGAL_SUFFIXES = {
    "inc",
    "incorporated",
    "llc",
    "ltd",
    "limited",
    "corp",
    "corporation",
    "co",
    "company",
    "pllc",
    "lp",
    "llp",
}

ABBREVIATIONS = {
    "blvd": "boulevard",
    "st": "street",
    "ave": "avenue",
    "rd": "road",
    "dr": "drive",
    "ln": "lane",
    "pkwy": "parkway",
    "hwy": "highway",
    "n": "north",
    "s": "south",
    "e": "east",
    "w": "west",
    "ne": "northeast",
    "nw": "northwest",
    "se": "southeast",
    "sw": "southwest",
    "ct": "court",
    "cir": "circle",
    "pl": "place",
    "sq": "square",
    "trl": "trail",
}

DIRECTORY_HOSTS = (
    "yellowpages.com",
    "yelp.com",
    "bbb.org",
    "manta.com",
    "mapquest.com",
    "maps.apple.com",
    "chamberofcommerce.com",
    "cylex.us.com",
    "hotfrog.com",
    "linkedin.com",
    "facebook.com",
)

DIRECTORY_PATH_MARKERS = (
    "sitemap",
    "/category",
    "/categories/",
    "/directory",
    "/fb-answers",
    "/places/",
)


@dataclass(frozen=True)
class VerificationAnchors:
    business_names: tuple[str, ...]
    street_addresses: tuple[str, ...]
    city: str
    state_code: str
    state_name: str
    phones: tuple[str, ...] = ()
    domains: tuple[str, ...] = ()


@dataclass(frozen=True)
class VerificationResult:
    accepted: bool
    matched_on: tuple[str, ...]
    reason: str | None


@dataclass(frozen=True)
class CollectedCandidate:
    candidate_id: str
    query_id: str
    position: int
    title: str
    url: str
    site_name: str
    snippet: str


@dataclass(frozen=True)
class ResearchQueryResult:
    query_id: str
    query: str
    ok: bool
    candidates: tuple[CollectedCandidate, ...] = field(default_factory=tuple)


def _normalize(text: str) -> str:
    cleaned = text.lower().replace("&", " and ")
    cleaned = re.sub(r"[^a-z0-9]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _expand_abbreviations(normalized: str) -> str:
    tokens = [ABBREVIATIONS.get(token, token) for token in normalized.split()]
    return " ".join(tokens)


def _normalize_business_name(name: str) -> str:
    tokens = _normalize(name).split()
    while tokens and tokens[-1] in LEGAL_SUFFIXES:
        tokens.pop()
    return " ".join(tokens)


def _names_match(candidate_text: str, business_names: tuple[str, ...]) -> bool:
    candidate = f" {_normalize(candidate_text)} "
    for name in business_names:
        normalized = _normalize_business_name(name)
        if normalized and f" {normalized} " in candidate:
            return True
    return False


def _street_matches(candidate_text: str, street_addresses: tuple[str, ...]) -> bool:
    candidate = f" {_expand_abbreviations(_normalize(candidate_text))} "
    for address in street_addresses:
        normalized = _normalize(address)
        if not normalized:
            continue
        canonical = f" {_expand_abbreviations(normalized)} "
        if canonical.strip() and canonical in candidate:
            return True
    return False


def _city_state_matches(
    candidate_text: str,
    normalized_candidate: str,
    city: str,
    state_code: str,
    state_name: str,
) -> bool:
    normalized_city = _normalize(city)
    if not normalized_city or f" {normalized_city} " not in f" {normalized_candidate} ":
        return False
    normalized_state_name = _normalize(state_name)
    if normalized_state_name and f" {normalized_state_name} " in f" {normalized_candidate} ":
        return True
    if state_code:
        pattern = rf"(?<![A-Za-z]){re.escape(state_code.upper())}(?![A-Za-z])"
        if re.search(pattern, candidate_text):
            return True
    return False


def _phone_matches(candidate_text: str, phones: tuple[str, ...]) -> bool:
    digits = re.sub(r"\D", "", candidate_text)
    if not digits:
        return False
    for phone in phones:
        phone_digits = re.sub(r"\D", "", phone)
        if len(phone_digits) >= 10 and phone_digits[-10:] in digits:
            return True
    return False


def _domain_matches(candidate: SearchCandidate, candidate_text: str, domains: tuple[str, ...]) -> bool:
    if not domains:
        return False
    host = urlparse(candidate.url).netloc.lower()
    text = candidate_text.lower()
    for domain in domains:
        if host == domain or host.endswith(f".{domain}"):
            return True
        if domain in text:
            return True
    return False


def _is_directory_or_index(candidate: SearchCandidate) -> bool:
    parsed = urlparse(candidate.url)
    host = parsed.netloc.lower()
    for directory in DIRECTORY_HOSTS:
        if host == directory or host.endswith(f".{directory}"):
            return True
    if (host == "google.com" or host.endswith(".google.com")) and parsed.path.startswith("/maps"):
        return True
    path = parsed.path.lower()
    if any(marker in path for marker in DIRECTORY_PATH_MARKERS):
        return True
    return False


def verify_candidate(candidate: SearchCandidate, anchors: VerificationAnchors) -> VerificationResult:
    if _is_directory_or_index(candidate):
        return VerificationResult(
            accepted=False,
            matched_on=(),
            reason="Directory or index page, not a business source.",
        )

    candidate_text = " ".join(
        part for part in (candidate.title, candidate.snippet, candidate.site_name, candidate.url) if part
    )
    normalized_candidate = _normalize(candidate_text)

    name_match = _names_match(candidate_text, anchors.business_names)
    matched_on: list[str] = []
    if name_match:
        matched_on.append("business name")
    if _city_state_matches(
        candidate_text,
        normalized_candidate,
        anchors.city,
        anchors.state_code,
        anchors.state_name,
    ):
        matched_on.append("city and state")
    if _street_matches(candidate_text, anchors.street_addresses):
        matched_on.append("street address")
    if _phone_matches(candidate_text, anchors.phones):
        matched_on.append("phone")
    if _domain_matches(candidate, candidate_text, anchors.domains):
        matched_on.append("owned domain")

    anchor_hits = [item for item in matched_on if item != "business name"]
    if not name_match:
        return VerificationResult(
            accepted=False,
            matched_on=tuple(matched_on),
            reason="Business name does not match.",
        )
    if not anchor_hits:
        return VerificationResult(
            accepted=False,
            matched_on=tuple(matched_on),
            reason="Business name matches but no location anchor from the packet matches.",
        )
    return VerificationResult(accepted=True, matched_on=tuple(matched_on), reason=None)


UNKNOWN_PLACEHOLDERS = {"not provided", "none", "n/a", "na", "null", "unknown"}


def _present(value: str | None) -> str:
    if not value:
        return ""
    stripped = value.strip()
    if stripped.lower() in UNKNOWN_PLACEHOLDERS:
        return ""
    return stripped


def anchors_from_extraction(
    extraction: ExtractionResult, state_name: str
) -> VerificationAnchors:
    business = extraction.business
    locations = extraction.locations
    primary = locations[0]
    names: list[str] = []
    for value in (business.business_name, business.legal_name):
        cleaned = _present(value)
        if cleaned and cleaned not in names:
            names.append(cleaned)

    phones: list[str] = []
    phone = _present(business.phone)
    if phone:
        phones.append(phone)

    domains: list[str] = []
    raw = _present(business.website)
    if raw:
        parsed = urlparse(raw if "://" in raw else f"https://{raw}")
        host = parsed.netloc.lower().split(":")[0]
        if host.startswith("www."):
            host = host[4:]
        if host and host not in domains:
            domains.append(host)

    return VerificationAnchors(
        business_names=tuple(names),
        street_addresses=tuple(location.address.strip() for location in locations if location.address.strip()),
        city=primary.city.strip(),
        state_code=normalize_state_code(primary.state),
        state_name=state_name,
        phones=tuple(phones),
        domains=tuple(domains),
    )


def _truncate(text: str, limit: int) -> str:
    cleaned = " ".join(text.split())
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: limit - 3].rstrip() + "..."


def assemble_research(
    *,
    searched_at: str,
    provider: str,
    queries: list[ResearchQueryResult],
    judgement: ResearchJudgement | None,
    anchors: VerificationAnchors,
) -> BusinessResearch:
    if judgement is None:
        query_output = [
            ResearchQuery(id=query.query_id, query=query.query, note="Search unavailable.")
            for query in queries
        ]
        return BusinessResearch(
            status="unavailable",
            searched_at=searched_at,
            provider=provider,
            summary="Live web research was unavailable.",
            queries=query_output,
            findings=[],
            rejected=[],
        )

    finding_notes = {item.candidate_id: item for item in judgement.findings}
    rejection_notes = {item.candidate_id: item for item in judgement.rejected}

    findings: list[ResearchFinding] = []
    rejected: list[RejectedMatch] = []
    query_output: list[ResearchQuery] = []
    any_search_ok = False

    for query in queries:
        accepted_for_query = 0
        rejected_for_query = 0
        if query.ok:
            any_search_ok = True
        if not query.ok:
            query_output.append(
                ResearchQuery(id=query.query_id, query=query.query, note="Search unavailable.")
            )
            continue

        for item in query.candidates:
            candidate = SearchCandidate(
                position=item.position,
                title=item.title,
                url=item.url,
                site_name=item.site_name,
                snippet=item.snippet,
            )
            verification = verify_candidate(candidate, anchors)
            if verification.accepted:
                note = finding_notes.get(item.candidate_id)
                summary = (
                    note.summary.strip()
                    if note and note.summary.strip()
                    else (_truncate(item.snippet, 400) or item.title or "Verified public source.")
                )
                conflict_note = (
                    note.conflict_note.strip()
                    if note and note.conflict_note and note.conflict_note.strip()
                    else None
                )
                findings.append(
                    ResearchFinding(
                        id=f"f{len(findings) + 1}",
                        title=item.title or item.url,
                        url=item.url,
                        site_name=item.site_name,
                        accessed_at=searched_at,
                        summary=summary,
                        matched_on=list(verification.matched_on),
                        conflict_note=conflict_note,
                    )
                )
                accepted_for_query += 1
            else:
                llm_rejection = rejection_notes.get(item.candidate_id)
                reason = (
                    _truncate(llm_rejection.reason, 240)
                    if llm_rejection and llm_rejection.reason.strip()
                    else (verification.reason or "No verified match.")
                )
                rejected.append(
                    RejectedMatch(
                        id=f"r{len(rejected) + 1}",
                        query_id=query.query_id,
                        title=item.title or item.url,
                        url=item.url,
                        site_name=item.site_name,
                        reason=reason,
                    )
                )
                rejected_for_query += 1

        if not query.candidates:
            note = "No results returned."
        elif accepted_for_query == 0:
            note = f"No verified match. {pluralize(rejected_for_query, 'result')} rejected."
        else:
            note = (
                f"{pluralize(accepted_for_query, 'verified source')}; "
                f"{pluralize(rejected_for_query, 'result')} rejected."
            )
        query_output.append(ResearchQuery(id=query.query_id, query=query.query, note=note))

    if not any_search_ok:
        status = "unavailable"
        summary = "Live web research was unavailable."
    elif findings:
        status = "verified_findings"
        summary = judgement.summary.strip()
    else:
        status = "no_verified_match"
        summary = judgement.summary.strip()

    return BusinessResearch(
        status=status,
        searched_at=searched_at,
        provider=provider,
        summary=summary,
        queries=query_output,
        findings=findings,
        rejected=rejected,
    )
