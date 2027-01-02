from __future__ import annotations

import re
from datetime import date

from app.formatting import (
    format_currency,
    format_date,
    number_word,
    pluralize,
)
from app.models.llm import (
    ClaimsExtract,
    ExtractedConflict,
    ExtractedMissingItem,
    ExtractionResult,
)
from app.models.pipeline import CheckRow, RoutingResult, RuleEvaluation
from app.models.submission import (
    AppetiteFinding,
    AppetiteStatus,
    AuthorityLevel,
    BuildingDetails,
    ClaimsSummary,
    ClaimRecord,
    ConflictItem,
    ConflictSide,
    LocationRecord,
    MissingItem,
    SourceRef,
    SubmissionDocument,
)

DEMO_DATE = date(2026, 12, 30)
CLAIMS_MAX_AGE_DAYS = 90
VALUE_LIMITS = {"underwriter_max": 10_000_000, "senior_max": 50_000_000}
AUTHORITY_LABELS = {
    "underwriter": "Underwriter",
    "senior": "Senior Underwriter",
    "cuo": "Chief Underwriting Officer",
}
AUTHORITY_LIMITS = {
    "underwriter": "up to $10M",
    "senior": "above $10M up to $50M",
    "cuo": "above $50M",
}

GUIDE_LABEL = "Demo Appetite Guide (Q4 2026 demo edition)"
GUIDE_REFERENCES = {
    "industries": "Section 1: Industries, pp. 4-5",
    "buildings": "Section 2: Building types, pp. 6-8",
    "states": "Section 3: States, pp. 9-11",
}

DEMO_GUIDE = {
    "industries": {
        "accepted": (
            "Wholesale distribution",
            "Metal fabrication and machine shops",
            "Plastic and rubber products",
            "Food and beverage manufacturing",
            "Paper and packaging converting",
            "Retail trade, non-hazardous",
            "Professional and business services",
        ),
        "referred": (
            "Trucking and long-haul freight",
            "Residential construction",
            "Chemical manufacturing",
            "Oil and gas extraction",
            "Nightclubs and entertainment venues",
            "Logging and sawmills",
        ),
        "ref": GUIDE_REFERENCES["industries"],
    },
    "buildings": {
        "accepted": (
            "Fire-resistive",
            "Masonry, protected",
            "Steel frame, protected",
            "Concrete tilt-up",
        ),
        "referred": (
            "Wood frame above two stories",
            "Unreinforced masonry",
            "Vacant or board-up",
        ),
        "ref": GUIDE_REFERENCES["buildings"],
    },
    "states": {
        "accepted": (
            "Colorado",
            "Georgia",
            "Illinois",
            "Indiana",
            "Iowa",
            "Kansas",
            "Kentucky",
            "Missouri",
            "Nebraska",
            "North Carolina",
            "Ohio",
            "Oklahoma",
            "Pennsylvania",
            "South Carolina",
            "Tennessee",
            "Texas",
            "Utah",
            "Virginia",
            "Wisconsin",
        ),
        "referred": ("California", "Florida", "Louisiana", "New York"),
        "ref": GUIDE_REFERENCES["states"],
    },
}

FLORIDA_STATE_FINDING = (
    "Florida is outside the accepted states list because of coastal wind exposure. "
    "Risks in Florida are not accepted by the guide and must be referred, whatever the insured value."
)

US_STATE_NAMES: dict[str, str] = {
    "AL": "Alabama",
    "AK": "Alaska",
    "AZ": "Arizona",
    "AR": "Arkansas",
    "CA": "California",
    "CO": "Colorado",
    "CT": "Connecticut",
    "DE": "Delaware",
    "FL": "Florida",
    "GA": "Georgia",
    "HI": "Hawaii",
    "ID": "Idaho",
    "IL": "Illinois",
    "IN": "Indiana",
    "IA": "Iowa",
    "KS": "Kansas",
    "KY": "Kentucky",
    "LA": "Louisiana",
    "ME": "Maine",
    "MD": "Maryland",
    "MA": "Massachusetts",
    "MI": "Michigan",
    "MN": "Minnesota",
    "MS": "Mississippi",
    "MO": "Missouri",
    "MT": "Montana",
    "NE": "Nebraska",
    "NV": "Nevada",
    "NH": "New Hampshire",
    "NJ": "New Jersey",
    "NM": "New Mexico",
    "NY": "New York",
    "NC": "North Carolina",
    "ND": "North Dakota",
    "OH": "Ohio",
    "OK": "Oklahoma",
    "OR": "Oregon",
    "PA": "Pennsylvania",
    "RI": "Rhode Island",
    "SC": "South Carolina",
    "SD": "South Dakota",
    "TN": "Tennessee",
    "TX": "Texas",
    "UT": "Utah",
    "VT": "Vermont",
    "VA": "Virginia",
    "WA": "Washington",
    "WV": "West Virginia",
    "WI": "Wisconsin",
    "WY": "Wyoming",
    "DC": "District of Columbia",
}


def _slug(packet_id: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", packet_id.lower()).strip("-")


def _includes(values: tuple[str, ...], candidate: str) -> bool:
    normalized = candidate.strip().lower()
    return any(item.strip().lower() == normalized for item in values)


def normalize_state_code(state: str, fallback: str = "") -> str:
    stripped = state.strip()
    if len(stripped) == 2 and stripped.upper() in US_STATE_NAMES:
        return stripped.upper()
    for code, name in US_STATE_NAMES.items():
        if name.lower() == stripped.lower():
            return code
    return fallback or stripped.upper()[:2]


def state_name_for(state: str, fallback: str = "") -> str:
    stripped = state.strip()
    if stripped.upper() in US_STATE_NAMES:
        return US_STATE_NAMES[stripped.upper()]
    for name in US_STATE_NAMES.values():
        if name.lower() == stripped.lower():
            return name
    return fallback or stripped


def parse_iso_date(value: date | str | None) -> date | None:
    if value is None:
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value).strip()[:10])
    except ValueError:
        return None


def days_between_demo(day: date) -> int:
    return (DEMO_DATE - day).days


def missing_building_fields(building: BuildingDetails) -> list[str]:
    missing: list[str] = []
    if not building.construction:
        missing.append("construction class")
    if building.stories is None:
        missing.append("number of stories")
    if building.year_built is None:
        missing.append("year built")
    if building.sprinklered is None:
        missing.append("sprinkler status")
    if building.area_sq_ft is None:
        missing.append("building area")
    if building.roof_age_years is None:
        missing.append("roof age")
    return missing


def build_locations(extraction: ExtractionResult, packet_id: str) -> list[LocationRecord]:
    slug = _slug(packet_id)
    locations: list[LocationRecord] = []
    for index, location in enumerate(extraction.locations, start=1):
        locations.append(
            LocationRecord(
                id=f"{slug}-loc-{index}",
                label=location.label.strip() or f"Location {index}",
                address=location.address.strip(),
                city=location.city.strip(),
                state=normalize_state_code(location.state),
                zip=location.zip.strip(),
                occupancy=location.occupancy.strip(),
                building=location.building,
                values=location.values,
            )
        )
    return locations


def build_claims_summary(claims: ClaimsExtract, packet_id: str) -> ClaimsSummary:
    slug = _slug(packet_id)
    issue_date = claims.issue_date if claims.received else None
    age_days: int | None = None
    status: str
    if issue_date is None:
        status = "missing"
    else:
        age_days = days_between_demo(issue_date)
        status = "current" if 0 <= age_days <= CLAIMS_MAX_AGE_DAYS else "stale"

    if status == "missing":
        return ClaimsSummary(
            status="missing",
            issue_date=None,
            period_start=None,
            period_end=None,
            years_provided=None,
            age_days=None,
            claim_count=None,
            open_claims=None,
            total_incurred=None,
            note="No claims history was received with the packet.",
            items=[],
        )

    items = [
        ClaimRecord(
            id=f"{slug}-c{index}",
            date_of_loss=item.date_of_loss.isoformat(),
            cause=item.cause,
            status=item.status,
            total_incurred=item.total_incurred,
        )
        for index, item in enumerate(claims.items, start=1)
    ]
    claim_count = claims.claim_count if claims.claim_count is not None else len(items)
    open_claims = (
        claims.open_claims
        if claims.open_claims is not None
        else sum(1 for item in items if item.status == "open")
    )
    total_incurred = (
        claims.total_incurred
        if claims.total_incurred is not None
        else sum(item.total_incurred for item in items)
    )

    if status == "stale":
        note = (
            f"Loss runs issued {format_date(issue_date)}, {age_days} days old. "
            "Older than 90 days, so treated as missing until refreshed."
        )
    else:
        if claims.years_provided:
            years = number_word(claims.years_provided)
            unit = "year" if claims.years_provided == 1 else "years"
            lead = f"{years} {unit} of loss runs, issued {format_date(issue_date)}."
        else:
            lead = f"Loss runs issued {format_date(issue_date)}."
        note = (
            f"{lead} {pluralize(claim_count, 'claim')} reported, {open_claims} open."
        )

    return ClaimsSummary(
        status="current" if status == "current" else "stale",
        issue_date=issue_date.isoformat(),
        period_start=claims.period_start.isoformat() if claims.period_start else None,
        period_end=claims.period_end.isoformat() if claims.period_end else None,
        years_provided=claims.years_provided,
        age_days=age_days,
        claim_count=claim_count,
        open_claims=open_claims,
        total_incurred=total_incurred,
        note=note,
        items=items,
    )


def _document_for_kind(
    documents: list[SubmissionDocument], kind: str
) -> SubmissionDocument | None:
    return next((doc for doc in documents if doc.kind == kind), None)


def _document_for_label(
    documents: list[SubmissionDocument], label: str | None
) -> SubmissionDocument | None:
    if not label:
        return None
    target = label.strip().lower()
    for doc in documents:
        if doc.kind_label.lower() == target or (doc.name or "").lower() == target:
            return doc
    return None


def _has_topic(items: list[MissingItem], keyword: str) -> bool:
    needle = keyword.lower()
    return any(needle in item.title.lower() or needle in item.detail.lower() for item in items)


OPTIONAL_CONTACT_FIELDS = ("website", "phone", "email", "fax")


def _extracted_missing_items(
    extracted: list[ExtractedMissingItem], documents: list[SubmissionDocument]
) -> list[MissingItem]:
    items: list[MissingItem] = []
    missing_counter = 0
    stale_counter = 0
    for entry in extracted:
        title = entry.title.lower()
        if any(field in title for field in OPTIONAL_CONTACT_FIELDS):
            continue
        if entry.kind == "stale":
            stale_counter += 1
            item_id = f"stale-{stale_counter}"
        else:
            missing_counter += 1
            item_id = f"missing-{missing_counter}"
        sources: list[SourceRef] = []
        if entry.source_label or entry.source_locator:
            doc = _document_for_label(documents, entry.source_label)
            sources.append(
                SourceRef(
                    document_id=doc.id if doc else None,
                    label=doc.kind_label if doc else (entry.source_label or "Broker packet"),
                    locator=entry.source_locator or "Not specified",
                )
            )
        broker_question = entry.broker_question or f"Please provide {entry.title.lower()}."
        items.append(
            MissingItem(
                id=item_id,
                kind=entry.kind,
                title=entry.title,
                detail=entry.detail,
                sources=sources,
                broker_question=broker_question,
            )
        )
    return items


def build_missing_items(
    packet_id: str,
    documents: list[SubmissionDocument],
    locations: list[LocationRecord],
    claims: ClaimsSummary,
    extracted: list[ExtractedMissingItem],
) -> list[MissingItem]:
    items = _extracted_missing_items(extracted, documents)
    schedule_doc = _document_for_kind(documents, "schedule")
    claims_doc = _document_for_kind(documents, "claims")

    if not _has_topic(items, "building"):
        for index, location in enumerate(locations, start=1):
            fields = missing_building_fields(location.building)
            if not fields:
                continue
            field_text = ", ".join(fields)
            sources: list[SourceRef] = []
            if schedule_doc:
                sources.append(
                    SourceRef(
                        document_id=schedule_doc.id,
                        label=schedule_doc.kind_label,
                        locator=f"{location.label} building columns",
                    )
                )
            items.append(
                MissingItem(
                    id=f"building-details-{index}",
                    kind="missing",
                    title=f"Building details missing for {location.label}",
                    detail=(
                        f"The schedule entry for {location.label} at {location.address}, "
                        f"{location.city}, {location.state} {location.zip} leaves {field_text} blank."
                    ),
                    sources=sources,
                    broker_question=(
                        f"For {location.label} ({location.address}, {location.city} {location.state} "
                        f"{location.zip}), please confirm the {field_text}."
                    ),
                )
            )

    if claims.status == "stale" and not _has_topic(items, "claims"):
        sources = (
            [
                SourceRef(
                    document_id=claims_doc.id,
                    label=claims_doc.kind_label,
                    locator="Loss runs issue date",
                )
            ]
            if claims_doc
            else []
        )
        items.append(
            MissingItem(
                id="claims-history-stale",
                kind="stale",
                title="Claims history older than 90 days",
                detail=(
                    f"Loss runs were issued {format_date(claims.issue_date or '')}, "
                    f"{claims.age_days} days before the demo date {format_date(DEMO_DATE)}. "
                    "Older loss runs are treated as missing until refreshed."
                ),
                sources=sources,
                broker_question=(
                    "Please provide five-year loss runs issued within the last 90 days."
                ),
            )
        )
    elif claims.status == "missing" and not _has_topic(items, "claims"):
        sources = (
            [
                SourceRef(
                    document_id=claims_doc.id,
                    label=claims_doc.kind_label,
                    locator="Not received or not readable",
                )
            ]
            if claims_doc
            else []
        )
        items.append(
            MissingItem(
                id="claims-history-missing",
                kind="missing",
                title="Claims history not received",
                detail="No claims history was included or could be read in the packet.",
                sources=sources,
                broker_question=(
                    "Please provide five-year loss runs issued within the last 90 days."
                ),
            )
        )

    return items


def _parse_money(value: str) -> float | None:
    cleaned = value.strip().replace("$", "").replace(",", "").replace(" ", "")
    match = re.fullmatch(r"(-?\d+(?:\.\d+)?)([mMkK])?", cleaned)
    if not match:
        return None
    number = float(match.group(1))
    suffix = match.group(2)
    if suffix in {"m", "M"}:
        number *= 1_000_000
    elif suffix in {"k", "K"}:
        number *= 1_000
    return number


def _clean_number(value: float | int) -> int | float:
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def build_conflicts(
    packet_id: str,
    documents: list[SubmissionDocument],
    extracted: list[ExtractedConflict],
) -> list[ConflictItem]:
    app_doc = _document_for_kind(documents, "application")
    schedule_doc = _document_for_kind(documents, "schedule")
    items: list[ConflictItem] = []
    for index, conflict in enumerate(extracted, start=1):
        form_value = _parse_money(conflict.application_form)
        schedule_value = _parse_money(conflict.schedule)
        if form_value is not None and schedule_value is not None:
            difference = format_currency(abs(form_value - schedule_value))
        else:
            difference = "Values differ"
        locator = conflict.source_locator or "Extracted value"
        note = conflict.note or (
            "The application form and schedule disagree. Both figures are shown; "
            "neither has been chosen."
        )
        broker_question = conflict.broker_question or (
            f"Please confirm the correct {conflict.field.lower()}: the application form states "
            f"{conflict.application_form} and the schedule states {conflict.schedule}."
        )
        items.append(
            ConflictItem(
                id=f"{_slug(packet_id)}-conflict-{index}",
                field=conflict.field,
                form=ConflictSide(
                    label="Application form",
                    value=conflict.application_form,
                    source=SourceRef(
                        document_id=app_doc.id if app_doc else None,
                        label="Application form",
                        locator=locator,
                    ),
                ),
                schedule=ConflictSide(
                    label="Schedule of locations and values",
                    value=conflict.schedule,
                    source=SourceRef(
                        document_id=schedule_doc.id if schedule_doc else None,
                        label="Schedule of locations and values",
                        locator=locator,
                    ),
                ),
                difference=difference,
                note=note,
                broker_question=broker_question,
            )
        )
    return items


def _total_value_conflict(
    extracted: list[ExtractedConflict],
) -> tuple[float, float] | None:
    for conflict in extracted:
        field = conflict.field.lower()
        if "total" in field or "insured value" in field:
            form_value = _parse_money(conflict.application_form)
            schedule_value = _parse_money(conflict.schedule)
            if form_value is not None and schedule_value is not None:
                return form_value, schedule_value
    return None


def build_appetite(
    industry: str,
    state_name: str,
    locations: list[LocationRecord],
) -> list[AppetiteFinding]:
    findings: list[AppetiteFinding] = []

    industry_accepted = _includes(DEMO_GUIDE["industries"]["accepted"], industry)
    findings.append(
        AppetiteFinding(
            id="appetite-industry",
            dimension="Industry",
            subject=industry,
            status="within" if industry_accepted else "exception",
            finding=(
                f"{industry} is within the accepted industries list."
                if industry_accepted
                else f"{industry} is outside the accepted industries list and must be referred."
            ),
            guide_ref=SourceRef(label=GUIDE_LABEL, locator=DEMO_GUIDE["industries"]["ref"]),
        )
    )

    missing_construction = [
        location for location in locations if not location.building.construction
    ]
    if missing_construction:
        labels = ", ".join(location.label for location in missing_construction)
        findings.append(
            AppetiteFinding(
                id="appetite-building",
                dimension="Building",
                subject="Construction class not provided",
                status="unclear",
                finding=(
                    f"Building details are incomplete for {labels}. Construction class and "
                    "sprinkler status are needed before the building check can be completed."
                ),
                guide_ref=SourceRef(label=GUIDE_LABEL, locator=DEMO_GUIDE["buildings"]["ref"]),
            )
        )
    else:
        constructions = [
            location.building.construction for location in locations if location.building.construction
        ]
        unique: list[str] = []
        for construction in constructions:
            if construction not in unique:
                unique.append(construction)
        all_accepted = all(
            _includes(DEMO_GUIDE["buildings"]["accepted"], construction)
            for construction in constructions
        )
        if len(unique) == 1:
            subject = unique[0]
        else:
            subject = f"{len(locations)} locations"
        if all_accepted:
            lead = (
                "The building type is"
                if len(locations) == 1
                else f"All {len(locations)} locations use building types"
            )
            finding_text = f"{lead} within the accepted list ({', '.join(unique)})."
        else:
            finding_text = (
                "At least one location uses a building type outside the accepted list "
                "and must be referred."
            )
        findings.append(
            AppetiteFinding(
                id="appetite-building",
                dimension="Building",
                subject=subject,
                status="within" if all_accepted else "exception",
                finding=finding_text,
                guide_ref=SourceRef(label=GUIDE_LABEL, locator=DEMO_GUIDE["buildings"]["ref"]),
            )
        )

    state_accepted = _includes(DEMO_GUIDE["states"]["accepted"], state_name)
    if state_accepted:
        state_finding = f"{state_name} is within the accepted states list."
    elif state_name == "Florida":
        state_finding = FLORIDA_STATE_FINDING
    else:
        state_finding = (
            f"{state_name} is outside the accepted states list. "
            "Referral is required whatever the insured value."
        )
    findings.append(
        AppetiteFinding(
            id="appetite-state",
            dimension="State",
            subject=state_name,
            status="within" if state_accepted else "exception",
            finding=state_finding,
            guide_ref=SourceRef(label=GUIDE_LABEL, locator=DEMO_GUIDE["states"]["ref"]),
        )
    )
    return findings


def has_building_gap(locations: list[LocationRecord]) -> bool:
    return any(missing_building_fields(location.building) for location in locations)


def build_check_summary(
    documents: list[SubmissionDocument],
    locations: list[LocationRecord],
    claims: ClaimsSummary,
    conflicts: list[ConflictItem],
    appetite: list[AppetiteFinding],
) -> list[CheckRow]:
    has_application = any(
        doc.kind == "application" and doc.parse_status != "missing" for doc in documents
    )
    has_schedule = any(
        doc.kind == "schedule" and doc.parse_status != "missing" for doc in documents
    )
    building_complete = not has_building_gap(locations)
    values_agree = len(conflicts) == 0
    has_exception = any(finding.status == "exception" for finding in appetite)
    has_unclear = any(finding.status == "unclear" for finding in appetite)

    packet_ok = has_application and has_schedule
    if claims.status == "current":
        claims_detail = (
            f"Issued {format_date(claims.issue_date or '')}, within the 90-day rule."
        )
    elif claims.status == "stale":
        claims_detail = "Older than 90 days. Treated as missing until refreshed."
    else:
        claims_detail = "No claims history was received with the packet."

    return [
        CheckRow(
            id="packet",
            label="Application and schedule received",
            state="pass" if packet_ok else "action",
            detail=(
                "Both documents are in the packet and parsed."
                if packet_ok
                else "A core document is missing from the packet."
            ),
        ),
        CheckRow(
            id="claims",
            label="Claims history current",
            state="pass" if claims.status == "current" else "action",
            detail=claims_detail,
        ),
        CheckRow(
            id="building",
            label="Building details complete",
            state="pass" if building_complete else "action",
            detail=(
                "Construction, age, sprinklers, area, and roof age are on file."
                if building_complete
                else "At least one location is missing building details."
            ),
        ),
        CheckRow(
            id="values",
            label="Form agrees with schedule",
            state="pass" if values_agree else "action",
            detail=(
                "Core values match across the application and schedule."
                if values_agree
                else "Values differ. Both figures are shown side by side."
            ),
        ),
        CheckRow(
            id="appetite",
            label=(
                "Appetite exception found"
                if has_exception
                else "Appetite check incomplete"
                if has_unclear
                else "Within demo appetite guide"
            ),
            state="referral" if has_exception else "action" if has_unclear else "pass",
            detail=(
                "Exceptions are always referred to the Chief Underwriting Officer."
                if has_exception
                else "Missing building details prevent a complete building check."
                if has_unclear
                else "Industry, building, and state are all within the demo guide."
            ),
        ),
    ]


def authority_for_value(insured_value: int | float) -> AuthorityLevel:
    if insured_value > VALUE_LIMITS["senior_max"]:
        return "cuo"
    if insured_value > VALUE_LIMITS["underwriter_max"]:
        return "senior"
    return "underwriter"


def appetite_status(appetite: list[AppetiteFinding]) -> AppetiteStatus:
    if any(finding.status == "exception" for finding in appetite):
        return "exception"
    if any(finding.status == "unclear" for finding in appetite):
        return "unclear"
    return "within"


def evaluate_rules(
    packet_id: str,
    documents: list[SubmissionDocument],
    extraction: ExtractionResult,
    fallback_state_name: str = "",
) -> RuleEvaluation:
    locations = build_locations(extraction, packet_id)
    claims = build_claims_summary(extraction.claims, packet_id)
    missing_items = build_missing_items(
        packet_id, documents, locations, claims, extraction.missing_items
    )
    conflicts = build_conflicts(packet_id, documents, extraction.conflicts)
    industry = (extraction.business.industry or "Not provided").strip()
    state_name = state_name_for(locations[0].state, fallback=fallback_state_name)
    appetite = build_appetite(industry, state_name, locations)

    schedule_total = sum(location.values.total for location in locations)
    total_conflict = _total_value_conflict(extraction.conflicts)
    if total_conflict is not None:
        form_total, schedule_figure = total_conflict
        insured_value = _clean_number(max(form_total, schedule_figure))
        disputed_form_value = _clean_number(form_total)
        if schedule_figure >= form_total:
            value_source = (
                f"Schedule total used. Application form states {format_currency(form_total)}; "
                "conflict open."
            )
        else:
            value_source = (
                f"Application form total used. Schedule states {format_currency(schedule_figure)}; "
                "conflict open."
            )
    else:
        insured_value = _clean_number(schedule_total)
        disputed_form_value = None
        if conflicts:
            value_source = "Application form and schedule differ; conflict open."
        else:
            value_source = "Application form and schedule agree (total insured value)"

    checks = build_check_summary(documents, locations, claims, conflicts, appetite)
    has_exception = any(finding.status == "exception" for finding in appetite)
    open_item_count = len(missing_items) + len(conflicts)
    value_authority = authority_for_value(insured_value)
    required_authority: AuthorityLevel = "cuo" if has_exception else value_authority
    routing = RoutingResult(
        insured_value=insured_value,
        value_authority=value_authority,
        required_authority=required_authority,
        has_appetite_exception=has_exception,
        appetite_status=appetite_status(appetite),
        readiness="ready" if open_item_count == 0 else "needs_clarification",
        open_items=open_item_count,
    )

    return RuleEvaluation(
        locations=locations,
        claims=claims,
        missing_items=missing_items,
        conflicts=conflicts,
        appetite=appetite,
        state_name=state_name,
        insured_value=insured_value,
        disputed_form_value=disputed_form_value,
        value_source=value_source,
        checks=checks,
        routing=routing,
    )
