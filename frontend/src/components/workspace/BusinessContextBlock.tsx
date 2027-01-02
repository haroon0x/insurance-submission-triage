import type { ReactNode } from 'react';
import {
  ArrowUpRight,
  CaretRight,
  CheckCircle,
  Info,
  ShieldCheck,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import type { BusinessResearch, ResearchStatus } from '../../data/types';
import { cn } from '../../lib/cn';
import { formatDateTime } from '../../lib/format';
import { RESEARCH_STATUS_LABEL, safeExternalUrl } from '../../lib/research';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  const safeHref = safeExternalUrl(href);
  if (!safeHref) {
    return <span className="break-words font-medium text-ink">{children}</span>;
  }
  return (
    <a
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex max-w-full items-start gap-1 rounded-control text-small font-medium leading-5 text-accent underline decoration-accent-line underline-offset-2 outline-none hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className="min-w-0 break-words">{children}</span>
      <ArrowUpRight
        size={12}
        weight="bold"
        aria-hidden="true"
        className="mt-1 shrink-0 text-ink-muted transition-colors group-hover:text-accent-hover"
      />
    </a>
  );
}

const STATUS_STYLE: Record<
  ResearchStatus,
  {
    box: string;
    icon: typeof CheckCircle;
    iconColor: string;
    title: string;
  }
> = {
  verified_findings: {
    box: 'border-success-line bg-success-soft',
    icon: CheckCircle,
    iconColor: 'text-success',
    title: 'Verified public information found',
  },
  no_verified_match: {
    box: 'border-line bg-panel',
    icon: Info,
    iconColor: 'text-ink-muted',
    title: 'No verified public information found',
  },
  not_run: {
    box: 'border-line bg-panel',
    icon: Info,
    iconColor: 'text-ink-muted',
    title: 'Live web research was not run',
  },
  unavailable: {
    box: 'border-warn-line bg-warn-soft',
    icon: WarningCircle,
    iconColor: 'text-warn',
    title: 'Live web research was unavailable',
  },
};

function searchNumber(queryId: string, research: BusinessResearch): string | null {
  const index = research.queries.findIndex((query) => query.id === queryId);
  return index >= 0 ? `Search ${index + 1}` : null;
}

/**
 * External research, kept separate from submission facts. Bulky queries and rejected
 * near matches sit behind one disclosure each.
 */
export function BusinessContextBlock({ research }: { research: BusinessResearch }) {
  const style = STATUS_STYLE[research.status];
  const StatusIcon = style.icon;
  const queryCount = research.queries.length;
  const statusLabel = RESEARCH_STATUS_LABEL[research.status];

  return (
    <div className="flex flex-col gap-5">
      <div className={cn('flex items-start gap-2.5 rounded-control border px-3.5 py-3', style.box)}>
        <StatusIcon
          size={15}
          weight={research.status === 'verified_findings' ? 'fill' : 'regular'}
          aria-hidden="true"
          className={cn('mt-0.5 shrink-0', style.iconColor)}
        />
        <div className="min-w-0">
          <p className="text-small font-semibold text-ink">
            {style.title}
            <span className="ml-2 font-normal text-ink-muted">{statusLabel}</span>
          </p>
          <p className="mt-0.5 text-small leading-5 text-ink-soft">{research.summary}</p>
        </div>
      </div>

      {research.findings.length > 0 ? (
        <section aria-labelledby="research-findings-heading">
          <h3 id="research-findings-heading" className="text-lead text-ink">
            Verified sources
          </h3>
          <ul className="mt-2.5 flex flex-col divide-y divide-line border-y border-line">
            {research.findings.map((finding) => (
              <li key={finding.id} className="py-3">
                <ExternalLink href={finding.url}>{finding.title}</ExternalLink>
                <p className="mt-0.5 text-meta text-ink-muted">
                  {finding.siteName}, accessed {formatDateTime(finding.accessedAt)}
                </p>
                <p className="mt-1.5 text-small leading-5 text-ink-soft">{finding.summary}</p>
                {finding.matchedOn.length > 0 ? (
                  <p className="mt-1.5 text-meta text-ink-muted">
                    Matched on {finding.matchedOn.join(', ')}
                  </p>
                ) : null}
                {finding.conflictNote ? (
                  <p className="mt-2 rounded-control border border-warn-line bg-warn-soft px-3 py-2 text-meta leading-5 text-ink-soft">
                    <span className="font-semibold text-ink">Differs from the application: </span>
                    {finding.conflictNote}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {research.rejected.length > 0 ? (
        <details className="audit-details group border-t border-line pt-3">
          <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-control text-small font-medium text-ink outline-none hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            <span className="inline-flex items-center gap-1.5">
              <CaretRight size={12} weight="bold" aria-hidden="true" className="audit-caret shrink-0 text-ink-muted" />
              Rejected near matches ({research.rejected.length})
            </span>
            <span className="text-meta font-normal text-ink-muted">Not findings</span>
          </summary>
          <p className="mt-1.5 text-meta leading-5 text-ink-muted">
            Shared words or a city, but failed identity verification. Shown for transparency.
          </p>
          <ul className="mt-2 flex flex-col divide-y divide-line">
            {research.rejected.map((item) => {
              const fromSearch = searchNumber(item.queryId, research);
              return (
                <li key={item.id} className="flex items-start gap-2.5 py-2.5">
                  <XCircle
                    size={14}
                    weight="regular"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-ink-muted"
                  />
                  <div className="min-w-0 flex-1">
                    <ExternalLink href={item.url}>{item.title}</ExternalLink>
                    <p className="mt-0.5 text-meta text-ink-muted">
                      {item.siteName}
                      {fromSearch ? `, ${fromSearch}` : ''}
                    </p>
                    <p className="mt-1 text-meta leading-5 text-ink-soft">{item.reason}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}

      <details className="audit-details group border-t border-line pt-3">
        <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-control text-small font-medium text-ink outline-none hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <span className="inline-flex items-center gap-1.5">
            <CaretRight size={12} weight="bold" aria-hidden="true" className="audit-caret shrink-0 text-ink-muted" />
            Search log ({queryCount})
          </span>
          <span className="text-meta font-normal text-ink-muted">{formatDateTime(research.searchedAt)}</span>
        </summary>
        <p className="mt-1.5 text-meta leading-5 text-ink-muted">
          {research.provider}. Results need a business-name and location match.
        </p>
        {queryCount > 0 ? (
          <ol className="mt-2 flex flex-col divide-y divide-line">
            {research.queries.map((query, index) => (
              <li key={query.id} className="flex items-start gap-2.5 py-2">
                <span className="mt-0.5 w-5 shrink-0 font-mono text-meta text-ink-muted tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-mono text-meta leading-5 text-ink-soft">{query.query}</p>
                  <p className="mt-0.5 text-meta leading-4 text-ink-muted">{query.note}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-small text-ink-muted">No searches run.</p>
        )}
      </details>

      <p className="flex items-start gap-2 border-t border-line pt-3 text-meta leading-5 text-ink-muted">
        <ShieldCheck size={14} weight="regular" aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>
          <span className="font-medium text-ink-soft">External sources are not part of the submission.</span> They
          never change facts or trigger a decision. A person reviews anything that matters.
        </span>
      </p>
    </div>
  );
}
