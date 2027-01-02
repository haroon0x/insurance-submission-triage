from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from pypdf import PdfWriter

from app.documents.parsers import (
    format_file_size,
    parse_document_file,
    read_pdf,
    read_xlsx,
)
from app.packets import FIXTURES_ROOT, HALSTEAD_PACKET, SABLE_PACKET

FIXTURE_DIR = FIXTURES_ROOT / "TAR-2026-0125"
HALSTEAD_FIXTURE_DIR = FIXTURES_ROOT / "TAR-2026-0124"


def test_fixture_packets_contain_four_named_files() -> None:
    for packet in (SABLE_PACKET, HALSTEAD_PACKET):
        fixture_dir = FIXTURES_ROOT / packet.id
        assert sorted(path.name for path in fixture_dir.iterdir()) == sorted(packet.filenames())
        for filename in packet.filenames():
            path = fixture_dir / filename
            assert path.is_file()
            assert format_file_size(path)


def test_application_pdf_is_parsed_with_sable_facts() -> None:
    path = FIXTURE_DIR / "TAR-2026-0125-Application.pdf"
    result = read_pdf(path)
    assert result.error is None
    assert result.page_count == 2
    for expected in (
        "Sable Palm Marine Supply, Inc.",
        "Retail trade, non-hazardous",
        "3902 West Kennedy Boulevard",
        "Tampa",
        "FL",
        "33609",
        "Masonry, protected",
        "31,500",
        "$5,900,000",
        "See attached loss runs",
        "Lucia Ferrante",
    ):
        assert expected in result.text

    parsed = parse_document_file(path, "application", "Application form", "PDF")
    assert parsed.parse_status == "parsed"
    assert parsed.status_note == "Standard application form parsed"
    assert parsed.page_count == 2


def test_statement_of_values_xlsx_is_parsed_with_location_and_values() -> None:
    path = FIXTURE_DIR / "TAR-2026-0125-StatementOfValues.xlsx"
    result = read_xlsx(path)
    assert result.error is None
    assert result.row_count >= 4
    location_rows = [row for row in result.rows if row and row[0] == "Location 1"]
    assert len(location_rows) == 1
    row = location_rows[0]
    assert "3902 West Kennedy Boulevard" in row
    assert "Tampa" in row
    assert "FL" in row
    assert "Masonry, protected" in row
    assert 31500 in row
    assert 3600000 in row
    assert 1650000 in row
    assert 650000 in row
    assert 5900000 in row

    parsed = parse_document_file(
        path, "schedule", "Schedule of locations and values", "Excel"
    )
    assert parsed.parse_status == "parsed"
    assert parsed.page_count is None
    assert "3902 West Kennedy Boulevard" in parsed.text
    assert "5900000" in parsed.text


def test_loss_runs_pdf_parses_claim_history() -> None:
    path = FIXTURE_DIR / "TAR-2026-0125-LossRuns.pdf"
    parsed = parse_document_file(path, "claims", "Claims history", "PDF")
    assert parsed.parse_status == "parsed"
    assert parsed.status_note == "Loss runs issued Dec 9, 2026"
    for expected in (
        "December 9, 2026",
        "2021-12-01",
        "2026-11-30",
        "2024-09-26",
        "Tropical storm wind damage to storefront and signage",
        "$22,800",
        "No open claims",
    ):
        assert expected in parsed.text


def test_covering_note_pdf_parses_broker_details() -> None:
    path = FIXTURE_DIR / "TAR-2026-0125-CoveringNote.pdf"
    parsed = parse_document_file(path, "cover", "Covering note", "PDF")
    assert parsed.parse_status == "parsed"
    assert parsed.status_note == "Covering note parsed"
    for expected in (
        "Lucia Ferrante",
        "Ferrante Risk Partners",
        "lferrante@ferrante-risk.com",
        "(813) 555-0147",
        "Submission: Sable Palm Marine Supply, Tampa FL",
    ):
        assert expected in parsed.text


def test_halstead_application_pdf_is_parsed_with_business_and_building_facts() -> None:
    path = HALSTEAD_FIXTURE_DIR / "TAR-2026-0124-AF.pdf"
    result = read_pdf(path)
    assert result.error is None
    assert result.page_count == 2
    for expected in (
        "TAR-2026-0124",
        "Halstead Precision Metalworks, Inc.",
        "Metal fabrication and machine shops",
        "S-corporation",
        "1988",
        "$14,200,000",
        "64",
        "1420 Velp Avenue",
        "Green Bay",
        "WI",
        "54303",
        "Metal fabrication and assembly, one shift",
        "Masonry, protected",
        "1996",
        "48,000",
        "7",
        "$3,400,000",
        "$2,150,000",
        "$1,250,000",
        "$6,800,000",
        "See attached loss runs",
        "Allison Voss",
        "Voss & Kettering Risk Advisors",
        "avoss@vosskettering.com",
        "(414) 555-0182",
    ):
        assert expected in result.text

    parsed = parse_document_file(path, "application", "Application form", "PDF")
    assert parsed.parse_status == "parsed"
    assert parsed.status_note == "Standard application form parsed"
    assert parsed.page_count == 2


def test_halstead_schedule_xlsx_is_parsed_with_location_and_values() -> None:
    path = HALSTEAD_FIXTURE_DIR / "TAR-2026-0124-Schedule.xlsx"
    result = read_xlsx(path)
    assert result.error is None
    assert result.row_count >= 4
    location_rows = [row for row in result.rows if row and row[0] == "Location 1"]
    assert len(location_rows) == 1
    row = location_rows[0]
    assert "1420 Velp Avenue" in row
    assert "Green Bay" in row
    assert "WI" in row
    assert "54303" in row
    assert "Metal fabrication and assembly, one shift" in row
    assert "Masonry, protected" in row
    assert 1 in row
    assert 1996 in row
    assert "Yes" in row
    assert 48000 in row
    assert 7 in row
    assert 3400000 in row
    assert 2150000 in row
    assert 1250000 in row
    assert 6800000 in row

    parsed = parse_document_file(
        path, "schedule", "Schedule of locations and values", "Excel"
    )
    assert parsed.parse_status == "parsed"
    assert parsed.page_count is None
    assert "1420 Velp Avenue" in parsed.text
    assert "6800000" in parsed.text


def test_halstead_loss_runs_pdf_parses_claim_history() -> None:
    path = HALSTEAD_FIXTURE_DIR / "TAR-2026-0124-LossRuns.pdf"
    parsed = parse_document_file(path, "claims", "Claims history", "PDF")
    assert parsed.parse_status == "parsed"
    assert parsed.status_note == "Loss runs issued Dec 12, 2026"
    for expected in (
        "December 12, 2026",
        "2021-12-01",
        "2026-11-30",
        "2023-04-18",
        "Forklift damaged overhead door",
        "$12,400",
        "2025-02-06",
        "Roof leak damaged stored tooling",
        "$19,100",
        "2 total, 0 open",
        "No open claims",
    ):
        assert expected in parsed.text


def test_halstead_covering_note_pdf_parses_broker_details() -> None:
    path = HALSTEAD_FIXTURE_DIR / "TAR-2026-0124-CoveringNote.pdf"
    parsed = parse_document_file(path, "cover", "Covering note", "PDF")
    assert parsed.parse_status == "parsed"
    assert parsed.status_note == "Covering note parsed"
    for expected in (
        "Allison Voss",
        "Voss & Kettering Risk Advisors",
        "avoss@vosskettering.com",
        "(414) 555-0182",
        "New submission: Halstead Precision Metalworks, Green Bay WI",
        "1420 Velp Avenue, Green Bay, WI 54303",
    ):
        assert expected in parsed.text


def test_pdf_without_text_gives_clear_note_instead_of_crashing(tmp_path: Path) -> None:
    blank_pdf = tmp_path / "blank.pdf"
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    with blank_pdf.open("wb") as handle:
        writer.write(handle)

    parsed = parse_document_file(blank_pdf, "claims", "Claims history", "PDF")
    assert parsed.parse_status == "missing"
    assert parsed.text == ""
    assert parsed.page_count == 1
    assert "OCR is not enabled" in parsed.status_note
    assert parsed.error is None


def test_empty_spreadsheet_gives_clear_note(tmp_path: Path) -> None:
    empty_xlsx = tmp_path / "empty.xlsx"
    Workbook().save(empty_xlsx)
    parsed = parse_document_file(
        empty_xlsx, "schedule", "Schedule of locations and values", "Excel"
    )
    assert parsed.parse_status == "missing"
    assert "no readable cell data" in parsed.status_note


def test_missing_and_corrupt_files_give_clear_notes(tmp_path: Path) -> None:
    missing = parse_document_file(
        tmp_path / "absent.pdf", "application", "Application form", "PDF"
    )
    assert missing.parse_status == "missing"
    assert missing.status_note == "File was not found."
    assert missing.page_count is None

    corrupt_path = tmp_path / "corrupt.pdf"
    corrupt_path.write_bytes(b"this is not a pdf")
    corrupt = parse_document_file(
        corrupt_path, "claims", "Claims history", "PDF"
    )
    assert corrupt.parse_status == "missing"
    assert corrupt.status_note.startswith("PDF could not be parsed")
