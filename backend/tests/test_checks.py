from __future__ import annotations

from app.models.llm import ExtractionResult
from app.models.submission import (
    DocumentSource,
    SubmissionDocument,
)
from app.packets import HALSTEAD_PACKET, SABLE_PACKET
from app.rules.checks import (
    evaluate_rules,
    missing_building_fields,
)
from tests.fakes import halstead_extraction_payload, sable_extraction_payload


def make_documents(packet=SABLE_PACKET) -> list[SubmissionDocument]:
    documents: list[SubmissionDocument] = []
    for item in packet.files:
        documents.append(
            SubmissionDocument(
                id=item.document_id,
                kind=item.kind,
                kind_label=item.kind_label,
                name=item.filename,
                format=item.format,
                page_count=1 if item.format == "PDF" else None,
                size_label="2 KB",
                received_at=packet.received_at,
                parse_status="parsed",
                status_note="parsed",
                source=DocumentSource(
                    connector="Mock Microsoft 365 shared inbox",
                    message_id=packet.inbox_message_id,
                    subject=packet.subject,
                    attachment_index=item.attachment_index,
                    attachment_count=len(packet.files),
                ),
            )
        )
    return documents


def extraction_from(payload: dict) -> ExtractionResult:
    return ExtractionResult.model_validate(payload)


def sable_extraction() -> ExtractionResult:
    return extraction_from(sable_extraction_payload())


def test_sable_rules_match_frontend_expectations() -> None:
    rules = evaluate_rules(
        "TAR-2026-0125",
        make_documents(),
        sable_extraction(),
        fallback_state_name="Florida",
    )
    assert [check.id for check in rules.checks] == [
        "packet",
        "claims",
        "building",
        "values",
        "appetite",
    ]
    assert [check.state for check in rules.checks] == [
        "pass",
        "pass",
        "pass",
        "pass",
        "referral",
    ]
    appetite_check = rules.checks[-1]
    assert appetite_check.label == "Appetite exception found"
    assert "always referred to the Chief Underwriting Officer" in appetite_check.detail
    assert rules.checks[1].detail == "Issued Dec 9, 2026, within the 90-day rule."
    assert rules.checks[0].detail == "Both documents are in the packet and parsed."

    assert rules.routing.insured_value == 5900000
    assert rules.routing.value_authority == "underwriter"
    assert rules.routing.required_authority == "cuo"
    assert rules.routing.has_appetite_exception is True
    assert rules.routing.appetite_status == "exception"
    assert rules.routing.readiness == "ready"
    assert rules.routing.open_items == 0

    assert rules.missing_items == []
    assert rules.conflicts == []
    assert rules.state_name == "Florida"
    assert rules.disputed_form_value is None
    assert rules.value_source == "Application form and schedule agree (total insured value)"
    assert len(rules.locations) == 1
    assert rules.locations[0].id == "tar-2026-0125-loc-1"
    assert rules.locations[0].state == "FL"

    assert [finding.status for finding in rules.appetite] == [
        "within",
        "within",
        "exception",
    ]
    state_finding = rules.appetite[2]
    assert state_finding.subject == "Florida"
    assert "coastal wind exposure" in state_finding.finding
    assert state_finding.guide_ref.label == "Demo Appetite Guide (Q4 2026 demo edition)"

    claims = rules.claims
    assert claims.status == "current"
    assert claims.issue_date == "2026-12-09"
    assert claims.age_days == 21
    assert claims.claim_count == 1
    assert claims.open_claims == 0
    assert claims.total_incurred == 22800
    assert claims.items[0].id == "tar-2026-0125-c1"
    assert claims.items[0].date_of_loss == "2024-09-26"


def test_halstead_rules_match_frontend_expectations() -> None:
    rules = evaluate_rules(
        "TAR-2026-0124",
        make_documents(HALSTEAD_PACKET),
        extraction_from(halstead_extraction_payload()),
        fallback_state_name="Wisconsin",
    )
    assert [check.id for check in rules.checks] == [
        "packet",
        "claims",
        "building",
        "values",
        "appetite",
    ]
    assert [check.state for check in rules.checks] == [
        "pass",
        "pass",
        "pass",
        "pass",
        "pass",
    ]
    assert [check.label for check in rules.checks] == [
        "Application and schedule received",
        "Claims history current",
        "Building details complete",
        "Form agrees with schedule",
        "Within demo appetite guide",
    ]
    assert rules.checks[1].detail == "Issued Dec 12, 2026, within the 90-day rule."
    assert rules.checks[4].detail == "Industry, building, and state are all within the demo guide."

    assert rules.routing.insured_value == 6800000
    assert rules.routing.value_authority == "underwriter"
    assert rules.routing.required_authority == "underwriter"
    assert rules.routing.has_appetite_exception is False
    assert rules.routing.appetite_status == "within"
    assert rules.routing.readiness == "ready"
    assert rules.routing.open_items == 0

    assert rules.missing_items == []
    assert rules.conflicts == []
    assert rules.state_name == "Wisconsin"
    assert rules.insured_value == 6800000
    assert rules.disputed_form_value is None
    assert rules.value_source == "Application form and schedule agree (total insured value)"
    assert len(rules.locations) == 1
    location = rules.locations[0]
    assert location.id == "tar-2026-0124-loc-1"
    assert location.address == "1420 Velp Avenue"
    assert location.city == "Green Bay"
    assert location.state == "WI"
    assert location.zip == "54303"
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

    assert [finding.status for finding in rules.appetite] == [
        "within",
        "within",
        "within",
    ]
    assert [finding.subject for finding in rules.appetite] == [
        "Metal fabrication and machine shops",
        "Masonry, protected",
        "Wisconsin",
    ]
    assert all(finding.status != "exception" for finding in rules.appetite)

    claims = rules.claims
    assert claims.status == "current"
    assert claims.issue_date == "2026-12-12"
    assert claims.age_days == 18
    assert claims.claim_count == 2
    assert claims.open_claims == 0
    assert claims.total_incurred == 31500
    assert [(item.id, item.date_of_loss, item.cause, item.status, item.total_incurred) for item in claims.items] == [
        ("tar-2026-0124-c1", "2023-04-18", "Forklift damaged overhead door", "closed", 12400),
        ("tar-2026-0124-c2", "2025-02-06", "Roof leak damaged stored tooling", "closed", 19100),
    ]


def test_appetite_exception_always_routes_to_cuo_at_low_value() -> None:
    payload = sable_extraction_payload()
    payload["locations"][0]["values"] = {
        "building": 600000,
        "contents": 250000,
        "business_income": 150000,
        "total": 1000000,
    }
    rules = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert rules.routing.insured_value == 1000000
    assert rules.routing.value_authority == "underwriter"
    assert rules.routing.required_authority == "cuo"
    assert rules.routing.has_appetite_exception is True
    assert rules.routing.readiness == "ready"


def test_value_tiers_without_appetite_exception() -> None:
    def route(value: int) -> tuple[str, str]:
        payload = sable_extraction_payload()
        payload["locations"][0]["state"] = "TX"
        payload["locations"][0]["city"] = "Austin"
        payload["locations"][0]["values"] = {
            "building": value,
            "contents": 0,
            "business_income": 0,
            "total": value,
        }
        rules = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
        assert rules.routing.has_appetite_exception is False
        return rules.routing.value_authority, rules.routing.required_authority

    assert route(10_000_000) == ("underwriter", "underwriter")
    assert route(10_000_001) == ("senior", "senior")
    assert route(50_000_000) == ("senior", "senior")
    assert route(50_000_001) == ("cuo", "cuo")


def test_claims_current_90_day_boundary_and_stale_treated_as_missing() -> None:
    payload = sable_extraction_payload()
    payload["claims"]["issue_date"] = "2026-10-01"
    current = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert current.claims.status == "current"
    assert current.claims.age_days == 90
    assert current.checks[1].state == "pass"
    assert current.missing_items == []

    payload["claims"]["issue_date"] = "2026-09-30"
    stale = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert stale.claims.status == "stale"
    assert stale.claims.age_days == 91
    assert stale.checks[1].state == "action"
    assert stale.checks[1].detail == "Older than 90 days. Treated as missing until refreshed."
    assert len(stale.missing_items) == 1
    stale_item = stale.missing_items[0]
    assert stale_item.kind == "stale"
    assert stale_item.id == "claims-history-stale"
    assert stale_item.title == "Claims history older than 90 days"
    assert stale_item.sources[0].document_id == "TAR-2026-0125-CLM"
    assert stale.routing.open_items == 1
    assert stale.routing.readiness == "needs_clarification"

    payload["claims"]["received"] = False
    missing = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert missing.claims.status == "missing"
    assert missing.checks[1].state == "action"
    assert missing.checks[1].detail == "No claims history was received with the packet."
    assert missing.missing_items[0].kind == "missing"
    assert missing.missing_items[0].id == "claims-history-missing"
    assert missing.routing.readiness == "needs_clarification"


def test_missing_building_details_makes_building_and_appetite_checks_act() -> None:
    payload = sable_extraction_payload()
    payload["locations"][0]["state"] = "TX"
    payload["locations"][0]["city"] = "Austin"
    payload["locations"][0]["building"] = {
        "construction": None,
        "stories": None,
        "year_built": None,
        "sprinklered": None,
        "area_sq_ft": None,
        "roof_age_years": None,
    }
    rules = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert missing_building_fields(rules.locations[0].building) == [
        "construction class",
        "number of stories",
        "year built",
        "sprinkler status",
        "building area",
        "roof age",
    ]
    checks = {check.id: check for check in rules.checks}
    assert checks["building"].state == "action"
    assert checks["building"].detail == "At least one location is missing building details."
    assert checks["appetite"].state == "action"
    assert checks["appetite"].label == "Appetite check incomplete"
    assert checks["appetite"].detail == (
        "Missing building details prevent a complete building check."
    )
    assert rules.appetite[1].status == "unclear"
    assert rules.missing_items[0].id == "building-details-1"
    assert rules.missing_items[0].kind == "missing"
    assert "construction class" in rules.missing_items[0].detail
    assert rules.routing.readiness == "needs_clarification"
    assert rules.routing.open_items == 1


def test_extraction_conflict_marks_values_check_and_uses_higher_value() -> None:
    payload = sable_extraction_payload()
    payload["conflicts"] = [
        {
            "field": "Total insured value",
            "application_form": "$5,500,000",
            "schedule": "$5,900,000",
            "note": None,
            "broker_question": None,
            "source_locator": "Application form values summary",
        }
    ]
    rules = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert len(rules.conflicts) == 1
    conflict = rules.conflicts[0]
    assert conflict.id == "tar-2026-0125-conflict-1"
    assert conflict.field == "Total insured value"
    assert conflict.form.value == "$5,500,000"
    assert conflict.schedule.value == "$5,900,000"
    assert conflict.form.source.document_id == "TAR-2026-0125-AF"
    assert conflict.schedule.source.document_id == "TAR-2026-0125-SCH"
    assert conflict.difference == "$400,000"
    assert "neither has been chosen" in conflict.note
    assert "Please confirm the correct total insured value" in conflict.broker_question
    assert rules.insured_value == 5900000
    assert rules.disputed_form_value == 5500000
    assert rules.value_source.startswith("Schedule total used. Application form states $5,500,000")
    checks = {check.id: check for check in rules.checks}
    assert checks["values"].state == "action"
    assert checks["values"].detail == "Values differ. Both figures are shown side by side."
    assert rules.routing.readiness == "needs_clarification"
    assert rules.routing.open_items == 1
    assert rules.routing.required_authority == "cuo"

    payload["conflicts"][0]["application_form"] = "$6,300,000"
    higher_form = evaluate_rules(
        "TAR-2026-0125", make_documents(), extraction_from(payload)
    )
    assert higher_form.insured_value == 6300000
    assert higher_form.disputed_form_value == 6300000
    assert higher_form.value_source.startswith(
        "Application form total used. Schedule states $5,900,000"
    )


def test_missing_core_document_makes_packet_check_action() -> None:
    documents = make_documents()
    documents[0].parse_status = "missing"
    rules = evaluate_rules("TAR-2026-0125", documents, sable_extraction())
    assert rules.checks[0].state == "action"
    assert rules.checks[0].detail == "A core document is missing from the packet."


def test_extraction_missing_items_are_carried_into_open_items() -> None:
    payload = sable_extraction_payload()
    payload["missing_items"] = [
        {
            "kind": "missing",
            "title": "Rear warehouse occupancy confirmation",
            "detail": "The schedule leaves the rear warehouse occupancy unclear.",
            "broker_question": None,
            "source_label": "Schedule of locations and values",
            "source_locator": "Location 1 occupancy",
        }
    ]
    rules = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert len(rules.missing_items) == 1
    item = rules.missing_items[0]
    assert item.id == "missing-1"
    assert item.title == "Rear warehouse occupancy confirmation"
    assert item.broker_question == "Please provide rear warehouse occupancy confirmation."
    assert item.sources[0].document_id == "TAR-2026-0125-SCH"
    assert rules.routing.readiness == "needs_clarification"


def test_optional_contact_missing_items_from_the_model_are_ignored() -> None:
    payload = sable_extraction_payload()
    payload["missing_items"] = [
        {
            "kind": "missing",
            "title": "Business website",
            "detail": "The application says website not provided.",
            "broker_question": "Please provide business website.",
            "source_label": "Application form",
            "source_locator": "Section 1: Applicant",
        },
        {
            "kind": "missing",
            "title": "Business phone",
            "detail": "The application says phone not provided.",
            "broker_question": "Please provide business phone.",
            "source_label": "Application form",
            "source_locator": "Section 1: Applicant",
        },
    ]
    rules = evaluate_rules("TAR-2026-0125", make_documents(), extraction_from(payload))
    assert rules.missing_items == []
    assert rules.routing.readiness == "ready"
