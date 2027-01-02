"""Generate the mock demo packet fixtures for both demo packets.

Packets:
    TAR-2026-0124 Halstead Precision Metalworks
    TAR-2026-0125 Sable Palm Marine Supply

Run from the backend directory:
    .venv/bin/python scripts/make_fixtures.py
"""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook

BACKEND_ROOT = Path(__file__).resolve().parents[1]
FIXTURES_ROOT = BACKEND_ROOT / "fixtures"
SABLE_PACKET_ID = "TAR-2026-0125"
HALSTEAD_PACKET_ID = "TAR-2026-0124"

PAGE_WIDTH = 92
LINES_PER_PAGE = 46


def wrap_lines(text: str, width: int = PAGE_WIDTH) -> list[str]:
    wrapped: list[str] = []
    for raw_line in text.splitlines():
        if not raw_line.strip():
            wrapped.append("")
            continue
        if len(raw_line) <= width:
            wrapped.append(raw_line)
            continue
        current = ""
        for word in raw_line.split():
            if not current:
                current = word
            elif len(current) + 1 + len(word) <= width:
                current = f"{current} {word}"
            else:
                wrapped.append(current)
                current = word
        if current:
            wrapped.append(current)
    return wrapped


def paginate(lines: list[str]) -> list[list[str]]:
    pages: list[list[str]] = []
    current: list[str] = []
    for line in lines:
        if len(current) >= LINES_PER_PAGE:
            pages.append(current)
            current = []
        current.append(line)
    if current or not pages:
        pages.append(current)
    return pages


def _escape_pdf_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _content_stream(page_lines: list[str]) -> bytes:
    commands = ["BT", "/F1 10 Tf", "14 TL", "50 760 Td"]
    for line in page_lines:
        if line:
            commands.append(f"({_escape_pdf_text(line)}) Tj")
        commands.append("T*")
    commands.append("ET")
    return ("\n".join(commands) + "\n").encode("ascii")


def write_pdf(path: Path, pages: list[list[str]]) -> None:
    if not pages:
        pages = [[""]]
    page_ids = [4 + 2 * index for index in range(len(pages))]
    content_ids = [5 + 2 * index for index in range(len(pages))]
    objects: dict[int, bytes] = {}
    objects[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    kids = " ".join(f"{page_id} 0 R" for page_id in page_ids)
    objects[2] = f"<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>".encode("ascii")
    objects[3] = (
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
    )
    for index, page_lines in enumerate(pages):
        page_id = page_ids[index]
        content_id = content_ids[index]
        stream = _content_stream(page_lines)
        objects[page_id] = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>"
        ).encode("ascii")
        objects[content_id] = (
            f"<< /Length {len(stream)} >>\nstream\n".encode("ascii")
            + stream
            + b"endstream"
        )

    output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: dict[int, int] = {}
    max_id = max(objects)
    for object_id in range(1, max_id + 1):
        offsets[object_id] = len(output)
        output += f"{object_id} 0 obj\n".encode("ascii")
        output += objects[object_id]
        if not objects[object_id].endswith(b"\n"):
            output += b"\n"
        output += b"endobj\n"

    xref_offset = len(output)
    output += f"xref\n0 {max_id + 1}\n".encode("ascii")
    output += b"0000000000 65535 f \n"
    for object_id in range(1, max_id + 1):
        output += f"{offsets[object_id]:010d} 00000 n \n".encode("ascii")
    output += f"trailer\n<< /Size {max_id + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode(
        "ascii"
    )
    path.write_bytes(bytes(output))


def write_text_pdf(path: Path, text: str) -> None:
    lines = wrap_lines(text.strip("\n"))
    write_pdf(path, paginate(lines))


SABLE_APPLICATION_TEXT = """TARNFIELD COMMERCIAL INSURANCE
COMMERCIAL PROPERTY APPLICATION
Submission reference: TAR-2026-0125

SECTION 1: APPLICANT
Business name (trade name): Sable Palm Marine Supply
Legal name: Sable Palm Marine Supply, Inc.
Industry: Retail trade, non-hazardous
Entity type: S-corporation
Year founded: 2007
Annual revenue: $9,800,000
Employees: 41
Website: Not provided
Business phone: Not provided
Operations: Retail and wholesale supplier of boat maintenance parts, dockside hardware, and marine electronics. No fuel sales and no boat storage on site. The store and warehouse sit one block inland from Tampa Bay.

Broker: Lucia Ferrante
Firm: Ferrante Risk Partners
Email: lferrante@ferrante-risk.com
Phone: (813) 555-0147

SECTION 2: PROPERTY LOCATIONS
Location 1
Address: 3902 West Kennedy Boulevard
City: Tampa
State: FL
ZIP: 33609
Occupancy: Marine supply retail store and wholesale parts warehouse
Construction: Masonry, protected
Number of stories: 1
Year built: 2004
Sprinklered: Yes
Building area (sq ft): 31,500
Roof age (years): 9

SECTION 3: VALUES
Location 1 values:
Building: $3,600,000
Contents: $1,650,000
Business income: $650,000
Total: $5,900,000
Total insured value stated on this form: $5,900,000

SECTION 4: CLAIMS HISTORY
Claims history: See attached loss runs."""

SABLE_LOSS_RUNS_TEXT = """TARNFIELD COMMERCIAL INSURANCE
FIVE-YEAR LOSS RUNS REPORT
Submission reference: TAR-2026-0125

Insured: Sable Palm Marine Supply, Inc.
Location: 3902 West Kennedy Boulevard, Tampa, FL 33609

Issued: December 9, 2026
Policy period: 2021-12-01 to 2026-11-30
Years provided: 5
Claims reported: 1 total, 0 open
Total incurred: $22,800

CLAIM DETAIL
Date of loss: 2024-09-26
Cause: Tropical storm wind damage to storefront and signage
Status: closed
Total incurred: $22,800

No open claims. Loss runs are issued as of December 9, 2026."""

SABLE_COVERING_NOTE_TEXT = """FERRANTE RISK PARTNERS
Commercial Insurance Brokers
3900 West Cypress Street, Tampa, FL 33607

December 30, 2026

To: Tarnfield Commercial Insurance, Submission Desk
From: Lucia Ferrante, Ferrante Risk Partners
Email: lferrante@ferrante-risk.com
Phone: (813) 555-0147
Subject: Submission: Sable Palm Marine Supply, Tampa FL

Please find attached the commercial property submission for Sable Palm Marine Supply, Inc. of Tampa, Florida.

Attached documents:
1. Completed commercial property application form
2. Statement of values for Location 1
3. Five-year loss runs issued December 9, 2026
4. This covering note

The packet is complete and all documents listed above are attached. The insured operates from a single location at 3902 West Kennedy Boulevard, Tampa, FL 33609. Please direct any questions to me.

Regards,
Lucia Ferrante
Ferrante Risk Partners"""

HALSTEAD_APPLICATION_TEXT = """TARNFIELD COMMERCIAL INSURANCE
COMMERCIAL PROPERTY APPLICATION
Submission reference: TAR-2026-0124

SECTION 1: APPLICANT
Business name (trade name): Halstead Precision Metalworks
Legal name: Halstead Precision Metalworks, Inc.
Industry: Metal fabrication and machine shops
Entity type: S-corporation
Year founded: 1988
Annual revenue: $14,200,000
Employees: 64
Website: Not provided
Business phone: Not provided
Operations: Contract machining and light metal fabrication for industrial equipment makers. Cutting, forming, welding, and powder coating happen under one roof. Flammable liquids are limited to small daily quantities kept in rated cabinets.

Broker: Allison Voss
Firm: Voss & Kettering Risk Advisors
Email: avoss@vosskettering.com
Phone: (414) 555-0182

SECTION 2: PROPERTY LOCATIONS
Location 1
Address: 1420 Velp Avenue
City: Green Bay
State: WI
ZIP: 54303
Occupancy: Metal fabrication and assembly, one shift
Construction: Masonry, protected
Number of stories: 1
Year built: 1996
Sprinklered: Yes
Building area (sq ft): 48,000
Roof age (years): 7

SECTION 3: VALUES
Location 1 values:
Building: $3,400,000
Contents: $2,150,000
Business income: $1,250,000
Total: $6,800,000
Total insured value stated on this form: $6,800,000

SECTION 4: CLAIMS HISTORY
Claims history: See attached loss runs."""

HALSTEAD_LOSS_RUNS_TEXT = """TARNFIELD COMMERCIAL INSURANCE
FIVE-YEAR LOSS RUNS REPORT
Submission reference: TAR-2026-0124

Insured: Halstead Precision Metalworks, Inc.
Location: 1420 Velp Avenue, Green Bay, WI 54303

Issued: December 12, 2026
Policy period: 2021-12-01 to 2026-11-30
Years provided: 5
Claims reported: 2 total, 0 open
Total incurred: $31,500

CLAIM DETAIL
Date of loss: 2023-04-18
Cause: Forklift damaged overhead door
Status: closed
Total incurred: $12,400

Date of loss: 2025-02-06
Cause: Roof leak damaged stored tooling
Status: closed
Total incurred: $19,100

No open claims. Loss runs are issued as of December 12, 2026."""

HALSTEAD_COVERING_NOTE_TEXT = """VOSS & KETTERING RISK ADVISORS
Commercial Insurance Brokers

December 30, 2026

To: Tarnfield Commercial Insurance, Submission Desk
From: Allison Voss, Voss & Kettering Risk Advisors
Email: avoss@vosskettering.com
Phone: (414) 555-0182
Subject: New submission: Halstead Precision Metalworks, Green Bay WI

Please find attached the commercial property submission for Halstead Precision Metalworks, Inc. of Green Bay, Wisconsin.

Attached documents:
1. Completed commercial property application form
2. Schedule of locations and values for Location 1
3. Five-year loss runs issued December 12, 2026
4. This covering note

The packet is complete and all documents listed above are attached. The insured operates from a single location at 1420 Velp Avenue, Green Bay, WI 54303. Please direct any questions to me.

Regards,
Allison Voss
Voss & Kettering Risk Advisors"""


def write_statement_of_values(
    path: Path,
    *,
    title: str,
    packet_id: str,
    insured: str,
    location_row: list[object],
    total_row: list[object],
) -> None:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Schedule of Values"
    sheet.append([title])
    sheet.append([f"Submission: {packet_id}", "", f"Insured: {insured}"])
    sheet.append([])
    headers = [
        "Location",
        "Address",
        "City",
        "State",
        "ZIP",
        "Occupancy",
        "Construction",
        "Stories",
        "Year Built",
        "Sprinklered",
        "Area (sq ft)",
        "Roof Age (years)",
        "Building ($)",
        "Contents ($)",
        "Business Income ($)",
        "Total ($)",
    ]
    sheet.append(headers)
    sheet.append(location_row)
    sheet.append(["Total", *([""] * 11), *total_row])
    workbook.save(path)


def write_sable_packet() -> None:
    fixture_dir = FIXTURES_ROOT / SABLE_PACKET_ID
    fixture_dir.mkdir(parents=True, exist_ok=True)
    write_text_pdf(fixture_dir / "TAR-2026-0125-Application.pdf", SABLE_APPLICATION_TEXT)
    write_statement_of_values(
        fixture_dir / "TAR-2026-0125-StatementOfValues.xlsx",
        title="Ferrante Risk Partners - Statement of Values",
        packet_id=SABLE_PACKET_ID,
        insured="Sable Palm Marine Supply, Inc.",
        location_row=[
            "Location 1",
            "3902 West Kennedy Boulevard",
            "Tampa",
            "FL",
            "33609",
            "Marine supply retail store and wholesale parts warehouse",
            "Masonry, protected",
            1,
            2004,
            "Yes",
            31500,
            9,
            3600000,
            1650000,
            650000,
            5900000,
        ],
        total_row=[3600000, 1650000, 650000, 5900000],
    )
    write_text_pdf(fixture_dir / "TAR-2026-0125-LossRuns.pdf", SABLE_LOSS_RUNS_TEXT)
    write_text_pdf(fixture_dir / "TAR-2026-0125-CoveringNote.pdf", SABLE_COVERING_NOTE_TEXT)


def write_halstead_packet() -> None:
    fixture_dir = FIXTURES_ROOT / HALSTEAD_PACKET_ID
    fixture_dir.mkdir(parents=True, exist_ok=True)
    write_text_pdf(fixture_dir / "TAR-2026-0124-AF.pdf", HALSTEAD_APPLICATION_TEXT)
    write_statement_of_values(
        fixture_dir / "TAR-2026-0124-Schedule.xlsx",
        title="Voss & Kettering Risk Advisors - Statement of Values",
        packet_id=HALSTEAD_PACKET_ID,
        insured="Halstead Precision Metalworks, Inc.",
        location_row=[
            "Location 1",
            "1420 Velp Avenue",
            "Green Bay",
            "WI",
            "54303",
            "Metal fabrication and assembly, one shift",
            "Masonry, protected",
            1,
            1996,
            "Yes",
            48000,
            7,
            3400000,
            2150000,
            1250000,
            6800000,
        ],
        total_row=[3400000, 2150000, 1250000, 6800000],
    )
    write_text_pdf(fixture_dir / "TAR-2026-0124-LossRuns.pdf", HALSTEAD_LOSS_RUNS_TEXT)
    write_text_pdf(fixture_dir / "TAR-2026-0124-CoveringNote.pdf", HALSTEAD_COVERING_NOTE_TEXT)


def main() -> None:
    write_sable_packet()
    write_halstead_packet()
    print(f"Wrote fixtures to {FIXTURES_ROOT / SABLE_PACKET_ID} and {FIXTURES_ROOT / HALSTEAD_PACKET_ID}")


if __name__ == "__main__":
    main()
