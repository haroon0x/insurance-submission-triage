import { FilePdf, FileXls, Info, WarningCircle } from '@phosphor-icons/react';
import type { ConflictItem, ConflictSide, Submission } from '../../data/types';
import { AUTHORITY_LABEL, USERS } from '../../lib/authority';
import { getRouting } from '../../lib/derive';
import { cn } from '../../lib/cn';
import { Panel } from '../ui/Panel';
import { SourceRefList } from './SourceRefList';

function ConflictSideView({ side, variant }: { side: ConflictSide; variant: 'form' | 'schedule' }) {
  const Icon = variant === 'form' ? FilePdf : FileXls;

  return (
    <div className="min-w-0 px-3.5 py-2.5">
      <div className="flex items-start gap-1.5 text-meta font-medium leading-4 text-ink-muted">
        <Icon size={13} weight="regular" aria-hidden="true" className="mt-px shrink-0" />
        <span>{side.label}</span>
      </div>
      <p className="mt-1.5 break-words font-mono text-section font-medium leading-7 text-ink tabular-nums">
        {side.value}
      </p>
      <p className="mt-1 text-meta leading-4 text-ink-muted">{side.source.locator}</p>
      {side.source.documentId ? (
        <p className="mt-0.5 break-all font-mono text-meta leading-4 text-ink-muted">{side.source.documentId}</p>
      ) : null}
    </div>
  );
}

function ConflictFlag({ conflict }: { conflict: ConflictItem }) {
  return (
    <article className="overflow-hidden rounded-[12px] border border-danger-line">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger-line bg-danger-soft px-3.5 py-2">
        <h3 className="text-small font-semibold text-ink">{conflict.field}</h3>
        <span className="text-meta font-semibold text-danger">Differs by {conflict.difference}</span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <ConflictSideView side={conflict.form} variant="form" />
        <ConflictSideView side={conflict.schedule} variant="schedule" />
      </div>

      <div className="border-t border-line px-3.5 py-2.5">
        <p className="text-meta leading-5 text-ink-soft">{conflict.note}</p>
        <p className="mt-2 rounded-control border border-warn-line bg-warn-soft px-2.5 py-2 text-meta leading-5 text-ink-soft">
          <span className="font-semibold text-ink">Ask the broker: </span>
          {conflict.brokerQuestion}
        </p>
      </div>
    </article>
  );
}

/**
 * Decision-critical flags stay visible above the tabs: appetite exceptions, conflicts,
 * and missing or stale items. Detail lives once here and is not repeated in the tabs.
 */
export function FlagsPanel({ submission }: { submission: Submission }) {
  const routing = getRouting(submission);
  const hasBlock = (type: 'conflicts' | 'open_items') =>
    submission.report.blocks.some((block) => block.type === type);

  const conflicts = hasBlock('conflicts') ? submission.conflicts : [];
  const missing = hasBlock('open_items') ? submission.missingItems : [];
  const exception = submission.appetite.find((finding) => finding.status === 'exception');
  const unclear = submission.appetite.find((finding) => finding.status === 'unclear');
  const openCount = conflicts.length + missing.length;

  const summary =
    openCount === 0
      ? 'No open items'
      : conflicts.length > 0 && missing.length === 0
        ? `${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'}`
        : `${openCount} open`;
  const summaryTone = openCount === 0 ? 'text-success' : conflicts.length > 0 ? 'text-danger' : 'text-warn';
  const hasOtherFlags = Boolean(exception || unclear || openCount > 0);

  return (
    <Panel aria-labelledby="flags-heading">
      <header className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-5 sm:px-6">
        <h2 id="flags-heading" className="text-lead text-ink">
          Flags
        </h2>
        <p className={cn('text-meta font-semibold', summaryTone)}>{summary}</p>
      </header>

      <div className="flex flex-col gap-3 px-5 pb-6 pt-2 sm:px-6">
        {exception ? (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-danger-line bg-danger-soft px-3.5 py-3">
            <WarningCircle size={15} weight="fill" aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
            <div className="min-w-0">
              <p className="text-small font-semibold text-ink">Appetite exception</p>
              <p className="mt-0.5 text-meta leading-5 text-ink-soft">
                {exception.finding} Always referred to {USERS.cuo.name}, Chief Underwriting Officer, whatever the
                insured value.{' '}
                {routing.hasAppetiteException
                  ? `Required authority: ${AUTHORITY_LABEL[routing.requiredAuthority]}.`
                  : null}
              </p>
            </div>
          </div>
        ) : unclear ? (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-warn-line bg-warn-soft px-3.5 py-3">
            <Info size={15} weight="regular" aria-hidden="true" className="mt-0.5 shrink-0 text-warn" />
            <div className="min-w-0">
              <p className="text-small font-semibold text-ink">Appetite needs details</p>
              <p className="mt-0.5 text-meta leading-5 text-ink-soft">{unclear.finding}</p>
            </div>
          </div>
        ) : null}

        {conflicts.map((conflict) => (
          <ConflictFlag key={conflict.id} conflict={conflict} />
        ))}

        {missing.map((item) => (
          <article key={item.id} className="rounded-[12px] border border-warn-line bg-warn-soft/60 px-3.5 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-small font-semibold text-ink">{item.title}</h3>
              <span className="text-meta font-semibold text-warn">
                {item.kind === 'stale' ? 'Stale report' : 'Missing'}
              </span>
            </div>
            <p className="mt-1 text-meta leading-5 text-ink-soft">{item.detail}</p>
            <p className="mt-2 rounded-control border border-warn-line bg-panel px-2.5 py-2 text-meta leading-5 text-ink-soft">
              <span className="font-semibold text-ink">Ask the broker: </span>
              {item.brokerQuestion}
            </p>
            <div className="mt-2 border-t border-warn-line pt-2">
              <p className="mb-1 text-meta font-semibold text-warn">Where this comes from</p>
              <SourceRefList sources={item.sources} />
            </div>
          </article>
        ))}

        {!hasOtherFlags ? (
          <p className="text-small leading-5 text-ink-soft">Nothing flagged.</p>
        ) : null}
      </div>
    </Panel>
  );
}
