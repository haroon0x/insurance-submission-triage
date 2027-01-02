import { useId } from 'react';
import type { Submission } from '../../data/types';
import { cn } from '../../lib/cn';
import { authorityPathModel, type AuthorityPathTone } from '../../lib/visuals';
import { Panel } from '../ui/Panel';

const NODE_TONE: Record<AuthorityPathTone, { cell: string; value: string }> = {
  neutral: { cell: 'bg-panel', value: 'text-ink' },
  success: { cell: 'bg-success-soft', value: 'text-success' },
  warn: { cell: 'bg-warn-soft', value: 'text-warn' },
  danger: { cell: 'bg-danger-soft', value: 'text-danger' },
  result: { cell: 'bg-accent-soft', value: 'text-ink' },
};

interface AuthorityPathProps {
  submission: Submission;
  /** Stacked layout and lighter padding for the ask drawer. */
  embedded?: boolean;
}

/**
 * Deterministic authority flow. It explains who can decide this file and why,
 * using the same routing rules as the decision panel. It never recommends a decision.
 * One panel holds a single hairline-divided strip of four steps, tinted by tone.
 */
export function AuthorityPath({ submission, embedded = false }: AuthorityPathProps) {
  const path = authorityPathModel(submission);
  const headingId = useId();

  return (
    <Panel
      aria-labelledby={headingId}
      className={embedded ? 'rounded-[12px] px-4 py-4' : '@container px-5 py-5'}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 id={headingId} className="text-lead text-ink">
          Authority path
        </h2>
        <p className="text-meta text-ink-muted">Computed by rules</p>
      </div>

      <ol
        className={cn(
          'mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-[12px] border border-line bg-line',
          !embedded && '@min-[890px]:grid-cols-4',
        )}
      >
        {path.nodes.map((node) => {
          const tone = NODE_TONE[node.tone];
          return (
            <li key={node.id} className={cn('min-w-0 px-4 py-3', tone.cell)}>
              <span className="block text-meta text-ink-muted">{node.label}</span>
              <strong className={cn('mt-0.5 block text-small font-semibold leading-5', tone.value)}>
                {node.value}
              </strong>
              <span className="mt-0.5 block text-meta leading-4 text-ink-muted">{node.detail}</span>
            </li>
          );
        })}
      </ol>

      <p className="mt-3 text-meta leading-5 text-ink-muted">{path.note}</p>
    </Panel>
  );
}
