import { useMemo } from 'react';
import { Link, useMatch, useSearchParams } from 'react-router-dom';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import { parseScenario } from '../../api/mockClient';
import type { DecisionRecord, Submission } from '../../data/types';
import { DECISION_PAST_TENSE, type SubmissionStatus } from '../../lib/authority';
import { STATUS_LABEL, STATUS_ORDER, getEffectiveStatus } from '../../lib/derive';
import { formatMillions } from '../../lib/format';
import { cn } from '../../lib/cn';
import { useSubmissions } from '../../hooks/useSubmissions';
import { useDemoStore } from '../../store/useDemoStore';
import { Button } from '../ui/Button';
import { buttonClassName } from '../ui/buttonStyles';
import { ReceiveDemoSubmission } from './ReceiveDemoSubmission';

type StatusFilter = 'all' | SubmissionStatus;

interface QueueRow {
  submission: Submission;
  status: SubmissionStatus;
  marker: { label: string; tone: 'muted' | 'open' | 'danger' };
  latestDecision?: DecisionRecord;
}

const FILTERS: StatusFilter[] = ['all', ...STATUS_ORDER];

function isStatusFilter(value: string | null): value is StatusFilter {
  return value !== null && (FILTERS as string[]).includes(value);
}

function markerFor(
  submission: Submission,
  status: SubmissionStatus,
  latestDecision: DecisionRecord | undefined,
): QueueRow['marker'] {
  if (latestDecision) {
    if (status === 'awaiting_authority') return { label: 'Awaiting authority', tone: 'open' };
    return { label: `${DECISION_PAST_TENSE[latestDecision.decision]} v${latestDecision.version}`, tone: 'muted' };
  }
  if (status === 'awaiting_broker') return { label: 'Awaiting broker', tone: 'muted' };
  if (submission.readiness === 'ready') {
    if (submission.appetite.some((finding) => finding.status === 'exception')) {
      return { label: '1 exception', tone: 'danger' };
    }
    if (submission.appetite.some((finding) => finding.status === 'unclear')) {
      return { label: 'Needs details', tone: 'open' };
    }
    return { label: 'Ready', tone: 'muted' };
  }
  const missing = submission.missingItems.length;
  const conflicts = submission.conflicts.length;
  if (conflicts > 0 && missing === 0) {
    return { label: `${conflicts} conflict${conflicts === 1 ? '' : 's'}`, tone: 'open' };
  }
  if (missing > 0 && conflicts === 0) {
    return { label: `${missing} open`, tone: 'open' };
  }
  if (missing + conflicts > 0) {
    return { label: `${missing + conflicts} open`, tone: 'open' };
  }
  return { label: 'Needs clarification', tone: 'open' };
}

function matchesSearch(row: QueueRow, needle: string): boolean {
  const s = row.submission;
  return [s.businessName, s.id, s.city, s.state, s.stateName, s.broker.name, s.broker.firm].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

const MARKER_TONE: Record<QueueRow['marker']['tone'], string> = {
  muted: 'text-ink-muted',
  open: 'text-warn',
  danger: 'text-danger',
};

function QueuePaneSkeleton() {
  return (
    <div role="status" aria-live="polite" className="panel overflow-hidden">
      <span className="sr-only">Loading submissions</span>
      <div className="px-4 pt-4" aria-hidden="true">
        <div className="skeleton h-10 w-full" />
        <div className="skeleton mt-2.5 h-10 w-full rounded-full" />
      </div>
      <div className="flex gap-1.5 px-4 py-3.5" aria-hidden="true">
        <div className="skeleton h-7 w-14 rounded-full" />
        <div className="skeleton h-7 w-14 rounded-full" />
        <div className="skeleton h-7 w-16 rounded-full" />
      </div>
      <div className="border-t border-line px-2 pb-2 pt-2" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((row) => (
          <div key={row} className="flex min-h-[60px] items-center justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="skeleton h-3.5 w-36 max-w-full" />
              <div className="skeleton mt-1.5 h-3 w-24" />
            </div>
            <div className="skeleton h-3 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Left pane of the triage console: search, status filters, and one row per submission.
 * It owns the list URL state (?q= and ?status=) shared with the queue page and the file pane.
 */
export function QueuePane() {
  const query = useSubmissions();
  const { decisions } = useDemoStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const match = useMatch('/submissions/:submissionId');
  const queueRoute = Boolean(useMatch('/queue'));
  const activeId = match?.params.submissionId;

  const scenario = parseScenario(searchParams.get('mock'));
  const search = searchParams.get('q') ?? '';
  const rawStatus = searchParams.get('status');
  const status: StatusFilter = isStatusFilter(rawStatus) ? rawStatus : 'all';

  const updateParams = (mutate: (next: URLSearchParams) => void) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        mutate(next);
        return next;
      },
      { replace: true },
    );
  };

  const clearFilters = () => {
    updateParams((next) => {
      next.delete('q');
      next.delete('status');
    });
  };

  const rowSearch = useMemo(() => {
    const next = new URLSearchParams();
    for (const key of ['q', 'status', 'mock']) {
      const value = searchParams.get(key);
      if (value) next.set(key, value);
    }
    const text = next.toString();
    return text ? `?${text}` : '';
  }, [searchParams]);

  const rows = useMemo<QueueRow[]>(() => {
    const submissions = query.data ?? [];
    return [...submissions]
      .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
      .map((submission) => {
        const latestDecision = decisions[submission.id]?.at(-1);
        const effectiveStatus = getEffectiveStatus(submission, latestDecision);
        return {
          submission,
          status: effectiveStatus,
          latestDecision,
          marker: markerFor(submission, effectiveStatus, latestDecision),
        };
      });
  }, [query.data, decisions]);

  const counts = useMemo<Record<StatusFilter, number>>(() => {
    const next: Record<StatusFilter, number> = {
      all: rows.length,
      new: 0,
      in_review: 0,
      awaiting_broker: 0,
      awaiting_authority: 0,
      decided: 0,
    };
    for (const row of rows) next[row.status] += 1;
    return next;
  }, [rows]);

  const needle = search.trim().toLowerCase();
  const isFiltering = needle.length > 0 || status !== 'all';
  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (status !== 'all' && row.status !== status) return false;
        return needle ? matchesSearch(row, needle) : true;
      }),
    [rows, status, needle],
  );

  if (query.isPending) return <QueuePaneSkeleton />;

  if (query.isError) {
    return (
      <div className="panel flex flex-col gap-3 p-4">
        <ReceiveDemoSubmission className="flex" />
        <div role="alert" className="rounded-[12px] border border-danger-line bg-danger-soft p-3.5">
          <p className="text-small font-semibold text-ink">Mock inbox unavailable</p>
          <p className="mt-1 text-meta leading-5 text-ink-soft">
            No submissions loaded. Check the connector, then retry.{' '}
            {scenario === 'error' ? (
              <>
                Demo scenario:{' '}
                <code className="rounded-control bg-panel px-1 font-mono text-meta text-ink-soft">?mock=error</code>.
              </>
            ) : null}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void query.refetch();
              }}
              loading={query.isFetching}
            >
              Try again
            </Button>
            <Link to="/queue" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
              Load demo data
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="panel flex flex-col gap-3 p-4">
        <ReceiveDemoSubmission className="flex" />
        <div className="rounded-[12px] border border-line bg-panel p-3.5">
          <p className="text-small font-semibold text-ink">No submissions in the mock inbox</p>
          <p className="mt-1 text-meta leading-5 text-ink-muted">
            No broker emails grouped for this run.
            {scenario === 'empty' ? (
              <>
                {' '}
                Demo scenario:{' '}
                <code className="rounded-control bg-inset px-1 font-mono text-meta text-ink-soft">?mock=empty</code>.
              </>
            ) : null}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link to="/queue" className={buttonClassName({ variant: 'primary', size: 'sm' })}>
              Load demo data
            </Link>
            <Link to="/guidelines" className={buttonClassName({ variant: 'ghost', size: 'sm' })}>
              Guidelines
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const visibleFilters = FILTERS.filter((filter) => filter === 'all' || counts[filter] > 0 || filter === status);

  return (
    <div className="panel flex flex-col overflow-hidden">
      {queueRoute ? <h1 className="sr-only min-[1100px]:hidden">Submission queue</h1> : null}

      <div className="px-4 pt-4">
        <div className="relative">
          <MagnifyingGlass
            size={16}
            weight="regular"
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              const value = event.target.value;
              updateParams((next) => {
                if (value) next.set('q', value);
                else next.delete('q');
              });
            }}
            placeholder="Search business, broker, ref"
            aria-label="Search submissions"
            className="field-input h-10 py-0 pl-9 pr-9 text-small [&::-webkit-search-cancel-button]:hidden"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() =>
                updateParams((next) => {
                  next.delete('q');
                })
              }
              className="press absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              <X size={12} weight="bold" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <ReceiveDemoSubmission className="mt-2.5 flex" />
      </div>

      <div
        role="group"
        aria-label="Filter submissions by status"
        className="flex flex-wrap items-center gap-1.5 px-4 py-3"
      >
        {visibleFilters.map((filter) => {
          const active = filter === status;
          const count = filter === 'all' ? rows.length : counts[filter];
          const nextStatus = active || filter === 'all' ? '' : filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              onClick={() =>
                updateParams((next) => {
                  if (nextStatus) next.set('status', nextStatus);
                  else next.delete('status');
                })
              }
              className={cn(
                'press inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-meta outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                active
                  ? 'bg-ink font-medium text-white'
                  : 'bg-inset font-medium text-ink-soft hover:bg-hover hover:text-ink',
              )}
            >
              {filter === 'all' ? 'All' : STATUS_LABEL[filter]}
              <span className={cn('font-mono tabular-nums', active ? 'text-white/70' : 'text-ink-muted')}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isFiltering ? (
        <div
          className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-meta text-ink-muted"
          aria-live="polite"
        >
          <p>
            {filtered.length} of {rows.length}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="press rounded-full font-medium text-accent outline-none hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear filters
          </button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="border-t border-line px-4 py-6">
          <p className="text-small font-semibold text-ink">No matches</p>
          <p className="mt-1 text-meta leading-5 text-ink-muted">Try another status or search.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="press mt-3 inline-flex h-8 items-center rounded-full border border-line bg-panel px-3 text-meta font-medium text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="flex flex-col gap-0.5 border-t border-line px-2 pb-2 pt-2" aria-label="Submissions, newest received first">
          {filtered.map((row) => {
            const { submission, marker } = row;
            const active = submission.id === activeId;
            return (
              <li key={submission.id}>
                <Link
                  to={{ pathname: `/submissions/${submission.id}`, search: rowSearch }}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'press flex min-h-[60px] items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent',
                    active ? 'bg-inset' : 'hover:bg-hover',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold tracking-[-0.005em] text-ink">
                      {submission.businessName}
                    </span>
                    <span className="block truncate text-meta text-ink-muted">
                      {submission.city}, {submission.state} &middot; {formatMillions(submission.insuredValue)}
                    </span>
                  </span>
                  <span className={cn('shrink-0 whitespace-nowrap text-meta font-medium', MARKER_TONE[marker.tone])}>
                    {marker.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
