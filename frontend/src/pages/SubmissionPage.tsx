import { useMemo, useRef, type KeyboardEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowsClockwise,
  Compass,
  FileMagnifyingGlass,
  WarningCircle,
} from '@phosphor-icons/react';
import { parseScenario } from '../api/mockClient';
import { Button } from '../components/ui/Button';
import { buttonClassName } from '../components/ui/buttonStyles';
import { EmptyState, ErrorState } from '../components/ui/StateViews';
import { AppetiteBlock } from '../components/workspace/AppetiteBlock';
import { AskFile } from '../components/workspace/AskFile';
import { AuditPanel } from '../components/workspace/AuditPanel';
import { AuthorityPath } from '../components/workspace/AuthorityPath';
import { BusinessContextBlock } from '../components/workspace/BusinessContextBlock';
import { ChecksPanel } from '../components/workspace/ChecksPanel';
import { ClarificationPanel } from '../components/workspace/ClarificationPanel';
import { DecisionDock } from '../components/workspace/DecisionDock';
import { DocumentsPanel } from '../components/workspace/DocumentsPanel';
import { FlagsPanel } from '../components/workspace/FlagsPanel';
import { OverviewPanel } from '../components/workspace/OverviewPanel';
import { SubmissionSkeleton } from '../components/workspace/SubmissionSkeleton';
import { SummaryBlock } from '../components/workspace/SummaryBlock';
import { AUTHORITY_LABEL } from '../lib/authority';
import { cn } from '../lib/cn';
import { getEffectiveStatus, getRouting, STATUS_LABEL } from '../lib/derive';
import { formatCurrency, formatDateTimeWithZone } from '../lib/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useSubmission } from '../hooks/useSubmission';
import { useDemoStore } from '../store/useDemoStore';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'research', label: 'Research' },
  { id: 'appetite', label: 'Appetite' },
  { id: 'documents', label: 'Documents' },
  { id: 'draft', label: 'Broker draft' },
  { id: 'audit', label: 'Audit' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isTabId(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

const codeClass = 'rounded-control bg-panel px-1 font-mono text-meta text-ink-soft';

function BackToQueueLink({ search }: { search: string }) {
  return (
    <Link
      to={{ pathname: '/queue', search }}
      className="press inline-flex h-9 w-fit items-center gap-1.5 rounded-full px-3 text-meta font-medium text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ArrowLeft size={14} weight="bold" aria-hidden="true" />
      Queue
    </Link>
  );
}

export function SubmissionPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const query = useSubmission(submissionId);
  const [searchParams, setSearchParams] = useSearchParams();
  const scenario = parseScenario(searchParams.get('mock'));
  const { decisions } = useDemoStore();
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const submission = query.data ?? null;
  const latestDecision = submission ? decisions[submission.id]?.at(-1) : undefined;
  const rawTab = searchParams.get('tab');
  const activeTab: TabId = isTabId(rawTab) ? rawTab : 'overview';

  const backSearch = useMemo(() => {
    const next = new URLSearchParams();
    for (const key of ['q', 'status', 'mock']) {
      const value = searchParams.get(key);
      if (value) next.set(key, value);
    }
    const text = next.toString();
    return text ? `?${text}` : '';
  }, [searchParams]);

  const selectTab = (nextTab: TabId) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (nextTab === 'overview') next.delete('tab');
        else next.set('tab', nextTab);
        return next;
      },
      { replace: true },
    );
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('file-details')?.scrollIntoView({
      block: 'start',
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex].id;
    selectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  useDocumentTitle(
    submission
      ? submission.businessName
      : query.isPending
        ? 'Loading submission'
        : query.isError
          ? 'Submission unavailable'
          : 'Submission not found',
  );

  if (query.isPending) {
    return <SubmissionSkeleton />;
  }

  if (query.isError) {
    return (
      <div className="file-content flex flex-col gap-4">
        <BackToQueueLink search={backSearch} />
        <ErrorState
          icon={<WarningCircle size={19} weight="regular" />}
          title="Could not load submission"
          body={
            <p>
              The mock inbox did not respond. Nothing was changed on the file.{' '}
              {scenario === 'error' ? (
                <>
                  Demo scenario: <code className={codeClass}>?mock=error</code>.
                </>
              ) : null}
            </p>
          }
          action={
            <>
              <Button
                variant="primary"
                onClick={() => {
                  void query.refetch();
                }}
                loading={query.isFetching}
                leadingIcon={<ArrowsClockwise size={14} weight="regular" aria-hidden="true" />}
              >
                Try again
              </Button>
              <Link to={{ pathname: '/queue', search: backSearch }} className={buttonClassName({ variant: 'secondary', size: 'md' })}>
                Back to queue
              </Link>
              {scenario === 'error' ? (
                <Link
                  to={`/submissions/${submissionId ?? ''}`}
                  className={buttonClassName({ variant: 'ghost', size: 'md' })}
                >
                  Load demo data
                </Link>
              ) : null}
            </>
          }
        />
      </div>
    );
  }

  if (!submission) {
    return (
      <div className="file-content flex flex-col gap-4">
        <BackToQueueLink search={backSearch} />
        <EmptyState
          icon={
            scenario === 'empty' ? (
              <Compass size={19} weight="regular" />
            ) : (
              <FileMagnifyingGlass size={19} weight="regular" />
            )
          }
          title="Submission not in the demo queue"
          body={
            scenario === 'empty' ? (
              <p>
                No packets returned for this run. Demo scenario: <code className={codeClass}>?mock=empty</code>.
              </p>
            ) : (
              <p>
                No submission matches <code className={codeClass}>{submissionId ?? 'this reference'}</code>. Check
                the reference or return to the queue.
              </p>
            )
          }
          action={
            <>
              <Link to={{ pathname: '/queue', search: backSearch }} className={buttonClassName({ variant: 'primary', size: 'md' })}>
                Back to queue
              </Link>
              <Link to="/guidelines" className={buttonClassName({ variant: 'ghost', size: 'md' })}>
                Guidelines
              </Link>
            </>
          }
        />
      </div>
    );
  }

  const status = getEffectiveStatus(submission, latestDecision);
  const routing = getRouting(submission);
  const authority = AUTHORITY_LABEL[routing.requiredAuthority];
  const readinessLabel = submission.readiness === 'ready' ? 'Ready' : 'Needs clarification';
  const summaryBlock = submission.report.blocks.find((block) => block.type === 'summary');

  return (
    <article
      className="flex min-h-[calc(100dvh-3.5rem)] flex-col"
      aria-label={`Submission workspace for ${submission.businessName}`}
    >
      <div className="file-content flex flex-1 flex-col gap-4">
        <header>
          <div className="flex items-center justify-between gap-3 text-meta text-ink-muted">
            <div className="flex min-w-0 items-center gap-1.5">
              <Link
                to={{ pathname: '/queue', search: backSearch }}
                aria-label="Back to queue"
                className="press -ml-2 grid size-9 shrink-0 place-items-center rounded-full text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent min-[1100px]:hidden"
              >
                <ArrowLeft size={15} weight="bold" aria-hidden="true" />
              </Link>
              <p className="min-w-0 truncate">
                <span className="font-mono font-medium text-ink-soft">{submission.id}</span>
                <span className="hidden sm:inline">
                  <span className="px-1.5 text-line-strong" aria-hidden="true">
                    &middot;
                  </span>
                  Inbox {submission.inboxMessageId}
                </span>
              </p>
            </div>
            <p className="shrink-0 text-right">
              {STATUS_LABEL[status]}
              <span className="px-1.5 text-line-strong" aria-hidden="true">
                &middot;
              </span>
              {readinessLabel}
            </p>
          </div>

          <div className="mt-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-2.5">
            <h1 className="min-w-0 flex-1 text-section font-bold text-ink min-[1100px]:text-title">
              {submission.businessName}
            </h1>
            <AskFile key={submission.id} submission={submission} />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta leading-5 text-ink-muted">
            <span>
              <span className="font-medium text-ink">{formatCurrency(submission.insuredValue)}</span> insured value
            </span>
            <span aria-hidden="true" className="text-line-strong">
              &middot;
            </span>
            <span>
              {routing.hasAppetiteException ? (
                <>
                  {authority}, <span className="font-medium text-danger">appetite exception</span>
                </>
              ) : (
                `${authority} authority`
              )}
            </span>
            <span aria-hidden="true" className="text-line-strong">
              &middot;
            </span>
            <span>
              {submission.broker.name}, {submission.broker.firm}
            </span>
            <span aria-hidden="true" className="text-line-strong">
              &middot;
            </span>
            <span>{formatDateTimeWithZone(submission.receivedAt)}</span>
          </div>
        </header>

        <AuthorityPath submission={submission} />

        {summaryBlock?.type === 'summary' ? <SummaryBlock submission={submission} block={summaryBlock} /> : null}

        <div className="grid grid-cols-1 gap-4 min-[1100px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] min-[1100px]:items-start">
          <ChecksPanel submission={submission} />
          <FlagsPanel submission={submission} />
        </div>

        <section id="file-details" className="mt-1 scroll-mt-20">
          <div
            role="tablist"
            aria-label="File details"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-line bg-panel p-1 shadow-[0_1px_2px_rgb(17_17_17/0.05)] [&::-webkit-scrollbar]:hidden"
          >
            {TABS.map((tab, index) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  ref={(element) => {
                    tabRefs.current[tab.id] = element;
                  }}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                  className={cn(
                    'press h-8 shrink-0 rounded-full px-3.5 text-small outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                    selected
                      ? 'bg-ink font-medium text-white'
                      : 'font-medium text-ink-muted hover:bg-inset hover:text-ink',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            className="panel mt-4 px-5 pb-6 pt-5 sm:px-6"
          >
            {activeTab === 'overview' ? <OverviewPanel submission={submission} /> : null}
            {activeTab === 'research' ? <BusinessContextBlock research={submission.research} /> : null}
            {activeTab === 'appetite' ? <AppetiteBlock submission={submission} /> : null}
            {activeTab === 'documents' ? <DocumentsPanel submission={submission} /> : null}
            {activeTab === 'draft' ? <ClarificationPanel submission={submission} /> : null}
            {activeTab === 'audit' ? <AuditPanel submission={submission} /> : null}
          </div>
        </section>
      </div>

      <DecisionDock submission={submission} />
    </article>
  );
}
