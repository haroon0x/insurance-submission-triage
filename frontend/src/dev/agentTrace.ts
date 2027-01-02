import type { BusinessResearch, ClaimsSummary, LocationRecord, Submission } from '../data/types';
import { AUTHORITY_LABEL, AUTHORITY_LIMIT, routingForSubmission } from '../lib/authority';
import {
  buildCheckSummary,
  countOpenItems,
  hasMissingBuildingDetails,
  missingBuildingFields,
  parsedDocumentCount,
} from '../lib/checks';
import { formatCurrency, formatDate, formatNumber, pluralize } from '../lib/format';
import { REPORT_BLOCK_TYPES, reportBlockSummary } from '../lib/report';
import { researchHeadline } from '../lib/research';

/**
 * Dev-only trace contract. This module and the drawer that renders it exist only under
 * `pnpm dev` and are left out of production builds. Nothing here is part of Submission.
 */
export type AgentTraceStepId = 'intake' | 'extraction' | 'research' | 'report' | 'checks';
export type AgentTraceStepKind = 'code' | 'llm';

export interface AgentTraceMessage {
  role: 'system' | 'user';
  content: string;
}

export interface AgentTraceToolCall {
  name: string;
  arguments: string;
  result: string;
}

export interface AgentTraceStep {
  id: AgentTraceStepId;
  kind: AgentTraceStepKind;
  title: string;
  summary: string;
  at: string;
  /** LLM steps: messages sent to the model. */
  messages?: AgentTraceMessage[];
  /** Tool results returned to the model during the step. */
  toolCalls?: AgentTraceToolCall[];
  /** Code steps: input data. */
  input?: string;
  /** LLM steps: raw model completion text. */
  rawOutput?: string;
  /** Parsed result for LLM steps, or output data for code steps. */
  result: string;
}

export interface AgentTrace {
  submissionId: string;
  savedAt: string;
  notice: string;
  noticeDetail: string;
  providerLabel: string;
  modelLabel: string;
  steps: AgentTraceStep[];
}

export const TRACE_NOTICE = 'Saved demo trace, not a live model run.';
export const TRACE_NOTICE_DETAIL =
  'Reconstructed from demo data. Dev only; not in production builds.';
export const TRACE_PROVIDER_LABEL = 'Not connected in this demo';
export const TRACE_MODEL_LABEL = 'No model selected in this demo';

export const EXTRACTION_SYSTEM_PROMPT = `You extract facts from commercial insurance broker submissions for a human underwriter.

Rules:
- Read only the supplied documents. Do not use outside knowledge.
- Copy values exactly as they appear. Use null for any field that is not present and list it under missing_fields.
- When two documents disagree, record both figures in conflicts. Never choose one.
- Never recommend, suggest, approve, decline, quote, or refer.
- Return only JSON that matches the requested shape.`;

export const RESEARCH_SYSTEM_PROMPT = `You verify public web search results for a commercial insurance submission.

Rules:
- A result is a finding only when it matches both the business name and at least one location anchor from the packet: city and state, street address, phone, or an owned domain.
- Reject directory pages, category pages, sitemaps, and companies that share only a word or a surname. List every rejected near match with a short reason.
- Use the search tool for each query. Base the answer only on the tool results.
- External research never changes submission facts and never triggers a decision, referral, or routing change.
- Never recommend, suggest, approve, decline, quote, or refer.
- Return only JSON that matches the requested shape.`;

export const REPORT_SYSTEM_PROMPT = `You prepare a submission report for a human underwriter.

Rules:
- Allowed block types: summary, extracted_facts, business_context, appetite, conflicts, open_items.
- Choose which blocks appear and in what order. summary, extracted_facts, business_context, and appetite are always present. Include conflicts only when the application form and schedule disagree. Include open_items when a missing or stale item is open.
- The summary block describes the file in plain text. It never grades the file, recommends an outcome, or points to a decision.
- Use the supplied facts, checks, routing, open items, conflicts, and research as they are. Do not change them.
- Never recommend, suggest, approve, decline, quote, or refer. The agent makes no decision.
- Return only JSON with this shape: { "blocks": [ ... ] }.`;

function fullAddress(location: LocationRecord): string {
  return `${location.address}, ${location.city}, ${location.state} ${location.zip}`;
}

function buildingLine(location: LocationRecord, missing: string): string {
  const building = location.building;
  const sprinklered = building.sprinklered === null ? missing : building.sprinklered ? 'Yes' : 'No';
  const area = building.areaSqFt === null ? missing : `${formatNumber(building.areaSqFt)} sq ft`;
  const roofAge = building.roofAgeYears === null ? missing : `${building.roofAgeYears} years`;
  return [
    `Construction: ${building.construction ?? missing}`,
    `Stories: ${building.stories ?? missing}`,
    `Year built: ${building.yearBuilt ?? missing}`,
    `Sprinklered: ${sprinklered}`,
    `Area: ${area}`,
    `Roof age: ${roofAge}`,
  ].join(' | ');
}

function applicationExcerpt(submission: Submission): string {
  const { overview, broker } = submission;
  const formTotal = submission.disputedFormValue ?? submission.insuredValue;
  const lines = [
    `Legal name: ${overview.legalName}`,
    `Industry: ${overview.industry}`,
    `Entity type: ${overview.entityType}`,
    `Year founded: ${overview.yearFounded}`,
    `Annual revenue: ${formatCurrency(overview.annualRevenue)}`,
    `Employees: ${overview.employees}`,
    `Operations: ${overview.operations}`,
    '',
    'Property locations:',
    ...overview.locations.map(
      (location) =>
        `- ${location.label}: ${fullAddress(location)}. Occupancy: ${location.occupancy}. ${buildingLine(location, 'not provided')}`,
    ),
    '',
    `Total insured value stated on this form: ${formatCurrency(formTotal)}`,
    'Claims history: marked "See attached loss runs."',
    '',
    `Broker: ${broker.name}, ${broker.firm}`,
  ];
  return lines.join('\n');
}

function scheduleExcerpt(submission: Submission): string {
  const { locations } = submission.overview;
  const lines: string[] = ['Broker schedule of locations and values', ''];
  for (const location of locations) {
    lines.push(`${location.label} | ${fullAddress(location)} | Occupancy: ${location.occupancy}`);
    lines.push(`  ${buildingLine(location, 'blank')}`);
    lines.push(
      `  Building: ${formatCurrency(location.values.building)} | Contents: ${formatCurrency(location.values.contents)} | Business income: ${formatCurrency(location.values.businessIncome)} | Total: ${formatCurrency(location.values.total)}`,
    );
    lines.push('');
  }
  const total = locations.reduce((sum, location) => sum + location.values.total, 0);
  lines.push(`Total insured value: ${formatCurrency(total)}`);
  return lines.join('\n');
}

function claimsExcerpt(submission: Submission, format: string, statusNote: string): string {
  const claims: ClaimsSummary = submission.overview.claims;
  const lines: string[] = [];
  if (format === 'Scan') lines.push('[Scanned document. Text read by OCR and vision.]');
  lines.push(statusNote);
  if (claims.status === 'missing' || !claims.issueDate) {
    lines.push('No claims history attached.');
    return lines.join('\n');
  }
  lines.push(`Issued: ${formatDate(claims.issueDate)}`);
  if (claims.periodStart && claims.periodEnd) {
    lines.push(`Policy period: ${formatDate(claims.periodStart)} to ${formatDate(claims.periodEnd)}`);
  }
  lines.push(`Years provided: ${claims.yearsProvided ?? 'not stated'}`);
  lines.push(`Claims reported: ${claims.claimCount ?? 0} total, ${claims.openClaims ?? 0} open`);
  lines.push(
    `Total incurred: ${claims.totalIncurred === null ? 'none listed' : formatCurrency(claims.totalIncurred)}`,
  );
  for (const item of claims.items) {
    lines.push(
      `- ${formatDate(item.dateOfLoss)} | ${item.cause} | ${item.status} | ${formatCurrency(item.totalIncurred)}`,
    );
  }
  return lines.join('\n');
}

function coverExcerpt(submission: Submission): string {
  const missing = submission.documents.filter((doc) => doc.parseStatus === 'missing');
  const lines = [
    `Covering note from ${submission.broker.name}, ${submission.broker.firm} <${submission.broker.email}>.`,
    `Subject: ${submission.subject}`,
  ];
  if (missing.length > 0) {
    lines.push(`Missing documents noted by the broker: ${missing.map((doc) => `${doc.kindLabel}: ${doc.statusNote}`).join(' ')}`);
  }
  return lines.join('\n');
}

function documentExcerpt(submission: Submission, kind: string, format: string, statusNote: string): string {
  switch (kind) {
    case 'application':
      return applicationExcerpt(submission);
    case 'schedule':
      return scheduleExcerpt(submission);
    case 'claims':
      return claimsExcerpt(submission, format, statusNote);
    case 'cover':
      return coverExcerpt(submission);
    default:
      return statusNote;
  }
}

function extractionUserPrompt(submission: Submission): string {
  const docs = submission.documents;
  const parsed = docs.filter((doc) => doc.parseStatus !== 'missing');
  const missing = docs.filter((doc) => doc.parseStatus === 'missing');
  const parts = parsed.map((doc, index) => {
    const pageText = doc.pageCount ? `, ${pluralize(doc.pageCount, 'page')}` : '';
    const heading = `### ${index + 1}. ${doc.kindLabel}: ${doc.name} (${doc.format}${pageText})`;
    const body = documentExcerpt(submission, doc.kind, doc.format, doc.statusNote);
    return `${heading}\n${body}`;
  });
  let prompt = `Extract the submission facts from the broker documents below.\n\n${parts.join('\n\n')}`;
  if (missing.length > 0) {
    prompt += `\n\nNot included in the packet:\n${missing.map((doc) => `- ${doc.kindLabel}: ${doc.statusNote}`).join('\n')}`;
  }
  return prompt;
}

function claimsPayload(claims: ClaimsSummary) {
  if (claims.status === 'missing') {
    return { received: false };
  }
  return {
    received: true,
    issue_date: claims.issueDate ? claims.issueDate.slice(0, 10) : null,
    period_start: claims.periodStart ? claims.periodStart.slice(0, 10) : null,
    period_end: claims.periodEnd ? claims.periodEnd.slice(0, 10) : null,
    years_provided: claims.yearsProvided,
    claim_count: claims.claimCount,
    open_claims: claims.openClaims,
    total_incurred: claims.totalIncurred,
    items: claims.items.map((item) => ({
      date_of_loss: item.dateOfLoss.slice(0, 10),
      cause: item.cause,
      status: item.status,
      total_incurred: item.totalIncurred,
    })),
  };
}

function extractionPayload(submission: Submission) {
  const { overview } = submission;
  const missingFields: string[] = [];
  for (const location of overview.locations) {
    const fields = missingBuildingFields(location);
    if (fields.length > 0) {
      missingFields.push(`${location.label} building details: ${fields.join(', ')}`);
    }
  }
  if (overview.claims.status === 'missing') {
    missingFields.push('Claims history: not received');
  }
  return {
    business: {
      legal_name: overview.legalName,
      industry: overview.industry,
      entity_type: overview.entityType,
      year_founded: overview.yearFounded,
      annual_revenue: overview.annualRevenue,
      employees: overview.employees,
      operations: overview.operations,
    },
    locations: overview.locations.map((location) => ({
      label: location.label,
      address: fullAddress(location),
      occupancy: location.occupancy,
      building: {
        construction: location.building.construction,
        stories: location.building.stories,
        year_built: location.building.yearBuilt,
        sprinklered: location.building.sprinklered,
        area_sq_ft: location.building.areaSqFt,
        roof_age_years: location.building.roofAgeYears,
      },
      values: {
        building: location.values.building,
        contents: location.values.contents,
        business_income: location.values.businessIncome,
        total: location.values.total,
      },
    })),
    claims: claimsPayload(overview.claims),
    conflicts: submission.conflicts.map((conflict) => ({
      field: conflict.field,
      application_form: conflict.form.value,
      schedule: conflict.schedule.value,
    })),
    missing_fields: missingFields,
  };
}

function researchPayload(research: BusinessResearch) {
  return {
    status: research.status,
    summary: research.summary,
    findings: research.findings.map((finding) => ({
      title: finding.title,
      url: finding.url,
      site_name: finding.siteName,
      accessed_at: finding.accessedAt,
      summary: finding.summary,
      matched_on: finding.matchedOn,
      ...(finding.conflictNote ? { conflict_note: finding.conflictNote } : {}),
    })),
    rejected: research.rejected.map((item) => ({
      title: item.title,
      url: item.url,
      site_name: item.siteName,
      reason: item.reason,
    })),
  };
}

function secondsSentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

function auditTime(submission: Submission, type: 'intake' | 'preparation' | 'research' | 'report'): string {
  const entry = submission.audit.find((item) => item.type === type);
  return entry?.at ?? submission.receivedAt;
}

function buildIntakeStep(submission: Submission): AgentTraceStep {
  const { broker, documents } = submission;
  const receivedFiles = documents.filter((doc) => doc.name !== null);
  const input = [
    'Channel: Mock Microsoft 365 shared inbox',
    `Message: ${submission.inboxMessageId}`,
    `From: ${broker.name} <${broker.email}>`,
    `Firm: ${broker.firm}`,
    `Subject: ${submission.subject}`,
    `Received: ${submission.receivedAt}`,
  ].join('\n');
  const documentLines = documents.map((doc, index) => {
    if (!doc.name) {
      return `${index + 1}. ${doc.kindLabel}: not received [${doc.parseStatus}]`;
    }
    const meta = [doc.format, doc.pageCount ? pluralize(doc.pageCount, 'page') : null].filter(Boolean).join(', ');
    return `${index + 1}. ${doc.kindLabel}: ${doc.name} (${meta}) [${doc.parseStatus}]`;
  });
  return {
    id: 'intake',
    kind: 'code',
    title: 'Intake',
    summary: `Grouped ${pluralize(receivedFiles.length, 'received file')} into one packet. No model call.`,
    at: auditTime(submission, 'intake'),
    input,
    result: `Documents in the packet:\n${documentLines.join('\n')}`,
  };
}

function buildExtractionStep(submission: Submission): AgentTraceStep {
  const { overview, documents } = submission;
  const parsedCount = parsedDocumentCount(documents);
  const readPhrase =
    parsedCount === documents.length
      ? `all ${pluralize(documents.length, 'document')}`
      : `${parsedCount} of ${pluralize(documents.length, 'expected document')}`;
  const missingLocations = overview.locations.filter((location) => missingBuildingFields(location).length > 0);
  const buildingText =
    missingLocations.length === 0
      ? `Building details complete for ${pluralize(overview.locations.length, 'location')}.`
      : `Building details missing at ${missingLocations.map((location) => location.label).join(', ')}.`;
  const claimsText =
    overview.claims.status === 'missing'
      ? 'No claims history received.'
      : overview.claims.issueDate
        ? `Claims history issued ${formatDate(overview.claims.issueDate)} mapped.`
        : 'Claims history mapped.';
  const conflictText =
    submission.conflicts.length > 0
      ? ` ${pluralize(submission.conflicts.length, 'form-versus-schedule conflict')} recorded.`
      : '';
  return {
    id: 'extraction',
    kind: 'llm',
    title: 'Extraction',
    summary: `Model read ${readPhrase}.`,
    at: auditTime(submission, 'preparation'),
    messages: [
      { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
      { role: 'user', content: extractionUserPrompt(submission) },
    ],
    rawOutput: JSON.stringify(extractionPayload(submission), null, 2),
    result: `Mapped ${pluralize(overview.locations.length, 'location')}. ${buildingText} ${claimsText}${conflictText}`,
  };
}

function buildResearchStep(submission: Submission): AgentTraceStep {
  const { research, overview } = submission;
  const addresses = overview.locations.map(fullAddress).join('; ');
  const userPrompt = [
    `Business: ${submission.businessName}`,
    `Legal name: ${overview.legalName}`,
    `Location: ${submission.city}, ${submission.stateName}`,
    `Street address anchors: ${addresses}`,
    '',
    'Run a live web search for the business name and for a street address. Verify each candidate against the business name and at least one location anchor. Return JSON only.',
  ].join('\n');
  const toolCalls: AgentTraceToolCall[] = research.queries.map((query) => {
    const rejected = research.rejected.filter((item) => item.queryId === query.id);
    const result =
      rejected.length === 0
        ? 'No results returned.'
        : rejected.map((item, index) => `${index + 1}. ${item.title} | ${item.siteName} | ${item.url}`).join('\n');
    return {
      name: 'search_web',
      arguments: JSON.stringify({ query: query.query }, null, 2),
      result,
    };
  });
  const result = [
    secondsSentence(researchHeadline(research)),
    `${pluralize(research.queries.length, 'search', 'searches')} run, ${pluralize(research.findings.length, 'verified source')} accepted, ${pluralize(research.rejected.length, 'near match')} rejected.`,
    'Kept as external context only; submission facts, checks, and routing are unchanged.',
  ].join(' ');
  return {
    id: 'research',
    kind: 'llm',
    title: 'Research',
    summary: `Ran ${pluralize(research.queries.length, 'live web search', 'live web searches')}. ${secondsSentence(researchHeadline(research))}`,
    at: auditTime(submission, 'research'),
    messages: [
      { role: 'system', content: RESEARCH_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    toolCalls,
    rawOutput: JSON.stringify(researchPayload(research), null, 2),
    result,
  };
}

function appetiteGuideStatus(submission: Submission): 'within' | 'exception' | 'unclear' {
  if (submission.appetite.some((finding) => finding.status === 'exception')) return 'exception';
  if (submission.appetite.some((finding) => finding.status === 'unclear')) return 'unclear';
  return 'within';
}

function buildReportStep(
  submission: Submission,
  checks: ReturnType<typeof buildCheckSummary>,
): AgentTraceStep {
  const routing = routingForSubmission(submission);
  const blocks = submission.report.blocks;
  const context = {
    submission: {
      reference: submission.id,
      received_at: submission.receivedAt,
      broker: `${submission.broker.name}, ${submission.broker.firm}`,
      subject: submission.subject,
    },
    extracted_facts: extractionPayload(submission),
    fixed_checks: checks.map((check) => ({
      id: check.id,
      label: check.label,
      state: check.state,
      detail: check.detail,
    })),
    routing: {
      insured_value: submission.insuredValue,
      value_authority: AUTHORITY_LABEL[routing.valueAuthority],
      required_authority: AUTHORITY_LABEL[routing.requiredAuthority],
      appetite_exception: routing.hasAppetiteException,
      appetite_status: appetiteGuideStatus(submission),
      readiness: submission.readiness,
      open_items: countOpenItems(submission),
    },
    open_items: submission.missingItems.map((item) => ({
      kind: item.kind,
      title: item.title,
      detail: item.detail,
      broker_question: item.brokerQuestion,
    })),
    conflicts: submission.conflicts.map((item) => ({
      field: item.field,
      application_form: item.form.value,
      schedule: item.schedule.value,
      difference: item.difference,
      note: item.note,
      broker_question: item.brokerQuestion,
    })),
    research: {
      provider: submission.research.provider,
      searched_at: submission.research.searchedAt,
      ...researchPayload(submission.research),
    },
    allowed_block_types: [...REPORT_BLOCK_TYPES],
  };
  return {
    id: 'report',
    kind: 'llm',
    title: 'Report',
    summary: `Ordered ${pluralize(blocks.length, 'report block')}. It made no decision.`,
    at: auditTime(submission, 'report'),
    messages: [
      { role: 'system', content: REPORT_SYSTEM_PROMPT },
      {
        role: 'user',
        content: `Prepare the submission report for a human underwriter from this context.\n\n${JSON.stringify(context, null, 2)}`,
      },
    ],
    rawOutput: JSON.stringify({ blocks }, null, 2),
    result: `Parsed ${pluralize(blocks.length, 'report block')}: ${reportBlockSummary(blocks)}.`,
  };
}

function buildChecksStep(
  submission: Submission,
  checks: ReturnType<typeof buildCheckSummary>,
): AgentTraceStep {
  const routing = routingForSubmission(submission);
  const openItems = countOpenItems(submission);
  const input = {
    submission: submission.id,
    insured_value: submission.insuredValue,
    industry: submission.industry,
    state: submission.stateName,
    claims_status: submission.overview.claims.status,
    claims_age_days: submission.overview.claims.ageDays,
    building_details_complete: !hasMissingBuildingDetails(submission),
    form_schedule_agree: submission.conflicts.length === 0,
    conflicts: submission.conflicts.length,
    missing_items: submission.missingItems.length,
    appetite_status: appetiteGuideStatus(submission),
  };
  const checkLines = checks.map((check) => `[${check.state}] ${check.label}: ${check.detail}`);
  const requiredNote = routing.hasAppetiteException ? ' (appetite exception, always referred)' : '';
  const readiness = submission.readiness === 'ready' ? 'Ready' : 'Needs clarification';
  const result = [
    'Fixed review checks',
    ...checkLines,
    '',
    'Authority and readiness',
    `Insured value: ${formatCurrency(submission.insuredValue)}`,
    `Value authority: ${AUTHORITY_LABEL[routing.valueAuthority]} (${AUTHORITY_LIMIT[routing.valueAuthority]})`,
    `Required authority: ${AUTHORITY_LABEL[routing.requiredAuthority]}${requiredNote}`,
    `Appetite exception: ${routing.hasAppetiteException ? 'Yes' : 'No'}`,
    `Readiness: ${readiness} (${pluralize(openItems, 'open item')})`,
  ].join('\n');
  return {
    id: 'checks',
    kind: 'code',
    title: 'Checks',
    summary: 'Computed the fixed checks, routing, and readiness. No model call.',
    at: auditTime(submission, 'report'),
    input: `Extracted facts and demo rules\n${JSON.stringify(input, null, 2)}`,
    result,
  };
}

export function buildAgentTrace(submission: Submission): AgentTrace {
  const checks = buildCheckSummary(submission);
  return {
    submissionId: submission.id,
    savedAt: submission.report.preparedAt,
    notice: TRACE_NOTICE,
    noticeDetail: TRACE_NOTICE_DETAIL,
    providerLabel: TRACE_PROVIDER_LABEL,
    modelLabel: TRACE_MODEL_LABEL,
    steps: [
      buildIntakeStep(submission),
      buildExtractionStep(submission),
      buildResearchStep(submission),
      buildReportStep(submission, checks),
      buildChecksStep(submission, checks),
    ],
  };
}
