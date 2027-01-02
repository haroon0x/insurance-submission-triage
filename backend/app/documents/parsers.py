from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook
from pypdf import PdfReader

from app.formatting import format_date
from app.models.submission import (
    DocumentFormat,
    DocumentKind,
    DocumentParseStatus,
)

ISSUED_DATE_PATTERN = re.compile(r"Issued:\s*([A-Za-z]+ \d{1,2}, \d{4})")


@dataclass(frozen=True)
class ParsedDocument:
    text: str
    page_count: int | None
    row_count: int | None
    parse_status: DocumentParseStatus
    status_note: str
    error: str | None = None


@dataclass(frozen=True)
class PdfRead:
    text: str
    page_count: int | None
    error: str | None = None


@dataclass(frozen=True)
class XlsxRead:
    rows: list[list[object]] = field(default_factory=list)
    text: str = ""
    row_count: int = 0
    error: str | None = None


def read_pdf(path: Path) -> PdfRead:
    if not path.exists():
        return PdfRead(text="", page_count=None, error="File was not found.")
    page_count: int | None = None
    try:
        reader = PdfReader(path)
        page_count = len(reader.pages)
        page_texts: list[str] = []
        for page in reader.pages:
            try:
                page_texts.append((page.extract_text() or "").strip())
            except Exception:
                page_texts.append("")
        text = "\n\n".join(part for part in page_texts if part).strip()
        return PdfRead(text=text, page_count=page_count)
    except Exception as exc:
        return PdfRead(
            text="",
            page_count=page_count,
            error=f"PDF could not be parsed: {type(exc).__name__}.",
        )


def _format_cell(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, (datetime, date)):
        return value.date().isoformat() if isinstance(value, datetime) else value.isoformat()
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _rows_to_text(sheets: list[tuple[str, list[list[object]]]]) -> str:
    blocks: list[str] = []
    for sheet_name, rows in sheets:
        lines = [f"[Sheet: {sheet_name}]"]
        for row in rows:
            cells = [_format_cell(value) for value in row]
            while cells and not cells[-1]:
                cells.pop()
            while cells and not cells[0]:
                cells.pop(0)
            if any(cells):
                lines.append(" | ".join(cells))
        if len(lines) > 1:
            blocks.append("\n".join(lines))
    return "\n\n".join(blocks)


def read_xlsx(path: Path) -> XlsxRead:
    if not path.exists():
        return XlsxRead(error="File was not found.")
    workbook = None
    try:
        workbook = load_workbook(path, data_only=True, read_only=True)
        sheets: list[tuple[str, list[list[object]]]] = []
        all_rows: list[list[object]] = []
        total_rows = 0
        for sheet in workbook.worksheets:
            sheet_rows: list[list[object]] = []
            for row in sheet.iter_rows(values_only=True):
                values = list(row)
                if any(value is not None and str(value).strip() != "" for value in values):
                    sheet_rows.append(values)
            if sheet_rows:
                total_rows += len(sheet_rows)
                sheets.append((sheet.title, sheet_rows))
                all_rows.extend(sheet_rows)
        text = _rows_to_text(sheets)
        return XlsxRead(rows=all_rows, text=text, row_count=total_rows)
    except Exception as exc:
        return XlsxRead(error=f"Spreadsheet could not be parsed: {type(exc).__name__}.")
    finally:
        if workbook is not None:
            workbook.close()


def format_file_size(path: Path) -> str | None:
    if not path.exists():
        return None
    size = path.stat().st_size
    if size >= 1_048_576:
        return f"{size / 1_048_576:.1f} MB"
    return f"{max(1, round(size / 1024))} KB"


def _pdf_status_note(kind: DocumentKind, text: str) -> str:
    if kind == "application":
        return "Standard application form parsed"
    if kind == "claims":
        match = ISSUED_DATE_PATTERN.search(text)
        if match:
            try:
                issued = datetime.strptime(match.group(1), "%B %d, %Y").date()
                return f"Loss runs issued {format_date(issued)}"
            except ValueError:
                pass
        return "Loss runs parsed"
    if kind == "cover":
        return "Covering note parsed"
    return "Schedule parsed"


def parse_document_file(
    path: Path,
    kind: DocumentKind,
    kind_label: str,
    file_format: DocumentFormat,
) -> ParsedDocument:
    if file_format == "PDF":
        result = read_pdf(path)
        if result.error:
            return ParsedDocument("", result.page_count, None, "missing", result.error, result.error)
        if not result.text.strip():
            note = "PDF has no extractable text layer; OCR is not enabled."
            return ParsedDocument("", result.page_count, None, "missing", note)
        return ParsedDocument(
            text=result.text,
            page_count=result.page_count,
            row_count=None,
            parse_status="parsed",
            status_note=_pdf_status_note(kind, result.text),
        )

    if file_format == "Excel":
        result = read_xlsx(path)
        if result.error:
            return ParsedDocument("", None, None, "missing", result.error, result.error)
        if not result.text.strip():
            note = "Spreadsheet has no readable cell data."
            return ParsedDocument("", None, 0, "missing", note)
        note = f"{kind_label} parsed ({result.row_count} rows)"
        return ParsedDocument(
            text=result.text,
            page_count=None,
            row_count=result.row_count,
            parse_status="parsed",
            status_note=note,
        )

    if file_format == "Scan":
        note = "Scanned document requires OCR, which is not enabled."
        return ParsedDocument("", None, None, "missing", note)

    note = "Email attachment parsing is not enabled."
    return ParsedDocument("", None, None, "missing", note)
