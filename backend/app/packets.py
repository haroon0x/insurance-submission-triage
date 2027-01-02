from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from app.config import BACKEND_ROOT
from app.models.submission import (
    Broker,
    DocumentFormat,
    DocumentKind,
)

FIXTURES_ROOT = BACKEND_ROOT / "fixtures"


@dataclass(frozen=True)
class PacketFile:
    filename: str
    kind: DocumentKind
    kind_label: str
    format: DocumentFormat
    document_id: str
    attachment_index: int


@dataclass(frozen=True)
class PacketDefinition:
    id: str
    inbox_message_id: str
    subject: str
    business_name: str
    broker: Broker
    industry: str
    city: str
    state: str
    state_name: str
    received_at: str
    headline: str
    files: tuple[PacketFile, ...]

    def fixture_dir(self, fixtures_root: Path = FIXTURES_ROOT) -> Path:
        return fixtures_root / self.id

    def filenames(self) -> list[str]:
        return [item.filename for item in self.files]


SABLE_PACKET = PacketDefinition(
    id="TAR-2026-0125",
    inbox_message_id="MSG-7076",
    subject="Submission: Sable Palm Marine Supply, Tampa FL",
    business_name="Sable Palm Marine Supply",
    broker=Broker(
        name="Lucia Ferrante",
        firm="Ferrante Risk Partners",
        email="lferrante@ferrante-risk.com",
        phone="(813) 555-0147",
    ),
    industry="Retail trade, non-hazardous",
    city="Tampa",
    state="FL",
    state_name="Florida",
    received_at="2026-12-30T10:26:00-06:00",
    headline="Marine parts retail store and warehouse, one block from Tampa Bay",
    files=(
        PacketFile(
            filename="TAR-2026-0125-Application.pdf",
            kind="application",
            kind_label="Application form",
            format="PDF",
            document_id="TAR-2026-0125-AF",
            attachment_index=1,
        ),
        PacketFile(
            filename="TAR-2026-0125-StatementOfValues.xlsx",
            kind="schedule",
            kind_label="Schedule of locations and values",
            format="Excel",
            document_id="TAR-2026-0125-SCH",
            attachment_index=2,
        ),
        PacketFile(
            filename="TAR-2026-0125-LossRuns.pdf",
            kind="claims",
            kind_label="Claims history",
            format="PDF",
            document_id="TAR-2026-0125-CLM",
            attachment_index=3,
        ),
        PacketFile(
            filename="TAR-2026-0125-CoveringNote.pdf",
            kind="cover",
            kind_label="Covering note",
            format="PDF",
            document_id="TAR-2026-0125-NOTE",
            attachment_index=4,
        ),
    ),
)

HALSTEAD_PACKET = PacketDefinition(
    id="TAR-2026-0124",
    inbox_message_id="MSG-7072",
    subject="New submission: Halstead Precision Metalworks, Green Bay WI",
    business_name="Halstead Precision Metalworks",
    broker=Broker(
        name="Allison Voss",
        firm="Voss & Kettering Risk Advisors",
        email="avoss@vosskettering.com",
        phone="(414) 555-0182",
    ),
    industry="Metal fabrication and machine shops",
    city="Green Bay",
    state="WI",
    state_name="Wisconsin",
    received_at="2026-12-30T09:12:00-06:00",
    headline="Contract machining and light metal fabrication, one location",
    files=(
        PacketFile(
            filename="TAR-2026-0124-AF.pdf",
            kind="application",
            kind_label="Application form",
            format="PDF",
            document_id="TAR-2026-0124-AF",
            attachment_index=1,
        ),
        PacketFile(
            filename="TAR-2026-0124-Schedule.xlsx",
            kind="schedule",
            kind_label="Schedule of locations and values",
            format="Excel",
            document_id="TAR-2026-0124-SCH",
            attachment_index=2,
        ),
        PacketFile(
            filename="TAR-2026-0124-LossRuns.pdf",
            kind="claims",
            kind_label="Claims history",
            format="PDF",
            document_id="TAR-2026-0124-CLM",
            attachment_index=3,
        ),
        PacketFile(
            filename="TAR-2026-0124-CoveringNote.pdf",
            kind="cover",
            kind_label="Covering note",
            format="PDF",
            document_id="TAR-2026-0124-NOTE",
            attachment_index=4,
        ),
    ),
)

DEMO_PACKETS: dict[str, PacketDefinition] = {
    HALSTEAD_PACKET.id: HALSTEAD_PACKET,
    SABLE_PACKET.id: SABLE_PACKET,
}
DEFAULT_PACKET_ID = SABLE_PACKET.id


class PacketNotFoundError(Exception):
    def __init__(self, packet_id: str) -> None:
        super().__init__(f"Demo packet {packet_id} was not found.")
        self.packet_id = packet_id


def get_packet(packet_id: str) -> PacketDefinition:
    packet = DEMO_PACKETS.get(packet_id)
    if packet is None:
        raise PacketNotFoundError(packet_id)
    return packet
