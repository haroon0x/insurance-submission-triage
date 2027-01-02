import { Info } from '@phosphor-icons/react';
import type { AppetiteStatus, Submission } from '../../data/types';
import { AUTHORITY_LABEL } from '../../lib/authority';
import { cn } from '../../lib/cn';
import { getRouting } from '../../lib/derive';
import { formatCurrency } from '../../lib/format';

const APPETITE_STYLE: Record<AppetiteStatus, { label: string; tone: string; dot: string; box: string }> = {
  within: {
    label: 'Within guide',
    tone: 'text-success',
    dot: 'bg-success',
    box: 'border-line bg-panel',
  },
  unclear: {
    label: 'Needs details',
    tone: 'text-warn',
    dot: 'bg-warn',
    box: 'border-warn-line bg-warn-soft/60',
  },
  exception: {
    label: 'Exception',
    tone: 'text-danger',
    dot: 'bg-danger',
    box: 'border-danger-line bg-danger-soft/60',
  },
};

/**
 * Appetite findings, rule by rule: industry, building, and state.
 */
export function AppetiteBlock({ submission }: { submission: Submission }) {
  if (submission.appetite.length === 0) return null;
  const routing = getRouting(submission);
  const hasException = submission.appetite.some((finding) => finding.status === 'exception');
  const hasUnclear = submission.appetite.some((finding) => finding.status === 'unclear');

  return (
    <div className="flex flex-col gap-3">
      <p className="text-meta leading-5 text-ink-muted">
        Compared with the demo appetite guide. Exceptions always go to the Chief Underwriting Officer.
      </p>

      <ul className="flex flex-col gap-2.5">
        {submission.appetite.map((finding) => {
          const style = APPETITE_STYLE[finding.status];
          return (
            <li key={finding.id} className={cn('rounded-control border px-3.5 py-2.5', style.box)}>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="text-small font-semibold text-ink">
                  {finding.dimension}
                  <span className="font-normal text-ink-soft">, {finding.subject}</span>
                </p>
                <span className={cn('inline-flex shrink-0 items-baseline gap-1.5 text-meta font-semibold', style.tone)}>
                  <span aria-hidden="true" className={cn('size-1.5 shrink-0 translate-y-[-1px] rounded-full', style.dot)} />
                  {style.label}
                </span>
              </div>
              <p className="mt-1.5 text-meta leading-5 text-ink-soft">{finding.finding}</p>
              <p className="mt-1.5 text-meta text-ink-muted">
                <span className="font-medium text-ink-soft">{finding.guideRef.label}</span>, {finding.guideRef.locator}
              </p>
            </li>
          );
        })}
      </ul>

      {!hasException && !hasUnclear ? (
        <p className="flex items-start gap-2 border-t border-line pt-3 text-meta leading-5 text-ink-muted">
          <Info size={14} weight="regular" aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            No exception. {formatCurrency(submission.insuredValue)} requires{' '}
            {AUTHORITY_LABEL[routing.requiredAuthority]} authority.
          </span>
        </p>
      ) : null}
    </div>
  );
}
