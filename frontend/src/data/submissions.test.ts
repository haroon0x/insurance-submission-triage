import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from './submissions';
import type { Submission } from './types';
import { routingForSubmission, type AuthorityLevel } from '../lib/authority';
import { countOpenItems, hasMissingBuildingDetails, isDecisionReady, missingBuildingFields } from '../lib/checks';
import { daysBetween } from '../lib/format';
import { REPORT_BLOCK_TYPES, reportBlockSummary } from '../lib/report';
import { safeExternalUrl } from '../lib/research';

const IDS = {
  sable: 'TAR-2026-0125',
  halstead: 'TAR-2026-0124',
  sycamore: 'TAR-2026-0123',
  wren: 'TAR-2026-0122',
  oakhaven: 'TAR-2026-0121',
  calderon: 'TAR-2026-0120',
  lakemont: 'TAR-2026-0119',
  marlowe: 'TAR-2026-0118',
} as const;

function byId(id: string): Submission {
  const submission = SUBMISSIONS.find((item) => item.id === id);
  if (!submission) throw new Error(`Missing demo submission ${id}`);
  return submission;
}

function reportTypes(submission: Submission): string[] {
  return submission.report.blocks.map((block) => block.type);
}

function summaryBody(submission: Submission): string {
  const block = submission.report.blocks.find((item) => item.type === 'summary');
  return block && block.type === 'summary' ? block.body : '';
}

describe('demo submission data', () => {
  it('has eight packets in newest-first order with unique identifiers and consistent sources', () => {
    expect(SUBMISSIONS).toHaveLength(8);

    const ids = SUBMISSIONS.map((submission) => submission.id);
    expect(new Set(ids).size).toBe(8);
    expect(new Set(SUBMISSIONS.map((submission) => submission.inboxMessageId)).size).toBe(8);

    const receivedTimes = SUBMISSIONS.map((submission) => new Date(submission.receivedAt).getTime());
    expect(receivedTimes).toEqual([...receivedTimes].sort((a, b) => b - a));

    const allDocs = SUBMISSIONS.flatMap((submission) => submission.documents);
    expect(new Set(allDocs.map((doc) => doc.id)).size).toBe(allDocs.length);

    const allAuditIds = SUBMISSIONS.flatMap((submission) => submission.audit.map((entry) => entry.id));
    expect(new Set(allAuditIds).size).toBe(allAuditIds.length);

    const formats = new Set(allDocs.map((doc) => doc.format));
    expect(formats.has('PDF')).toBe(true);
    expect(formats.has('Excel')).toBe(true);
    expect(formats.has('Scan')).toBe(true);

    for (const submission of SUBMISSIONS) {
      expect(submission.documents.length).toBeGreaterThanOrEqual(4);
      expect(new Set(submission.documents.map((doc) => doc.kind)).size).toBe(4);
      expect(submission.locationCount).toBe(submission.overview.locations.length);
      expect(submission.broker.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
      expect(submission.report.blocks.length).toBeGreaterThan(0);
      expect(submission.report.blocks[0]?.type).toBe('summary');
      expect(submission.audit.length).toBeGreaterThan(0);

      for (const doc of submission.documents) {
        expect(doc.source.connector).toContain('Mock');
        expect(doc.source.messageId).toBe(submission.inboxMessageId);
        expect(doc.source.subject).toBe(submission.subject);
        if (doc.parseStatus === 'missing') {
          expect(doc.name).toBeNull();
          expect(doc.source.attachmentIndex).toBeNull();
        } else {
          expect(doc.name).toBeTruthy();
          expect(doc.source.attachmentIndex).not.toBeNull();
          expect(doc.source.attachmentIndex as number).toBeGreaterThanOrEqual(1);
          expect(doc.source.attachmentIndex as number).toBeLessThanOrEqual(doc.source.attachmentCount);
        }
      }
    }
  });

  it('keeps readiness, open items, and broker requests consistent', () => {
    for (const submission of SUBMISSIONS) {
      const openItems = submission.missingItems.length + submission.conflicts.length;
      expect(countOpenItems(submission)).toBe(openItems);
      expect(isDecisionReady(submission)).toBe(openItems === 0);
      expect(submission.readiness).toBe(openItems === 0 ? 'ready' : 'needs_clarification');
      expect(submission.readiness === 'ready').toBe(isDecisionReady(submission));

      for (const item of submission.missingItems) {
        expect(item.brokerQuestion.trim().length).toBeGreaterThan(20);
        expect(item.sources.length).toBeGreaterThan(0);
        expect(['missing', 'stale']).toContain(item.kind);
      }

      for (const conflict of submission.conflicts) {
        expect(conflict.brokerQuestion.trim().length).toBeGreaterThan(20);
        expect(conflict.form.value).not.toBe(conflict.schedule.value);
        expect(conflict.difference).toBeTruthy();
        expect(conflict.form.source.locator).toBeTruthy();
        expect(conflict.schedule.source.locator).toBeTruthy();
      }

      expect(submission.appetite.length).toBeGreaterThanOrEqual(3);
      for (const finding of submission.appetite) {
        expect(finding.finding.length).toBeGreaterThan(10);
        expect(finding.guideRef.label).toBeTruthy();
        expect(finding.guideRef.locator).toBeTruthy();
      }
    }
  });

  it('covers a clean decision-ready file up to $10M', () => {
    const halstead = byId(IDS.halstead);
    expect(halstead.readiness).toBe('ready');
    expect(halstead.insuredValue).toBeLessThanOrEqual(10_000_000);
    expect(routingForSubmission(halstead)).toEqual({
      valueAuthority: 'underwriter',
      requiredAuthority: 'underwriter',
      hasAppetiteException: false,
    });
    expect(reportTypes(halstead)).toEqual(['summary', 'extracted_facts', 'business_context', 'appetite']);
    expect(halstead.overview.claims.status).toBe('current');

    const cleanSmallFiles = SUBMISSIONS.filter(
      (submission) =>
        submission.readiness === 'ready' &&
        submission.insuredValue <= 10_000_000 &&
        !submission.appetite.some((finding) => finding.status === 'exception'),
    );
    expect(cleanSmallFiles.map((submission) => submission.id)).toContain(IDS.halstead);
  });

  it('covers missing building details', () => {
    const sycamore = byId(IDS.sycamore);
    expect(sycamore.readiness).toBe('needs_clarification');
    expect(hasMissingBuildingDetails(sycamore)).toBe(true);
    expect(sycamore.missingItems.some((item) => /building details/i.test(item.title))).toBe(true);
    expect(reportTypes(sycamore)).toContain('open_items');
    expect(reportTypes(sycamore)).not.toContain('conflicts');

    const missingLocations = sycamore.overview.locations.filter((location) => missingBuildingFields(location).length > 0);
    expect(missingLocations).toHaveLength(1);
    expect(missingLocations[0]?.label).toBe('Location 2');
    expect(missingBuildingFields(missingLocations[0]!)).toEqual(
      expect.arrayContaining(['construction class', 'number of stories', 'year built', 'sprinkler status', 'building area', 'roof age']),
    );

    const filesWithBuildingGaps = SUBMISSIONS.filter(hasMissingBuildingDetails);
    expect(filesWithBuildingGaps.map((submission) => submission.id)).toContain(IDS.sycamore);
  });

  it('covers a form versus schedule value conflict with both figures preserved', () => {
    const wren = byId(IDS.wren);
    expect(wren.readiness).toBe('needs_clarification');
    expect(wren.conflicts).toHaveLength(1);
    const conflict = wren.conflicts[0]!;
    expect(conflict.form.value).toBe('$4,200,000');
    expect(conflict.schedule.value).toBe('$4,900,000');
    expect(conflict.difference).toBe('$700,000');
    expect(wren.disputedFormValue).toBe(4_200_000);
    expect(wren.insuredValue).toBe(4_900_000);
    expect(reportTypes(wren)).toContain('conflicts');
    expect(reportTypes(wren)).not.toContain('open_items');
    // Both the form figure and the schedule figure need only Underwriter authority.
    expect(routingForSubmission(wren).requiredAuthority).toBe('underwriter');
  });

  it('covers missing claims history', () => {
    const oakhaven = byId(IDS.oakhaven);
    expect(oakhaven.readiness).toBe('needs_clarification');
    expect(oakhaven.overview.claims.status).toBe('missing');
    expect(oakhaven.overview.claims.issueDate).toBeNull();
    expect(oakhaven.missingItems.some((item) => /claims history/i.test(item.title))).toBe(true);
    const claimsDoc = oakhaven.documents.find((doc) => doc.kind === 'claims');
    expect(claimsDoc?.parseStatus).toBe('missing');
    expect(claimsDoc?.name).toBeNull();
    expect(reportTypes(oakhaven)).toContain('open_items');
    expect(reportTypes(oakhaven)).not.toContain('conflicts');
  });

  it('covers stale claims history older than 90 days', () => {
    const marlowe = byId(IDS.marlowe);
    expect(marlowe.readiness).toBe('needs_clarification');
    expect(marlowe.status).toBe('awaiting_broker');
    expect(marlowe.overview.claims.status).toBe('stale');
    expect(marlowe.overview.claims.ageDays).toBe(138);
    expect(marlowe.overview.claims.ageDays as number).toBeGreaterThan(90);
    expect(marlowe.overview.claims.issueDate).toBe('2026-08-14T09:00:00-06:00');
    expect(marlowe.missingItems).toHaveLength(1);
    expect(marlowe.missingItems[0]?.kind).toBe('stale');
    expect(marlowe.missingItems[0]?.title).toContain('138 days old');
    expect(reportTypes(marlowe)).toContain('open_items');

    const staleFiles = SUBMISSIONS.filter((submission) => submission.overview.claims.status === 'stale');
    expect(staleFiles.map((submission) => submission.id)).toContain(IDS.marlowe);
  });

  it('covers an appetite exception that must be referred whatever the value', () => {
    const sable = byId(IDS.sable);
    expect(sable.readiness).toBe('ready');
    expect(sable.insuredValue).toBe(5_900_000);
    expect(sable.appetite.some((finding) => finding.status === 'exception')).toBe(true);
    expect(routingForSubmission(sable)).toEqual({
      valueAuthority: 'underwriter',
      requiredAuthority: 'cuo',
      hasAppetiteException: true,
    });
    expect(reportTypes(sable)).not.toContain('conflicts');
    expect(reportTypes(sable)).not.toContain('open_items');
    expect(summaryBody(sable)).toContain('always referred to the Chief Underwriting Officer');

    const exceptionFiles = SUBMISSIONS.filter((submission) =>
      submission.appetite.some((finding) => finding.status === 'exception'),
    );
    expect(exceptionFiles.map((submission) => submission.id)).toEqual([IDS.sable]);
  });

  it('covers a senior-tier file above $10M up to $50M with a 4.7% loss signal', () => {
    const calderon = byId(IDS.calderon);
    expect(calderon.readiness).toBe('ready');
    expect(calderon.insuredValue).toBe(24_600_000);
    expect(routingForSubmission(calderon)).toEqual({
      valueAuthority: 'senior',
      requiredAuthority: 'senior',
      hasAppetiteException: false,
    });
    expect(summaryBody(calderon)).toContain('4.7%');
    expect(summaryBody(calderon)).not.toMatch(/recommend|decline|quote/i);
    expect(reportTypes(calderon)).not.toContain('conflicts');
    expect(reportTypes(calderon)).not.toContain('open_items');

    const claims = calderon.overview.claims;
    expect(claims.status).toBe('current');
    expect(claims.totalIncurred).toBe(1_145_000);
    expect(claims.claimCount).toBe(4);
    expect(claims.openClaims).toBe(0);
    const lossRatio = (claims.totalIncurred as number) / calderon.insuredValue;
    expect(lossRatio).toBeGreaterThan(0.04);
    expect(lossRatio).toBeLessThan(0.05);
    expect(claims.items).toHaveLength(4);
    expect(claims.items.every((claim) => claim.status === 'closed')).toBe(true);

    const seniorFiles = SUBMISSIONS.filter((submission) => routingForSubmission(submission).requiredAuthority === 'senior');
    expect(seniorFiles.map((submission) => submission.id)).toEqual([IDS.calderon]);
  });

  it('covers a CUO-tier file above $50M by value, without an appetite exception', () => {
    const lakemont = byId(IDS.lakemont);
    expect(lakemont.readiness).toBe('ready');
    expect(lakemont.insuredValue).toBe(62_400_000);
    expect(lakemont.insuredValue).toBeGreaterThan(50_000_000);
    expect(routingForSubmission(lakemont)).toEqual({
      valueAuthority: 'cuo',
      requiredAuthority: 'cuo',
      hasAppetiteException: false,
    });
    expect(summaryBody(lakemont)).toContain('Chief Underwriting Officer');
    expect(summaryBody(lakemont)).not.toMatch(/recommend|decline|quote/i);
    expect(lakemont.overview.locations).toHaveLength(4);

    const cuoByValue = SUBMISSIONS.filter(
      (submission) =>
        routingForSubmission(submission).requiredAuthority === 'cuo' &&
        !routingForSubmission(submission).hasAppetiteException,
    );
    expect(cuoByValue.map((submission) => submission.id)).toEqual([IDS.lakemont]);
  });

  it('applies the expected authority routing to every seeded submission', () => {
    const expected: Record<string, { value: AuthorityLevel; required: AuthorityLevel; exception: boolean }> = {
      [IDS.sable]: { value: 'underwriter', required: 'cuo', exception: true },
      [IDS.halstead]: { value: 'underwriter', required: 'underwriter', exception: false },
      [IDS.sycamore]: { value: 'underwriter', required: 'underwriter', exception: false },
      [IDS.wren]: { value: 'underwriter', required: 'underwriter', exception: false },
      [IDS.oakhaven]: { value: 'underwriter', required: 'underwriter', exception: false },
      [IDS.calderon]: { value: 'senior', required: 'senior', exception: false },
      [IDS.lakemont]: { value: 'cuo', required: 'cuo', exception: false },
      [IDS.marlowe]: { value: 'underwriter', required: 'underwriter', exception: false },
    };

    for (const submission of SUBMISSIONS) {
      const routing = routingForSubmission(submission);
      const row = expected[submission.id];
      expect(row, submission.id).toBeDefined();
      expect(routing.valueAuthority, submission.id).toBe(row?.value);
      expect(routing.requiredAuthority, submission.id).toBe(row?.required);
      expect(routing.hasAppetiteException, submission.id).toBe(row?.exception);
    }
  });

  it('keeps claims history status, age, and item totals aligned with the 90-day rule', () => {
    for (const submission of SUBMISSIONS) {
      const claims = submission.overview.claims;
      if (claims.status === 'missing') {
        expect(claims.issueDate, submission.id).toBeNull();
        expect(claims.ageDays, submission.id).toBeNull();
        expect(claims.items, submission.id).toEqual([]);
        expect(claims.totalIncurred, submission.id).toBeNull();
        expect(claims.claimCount, submission.id).toBeNull();
        expect(claims.openClaims, submission.id).toBeNull();
        continue;
      }

      expect(claims.issueDate, submission.id).not.toBeNull();
      expect(claims.ageDays, submission.id).toBe(daysBetween(claims.issueDate as string));
      expect(claims.items.length, submission.id).toBeGreaterThan(0);
      expect(claims.claimCount, submission.id).toBe(claims.items.length);
      expect(claims.openClaims, submission.id).toBe(claims.items.filter((claim) => claim.status === 'open').length);
      expect(claims.totalIncurred, submission.id).toBe(
        claims.items.reduce((sum, claim) => sum + claim.totalIncurred, 0),
      );

      if (claims.status === 'current') {
        expect(claims.ageDays as number, submission.id).toBeLessThanOrEqual(90);
      } else {
        expect(claims.ageDays as number, submission.id).toBeGreaterThan(90);
      }
    }
  });
});

describe('preparation report', () => {
  it('uses only the six trusted block types and includes the required blocks', () => {
    for (const submission of SUBMISSIONS) {
      const types = reportTypes(submission);
      expect(new Set(types).size, submission.id).toBe(types.length);
      for (const type of types) {
        expect(REPORT_BLOCK_TYPES, `${submission.id}: ${type}`).toContain(type);
      }
      const ids = submission.report.blocks.map((block) => block.id);
      expect(new Set(ids).size, submission.id).toBe(ids.length);
      expect(types[0], submission.id).toBe('summary');
      expect(types, submission.id).toContain('extracted_facts');
      expect(types, submission.id).toContain('business_context');
      expect(types, submission.id).toContain('appetite');
      expect(types.includes('conflicts'), submission.id).toBe(submission.conflicts.length > 0);
      expect(types.includes('open_items'), submission.id).toBe(submission.missingItems.length > 0);
      expect(reportBlockSummary(submission.report.blocks).split(', ')).toHaveLength(types.length);
    }
  });

  it('keeps summary text descriptive and free of decision language', () => {
    for (const submission of SUBMISSIONS) {
      const body = summaryBody(submission);
      expect(body.length, submission.id).toBeGreaterThan(80);
      expect(body, submission.id).not.toMatch(/\brecommend/i);
      expect(body, submission.id).not.toMatch(/\b(approve|approved|decline|declined|quote|quoted)\b/i);
    }
  });

  it('places report and research timestamps after the submission arrived', () => {
    for (const submission of SUBMISSIONS) {
      const researchAt = new Date(submission.research.searchedAt).getTime();
      const reportAt = new Date(submission.report.preparedAt).getTime();
      const receivedAt = new Date(submission.receivedAt).getTime();
      expect(researchAt, submission.id).toBeGreaterThan(receivedAt);
      expect(reportAt, submission.id).toBeGreaterThanOrEqual(researchAt);
    }
  });
});

describe('business research snapshot', () => {
  it('records a no-match result with queries and no unverified findings', () => {
    for (const submission of SUBMISSIONS) {
      const research = submission.research;
      expect(research.status, submission.id).toBe('no_verified_match');
      expect(research.findings, submission.id).toEqual([]);
      expect(research.provider.length, submission.id).toBeGreaterThan(0);
      expect(research.summary.length, submission.id).toBeGreaterThan(40);
      expect(research.queries.length, submission.id).toBeGreaterThanOrEqual(2);

      const queryIds = new Set(research.queries.map((query) => query.id));
      expect(queryIds.size, submission.id).toBe(research.queries.length);
      for (const query of research.queries) {
        expect(query.query.trim().length, submission.id).toBeGreaterThan(8);
        expect(query.note.trim().length, submission.id).toBeGreaterThan(8);
      }

      expect(research.rejected.length, submission.id).toBeGreaterThan(0);
      const rejectedIds = research.rejected.map((item) => item.id);
      expect(new Set(rejectedIds).size, submission.id).toBe(rejectedIds.length);
      for (const item of research.rejected) {
        expect(queryIds.has(item.queryId), `${submission.id}: ${item.title}`).toBe(true);
        expect(item.title.trim().length, submission.id).toBeGreaterThan(3);
        expect(item.siteName.trim().length, submission.id).toBeGreaterThan(3);
        expect(item.reason.trim().length, submission.id).toBeGreaterThan(15);
        expect(safeExternalUrl(item.url), `${submission.id}: ${item.url}`).not.toBeNull();
      }
    }
  });
});

describe('seed audit trail', () => {
  it('records intake, preparation, research, and report events in time order', () => {
    for (const submission of SUBMISSIONS) {
      const { audit, research } = submission;
      const types = audit.map((entry) => entry.type);
      expect(types.slice(0, 4), submission.id).toEqual(['intake', 'preparation', 'research', 'report']);
      expect(types, submission.id).not.toContain('decision');
      expect(audit.some((entry) => (entry.type as string) === 'recommendation'), submission.id).toBe(false);

      const times = audit.map((entry) => new Date(entry.at).getTime());
      expect(times, submission.id).toEqual([...times].sort((a, b) => a - b));
      expect(new Set(audit.map((entry) => entry.id)).size, submission.id).toBe(audit.length);

      const researchEntry = audit.find((entry) => entry.type === 'research');
      const expectedLogLength = research.queries.length + research.rejected.length;
      expect(researchEntry?.researchLog, submission.id).toHaveLength(expectedLogLength);
      for (const query of research.queries) {
        expect(researchEntry?.researchLog?.some((line) => line.includes(query.query)), submission.id).toBe(true);
      }
      for (const rejected of research.rejected) {
        expect(researchEntry?.researchLog?.some((line) => line.includes(rejected.url)), submission.id).toBe(true);
      }

      const reportEntry = audit.find((entry) => entry.type === 'report');
      expect(reportEntry?.detail, submission.id).toContain(reportBlockSummary(submission.report.blocks));
      expect(reportEntry?.detail, submission.id).toContain('no decision');
      expect(reportEntry?.infoUsed?.some((line) => line.includes('Business context')), submission.id).toBe(true);
    }
  });

  it('adds the clarification event only where a broker request was already sent', () => {
    for (const submission of SUBMISSIONS) {
      const clarifications = submission.audit.filter((entry) => entry.type === 'clarification');
      expect(clarifications.length, submission.id).toBe(submission.id === IDS.marlowe ? 1 : 0);
    }
  });
});
