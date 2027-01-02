import { describe, expect, it } from 'vitest';
import type { BusinessResearch } from '../data/types';
import {
  RESEARCH_STATUS_LABEL,
  researchAuditLog,
  researchHeadline,
  researchInfoLine,
  safeExternalUrl,
} from './research';

function research(overrides: Partial<BusinessResearch> = {}): BusinessResearch {
  return {
    status: 'no_verified_match',
    searchedAt: '2026-12-30T09:22:00-06:00',
    provider: 'Live web search, demo snapshot',
    summary: 'No verified public information found for this business.',
    queries: [
      { id: 'q1', query: '"Example Co" Green Bay WI', note: 'No verified match' },
      { id: 'q2', query: '1420 Velp Avenue Green Bay WI', note: '1 result rejected' },
    ],
    findings: [],
    rejected: [
      {
        id: 'r1',
        queryId: 'q2',
        title: 'Similar Name Fabrication',
        url: 'https://example.com/about',
        siteName: 'example.com',
        reason: 'Same city and trade, different name and address.',
      },
    ],
    ...overrides,
  };
}

describe('safeExternalUrl', () => {
  it('accepts http and https links and normalizes them', () => {
    expect(safeExternalUrl('https://example.com/about')).toBe('https://example.com/about');
    expect(safeExternalUrl('http://example.com/a?b=1')).toBe('http://example.com/a?b=1');
  });

  it('rejects script, data, and malformed links', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,hi')).toBeNull();
    expect(safeExternalUrl('mailto:broker@example.com')).toBeNull();
    expect(safeExternalUrl('not a url')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
  });
});

describe('research presentation helpers', () => {
  it('labels every research status', () => {
    expect(Object.keys(RESEARCH_STATUS_LABEL)).toEqual([
      'verified_findings',
      'no_verified_match',
      'not_run',
      'unavailable',
    ]);
    expect(RESEARCH_STATUS_LABEL.no_verified_match).toBe('No verified match');
  });

  it('describes a no-match run with its search count', () => {
    const value = research();
    expect(researchHeadline(value)).toBe('No verified public information found');
    expect(researchInfoLine(value)).toBe('Business context: live web research (2 searches), no verified match');
    const log = researchAuditLog(value);
    expect(log).toHaveLength(3);
    expect(log[0]).toContain('Query: "Example Co" Green Bay WI');
    expect(log[2]).toContain('Rejected: Similar Name Fabrication (https://example.com/about)');
  });

  it('describes verified findings separately from rejected matches', () => {
    const value = research({
      status: 'verified_findings',
      summary: 'One verified public source found.',
      findings: [
        {
          id: 'f1',
          title: 'Example Co, Green Bay',
          url: 'https://example.com/locations/green-bay',
          siteName: 'example.com',
          accessedAt: '2026-12-30T09:22:00-06:00',
          summary: 'Company location page matching the business name and street address.',
          matchedOn: ['business name', 'street address'],
        },
      ],
    });
    expect(researchHeadline(value)).toBe('1 verified public source found');
    expect(researchInfoLine(value)).toBe(
      'Business context: live web research (1 verified public source, 2 searches)',
    );
    const log = researchAuditLog(value);
    expect(log.some((line) => line.startsWith('Verified source: Example Co, Green Bay'))).toBe(true);
    expect(log.some((line) => line.includes('matched on business name, street address'))).toBe(true);
  });

  it('keeps non-run and unavailable states distinct', () => {
    expect(researchHeadline(research({ status: 'not_run', queries: [] }))).toBe('Live web research was not run');
    expect(researchInfoLine(research({ status: 'unavailable', queries: [] }))).toBe(
      'Business context: live web research unavailable',
    );
  });
});
