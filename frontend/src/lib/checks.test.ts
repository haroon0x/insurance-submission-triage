import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import type { Submission } from '../data/types';
import {
  buildCheckSummary,
  buildInfoUsed,
  countOpenItems,
  hasMissingBuildingDetails,
  isDecisionReady,
  missingBuildingFields,
  parsedDocumentCount,
  type CheckState,
} from './checks';

function byId(id: string): Submission {
  const submission = SUBMISSIONS.find((item) => item.id === id);
  if (!submission) throw new Error(`Missing demo submission ${id}`);
  return submission;
}

function stateById(submission: Submission): Record<string, CheckState> {
  return Object.fromEntries(buildCheckSummary(submission).map((check) => [check.id, check.state]));
}

describe('buildCheckSummary', () => {
  it('returns the five review checks in a stable order for every file', () => {
    for (const submission of SUBMISSIONS) {
      const checks = buildCheckSummary(submission);
      expect(checks.map((check) => check.id)).toEqual(['packet', 'claims', 'building', 'values', 'appetite']);
      expect(checks.every((check) => check.label.length > 0 && check.detail.length > 0)).toBe(true);
    }
  });

  it('marks clean ready files as passing every check', () => {
    for (const id of ['TAR-2026-0124', 'TAR-2026-0120', 'TAR-2026-0119']) {
      const submission = byId(id);
      expect(stateById(submission)).toEqual({
        packet: 'pass',
        claims: 'pass',
        building: 'pass',
        values: 'pass',
        appetite: 'pass',
      });
    }
  });

  it('flags an appetite exception as a referral even when the file is decision-ready', () => {
    const sable = byId('TAR-2026-0125');
    const checks = buildCheckSummary(sable);
    expect(sable.readiness).toBe('ready');
    expect(stateById(sable)).toEqual({
      packet: 'pass',
      claims: 'pass',
      building: 'pass',
      values: 'pass',
      appetite: 'referral',
    });
    const appetite = checks.find((check) => check.id === 'appetite');
    expect(appetite?.label).toBe('Appetite exception found');
    expect(appetite?.detail).toContain('always referred to the Chief Underwriting Officer');
  });

  it('flags missing building details and the incomplete appetite check for Sycamore & Salt', () => {
    const sycamore = byId('TAR-2026-0123');
    expect(stateById(sycamore)).toEqual({
      packet: 'pass',
      claims: 'pass',
      building: 'action',
      values: 'pass',
      appetite: 'action',
    });
    const checks = buildCheckSummary(sycamore);
    expect(checks.find((check) => check.id === 'building')?.detail).toContain('missing building details');
    expect(checks.find((check) => check.id === 'appetite')?.label).toBe('Appetite check incomplete');
    expect(checks.find((check) => check.id === 'appetite')?.detail).toContain('Missing building details');
  });

  it('flags the form versus schedule value conflict for Wren & Hollis', () => {
    const wren = byId('TAR-2026-0122');
    expect(stateById(wren)).toEqual({
      packet: 'pass',
      claims: 'pass',
      building: 'pass',
      values: 'action',
      appetite: 'pass',
    });
    const values = buildCheckSummary(wren).find((check) => check.id === 'values');
    expect(values?.label).toBe('Form agrees with schedule');
    expect(values?.detail).toContain('Both figures are shown side by side');
  });

  it('flags missing and stale claims history without failing the rest of the packet', () => {
    const oakhaven = byId('TAR-2026-0121');
    expect(stateById(oakhaven)).toEqual({
      packet: 'pass',
      claims: 'action',
      building: 'pass',
      values: 'pass',
      appetite: 'pass',
    });
    expect(buildCheckSummary(oakhaven).find((check) => check.id === 'claims')?.detail).toContain(
      'No claims history was received',
    );

    const marlowe = byId('TAR-2026-0118');
    expect(stateById(marlowe)).toEqual({
      packet: 'pass',
      claims: 'action',
      building: 'pass',
      values: 'pass',
      appetite: 'pass',
    });
    expect(buildCheckSummary(marlowe).find((check) => check.id === 'claims')?.detail).toContain(
      'Older than 90 days',
    );
  });
});

describe('readiness helpers', () => {
  it('counts open items and identifies decision-ready files', () => {
    expect(countOpenItems(byId('TAR-2026-0124'))).toBe(0);
    expect(isDecisionReady(byId('TAR-2026-0124'))).toBe(true);

    expect(countOpenItems(byId('TAR-2026-0123'))).toBe(1);
    expect(countOpenItems(byId('TAR-2026-0122'))).toBe(1);
    expect(countOpenItems(byId('TAR-2026-0121'))).toBe(1);
    expect(countOpenItems(byId('TAR-2026-0118'))).toBe(1);
    expect(isDecisionReady(byId('TAR-2026-0118'))).toBe(false);
  });

  it('lists every missing building field for the incomplete warehouse location', () => {
    const sycamore = byId('TAR-2026-0123');
    const incomplete = sycamore.overview.locations.find((location) => missingBuildingFields(location).length > 0);
    const complete = sycamore.overview.locations.find((location) => missingBuildingFields(location).length === 0);
    expect(incomplete).toBeDefined();
    expect(complete).toBeDefined();
    expect(missingBuildingFields(incomplete!)).toEqual([
      'construction class',
      'number of stories',
      'year built',
      'sprinkler status',
      'building area',
      'roof age',
    ]);
    expect(missingBuildingFields(complete!)).toEqual([]);
    expect(hasMissingBuildingDetails(sycamore)).toBe(true);
    expect(hasMissingBuildingDetails(byId('TAR-2026-0124'))).toBe(false);
  });
});

describe('document helpers', () => {
  it('builds the information-used list from received documents and business context', () => {
    const halstead = buildInfoUsed(byId('TAR-2026-0124'));
    expect(halstead).toHaveLength(5);
    expect(halstead.some((item) => item.includes('(scan)'))).toBe(false);

    const wren = buildInfoUsed(byId('TAR-2026-0122'));
    expect(wren).toHaveLength(5);
    expect(wren.some((item) => item.endsWith('(scan)') && item.startsWith('Claims history:'))).toBe(true);

    const oakhaven = buildInfoUsed(byId('TAR-2026-0121'));
    expect(oakhaven).toHaveLength(4);
    expect(oakhaven.some((item) => item.startsWith('Claims history:'))).toBe(false);

    for (const submission of SUBMISSIONS) {
      const used = buildInfoUsed(submission);
      expect(used.at(-1), submission.id).toBe(
        'Business context: live web research (2 searches), no verified match',
      );
    }
  });

  it('counts parsed documents without counting missing or stale ones', () => {
    expect(parsedDocumentCount(byId('TAR-2026-0124').documents)).toBe(4);
    expect(parsedDocumentCount(byId('TAR-2026-0122').documents)).toBe(4);
    expect(parsedDocumentCount(byId('TAR-2026-0121').documents)).toBe(3);
    expect(parsedDocumentCount(byId('TAR-2026-0118').documents)).toBe(3);
  });
});
