from __future__ import annotations

from datetime import date
from typing import Iterable

from app.models.submission import (
    BusinessResearch,
    ReportBlock,
)

MONTHS = (
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
)

NUMBER_WORDS = {
    1: "One",
    2: "Two",
    3: "Three",
    4: "Four",
    5: "Five",
    6: "Six",
    7: "Seven",
    8: "Eight",
    9: "Nine",
    10: "Ten",
}

REPORT_BLOCK_LABELS = {
    "summary": "Summary",
    "extracted_facts": "Extracted overview",
    "business_context": "Business context",
    "appetite": "Appetite check",
    "conflicts": "Form versus schedule",
    "open_items": "Open items",
}

REPORT_BLOCK_TYPE_ORDER: tuple[str, ...] = (
    "summary",
    "extracted_facts",
    "business_context",
    "appetite",
    "conflicts",
    "open_items",
)


def pluralize(count: int, singular: str, plural: str | None = None) -> str:
    return f"{count} {singular if count == 1 else (plural or singular + 's')}"


def format_date(value: date | str) -> str:
    if isinstance(value, str):
        day = date.fromisoformat(value[:10])
    else:
        day = value
    return f"{MONTHS[day.month - 1]} {day.day}, {day.year}"


def format_currency(value: float | int) -> str:
    return f"${value:,.0f}"


def format_millions(value: float | int) -> str:
    millions = value / 1_000_000
    if millions % 1 == 0:
        return f"${millions:.0f}M"
    return f"${millions:.1f}M"


def number_word(value: int | None) -> str:
    if value is None:
        return "Several"
    return NUMBER_WORDS.get(value, str(value))


def research_headline(research: BusinessResearch) -> str:
    status = research.status
    if status == "verified_findings":
        return f"{pluralize(len(research.findings), 'verified public source')} found"
    if status == "no_verified_match":
        return "No verified public information found"
    if status == "not_run":
        return "Live web research was not run"
    return "Live web research was unavailable"


def research_info_line(research: BusinessResearch) -> str:
    searches = pluralize(len(research.queries), "search", "searches")
    status = research.status
    if status == "verified_findings":
        sources = pluralize(len(research.findings), "verified public source")
        return f"Business context: live web research ({sources}, {searches})"
    if status == "no_verified_match":
        return f"Business context: live web research ({searches}), no verified match"
    if status == "not_run":
        return "Business context: live web research not run"
    return "Business context: live web research unavailable"


def research_audit_log(research: BusinessResearch) -> list[str]:
    entries: list[str] = [f"Provider: {research.provider}; searched at {research.searched_at}"]
    for query in research.queries:
        entries.append(f"Query: {query.query} ({query.note})")
    for finding in research.findings:
        matched = f"; matched on {', '.join(finding.matched_on)}" if finding.matched_on else ""
        entries.append(
            f"Verified source: {finding.title} ({finding.url}); accessed {finding.accessed_at}{matched}"
        )
    for rejected in research.rejected:
        entries.append(f"Rejected: {rejected.title} ({rejected.url}): {rejected.reason}")
    return entries


def report_block_labels(blocks: Iterable[ReportBlock]) -> str:
    return ", ".join(REPORT_BLOCK_LABELS[block.type] for block in blocks)
