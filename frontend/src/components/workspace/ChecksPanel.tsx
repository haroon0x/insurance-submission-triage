import type { Submission } from '../../data/types';
import { buildCheckSummary, type CheckState } from '../../lib/checks';
import { cn } from '../../lib/cn';
import { Panel } from '../ui/Panel';

const CHECK_STATE: Record<CheckState, { label: string; dot: string; text: string }> = {
  pass: { label: 'Pass', dot: 'bg-success', text: 'text-success' },
  action: { label: 'Needs item', dot: 'bg-warn', text: 'text-warn' },
  referral: { label: 'Referral', dot: 'bg-danger', text: 'text-danger' },
};

/**
 * Five fixed checks computed from extracted facts. State is shown with a dot and a text label.
 */
export function ChecksPanel({ submission }: { submission: Submission }) {
  const checks = buildCheckSummary(submission);
  const flagged = checks.filter((check) => check.state !== 'pass').length;
  const hasReferral = checks.some((check) => check.state === 'referral');

  const summary = flagged === 0 ? 'All clear' : hasReferral && flagged === 1 ? '1 referral' : `${flagged} flagged`;
  const summaryTone = flagged === 0 ? 'text-success' : hasReferral ? 'text-danger' : 'text-warn';

  return (
    <Panel aria-labelledby="checks-heading">
      <header className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-5 sm:px-6">
        <h2 id="checks-heading" className="text-lead text-ink">
          Review checks
        </h2>
        <p className={cn('text-meta font-semibold', summaryTone)}>{summary}</p>
      </header>

      <ul className="px-5 pb-3 pt-1 sm:px-6">
        {checks.map((check) => {
          const style = CHECK_STATE[check.state];
          return (
            <li key={check.id} className="flex gap-2.5 border-t border-line py-3 first:border-t-0">
              <span aria-hidden="true" className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', style.dot)} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-small font-medium text-ink">{check.label}</p>
                  <span className={cn('shrink-0 text-meta font-semibold', style.text)}>{style.label}</span>
                </div>
                <p className="mt-0.5 text-meta leading-5 text-ink-muted">{check.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
