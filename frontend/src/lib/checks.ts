import type { LocationRecord, Submission, SubmissionDocument } from '../data/types';
import { formatDate } from './format';
import { researchInfoLine } from './research';

export type CheckState = 'pass' | 'action' | 'referral';

export interface CheckRow {
  id: string;
  label: string;
  state: CheckState;
  detail: string;
}

export function countOpenItems(submission: Submission): number {
  return submission.missingItems.length + submission.conflicts.length;
}

export function isDecisionReady(submission: Submission): boolean {
  return countOpenItems(submission) === 0;
}

export function missingBuildingFields(location: LocationRecord): string[] {
  const missing: string[] = [];
  if (!location.building.construction) missing.push('construction class');
  if (location.building.stories === null) missing.push('number of stories');
  if (location.building.yearBuilt === null) missing.push('year built');
  if (location.building.sprinklered === null) missing.push('sprinkler status');
  if (location.building.areaSqFt === null) missing.push('building area');
  if (location.building.roofAgeYears === null) missing.push('roof age');
  return missing;
}

export function hasMissingBuildingDetails(submission: Submission): boolean {
  return submission.overview.locations.some((location) => missingBuildingFields(location).length > 0);
}

export function buildCheckSummary(submission: Submission): CheckRow[] {
  const docs = submission.documents;
  const hasApplication = docs.some((doc) => doc.kind === 'application' && doc.parseStatus !== 'missing');
  const hasSchedule = docs.some((doc) => doc.kind === 'schedule' && doc.parseStatus !== 'missing');
  const claimsCurrent = submission.overview.claims.status === 'current';
  const buildingComplete = !hasMissingBuildingDetails(submission);
  const valuesAgree = submission.conflicts.length === 0;
  const hasException = submission.appetite.some((finding) => finding.status === 'exception');
  const hasUnclearAppetite = submission.appetite.some((finding) => finding.status === 'unclear');

  return [
    {
      id: 'packet',
      label: 'Application and schedule received',
      state: hasApplication && hasSchedule ? 'pass' : 'action',
      detail: hasApplication && hasSchedule ? 'Both documents are in the packet and parsed.' : 'A core document is missing from the packet.',
    },
    {
      id: 'claims',
      label: 'Claims history current',
      state: claimsCurrent ? 'pass' : 'action',
      detail:
        submission.overview.claims.status === 'current'
          ? `Issued ${submission.overview.claims.issueDate ? formatDate(submission.overview.claims.issueDate) : ''}, within the 90-day rule.`
          : submission.overview.claims.status === 'stale'
            ? 'Older than 90 days. Treated as missing until refreshed.'
            : 'No claims history was received with the packet.',
    },
    {
      id: 'building',
      label: 'Building details complete',
      state: buildingComplete ? 'pass' : 'action',
      detail: buildingComplete ? 'Construction, age, sprinklers, area, and roof age are on file.' : 'At least one location is missing building details.',
    },
    {
      id: 'values',
      label: 'Form agrees with schedule',
      state: valuesAgree ? 'pass' : 'action',
      detail: valuesAgree ? 'Core values match across the application and schedule.' : 'Values differ. Both figures are shown side by side.',
    },
    {
      id: 'appetite',
      label: hasException ? 'Appetite exception found' : hasUnclearAppetite ? 'Appetite check incomplete' : 'Within demo appetite guide',
      state: hasException ? 'referral' : hasUnclearAppetite ? 'action' : 'pass',
      detail: hasException
        ? 'Exceptions are always referred to the Chief Underwriting Officer.'
        : hasUnclearAppetite
          ? 'Missing building details prevent a complete building check.'
          : 'Industry, building, and state are all within the demo guide.',
    },
  ];
}

export function buildInfoUsed(submission: Submission): string[] {
  const used = submission.documents
    .filter((doc) => doc.parseStatus !== 'missing')
    .map((doc) => `${doc.kindLabel}: ${doc.name}${doc.name && doc.parseStatus === 'parsed_scan' ? ' (scan)' : ''}`);
  return [...used, researchInfoLine(submission.research)];
}

export function parsedDocumentCount(docs: SubmissionDocument[]): number {
  return docs.filter((doc) => doc.parseStatus === 'parsed' || doc.parseStatus === 'parsed_scan').length;
}
