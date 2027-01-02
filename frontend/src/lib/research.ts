import type { BusinessResearch, ResearchStatus } from '../data/types';
import { pluralize } from './format';

/** Accept only http and https links from research data. Returns a normalized URL or null. */
export function safeExternalUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
  } catch {
    return null;
  }
}

export const RESEARCH_STATUS_LABEL: Record<ResearchStatus, string> = {
  verified_findings: 'Verified findings',
  no_verified_match: 'No verified match',
  not_run: 'Not run',
  unavailable: 'Unavailable',
};

export function researchHeadline(research: BusinessResearch): string {
  switch (research.status) {
    case 'verified_findings':
      return `${pluralize(research.findings.length, 'verified public source')} found`;
    case 'no_verified_match':
      return 'No verified public information found';
    case 'not_run':
      return 'Live web research was not run';
    case 'unavailable':
      return 'Live web research was unavailable';
  }
}

export function researchInfoLine(research: BusinessResearch): string {
  const searches = pluralize(research.queries.length, 'search', 'searches');
  switch (research.status) {
    case 'verified_findings':
      return `Business context: live web research (${pluralize(research.findings.length, 'verified public source')}, ${searches})`;
    case 'no_verified_match':
      return `Business context: live web research (${searches}), no verified match`;
    case 'not_run':
      return 'Business context: live web research not run';
    case 'unavailable':
      return 'Business context: live web research unavailable';
  }
}

/** Flat audit log lines for queries, accepted sources, and rejected near matches. */
export function researchAuditLog(research: BusinessResearch): string[] {
  const entries: string[] = [];
  for (const query of research.queries) {
    entries.push(`Query: ${query.query} (${query.note})`);
  }
  for (const finding of research.findings) {
    const matched = finding.matchedOn.length > 0 ? `; matched on ${finding.matchedOn.join(', ')}` : '';
    entries.push(`Verified source: ${finding.title} (${finding.url}); accessed ${finding.accessedAt}${matched}`);
  }
  for (const rejected of research.rejected) {
    entries.push(`Rejected: ${rejected.title} (${rejected.url}): ${rejected.reason}`);
  }
  return entries;
}
