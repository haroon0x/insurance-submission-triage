import { useMemo, type ReactNode } from 'react';
import { CaretRight } from '@phosphor-icons/react';
import type { AuditDecision, Submission } from '../../data/types';
import { DECISION_PAST_TENSE, type DecisionType } from '../../lib/authority';
import { cn } from '../../lib/cn';
import { buildFullAudit } from '../../lib/derive';
import { formatDateTime, pluralize } from '../../lib/format';
import { useDemoStore } from '../../store/useDemoStore';

const DECISION_TONE: Record<DecisionType, string> = {
  quote: 'text-success',
  decline: 'text-danger',
  refer: 'text-warn',
};

function InfoUsedList({ infoUsed }: { infoUsed: string[] }) {
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {infoUsed.map((item) => (
        <li key={item} className="break-words text-meta leading-5 text-ink-soft">
          {item}
        </li>
      ))}
    </ul>
  );
}

function ResearchLogList({ researchLog }: { researchLog: string[] }) {
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {researchLog.map((item, index) => (
        <li key={`${index}-${item}`} className="break-words text-meta leading-5 text-ink-soft">
          {item}
        </li>
      ))}
    </ul>
  );
}

function AuditDecisionBlock({ decision, infoUsed }: { decision: AuditDecision; infoUsed: string[] }) {
  return (
    <div className="mt-2 rounded-control border border-line bg-inset px-3 py-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={cn('text-meta font-semibold', DECISION_TONE[decision.decision])}>
          {DECISION_PAST_TENSE[decision.decision]} recorded
        </span>
        <span className="font-mono text-meta text-ink-muted tabular-nums">Version {decision.version}</span>
      </div>

      {decision.routedTo ? (
        <p className="mt-1 text-meta leading-5 text-ink-soft">
          <span className="font-medium text-ink">Routed to:</span> {decision.routedTo}
        </p>
      ) : null}

      <div className="mt-2">
        <p className="text-meta font-medium text-ink-muted">Reason recorded</p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-small leading-5 text-ink">{decision.reason}</p>
      </div>

      <div className="mt-2 border-t border-line pt-2">
        <p className="text-meta font-medium text-ink-soft">Authority check</p>
        <p className="mt-0.5 text-meta leading-5 text-ink-muted">{decision.authorityCheck}</p>
      </div>

      {infoUsed.length > 0 ? (
        <div className="mt-2 border-t border-line pt-2">
          <p className="text-meta font-medium text-ink-soft">Information held ({infoUsed.length})</p>
          <InfoUsedList infoUsed={infoUsed} />
        </div>
      ) : null}
    </div>
  );
}

function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="audit-details group mt-2">
      <summary className="inline-flex cursor-pointer items-center gap-1 rounded-control text-meta font-medium leading-5 text-accent outline-none hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <CaretRight size={12} weight="bold" aria-hidden="true" className="audit-caret shrink-0" />
        {label}
      </summary>
      <div className="mt-1 pl-3">{children}</div>
    </details>
  );
}

/**
 * Recorded events, oldest first. What was held, what was researched, and why the decision was made.
 */
export function AuditPanel({ submission }: { submission: Submission }) {
  const { decisionsFor } = useDemoStore();
  const history = decisionsFor(submission.id);
  const entries = useMemo(() => buildFullAudit(submission, history), [submission, history]);

  return (
    <div>
      <p className="mb-3 text-meta leading-5 text-ink-muted">
        {pluralize(entries.length, 'recorded event')}, oldest first.
      </p>

      <ol aria-live="polite">
        {entries.map((entry) => {
          const showInfo = entry.infoUsed && entry.infoUsed.length > 0 && !entry.decision;

          return (
            <li key={entry.id} className="border-t border-line py-3 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta leading-4 text-ink-muted">
                <time dateTime={entry.at} className="font-mono tabular-nums">
                  {formatDateTime(entry.at)}
                </time>
                <span aria-hidden="true" className="h-3 w-px bg-line-strong" />
                <span>
                  {entry.actor}, {entry.actorRole}
                </span>
              </div>
              <h3 className="mt-1 text-small font-semibold leading-5 text-ink">{entry.title}</h3>
              <p className="mt-1 text-meta leading-5 text-ink-soft">{entry.detail}</p>

              {entry.decision ? (
                <AuditDecisionBlock decision={entry.decision} infoUsed={entry.infoUsed ?? []} />
              ) : null}

              {entry.researchLog && entry.researchLog.length > 0 ? (
                <Disclosure label={`Research log (${entry.researchLog.length})`}>
                  <div className="border-l border-line pl-3">
                    <ResearchLogList researchLog={entry.researchLog} />
                  </div>
                </Disclosure>
              ) : null}

              {showInfo && entry.infoUsed ? (
                <Disclosure label={`Information used (${entry.infoUsed.length})`}>
                  <div className="border-l border-line pl-3">
                    <InfoUsedList infoUsed={entry.infoUsed} />
                  </div>
                </Disclosure>
              ) : null}
            </li>
          );
        })}
      </ol>

      <p className="mt-1 border-t border-line pt-3 text-meta leading-5 text-ink-muted">
        Central Time. Decisions and new audit records are saved in this browser for the demo.
      </p>
    </div>
  );
}
