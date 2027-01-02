import type { AppetiteDimension, LocationValues, Submission } from '../data/types';
import { AUTHORITY_LABEL, AUTHORITY_LIMIT, type AuthorityLevel } from './authority';
import { getRouting } from './derive';
import { formatMillions } from './format';

export type AuthorityPathTone = 'neutral' | 'success' | 'warn' | 'danger' | 'result';

export interface AuthorityPathNode {
  id: 'value' | 'tier' | 'appetite' | 'authority';
  label: string;
  value: string;
  detail: string;
  tone: AuthorityPathTone;
}

export interface AuthorityPathModel {
  nodes: AuthorityPathNode[];
  note: string;
}

const DIMENSION_DETAIL: Record<AppetiteDimension, string> = {
  Industry: 'Outside accepted industries',
  Building: 'Outside accepted building types',
  State: 'Outside accepted states',
};

export function authorityLimitLabel(level: AuthorityLevel): string {
  const limit = AUTHORITY_LIMIT[level];
  return limit.charAt(0).toUpperCase() + limit.slice(1);
}

export function authorityPathModel(submission: Submission): AuthorityPathModel {
  const routing = getRouting(submission);
  const exception = submission.appetite.find((finding) => finding.status === 'exception');
  const unclear = submission.appetite.find((finding) => finding.status === 'unclear');

  let appetiteNode: AuthorityPathNode;
  let note: string;
  if (exception) {
    appetiteNode = {
      id: 'appetite',
      label: 'Appetite check',
      value: `${exception.subject} exception`,
      detail: DIMENSION_DETAIL[exception.dimension],
      tone: 'danger',
    };
    note =
      'An appetite exception is always referred to the Chief Underwriting Officer, whatever the insured value.';
  } else if (unclear) {
    appetiteNode = {
      id: 'appetite',
      label: 'Appetite check',
      value: 'Needs details',
      detail: `${unclear.dimension} check incomplete`,
      tone: 'warn',
    };
    note = 'Missing details keep the appetite check open.';
  } else {
    appetiteNode = {
      id: 'appetite',
      label: 'Appetite check',
      value: 'Within guide',
      detail: 'Industry, building, and state',
      tone: 'success',
    };
    note = 'No appetite exception. Required authority follows the insured value tier.';
  }

  return {
    nodes: [
      {
        id: 'value',
        label: 'Insured value',
        value: formatMillions(submission.insuredValue),
        detail: submission.disputedFormValue
          ? `Form says ${formatMillions(submission.disputedFormValue)}`
          : 'Scheduled total',
        tone: 'neutral',
      },
      {
        id: 'tier',
        label: 'Value tier',
        value: AUTHORITY_LABEL[routing.valueAuthority],
        detail: authorityLimitLabel(routing.valueAuthority),
        tone: 'neutral',
      },
      appetiteNode,
      {
        id: 'authority',
        label: 'Required authority',
        value: AUTHORITY_LABEL[routing.requiredAuthority],
        detail: routing.hasAppetiteException ? 'Always referred' : 'Follows insured value',
        tone: 'result',
      },
    ],
    note,
  };
}

export interface ExposureSegment {
  id: 'building' | 'contents' | 'businessIncome';
  label: string;
  value: number;
  percent: number;
  share: number;
}

export function exposureSegments(values: LocationValues): ExposureSegment[] {
  const total = values.total;
  const items: Array<[ExposureSegment['id'], string, number]> = [
    ['building', 'Building', values.building],
    ['contents', 'Contents', values.contents],
    ['businessIncome', 'Business income', values.businessIncome],
  ];
  return items.map(([id, label, value]) => ({
    id,
    label,
    value,
    percent: total > 0 ? Math.round((value / total) * 100) : 0,
    share: total > 0 ? (value / total) * 100 : 0,
  }));
}
