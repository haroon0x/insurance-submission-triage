import { DEMO_GUIDE } from './appetiteGuide';
import type {
  AppetiteFinding,
  AuditEntry,
  BusinessResearch,
  ClaimRecord,
  ClaimsSummary,
  DocumentFormat,
  DocumentKind,
  DocumentParseStatus,
  LocationRecord,
  LocationValues,
  PreparationReport,
  RejectedMatch,
  ReportBlock,
  ResearchQuery,
  Submission,
  SubmissionDocument,
} from './types';
import { daysBetween, formatCurrency, pluralize } from '../lib/format';
import { reportBlockSummary } from '../lib/report';
import { researchAuditLog, researchHeadline, researchInfoLine } from '../lib/research';

const GUIDE = 'Demo Appetite Guide (Q4 2026 demo edition)';

const DOC_SUFFIX = ['AF', 'SCH', 'CLM', 'NOTE'] as const;

interface DocFile {
  kind: DocumentKind;
  kindLabel: string;
  name: string | null;
  format: DocumentFormat;
  pageCount?: number | null;
  sizeLabel?: string | null;
  parseStatus: DocumentParseStatus;
  statusNote: string;
  attachmentIndex: number | null;
}

function buildDocuments(
  ref: string,
  messageId: string,
  subject: string,
  receivedAt: string,
  attachmentCount: number,
  files: DocFile[],
): SubmissionDocument[] {
  return files.map((file, index) => ({
    id: `${ref}-${DOC_SUFFIX[index] ?? index}`,
    kind: file.kind,
    kindLabel: file.kindLabel,
    name: file.name,
    format: file.format,
    pageCount: file.pageCount ?? null,
    sizeLabel: file.sizeLabel ?? null,
    receivedAt,
    parseStatus: file.parseStatus,
    statusNote: file.statusNote,
    source: {
      connector: 'Mock Microsoft 365 shared inbox',
      messageId,
      subject,
      attachmentIndex: file.attachmentIndex,
      attachmentCount,
    },
  }));
}

function values(building: number, contents: number, businessIncome: number): LocationValues {
  return { building, contents, businessIncome, total: building + contents + businessIncome };
}

function infoUsedFrom(docs: SubmissionDocument[]): string[] {
  return docs
    .filter((doc) => doc.parseStatus !== 'missing')
    .map((doc) => `${doc.kindLabel}: ${doc.name}`);
}

function buildClaims(params: {
  status: 'current' | 'stale' | 'missing';
  issueDate?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  yearsProvided?: number | null;
  claimCount?: number | null;
  openClaims?: number | null;
  items?: ClaimRecord[];
  note: string;
}): ClaimsSummary {
  const items = params.items ?? [];
  const totalIncurred =
    params.status === 'missing' ? null : items.reduce((sum, item) => sum + item.totalIncurred, 0);
  return {
    status: params.status,
    issueDate: params.issueDate ?? null,
    periodStart: params.periodStart ?? null,
    periodEnd: params.periodEnd ?? null,
    yearsProvided: params.yearsProvided ?? null,
    ageDays: params.issueDate ? daysBetween(params.issueDate) : null,
    claimCount: params.claimCount ?? (params.status === 'missing' ? null : items.length),
    openClaims: params.openClaims ?? (params.status === 'missing' ? null : items.filter((item) => item.status === 'open').length),
    totalIncurred,
    note: params.note,
    items,
  };
}

const list = (items: readonly string[]) => items as readonly string[];

function buildAppetite(params: {
  industry: string;
  stateName: string;
  locations: LocationRecord[];
  stateExceptionFinding?: string;
}): AppetiteFinding[] {
  const { industry, stateName, locations } = params;
  const findings: AppetiteFinding[] = [];

  const industryAccepted = list(DEMO_GUIDE.industries.accepted).includes(industry);
  findings.push({
    id: 'appetite-industry',
    dimension: 'Industry',
    subject: industry,
    status: industryAccepted ? 'within' : 'exception',
    finding: industryAccepted
      ? `${industry} is within the accepted industries list.`
      : `${industry} is outside the accepted industries list and must be referred.`,
    guideRef: { label: GUIDE, locator: DEMO_GUIDE.industries.ref },
  });

  const missingConstruction = locations.filter((location) => location.building.construction === null);
  if (missingConstruction.length > 0) {
    findings.push({
      id: 'appetite-building',
      dimension: 'Building',
      subject: 'Construction class not provided',
      status: 'unclear',
      finding: `Building details are incomplete for ${missingConstruction.map((location) => location.label).join(', ')}. Construction class and sprinkler status are needed before the building check can be completed.`,
      guideRef: { label: GUIDE, locator: DEMO_GUIDE.buildings.ref },
    });
  } else {
    const constructions = locations.map((location) => location.building.construction as string);
    const unique = Array.from(new Set(constructions));
    const allAccepted = constructions.every((construction) => list(DEMO_GUIDE.buildings.accepted).includes(construction));
    findings.push({
      id: 'appetite-building',
      dimension: 'Building',
      subject: unique.length === 1 ? unique[0] : `${locations.length} locations`,
      status: allAccepted ? 'within' : 'exception',
      finding: allAccepted
        ? `${locations.length === 1 ? 'The building type is' : `All ${locations.length} locations use building types`} within the accepted list (${unique.join(', ')}).`
        : 'At least one location uses a building type outside the accepted list and must be referred.',
      guideRef: { label: GUIDE, locator: DEMO_GUIDE.buildings.ref },
    });
  }

  const stateAccepted = list(DEMO_GUIDE.states.accepted).includes(stateName);
  findings.push({
    id: 'appetite-state',
    dimension: 'State',
    subject: stateName,
    status: stateAccepted ? 'within' : 'exception',
    finding: stateAccepted
      ? `${stateName} is within the accepted states list.`
      : (params.stateExceptionFinding ??
        `${stateName} is outside the accepted states list. Referral is required whatever the insured value.`),
    guideRef: { label: GUIDE, locator: DEMO_GUIDE.states.ref },
  });

  return findings;
}

const RESEARCH_PROVIDER = 'Live web search (saved demo snapshot)';

interface RejectedInput {
  queryId: 'q1' | 'q2';
  title: string;
  url: string;
  siteName: string;
  reason: string;
}

function rejectNote(base: string, count: number): string {
  return count > 0 ? `${base} ${pluralize(count, 'result')} rejected.` : base;
}

function buildNoMatchResearch(params: {
  searchedAt: string;
  summary: string;
  queries: [string, string];
  rejected: RejectedInput[];
}): BusinessResearch {
  const countFor = (queryId: 'q1' | 'q2') =>
    params.rejected.filter((item) => item.queryId === queryId).length;
  const queries: ResearchQuery[] = [
    {
      id: 'q1',
      query: params.queries[0],
      note: rejectNote('No verified match.', countFor('q1')),
    },
    {
      id: 'q2',
      query: params.queries[1],
      note: rejectNote('No verified business listing at this address.', countFor('q2')),
    },
  ];
  const rejected: RejectedMatch[] = params.rejected.map((item, index) => ({
    id: `r${index + 1}`,
    queryId: item.queryId,
    title: item.title,
    url: item.url,
    siteName: item.siteName,
    reason: item.reason,
  }));
  return {
    status: 'no_verified_match',
    searchedAt: params.searchedAt,
    provider: RESEARCH_PROVIDER,
    summary: params.summary,
    queries,
    findings: [],
    rejected,
  };
}

function buildReport(params: {
  preparedAt: string;
  summary: string;
  conflicts?: boolean;
  openItems?: boolean;
}): PreparationReport {
  const blocks: ReportBlock[] = [
    { id: 'summary', type: 'summary', body: params.summary },
    { id: 'extracted-facts', type: 'extracted_facts' },
    { id: 'business-context', type: 'business_context' },
    { id: 'appetite', type: 'appetite' },
  ];
  if (params.conflicts) blocks.push({ id: 'conflicts', type: 'conflicts' });
  if (params.openItems) blocks.push({ id: 'open-items', type: 'open_items' });
  return { preparedAt: params.preparedAt, blocks };
}

function buildSeedAudit(params: {
  ref: string;
  docs: SubmissionDocument[];
  receivedAt: string;
  preparedAt: string;
  brokerName: string;
  brokerFirm: string;
  attachmentCount: number;
  preparationDetail: string;
  research: BusinessResearch;
  report: PreparationReport;
  clarification?: { at: string; title: string; detail: string };
}): AuditEntry[] {
  const { ref, docs, receivedAt, preparedAt, research, report } = params;
  const baseInfo = infoUsedFrom(docs);
  const entries: AuditEntry[] = [
    {
      id: `${ref}-A1`,
      at: receivedAt,
      actor: 'Shared inbox connector',
      actorRole: 'Mock Microsoft 365',
      type: 'intake',
      title: 'Submission received and grouped',
      detail: `Covering note and ${pluralize(params.attachmentCount, 'attachment')} from ${params.brokerName} (${params.brokerFirm}) grouped into one submission packet.`,
    },
    {
      id: `${ref}-A2`,
      at: preparedAt,
      actor: 'Triage agent',
      actorRole: 'Preparation',
      type: 'preparation',
      title: 'Documents read and information extracted',
      detail: params.preparationDetail,
      infoUsed: baseInfo,
    },
    {
      id: `${ref}-A3`,
      at: research.searchedAt,
      actor: 'Triage agent',
      actorRole: 'Research',
      type: 'research',
      title: `Business research: ${researchHeadline(research)}`,
      detail: `${pluralize(research.queries.length, 'live web search', 'live web searches')} run; ${pluralize(research.findings.length, 'verified source', 'verified sources')} accepted and ${pluralize(research.rejected.length, 'near match', 'near matches')} rejected. External context only; research never changes submission facts or triggers a decision.`,
      researchLog: researchAuditLog(research),
    },
    {
      id: `${ref}-A4`,
      at: report.preparedAt,
      actor: 'Triage agent',
      actorRole: 'Preparation',
      type: 'report',
      title: 'Preparation report composed',
      detail: `Blocks: ${reportBlockSummary(report.blocks)}. The agent makes no decision; a person decides and records the outcome.`,
      infoUsed: [...baseInfo, researchInfoLine(research)],
    },
  ];
  if (params.clarification) {
    entries.push({
      id: `${ref}-A5`,
      at: params.clarification.at,
      actor: 'Priya Natarajan',
      actorRole: 'Underwriting Assistant',
      type: 'clarification',
      title: params.clarification.title,
      detail: params.clarification.detail,
    });
  }
  return entries;
}

// ---------------------------------------------------------------------------
// 1. TAR-2026-0124 Halstead Precision Metalworks
// Clean submission, decision-ready, Underwriter authority.
// ---------------------------------------------------------------------------

const halsteadRef = 'TAR-2026-0124';
const halsteadSubject = 'New submission: Halstead Precision Metalworks, Green Bay WI';
const halsteadReceived = '2026-12-30T09:12:00-06:00';
const halsteadPrepared = '2026-12-30T09:21:00-06:00';
const halsteadDocs = buildDocuments(halsteadRef, 'MSG-7072', halsteadSubject, halsteadReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0124-AF.pdf',
    format: 'PDF',
    pageCount: 4,
    sizeLabel: '418 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0124-Schedule.xlsx',
    format: 'Excel',
    sizeLabel: '74 KB',
    parseStatus: 'parsed',
    statusNote: '1 location and 6 building fields mapped from broker layout',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0124-LossRuns.pdf',
    format: 'PDF',
    pageCount: 12,
    sizeLabel: '1.1 MB',
    parseStatus: 'parsed',
    statusNote: 'Loss runs issued Dec 12, 2026',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0124-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '96 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const halsteadResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-30T09:22:00-06:00',
  summary:
    'Two live searches for Halstead Precision Metalworks in Green Bay, WI returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Halstead Precision Metalworks" Green Bay WI',
    '"1420 Velp Avenue" Green Bay WI metal fabrication',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'American Alloy Fabricators',
      url: 'https://american-alloy.com/about/',
      siteName: 'american-alloy.com',
      reason: 'Metal fabricator with a different business name; no shared address, phone, or domain.',
    },
    {
      queryId: 'q1',
      title: 'American Custom Metal Fabrication',
      url: 'https://acmfi.com/about-us',
      siteName: 'acmfi.com',
      reason: 'Different business name and no Wisconsin location anchor.',
    },
    {
      queryId: 'q1',
      title: '5 Point Fabrication',
      url: 'https://5pointfab.com',
      siteName: '5pointfab.com',
      reason: 'Green Bay metal fabricator, but a different business name and no shared address or phone.',
    },
  ],
});

const halsteadReport: PreparationReport = buildReport({
  preparedAt: '2026-12-30T09:23:00-06:00',
  summary:
    'Halstead Precision Metalworks is a contract machining and light metal fabrication shop in Green Bay, Wisconsin, applying for property coverage on one owned location at $6.8M total insured value.\n\nThe packet is complete. The application form and schedule agree on values, building details are present, five-year loss runs were issued Dec 12, 2026, and the operations, building, and state fall within the demo appetite guide.\n\nExternal research found no verified public record of this business.',
});

const halsteadLocations: LocationRecord[] = [
  {
    id: 'halstead-loc-1',
    label: 'Location 1',
    address: '1420 Velp Avenue',
    city: 'Green Bay',
    state: 'WI',
    zip: '54303',
    occupancy: 'Metal fabrication and assembly, one shift',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 1996,
      sprinklered: true,
      areaSqFt: 48_000,
      roofAgeYears: 7,
    },
    values: values(3_400_000, 2_150_000, 1_250_000),
  },
];

export const halsteadSubmission: Submission = {
  id: halsteadRef,
  inboxMessageId: 'MSG-7072',
  subject: halsteadSubject,
  businessName: 'Halstead Precision Metalworks',
  broker: {
    name: 'Allison Voss',
    firm: 'Voss & Kettering Risk Advisors',
    email: 'avoss@vosskettering.com',
    phone: '(414) 555-0182',
  },
  industry: 'Metal fabrication and machine shops',
  city: 'Green Bay',
  state: 'WI',
  stateName: 'Wisconsin',
  receivedAt: halsteadReceived,
  status: 'new',
  readiness: 'ready',
  insuredValue: 6_800_000,
  locationCount: 1,
  headline: 'Contract machining and light metal fabrication, one location',
  documents: halsteadDocs,
  overview: {
    legalName: 'Halstead Precision Metalworks, Inc.',
    industry: 'Metal fabrication and machine shops',
    entityType: 'S-corporation',
    yearFounded: 1988,
    annualRevenue: 14_200_000,
    employees: 64,
    operations:
      'Contract machining and light metal fabrication for industrial equipment makers. Cutting, forming, welding, and powder coating happen under one roof. Flammable liquids are limited to small daily quantities kept in rated cabinets.',
    locations: halsteadLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'current',
      issueDate: '2026-12-12T09:00:00-06:00',
      periodStart: '2021-12-01T12:00:00-06:00',
      periodEnd: '2026-11-30T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 2,
      openClaims: 0,
      items: [
        { id: 'halstead-c1', dateOfLoss: '2023-04-18T12:00:00-05:00', cause: 'Forklift damaged overhead door', status: 'closed', totalIncurred: 12_400 },
        { id: 'halstead-c2', dateOfLoss: '2025-02-06T12:00:00-06:00', cause: 'Roof leak damaged stored tooling', status: 'closed', totalIncurred: 19_100 },
      ],
      note: 'Five years of loss runs, issued Dec 12, 2026. Two small closed claims; no open claims.',
    }),
  },
  missingItems: [],
  conflicts: [],
  appetite: buildAppetite({ industry: 'Metal fabrication and machine shops', stateName: 'Wisconsin', locations: halsteadLocations }),
  research: halsteadResearch,
  report: halsteadReport,
  audit: buildSeedAudit({
    ref: halsteadRef,
    docs: halsteadDocs,
    receivedAt: halsteadReceived,
    preparedAt: halsteadPrepared,
    brokerName: 'Allison Voss',
    brokerFirm: 'Voss & Kettering Risk Advisors',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed. One location, six building fields, and five years of claims mapped to the record.',
    research: halsteadResearch,
    report: halsteadReport,
  }),
};

// ---------------------------------------------------------------------------
// 2. TAR-2026-0125 Sable Palm Marine Supply
// Appetite exception (Florida). Decision-ready packet, always referred to CUO.
// ---------------------------------------------------------------------------

const sableRef = 'TAR-2026-0125';
const sableSubject = 'Submission: Sable Palm Marine Supply, Tampa FL';
const sableReceived = '2026-12-30T10:26:00-06:00';
const sablePrepared = '2026-12-30T10:38:00-06:00';
const sableDocs = buildDocuments(sableRef, 'MSG-7076', sableSubject, sableReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0125-Application.pdf',
    format: 'PDF',
    pageCount: 4,
    sizeLabel: '392 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0125-StatementOfValues.xlsx',
    format: 'Excel',
    sizeLabel: '66 KB',
    parseStatus: 'parsed',
    statusNote: '1 location and 6 building fields mapped from broker layout',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0125-LossRuns.pdf',
    format: 'PDF',
    pageCount: 10,
    sizeLabel: '870 KB',
    parseStatus: 'parsed',
    statusNote: 'Loss runs issued Dec 9, 2026',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0125-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '88 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const sableResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-30T10:39:00-06:00',
  summary:
    'Two live searches for Sable Palm Marine Supply in Tampa, FL returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Sable Palm Marine Supply" Tampa FL',
    '"3902 West Kennedy Boulevard" Tampa FL marine supply',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'Marine Equipment Supplies in Tampa, FL',
      url: 'https://www.yellowpages.com/tampa-fl/marine-equipment-supplies',
      siteName: 'yellowpages.com',
      reason: 'Directory category page for Tampa marine suppliers, not a listing for this business.',
    },
    {
      queryId: 'q1',
      title: 'First Choice Marine Supply',
      url: 'https://firstchoicemarinesupply.com',
      siteName: 'firstchoicemarinesupply.com',
      reason: 'Tampa marine supplier with a different business name; no shared address, phone, or domain.',
    },
    {
      queryId: 'q1',
      title: 'T.A. Mahoney Co.',
      url: 'https://tamahoney.com/contact-us',
      siteName: 'tamahoney.com',
      reason: 'Different business name; no shared address, phone, or domain.',
    },
  ],
});

const sableReport: PreparationReport = buildReport({
  preparedAt: '2026-12-30T10:41:00-06:00',
  summary:
    'Sable Palm Marine Supply is a marine parts retailer and wholesaler in Tampa, Florida, applying for property coverage on one location at $5.9M total insured value.\n\nThe packet is complete and the values agree. The industry and building type fall within the demo appetite guide. Florida is outside the accepted states list because of coastal wind exposure, and the guide says any appetite exception is always referred to the Chief Underwriting Officer, whatever the insured value.\n\nExternal research found no verified public record of this business.',
});

const sableLocations: LocationRecord[] = [
  {
    id: 'sable-loc-1',
    label: 'Location 1',
    address: '3902 West Kennedy Boulevard',
    city: 'Tampa',
    state: 'FL',
    zip: '33609',
    occupancy: 'Marine supply retail store and wholesale parts warehouse',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 2004,
      sprinklered: true,
      areaSqFt: 31_500,
      roofAgeYears: 9,
    },
    values: values(3_600_000, 1_650_000, 650_000),
  },
];

export const sablePalmSubmission: Submission = {
  id: sableRef,
  inboxMessageId: 'MSG-7076',
  subject: sableSubject,
  businessName: 'Sable Palm Marine Supply',
  broker: {
    name: 'Lucia Ferrante',
    firm: 'Ferrante Risk Partners',
    email: 'lferrante@ferrante-risk.com',
    phone: '(813) 555-0147',
  },
  industry: 'Retail trade, non-hazardous',
  city: 'Tampa',
  state: 'FL',
  stateName: 'Florida',
  receivedAt: sableReceived,
  status: 'new',
  readiness: 'ready',
  insuredValue: 5_900_000,
  locationCount: 1,
  headline: 'Marine parts retail store and warehouse, one block from Tampa Bay',
  documents: sableDocs,
  overview: {
    legalName: 'Sable Palm Marine Supply, Inc.',
    industry: 'Retail trade, non-hazardous',
    entityType: 'S-corporation',
    yearFounded: 2007,
    annualRevenue: 9_800_000,
    employees: 41,
    operations:
      'Retail and wholesale supplier of boat maintenance parts, dockside hardware, and marine electronics. No fuel sales and no boat storage on site. The store and warehouse sit one block inland from Tampa Bay.',
    locations: sableLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'current',
      issueDate: '2026-12-09T09:00:00-06:00',
      periodStart: '2021-12-01T12:00:00-06:00',
      periodEnd: '2026-11-30T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 1,
      openClaims: 0,
      items: [
        { id: 'sable-c1', dateOfLoss: '2024-09-26T12:00:00-04:00', cause: 'Tropical storm wind damage to storefront and signage', status: 'closed', totalIncurred: 22_800 },
      ],
      note: 'Five years of loss runs, issued Dec 9, 2026. One closed wind claim; no open claims.',
    }),
  },
  missingItems: [],
  conflicts: [],
  appetite: buildAppetite({
    industry: 'Retail trade, non-hazardous',
    stateName: 'Florida',
    locations: sableLocations,
    stateExceptionFinding:
      'Florida is outside the accepted states list because of coastal wind exposure. Risks in Florida are not accepted by the guide and must be referred, whatever the insured value.',
  }),
  research: sableResearch,
  report: sableReport,
  audit: buildSeedAudit({
    ref: sableRef,
    docs: sableDocs,
    receivedAt: sableReceived,
    preparedAt: sablePrepared,
    brokerName: 'Lucia Ferrante',
    brokerFirm: 'Ferrante Risk Partners',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed and the appetite check was run. One state exception identified.',
    research: sableResearch,
    report: sableReport,
  }),
};

// ---------------------------------------------------------------------------
// 3. TAR-2026-0123 Sycamore & Salt Provisions
// Missing building details for Location 2. In review.
// ---------------------------------------------------------------------------

const sycamoreRef = 'TAR-2026-0123';
const sycamoreSubject = 'Submission: Sycamore & Salt Provisions, Lexington KY';
const sycamoreReceived = '2026-12-30T08:05:00-06:00';
const sycamorePrepared = '2026-12-30T08:16:00-06:00';
const sycamoreDocs = buildDocuments(sycamoreRef, 'MSG-7068', sycamoreSubject, sycamoreReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0123-Application.pdf',
    format: 'PDF',
    pageCount: 5,
    sizeLabel: '512 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0123-ScheduleOfLocations.xlsx',
    format: 'Excel',
    sizeLabel: '81 KB',
    parseStatus: 'parsed',
    statusNote: '2 locations parsed. Building columns blank for Location 2',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0123-LossRuns.pdf',
    format: 'PDF',
    pageCount: 11,
    sizeLabel: '940 KB',
    parseStatus: 'parsed',
    statusNote: 'Loss runs issued Dec 16, 2026',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0123-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '72 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const sycamoreResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-30T08:17:00-06:00',
  summary:
    'Two live searches for Sycamore & Salt Provisions in Lexington, KY returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Sycamore & Salt Provisions" Lexington KY',
    '"640 Manchester Street" Lexington KY food production',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'The Kentucky Shop',
      url: 'https://thekyshop.com/pages/our-story',
      siteName: 'thekyshop.com',
      reason: 'Lexington food retailer with a different business name and no shared address or domain.',
    },
    {
      queryId: 'q1',
      title: 'Provisions: Goods That Give',
      url: 'https://linkedin.com/company/provisions-goods-that-give',
      siteName: 'linkedin.com',
      reason: 'Shares only the word Provisions; a different company with no shared address or domain.',
    },
    {
      queryId: 'q2',
      title: 'W Sycamore Dr LLC',
      url: 'https://lookup.appgoodstanding.com/sitemaps/entities-2026-00006.xml',
      siteName: 'lookup.appgoodstanding.com',
      reason: 'Entity index entry that shares the Sycamore name; no Lexington food business or matching address.',
    },
  ],
});

const sycamoreReport: PreparationReport = buildReport({
  preparedAt: '2026-12-30T08:18:00-06:00',
  summary:
    'Sycamore & Salt Provisions is a small-batch sauce and condiment producer in Lexington, Kentucky, applying for property coverage on two locations at $4.3M total insured value.\n\nThe application form and schedule agree on values and the claims history is current. Location 2, a leased dry goods warehouse, is missing all six building details in the schedule, so the building check cannot be completed. A broker request listing the missing fields is ready.\n\nExternal research found no verified public record of this business.',
  openItems: true,
});

const sycamoreLocations: LocationRecord[] = [
  {
    id: 'sycamore-loc-1',
    label: 'Location 1',
    address: '640 Manchester Street',
    city: 'Lexington',
    state: 'KY',
    zip: '40508',
    occupancy: 'Food production kitchen and packaging',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 1978,
      sprinklered: true,
      areaSqFt: 22_000,
      roofAgeYears: 5,
    },
    values: values(1_650_000, 1_050_000, 700_000),
  },
  {
    id: 'sycamore-loc-2',
    label: 'Location 2',
    address: '1187 Russell Cave Road',
    city: 'Lexington',
    state: 'KY',
    zip: '40505',
    occupancy: 'Dry goods warehouse and distribution',
    building: {
      construction: null,
      stories: null,
      yearBuilt: null,
      sprinklered: null,
      areaSqFt: null,
      roofAgeYears: null,
    },
    values: values(420_000, 330_000, 150_000),
  },
];

export const sycamoreSaltSubmission: Submission = {
  id: sycamoreRef,
  inboxMessageId: 'MSG-7068',
  subject: sycamoreSubject,
  businessName: 'Sycamore & Salt Provisions',
  broker: {
    name: 'Darnell Price',
    firm: 'Bluegrass Commercial Insurance',
    email: 'dprice@bluegrasscommercial.com',
    phone: '(502) 555-0163',
  },
  industry: 'Food and beverage manufacturing',
  city: 'Lexington',
  state: 'KY',
  stateName: 'Kentucky',
  receivedAt: sycamoreReceived,
  status: 'in_review',
  readiness: 'needs_clarification',
  insuredValue: 4_300_000,
  locationCount: 2,
  headline: 'Small-batch sauce and condiment production, two locations',
  documents: sycamoreDocs,
  overview: {
    legalName: 'Sycamore & Salt Provisions, LLC',
    industry: 'Food and beverage manufacturing',
    entityType: 'Limited liability company',
    yearFounded: 2014,
    annualRevenue: 6_100_000,
    employees: 38,
    operations:
      'Small-batch production of shelf-stable sauces, pickles, and condiments for regional grocery and food service buyers. Cooking uses electric kettles and no fryers. Finished goods move to a leased dry goods warehouse two miles away.',
    locations: sycamoreLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'current',
      issueDate: '2026-12-16T09:00:00-06:00',
      periodStart: '2021-12-01T12:00:00-06:00',
      periodEnd: '2026-11-30T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 1,
      openClaims: 0,
      items: [
        { id: 'sycamore-c1', dateOfLoss: '2024-02-19T12:00:00-06:00', cause: 'Employee slip and fall in packaging area', status: 'closed', totalIncurred: 8_900 },
      ],
      note: 'Five years of loss runs, issued Dec 16, 2026. One small closed claim; no open claims.',
    }),
  },
  missingItems: [
    {
      id: 'sycamore-building-details',
      kind: 'missing',
      title: 'Building details missing for Location 2',
      detail:
        'The schedule lists values for the dry goods warehouse but leaves construction class, stories, year built, sprinkler status, building area, and roof age blank. The application form includes building details for the production kitchen only.',
      sources: [
        { documentId: `${sycamoreRef}-SCH`, label: 'Schedule of locations and values', locator: 'Sheet "Locations", Location 2, columns F-K' },
        { documentId: `${sycamoreRef}-AF`, label: 'Application form', locator: 'Section 4: Property schedule, Location 1 only, p. 2' },
      ],
      brokerQuestion:
        'For Location 2 (1187 Russell Cave Road, Lexington KY 40505), please confirm the construction class, number of stories, year built, sprinkler status, building area in square feet, and roof age.',
    },
  ],
  conflicts: [],
  appetite: buildAppetite({ industry: 'Food and beverage manufacturing', stateName: 'Kentucky', locations: sycamoreLocations }),
  research: sycamoreResearch,
  report: sycamoreReport,
  audit: buildSeedAudit({
    ref: sycamoreRef,
    docs: sycamoreDocs,
    receivedAt: sycamoreReceived,
    preparedAt: sycamorePrepared,
    brokerName: 'Darnell Price',
    brokerFirm: 'Bluegrass Commercial Insurance',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed. One building detail gap found at Location 2 and added to the broker request.',
    research: sycamoreResearch,
    report: sycamoreReport,
  }),
};

// ---------------------------------------------------------------------------
// 4. TAR-2026-0122 Wren & Hollis Home Supply
// Application form versus schedule value conflict. In review.
// ---------------------------------------------------------------------------

const wrenRef = 'TAR-2026-0122';
const wrenSubject = 'Submission: Wren & Hollis Home Supply, Chattanooga TN';
const wrenReceived = '2026-12-29T15:48:00-06:00';
const wrenPrepared = '2026-12-29T15:59:00-06:00';
const wrenDocs = buildDocuments(wrenRef, 'MSG-7063', wrenSubject, wrenReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0122-Application.pdf',
    format: 'PDF',
    pageCount: 4,
    sizeLabel: '405 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0122-ValuesByLocation.xlsx',
    format: 'Excel',
    sizeLabel: '92 KB',
    parseStatus: 'parsed',
    statusNote: '2 locations parsed. Total differs from application form',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0122-LossRuns-scan.pdf',
    format: 'Scan',
    pageCount: 14,
    sizeLabel: '2.4 MB',
    parseStatus: 'parsed_scan',
    statusNote: 'Scanned loss runs interpreted. Issued Dec 18, 2026',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0122-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '64 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const wrenResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-29T16:00:00-06:00',
  summary:
    'Two live searches for Wren & Hollis Home Supply in Chattanooga, TN returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Wren & Hollis Home Supply" Chattanooga TN',
    '"214 Market Street" Chattanooga TN home goods',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'Wren Hollis Product Range Overview',
      url: 'https://www.facebook.com/fb-answers/wren-hollis-product-range-overview/',
      siteName: 'facebook.com',
      reason: 'Shares the name Wren Hollis but is an unrelated page; no Chattanooga address or store listing.',
    },
    {
      queryId: 'q1',
      title: 'Wren & Sons Funeral Home',
      url: 'https://wrenandsonsfuneral.com',
      siteName: 'wrenandsonsfuneral.com',
      reason: 'Shares the Wren name only; a funeral home with no home goods business or Chattanooga tie.',
    },
    {
      queryId: 'q1',
      title: 'Wren Hill Lumber, LLC',
      url: 'https://wrenhilllumber.com',
      siteName: 'wrenhilllumber.com',
      reason: 'Similar name, different business and no Chattanooga location anchor.',
    },
  ],
});

const wrenReport: PreparationReport = buildReport({
  preparedAt: '2026-12-29T16:02:00-06:00',
  summary:
    'Wren & Hollis Home Supply is a home goods and hardware retailer in Chattanooga, Tennessee, applying for property coverage on two locations.\n\nThe application form shows $4.2M total insured value and the schedule shows $4.9M. The $700,000 difference sits in Location 2 contents and business income. Both figures stay in the record and neither has been chosen; the higher schedule total is used only for authority routing. A broker request to confirm the correct values is ready.\n\nExternal research found no verified public record of this business.',
  conflicts: true,
});

const wrenLocations: LocationRecord[] = [
  {
    id: 'wren-loc-1',
    label: 'Location 1',
    address: '214 Market Street',
    city: 'Chattanooga',
    state: 'TN',
    zip: '37402',
    occupancy: 'Retail store, home goods and hardware',
    building: {
      construction: 'Masonry, protected',
      stories: 2,
      yearBuilt: 1962,
      sprinklered: true,
      areaSqFt: 18_500,
      roofAgeYears: 8,
    },
    values: values(1_450_000, 690_000, 360_000),
  },
  {
    id: 'wren-loc-2',
    label: 'Location 2',
    address: '77 Cherokee Boulevard',
    city: 'Chattanooga',
    state: 'TN',
    zip: '37405',
    occupancy: 'Stockroom and receiving',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 1988,
      sprinklered: true,
      areaSqFt: 14_000,
      roofAgeYears: 11,
    },
    // Schedule values: the higher figure is used for authority routing.
    values: values(900_000, 1_020_000, 480_000),
  },
];

export const wrenHollisSubmission: Submission = {
  id: wrenRef,
  inboxMessageId: 'MSG-7063',
  subject: wrenSubject,
  businessName: 'Wren & Hollis Home Supply',
  broker: {
    name: 'Tessa Marchetti',
    firm: 'Marchetti & Rowe Insurance',
    email: 'tmarchetti@marchettirowe.com',
    phone: '(423) 555-0119',
  },
  industry: 'Retail trade, non-hazardous',
  city: 'Chattanooga',
  state: 'TN',
  stateName: 'Tennessee',
  receivedAt: wrenReceived,
  status: 'in_review',
  readiness: 'needs_clarification',
  insuredValue: 4_900_000,
  disputedFormValue: 4_200_000,
  locationCount: 2,
  headline: 'Home goods store and stockroom, form and schedule disagree',
  documents: wrenDocs,
  overview: {
    legalName: 'Wren & Hollis Home Supply, Inc.',
    industry: 'Retail trade, non-hazardous',
    entityType: 'S-corporation',
    yearFounded: 1971,
    annualRevenue: 7_400_000,
    employees: 46,
    operations:
      'Independent home goods and hardware retailer. The Market Street store serves walk-in customers, while the Cherokee Boulevard building holds overflow inventory and receives deliveries. No lumber yard and no fuel sales.',
    locations: wrenLocations,
    valueSource: 'Schedule total used. Application form states $4.2M; conflict open.',
    claims: buildClaims({
      status: 'current',
      issueDate: '2026-12-18T09:00:00-06:00',
      periodStart: '2021-12-01T12:00:00-06:00',
      periodEnd: '2026-11-30T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 1,
      openClaims: 0,
      items: [
        { id: 'wren-c1', dateOfLoss: '2022-07-03T12:00:00-05:00', cause: 'Water damage from supply line failure', status: 'closed', totalIncurred: 16_200 },
      ],
      note: 'Scanned loss runs, issued Dec 18, 2026. One closed claim; no open claims.',
    }),
  },
  missingItems: [],
  conflicts: [
    {
      id: 'wren-conflict-tiv',
      field: 'Total insured value',
      form: {
        label: 'Application form',
        value: formatCurrency(4_200_000),
        source: { documentId: `${wrenRef}-AF`, label: 'Application form', locator: 'Section 5: Values summary, p. 3' },
      },
      schedule: {
        label: 'Schedule of locations and values',
        value: formatCurrency(4_900_000),
        source: { documentId: `${wrenRef}-SCH`, label: 'Schedule of locations and values', locator: 'Sheet "Locations", Total row 24' },
      },
      difference: '$700,000',
      note: 'Location 1 agrees at $2,500,000. Location 2 differs: the form lists $520,000 contents and $280,000 business income, while the schedule lists $1,020,000 contents and $480,000 business income. Neither figure has been chosen. The higher schedule total, $4.9M, is used for authority routing, and both totals sit within the $10M Underwriter limit.',
      brokerQuestion:
        'Please confirm the correct insured values for Location 2 (77 Cherokee Boulevard). The application form shows $520,000 contents and $280,000 business income, while the schedule shows $1,020,000 contents and $480,000 business income. A revised schedule or written confirmation is fine.',
    },
  ],
  appetite: buildAppetite({ industry: 'Retail trade, non-hazardous', stateName: 'Tennessee', locations: wrenLocations }),
  research: wrenResearch,
  report: wrenReport,
  audit: buildSeedAudit({
    ref: wrenRef,
    docs: wrenDocs,
    receivedAt: wrenReceived,
    preparedAt: wrenPrepared,
    brokerName: 'Tessa Marchetti',
    brokerFirm: 'Marchetti & Rowe Insurance',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed, including one scanned claims history. One value conflict found between the application form and schedule.',
    research: wrenResearch,
    report: wrenReport,
  }),
};

// ---------------------------------------------------------------------------
// 5. TAR-2026-0121 Oakhaven Foods
// Claims history not received. In review.
// ---------------------------------------------------------------------------

const oakhavenRef = 'TAR-2026-0121';
const oakhavenSubject = 'Submission: Oakhaven Foods, Madison WI';
const oakhavenReceived = '2026-12-29T13:34:00-06:00';
const oakhavenPrepared = '2026-12-29T13:45:00-06:00';
const oakhavenDocs = buildDocuments(oakhavenRef, 'MSG-7057', oakhavenSubject, oakhavenReceived, 3, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0121-Application.pdf',
    format: 'PDF',
    pageCount: 5,
    sizeLabel: '488 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0121-Schedule.xlsx',
    format: 'Excel',
    sizeLabel: '70 KB',
    parseStatus: 'parsed',
    statusNote: '1 location and 6 building fields mapped from broker layout',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: null,
    format: 'PDF',
    pageCount: null,
    sizeLabel: null,
    parseStatus: 'missing',
    statusNote: 'Not received. Covering note says loss runs will follow',
    attachmentIndex: null,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0121-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '80 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 3,
  },
]);

const oakhavenResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-29T13:46:00-06:00',
  summary:
    'Two live searches for Oakhaven Foods in Madison, WI returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Oakhaven Foods" Madison WI',
    '"3701 Packers Avenue" Madison WI food production',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'Nonprofit Staff Handbook template',
      url: 'https://workspacetemplates.com/templates/nonprofit-staff-handbook-docs',
      siteName: 'workspacetemplates.com',
      reason: 'Template page using Oakhaven Foods as a fictional example company; not a real business listing.',
    },
    {
      queryId: 'q1',
      title: 'CFS: Definition and Examples',
      url: 'https://glossary.moneymasterhq.com/term/cfs',
      siteName: 'glossary.moneymasterhq.com',
      reason: 'Finance glossary using Oakhaven Foods as a fictional example; not a real business listing.',
    },
    {
      queryId: 'q1',
      title: 'Oak Haven, Inc. dba Country Life Natural Foods',
      url: 'https://recallsapi.com/recalls/fda-F-1020-2016',
      siteName: 'recallsapi.com',
      reason: 'FDA recall for a different company in Michigan; the name and location do not match.',
    },
  ],
});

const oakhavenReport: PreparationReport = buildReport({
  preparedAt: '2026-12-29T13:47:00-06:00',
  summary:
    'Oakhaven Foods is a refrigerated soup and sauce manufacturer in Madison, Wisconsin, applying for property coverage on one location at $8.4M total insured value.\n\nThe application form and schedule agree on values and building details are complete. No claims history was received; the covering note says loss runs will follow. Five years of claims history issued within the last 90 days is missing from the packet, and a broker request for it is ready.\n\nExternal research found no verified public record of this business.',
  openItems: true,
});

const oakhavenLocations: LocationRecord[] = [
  {
    id: 'oakhaven-loc-1',
    label: 'Location 1',
    address: '3701 Packers Avenue',
    city: 'Madison',
    state: 'WI',
    zip: '53704',
    occupancy: 'Food production and cold storage',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 1999,
      sprinklered: true,
      areaSqFt: 56_000,
      roofAgeYears: 6,
    },
    values: values(4_700_000, 2_300_000, 1_400_000),
  },
];

export const oakhavenSubmission: Submission = {
  id: oakhavenRef,
  inboxMessageId: 'MSG-7057',
  subject: oakhavenSubject,
  businessName: 'Oakhaven Foods',
  broker: {
    name: 'Curtis Osei',
    firm: 'Lakeshore Brokerage',
    email: 'cosei@lakeshorebrokerage.com',
    phone: '(312) 555-0174',
  },
  industry: 'Food and beverage manufacturing',
  city: 'Madison',
  state: 'WI',
  stateName: 'Wisconsin',
  receivedAt: oakhavenReceived,
  status: 'in_review',
  readiness: 'needs_clarification',
  insuredValue: 8_400_000,
  locationCount: 1,
  headline: 'Refrigerated soup and sauce production, loss runs not received',
  documents: oakhavenDocs,
  overview: {
    legalName: 'Oakhaven Foods, Inc.',
    industry: 'Food and beverage manufacturing',
    entityType: 'C-corporation',
    yearFounded: 2003,
    annualRevenue: 19_600_000,
    employees: 92,
    operations:
      'Manufactures refrigerated soups, sauces, and dips for Midwest grocery chains. Two cooking lines, a blast chiller, and on-site cold storage. Ammonia refrigeration is serviced quarterly under a service contract.',
    locations: oakhavenLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'missing',
      note: 'No claims history was received. The covering note says loss runs will follow. Five years issued within 90 days is required before a decision.',
    }),
  },
  missingItems: [
    {
      id: 'oakhaven-claims-missing',
      kind: 'missing',
      title: 'Claims history not received',
      detail:
        'The packet has three attachments and no claims history. The covering note says five-year loss runs will follow. Tarnfield asks for five years of claims history issued within the last 90 days.',
      sources: [
        { documentId: `${oakhavenRef}-NOTE`, label: 'Covering note', locator: 'Paragraph 2' },
        { documentId: `${oakhavenRef}-AF`, label: 'Application form', locator: 'Section 8: Loss history, marked "See attached loss runs", p. 4' },
      ],
      brokerQuestion:
        'We did not receive a claims history with the packet. Please send five years of loss runs issued within the last 90 days. If there is no loss history, a signed no-loss letter covering the same five-year period is fine.',
    },
  ],
  conflicts: [],
  appetite: buildAppetite({ industry: 'Food and beverage manufacturing', stateName: 'Wisconsin', locations: oakhavenLocations }),
  research: oakhavenResearch,
  report: oakhavenReport,
  audit: buildSeedAudit({
    ref: oakhavenRef,
    docs: oakhavenDocs,
    receivedAt: oakhavenReceived,
    preparedAt: oakhavenPrepared,
    brokerName: 'Curtis Osei',
    brokerFirm: 'Lakeshore Brokerage',
    attachmentCount: 3,
    preparationDetail: '3 of 4 expected documents parsed. Claims history not received and added to the broker request.',
    research: oakhavenResearch,
    report: oakhavenReport,
  }),
};

// ---------------------------------------------------------------------------
// 6. TAR-2026-0118 Marlowe Paper & Packaging
// Stale claims history (138 days old). Awaiting broker.
// ---------------------------------------------------------------------------

const marloweRef = 'TAR-2026-0118';
const marloweSubject = 'Submission: Marlowe Paper & Packaging, Bethlehem PA';
const marloweReceived = '2026-12-28T11:20:00-06:00';
const marlowePrepared = '2026-12-28T11:31:00-06:00';
const marloweDocs = buildDocuments(marloweRef, 'MSG-7041', marloweSubject, marloweReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0118-Application.pdf',
    format: 'PDF',
    pageCount: 4,
    sizeLabel: '430 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0118-Schedule.xlsx',
    format: 'Excel',
    sizeLabel: '68 KB',
    parseStatus: 'parsed',
    statusNote: '1 location and 6 building fields mapped from broker layout',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0118-LossRuns.pdf',
    format: 'PDF',
    pageCount: 13,
    sizeLabel: '1.0 MB',
    parseStatus: 'stale',
    statusNote: 'Issued Aug 14, 2026. 138 days old at review',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0118-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '76 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const marloweResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-28T11:32:00-06:00',
  summary:
    'Two live searches for Marlowe Paper & Packaging in Bethlehem, PA returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Marlowe Paper & Packaging" Bethlehem PA',
    '"2245 Schoenersville Road" Bethlehem PA packaging',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'Marlow Packaging Ltd.',
      url: 'https://marlowpackaging.com/about-us',
      siteName: 'marlowpackaging.com',
      reason: 'UK packaging company with a similar name; not in Bethlehem and no shared domain or address.',
    },
    {
      queryId: 'q1',
      title: 'My Custom Packaging, Bethlehem PA',
      url: 'https://mycustompackaging.us/locations/pennsylvania/bethlehem-pa',
      siteName: 'mycustompackaging.us',
      reason: 'Packaging broker located in Bethlehem, but a different business name and no shared address.',
    },
    {
      queryId: 'q1',
      title: 'Liberty Hardware Packaging LLC',
      url: 'https://linkedin.com/company/liberty-hardware-packaging-llc',
      siteName: 'linkedin.com',
      reason: 'Different business name; no shared address, phone, or domain.',
    },
  ],
});

const marloweReport: PreparationReport = buildReport({
  preparedAt: '2026-12-28T11:33:00-06:00',
  summary:
    'Marlowe Paper & Packaging is a corrugated box converter in Bethlehem, Pennsylvania, applying for property coverage on one location at $7.85M total insured value.\n\nThe application form and schedule agree on values and building details are complete. The loss runs on file were issued Aug 14, 2026 and are 138 days old, outside the 90-day rule, so they are treated as missing until refreshed. The broker has already been asked for updated loss runs.\n\nExternal research found no verified public record of this business.',
  openItems: true,
});

const marloweLocations: LocationRecord[] = [
  {
    id: 'marlowe-loc-1',
    label: 'Location 1',
    address: '2245 Schoenersville Road',
    city: 'Bethlehem',
    state: 'PA',
    zip: '18017',
    occupancy: 'Corrugated box converting and finished goods warehouse',
    building: {
      construction: 'Steel frame, protected',
      stories: 1,
      yearBuilt: 1986,
      sprinklered: true,
      areaSqFt: 64_000,
      roofAgeYears: 12,
    },
    values: values(4_300_000, 2_250_000, 1_300_000),
  },
];

export const marloweSubmission: Submission = {
  id: marloweRef,
  inboxMessageId: 'MSG-7041',
  subject: marloweSubject,
  businessName: 'Marlowe Paper & Packaging',
  broker: {
    name: 'Nolan Brackett',
    firm: 'Brackett Commercial Group',
    email: 'nbrackett@brackettcommercial.com',
    phone: '(717) 555-0136',
  },
  industry: 'Paper and packaging converting',
  city: 'Bethlehem',
  state: 'PA',
  stateName: 'Pennsylvania',
  receivedAt: marloweReceived,
  status: 'awaiting_broker',
  readiness: 'needs_clarification',
  insuredValue: 7_850_000,
  locationCount: 1,
  headline: 'Corrugated box converting plant, loss runs stale',
  documents: marloweDocs,
  overview: {
    legalName: 'Marlowe Paper & Packaging, Inc.',
    industry: 'Paper and packaging converting',
    entityType: 'S-corporation',
    yearFounded: 1982,
    annualRevenue: 16_900_000,
    employees: 71,
    operations:
      'Converts linerboard into corrugated shipping containers for food and e-commerce customers. The corrugator, flexo printers, and finished goods warehouse share one building. No chemical pulping happens on site.',
    locations: marloweLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'stale',
      issueDate: '2026-08-14T09:00:00-06:00',
      periodStart: '2021-07-01T12:00:00-06:00',
      periodEnd: '2026-06-30T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 3,
      openClaims: 1,
      items: [
        { id: 'marlowe-c1', dateOfLoss: '2022-03-14T12:00:00-05:00', cause: 'Machine guarding injury', status: 'closed', totalIncurred: 42_000 },
        { id: 'marlowe-c2', dateOfLoss: '2024-11-02T12:00:00-05:00', cause: 'Pallet rack collapse', status: 'closed', totalIncurred: 51_400 },
        { id: 'marlowe-c3', dateOfLoss: '2026-05-21T12:00:00-05:00', cause: 'Corrugator fire, small', status: 'open', totalIncurred: 25_000 },
      ],
      note: 'Five years of loss runs, but issued Aug 14, 2026. At review the report is 138 days old, outside the 90-day rule.',
    }),
  },
  missingItems: [
    {
      id: 'marlowe-claims-stale',
      kind: 'stale',
      title: 'Claims history is stale (138 days old)',
      detail:
        'Loss runs were issued Aug 14, 2026. Tarnfield asks for claims history issued within the last 90 days, so this report is treated as missing until refreshed. It also covers through Jun 30, 2026, so losses in the last six months are not shown.',
      sources: [
        { documentId: `${marloweRef}-CLM`, label: 'Claims history', locator: 'Issue date and policy period, p. 1' },
        { documentId: `${marloweRef}-NOTE`, label: 'Covering note', locator: 'Paragraph 2' },
      ],
      brokerQuestion:
        'The claims history we received was issued on August 14, 2026, which is 138 days old. Our guideline asks for loss runs issued within the last 90 days. Please send refreshed five-year loss runs issued within the last 90 days, including any losses since June 30, 2026.',
    },
  ],
  conflicts: [],
  appetite: buildAppetite({ industry: 'Paper and packaging converting', stateName: 'Pennsylvania', locations: marloweLocations }),
  research: marloweResearch,
  report: marloweReport,
  audit: buildSeedAudit({
    ref: marloweRef,
    docs: marloweDocs,
    receivedAt: marloweReceived,
    preparedAt: marlowePrepared,
    brokerName: 'Nolan Brackett',
    brokerFirm: 'Brackett Commercial Group',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed. Claims history flagged as stale at 138 days and added to the broker request.',
    research: marloweResearch,
    report: marloweReport,
    clarification: {
      at: '2026-12-29T10:15:00-06:00',
      title: 'Clarification requested from broker',
      detail:
        'Underwriting assistant requested refreshed five-year claims history issued within the last 90 days through the shared inbox thread. Status set to awaiting broker. No reply yet.',
    },
  }),
};

// ---------------------------------------------------------------------------
// 7. TAR-2026-0120 Calderon Cold Storage & Distribution
// Decision-ready, Senior Underwriter authority, 4.7% loss review flag.
// ---------------------------------------------------------------------------

const calderonRef = 'TAR-2026-0120';
const calderonSubject = 'Submission: Calderon Cold Storage & Distribution, Aurora CO';
const calderonReceived = '2026-12-29T09:55:00-06:00';
const calderonPrepared = '2026-12-29T10:07:00-06:00';
const calderonDocs = buildDocuments(calderonRef, 'MSG-7052', calderonSubject, calderonReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0120-Application.pdf',
    format: 'PDF',
    pageCount: 6,
    sizeLabel: '610 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0120-ScheduleOfLocations.xlsx',
    format: 'Excel',
    sizeLabel: '118 KB',
    parseStatus: 'parsed',
    statusNote: '3 locations and 18 building fields mapped from broker layout',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0120-LossRuns.pdf',
    format: 'PDF',
    pageCount: 18,
    sizeLabel: '1.6 MB',
    parseStatus: 'parsed',
    statusNote: 'Loss runs issued Nov 20, 2026',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0120-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '92 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const calderonResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-29T10:08:00-06:00',
  summary:
    'Two live searches for Calderon Cold Storage & Distribution in Aurora, CO returned no result that matched both the business name and a location anchor. Three near matches were rejected and are listed below.',
  queries: [
    '"Calderon Cold Storage" Aurora CO',
    '"14501 East 39th Avenue" Aurora CO cold storage',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'Karis Cold Storage',
      url: 'https://www.carltonelectric.com/portfolio/karis-cold-storage/',
      siteName: 'carltonelectric.com',
      reason: 'Project page for a different cold storage company in Aurora; no Calderon name match.',
    },
    {
      queryId: 'q1',
      title: 'United Natural Foods, ARCO Cold Storage Construction',
      url: 'https://arcodb.com/projects/united-natural-foods/',
      siteName: 'arcodb.com',
      reason: 'Construction project page for a different Aurora warehouse; no Calderon name or address match.',
    },
    {
      queryId: 'q1',
      title: 'Vertical Cold Storage',
      url: 'https://verticalcold.com/about',
      siteName: 'verticalcold.com',
      reason: 'Different cold storage company with no Aurora address or Calderon name match.',
    },
  ],
});

const calderonReport: PreparationReport = buildReport({
  preparedAt: '2026-12-29T10:10:00-06:00',
  summary:
    'Calderon Cold Storage & Distribution is a temperature-controlled warehouse and distribution operator with three Colorado locations, applying for property coverage at $24.6M total insured value.\n\nThe packet is complete and the values agree. The industry, building types, and state fall within the demo appetite guide. Five-year loss runs issued Nov 20, 2026 list four closed claims totaling $1,145,000, which is 4.7% of total insured value. That figure is above the demo 4% loss review flag, which is shown as a neutral signal for the reviewer.\n\nExternal research found no verified public record of this business.',
});

const calderonLocations: LocationRecord[] = [
  {
    id: 'calderon-loc-1',
    label: 'Location 1',
    address: '14501 East 39th Avenue',
    city: 'Aurora',
    state: 'CO',
    zip: '80011',
    occupancy: 'Cold storage warehouse, freezer and cooler',
    building: {
      construction: 'Fire-resistive',
      stories: 2,
      yearBuilt: 1998,
      sprinklered: true,
      areaSqFt: 142_000,
      roofAgeYears: 14,
    },
    values: values(8_900_000, 3_800_000, 4_300_000),
  },
  {
    id: 'calderon-loc-2',
    label: 'Location 2',
    address: '5100 York Street',
    city: 'Denver',
    state: 'CO',
    zip: '80216',
    occupancy: 'Refrigerated cross-dock and staging',
    building: {
      construction: 'Concrete tilt-up',
      stories: 1,
      yearBuilt: 2006,
      sprinklered: true,
      areaSqFt: 54_000,
      roofAgeYears: 11,
    },
    values: values(2_600_000, 1_100_000, 900_000),
  },
  {
    id: 'calderon-loc-3',
    label: 'Location 3',
    address: '2875 Janitell Road',
    city: 'Colorado Springs',
    state: 'CO',
    zip: '80906',
    occupancy: 'Refrigerated depot and offices',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 2012,
      sprinklered: true,
      areaSqFt: 26_000,
      roofAgeYears: 9,
    },
    values: values(1_450_000, 850_000, 700_000),
  },
];

export const calderonSubmission: Submission = {
  id: calderonRef,
  inboxMessageId: 'MSG-7052',
  subject: calderonSubject,
  businessName: 'Calderon Cold Storage & Distribution',
  broker: {
    name: 'Hannah Lindqvist',
    firm: 'Front Range Commercial Brokers',
    email: 'hlindqvist@frontrangebrokers.com',
    phone: '(303) 555-0151',
  },
  industry: 'Wholesale distribution',
  city: 'Aurora',
  state: 'CO',
  stateName: 'Colorado',
  receivedAt: calderonReceived,
  status: 'new',
  readiness: 'ready',
  insuredValue: 24_600_000,
  locationCount: 3,
  headline: 'Frozen and refrigerated distribution, three locations, adverse loss history',
  documents: calderonDocs,
  overview: {
    legalName: 'Calderon Cold Storage & Distribution, Inc.',
    industry: 'Wholesale distribution',
    entityType: 'C-corporation',
    yearFounded: 1994,
    annualRevenue: 41_500_000,
    employees: 168,
    operations:
      'Temperature-controlled warehousing and regional distribution for frozen foods, dairy, and produce. Three Colorado facilities with ammonia refrigeration, dock operations, and a mixed fleet of refrigerated trailers.',
    locations: calderonLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'current',
      issueDate: '2026-11-20T09:00:00-06:00',
      periodStart: '2021-11-01T12:00:00-06:00',
      periodEnd: '2026-10-31T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 4,
      openClaims: 0,
      items: [
        { id: 'calderon-c1', dateOfLoss: '2022-06-18T12:00:00-06:00', cause: 'Hailstorm damaged roof membrane and rooftop condensers', status: 'closed', totalIncurred: 391_000 },
        { id: 'calderon-c2', dateOfLoss: '2022-12-09T12:00:00-06:00', cause: 'Sprinkler pipe failure in ambient warehouse', status: 'closed', totalIncurred: 238_000 },
        { id: 'calderon-c3', dateOfLoss: '2024-03-27T12:00:00-06:00', cause: 'Freezer floor heave damaged racking and product', status: 'closed', totalIncurred: 421_000 },
        { id: 'calderon-c4', dateOfLoss: '2025-08-14T12:00:00-06:00', cause: 'Compressor failure, product spoilage at Aurora hub', status: 'closed', totalIncurred: 95_000 },
      ],
      note: 'Current five-year loss runs issued Nov 20, 2026 (40 days old). Four closed claims totaling $1,145,000, equal to 4.7% of total insured value.',
    }),
  },
  missingItems: [],
  conflicts: [],
  appetite: buildAppetite({ industry: 'Wholesale distribution', stateName: 'Colorado', locations: calderonLocations }),
  research: calderonResearch,
  report: calderonReport,
  audit: buildSeedAudit({
    ref: calderonRef,
    docs: calderonDocs,
    receivedAt: calderonReceived,
    preparedAt: calderonPrepared,
    brokerName: 'Hannah Lindqvist',
    brokerFirm: 'Front Range Commercial Brokers',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed. Three locations mapped, five-year loss run total calculated at 4.7% of insured value, and the loss review flag noted.',
    research: calderonResearch,
    report: calderonReport,
  }),
};

// ---------------------------------------------------------------------------
// 8. TAR-2026-0119 Lakemont Precision Components
// Large, clean submission above $50M. Routes to Chief Underwriting Officer.
// ---------------------------------------------------------------------------

const lakemontRef = 'TAR-2026-0119';
const lakemontSubject = 'Submission: Lakemont Precision Components, Erie PA';
const lakemontReceived = '2026-12-28T14:08:00-06:00';
const lakemontPrepared = '2026-12-28T14:22:00-06:00';
const lakemontDocs = buildDocuments(lakemontRef, 'MSG-7046', lakemontSubject, lakemontReceived, 4, [
  {
    kind: 'application',
    kindLabel: 'Application form',
    name: 'TAR-2026-0119-Application.pdf',
    format: 'PDF',
    pageCount: 7,
    sizeLabel: '734 KB',
    parseStatus: 'parsed',
    statusNote: 'Standard application form parsed',
    attachmentIndex: 1,
  },
  {
    kind: 'schedule',
    kindLabel: 'Schedule of locations and values',
    name: 'TAR-2026-0119-PropertySchedule.xlsx',
    format: 'Excel',
    sizeLabel: '142 KB',
    parseStatus: 'parsed',
    statusNote: '4 locations and 24 building fields mapped from broker layout',
    attachmentIndex: 2,
  },
  {
    kind: 'claims',
    kindLabel: 'Claims history',
    name: 'TAR-2026-0119-LossRuns.pdf',
    format: 'PDF',
    pageCount: 16,
    sizeLabel: '1.5 MB',
    parseStatus: 'parsed',
    statusNote: 'Loss runs issued Dec 3, 2026',
    attachmentIndex: 3,
  },
  {
    kind: 'cover',
    kindLabel: 'Covering note',
    name: 'TAR-2026-0119-CoveringNote.pdf',
    format: 'PDF',
    pageCount: 1,
    sizeLabel: '104 KB',
    parseStatus: 'parsed',
    statusNote: 'Covering note parsed',
    attachmentIndex: 4,
  },
]);

const lakemontResearch: BusinessResearch = buildNoMatchResearch({
  searchedAt: '2026-12-28T14:23:00-06:00',
  summary:
    'Two live searches for Lakemont Precision Components in Erie, PA returned no result that matched both the business name and a location anchor. Four near matches were rejected and are listed below.',
  queries: [
    '"Lakemont Precision Components" Erie PA',
    '"2401 West 12th Street" Erie PA machining',
  ],
  rejected: [
    {
      queryId: 'q1',
      title: 'Erie Plating Company',
      url: 'https://erieplating.com/about',
      siteName: 'erieplating.com',
      reason: 'Erie metal finisher with a different business name; no shared address, phone, or domain.',
    },
    {
      queryId: 'q1',
      title: 'LAMJEN',
      url: 'https://lamjen.com/about',
      siteName: 'lamjen.com',
      reason: 'Erie machine shop with a different business name; no shared address, phone, or domain.',
    },
    {
      queryId: 'q1',
      title: 'Integrated Machine Co., Inc.',
      url: 'https://linkedin.com/company/integrated-machine-co-inc',
      siteName: 'linkedin.com',
      reason: 'Different Erie-area machine shop; no shared address, phone, or domain.',
    },
    {
      queryId: 'q1',
      title: 'McShane Metal Products',
      url: 'https://mcshanemetalproducts.com/about-us',
      siteName: 'mcshanemetalproducts.com',
      reason: 'Different business name; no shared address, phone, or domain.',
    },
  ],
});

const lakemontReport: PreparationReport = buildReport({
  preparedAt: '2026-12-28T14:24:00-06:00',
  summary:
    'Lakemont Precision Components is a precision machining company with four Pennsylvania locations, applying for property coverage at $62.4M total insured value.\n\nThe packet is complete and the values agree across all four locations. The industry, building types, and state fall within the demo appetite guide. Five-year loss runs issued Dec 3, 2026 list one closed claim of $38,600. Insured value above $50M places the file with the Chief Underwriting Officer under the authority ladder.\n\nExternal research found no verified public record of this business.',
});

const lakemontLocations: LocationRecord[] = [
  {
    id: 'lakemont-loc-1',
    label: 'Location 1',
    address: '2401 West 12th Street',
    city: 'Erie',
    state: 'PA',
    zip: '16505',
    occupancy: 'Precision machining and assembly',
    building: {
      construction: 'Fire-resistive',
      stories: 2,
      yearBuilt: 1991,
      sprinklered: true,
      areaSqFt: 186_000,
      roofAgeYears: 9,
    },
    values: values(15_200_000, 9_300_000, 6_600_000),
  },
  {
    id: 'lakemont-loc-2',
    label: 'Location 2',
    address: '2810 Bacon Street',
    city: 'Erie',
    state: 'PA',
    zip: '16511',
    occupancy: 'Surface finishing and quality lab',
    building: {
      construction: 'Masonry, protected',
      stories: 1,
      yearBuilt: 1987,
      sprinklered: true,
      areaSqFt: 74_000,
      roofAgeYears: 12,
    },
    values: values(5_200_000, 2_900_000, 1_900_000),
  },
  {
    id: 'lakemont-loc-3',
    label: 'Location 3',
    address: '118 East Main Street',
    city: 'Corry',
    state: 'PA',
    zip: '16407',
    occupancy: 'CNC machining',
    building: {
      construction: 'Steel frame, protected',
      stories: 1,
      yearBuilt: 2004,
      sprinklered: true,
      areaSqFt: 96_000,
      roofAgeYears: 6,
    },
    values: values(6_400_000, 4_100_000, 2_500_000),
  },
  {
    id: 'lakemont-loc-4',
    label: 'Location 4',
    address: '900 River Avenue',
    city: 'Pittsburgh',
    state: 'PA',
    zip: '15212',
    occupancy: 'Warehouse and regional office',
    building: {
      construction: 'Concrete tilt-up',
      stories: 1,
      yearBuilt: 2015,
      sprinklered: true,
      areaSqFt: 62_000,
      roofAgeYears: 8,
    },
    values: values(3_400_000, 2_800_000, 2_100_000),
  },
];

export const lakemontSubmission: Submission = {
  id: lakemontRef,
  inboxMessageId: 'MSG-7046',
  subject: lakemontSubject,
  businessName: 'Lakemont Precision Components',
  broker: {
    name: 'Devon Ashby',
    firm: 'Ashby & Pell Risk Advisors',
    email: 'dashby@ashbypell.com',
    phone: '(412) 555-0193',
  },
  industry: 'Metal fabrication and machine shops',
  city: 'Erie',
  state: 'PA',
  stateName: 'Pennsylvania',
  receivedAt: lakemontReceived,
  status: 'in_review',
  readiness: 'ready',
  insuredValue: 62_400_000,
  locationCount: 4,
  headline: 'Precision components for aerospace and energy, four Pennsylvania locations',
  documents: lakemontDocs,
  overview: {
    legalName: 'Lakemont Precision Components, Inc.',
    industry: 'Metal fabrication and machine shops',
    entityType: 'C-corporation',
    yearFounded: 1976,
    annualRevenue: 96_800_000,
    employees: 412,
    operations:
      'Precision-machined components for aerospace, power generation, and medical equipment customers. Four Pennsylvania sites cover machining, finishing, metrology, and warehousing. Coolant and lubricant storage is secondary and kept in rated cabinets.',
    locations: lakemontLocations,
    valueSource: 'Application form and schedule agree (total insured value)',
    claims: buildClaims({
      status: 'current',
      issueDate: '2026-12-03T09:00:00-06:00',
      periodStart: '2021-12-01T12:00:00-06:00',
      periodEnd: '2026-11-30T12:00:00-06:00',
      yearsProvided: 5,
      claimCount: 1,
      openClaims: 0,
      items: [
        { id: 'lakemont-c1', dateOfLoss: '2023-10-05T12:00:00-05:00', cause: 'Coolant line leak damaged CNC control cabinet', status: 'closed', totalIncurred: 38_600 },
      ],
      note: 'Five-year loss runs, issued Dec 3, 2026 (27 days old). One closed claim; no losses in the last three years.',
    }),
  },
  missingItems: [],
  conflicts: [],
  appetite: buildAppetite({ industry: 'Metal fabrication and machine shops', stateName: 'Pennsylvania', locations: lakemontLocations }),
  research: lakemontResearch,
  report: lakemontReport,
  audit: buildSeedAudit({
    ref: lakemontRef,
    docs: lakemontDocs,
    receivedAt: lakemontReceived,
    preparedAt: lakemontPrepared,
    brokerName: 'Devon Ashby',
    brokerFirm: 'Ashby & Pell Risk Advisors',
    attachmentCount: 4,
    preparationDetail: '4 of 4 documents parsed. Four locations mapped, values reconciled at $62.4M, and the file routed to Chief Underwriting Officer authority by insured value.',
    research: lakemontResearch,
    report: lakemontReport,
  }),
};

/** All demo submissions, newest received first. */
export const SUBMISSIONS: Submission[] = [
  sablePalmSubmission,
  halsteadSubmission,
  sycamoreSaltSubmission,
  wrenHollisSubmission,
  oakhavenSubmission,
  calderonSubmission,
  lakemontSubmission,
  marloweSubmission,
];
