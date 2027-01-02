import { useEffect, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Copy, Info, Terminal, X } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useMatch } from 'react-router-dom';
import { liveTrialsQueryKey, fetchLiveTrials } from '../api/trialClient';
import type { Submission } from '../data/types';
import { useSubmission } from '../hooks/useSubmission';
import { cn } from '../lib/cn';
import { formatClock, formatDateTimeWithZone } from '../lib/format';
import { Z_INDEX } from '../lib/layers';
import './devAgentTrace.css';
import {
  buildAgentTrace,
  type AgentTrace,
  type AgentTraceMessage,
  type AgentTraceStep,
  type AgentTraceStepId,
  type AgentTraceStepKind,
  type AgentTraceToolCall,
} from './agentTrace';

function KindBadge({ kind }: { kind: AgentTraceStepKind }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center rounded-control border px-1.5 font-mono text-[9.5px] font-medium uppercase leading-[1.35] tracking-[0.06em]',
        kind === 'llm'
          ? 'border-white/15 bg-ink text-white'
          : 'border-line-strong bg-panel text-ink-muted',
      )}
    >
      {kind === 'llm' ? 'LLM' : 'Code'}
    </span>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => {
        void handleCopy();
      }}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      className="press inline-flex h-7 shrink-0 items-center gap-1 rounded-control border border-line bg-panel px-2 text-[11px] font-medium text-ink-soft outline-none transition-colors hover:bg-inset hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {copied ? (
        <Check size={12} weight="bold" aria-hidden="true" className="text-accent" />
      ) : (
        <Copy size={12} weight="regular" aria-hidden="true" />
      )}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function inputCopyText(step: AgentTraceStep): string {
  const sections: string[] = [];
  for (const message of step.messages ?? []) {
    sections.push(`[${message.role === 'system' ? 'System prompt' : 'User message'}]\n${message.content}`);
  }
  for (const call of step.toolCalls ?? []) {
    sections.push(`[Tool call: ${call.name}]\nArguments:\n${call.arguments}\nResult:\n${call.result}`);
  }
  if (step.input) sections.push(step.input);
  return sections.join('\n\n');
}

function outputCopyText(step: AgentTraceStep): string {
  if (step.rawOutput) {
    return `[Raw model output]\n${step.rawOutput}\n\n[Parsed result]\n${step.result}`;
  }
  return step.result;
}

const preClass =
  'whitespace-pre-wrap [overflow-wrap:anywhere] rounded-control border border-line bg-page px-3 py-2.5 font-mono text-[11.5px] leading-[1.65] text-ink-soft';

function MessageBlock({ message }: { message: AgentTraceMessage }) {
  const isSystem = message.role === 'system';
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'inline-flex h-5 items-center rounded-control border px-1.5 font-mono text-[10px] font-medium uppercase leading-3 tracking-[0.05em]',
            isSystem
              ? 'border-accent-line bg-accent-soft text-accent-hover'
              : 'border-line-strong bg-inset text-ink-soft',
          )}
        >
          {isSystem ? 'System' : 'User'}
        </span>
      </div>
      <pre className={cn(preClass, 'mt-1.5')}>{message.content}</pre>
    </div>
  );
}

function ToolCallsBlock({ toolCalls }: { toolCalls: AgentTraceToolCall[] }) {
  return (
    <div className="border-t border-line pt-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
        Tool calls ({toolCalls.length})
      </p>
      <div className="mt-2 flex flex-col gap-3">
        {toolCalls.map((call, index) => (
          <div key={`${call.name}-${index}`} className="rounded-control border border-line bg-panel px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-5 items-center rounded-control border border-line-strong bg-panel px-1.5 font-mono text-[10.5px] leading-3 text-ink-soft">
                {call.name}
              </span>
            </div>
            <p className="mt-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-muted">Arguments</p>
            <pre className={cn(preClass, 'mt-1 px-2.5 py-2 text-[11px] leading-[1.6]')}>{call.arguments}</pre>
            <p className="mt-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-muted">Result</p>
            <pre className={cn(preClass, 'mt-1 px-2.5 py-2 text-[11px] leading-[1.6]')}>{call.result}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}

interface DataPanelProps {
  title: string;
  copyLabel: string;
  copyText: string;
  children: ReactNode;
}

function DataPanel({ title, copyLabel, copyText, children }: DataPanelProps) {
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-panel border border-line bg-panel">
      <header className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-2.5">
        <h4 className="text-[11px] font-semibold uppercase leading-4 tracking-[0.07em] text-ink-muted">{title}</h4>
        <CopyButton text={copyText} label={copyLabel} />
      </header>
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 px-3.5 py-3.5">{children}</div>
    </section>
  );
}

function StepDetail({ step }: { step: AgentTraceStep }) {
  return (
    <section className="mt-5" aria-label={`Step detail: ${step.title}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[17px] font-semibold leading-6 tracking-[-0.02em] text-ink">{step.title}</h3>
            <KindBadge kind={step.kind} />
          </div>
          <p className="mt-1.5 max-w-[80ch] text-[13px] leading-5 text-ink-soft">{step.summary}</p>
        </div>
        <span className="shrink-0 rounded-control border border-line bg-panel px-2 py-1 font-mono text-[10.5px] leading-3 tabular-nums text-ink-muted">
          {formatClock(step.at)}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        <DataPanel title="Input" copyLabel="input" copyText={inputCopyText(step)}>
          {step.messages?.map((message, index) => (
            <MessageBlock key={`${message.role}-${index}`} message={message} />
          ))}
          {step.toolCalls && step.toolCalls.length > 0 ? <ToolCallsBlock toolCalls={step.toolCalls} /> : null}
          {step.input ? <pre className={preClass}>{step.input}</pre> : null}
        </DataPanel>

        <DataPanel title="Output" copyLabel="output" copyText={outputCopyText(step)}>
          {step.rawOutput ? (
            <>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  Raw output
                </p>
                <pre className="mt-1.5 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-control border border-ink bg-ink px-3 py-2.5 font-mono text-[11.5px] leading-[1.65] text-white/90">
                  {step.rawOutput}
                </pre>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">Parsed</p>
                <p className="mt-1.5 rounded-control border border-line bg-page px-3 py-2.5 text-[12.5px] leading-5 text-ink-soft">
                  {step.result}
                </p>
              </div>
            </>
          ) : (
            <pre className={preClass}>{step.result}</pre>
          )}
        </DataPanel>
      </div>
    </section>
  );
}

function StepNav({
  trace,
  selectedId,
  onSelect,
}: {
  trace: AgentTrace;
  selectedId: AgentTraceStepId;
  onSelect: (id: AgentTraceStepId) => void;
}) {
  return (
    <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Agent steps">
      {trace.steps.map((step, index) => {
        const active = step.id === selectedId;
        return (
          <li key={step.id} className="min-w-0">
            <button
              type="button"
              onClick={() => onSelect(step.id)}
              aria-pressed={active}
              className={cn(
                'press flex h-full w-full flex-col gap-1.5 rounded-control border px-3 py-2.5 text-left outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                active
                  ? 'border-accent bg-accent-soft/50 '
                  : 'border-line bg-panel hover:border-line-strong hover:bg-panel',
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span
                  className={cn(
                    'font-mono text-[10.5px] leading-3 tabular-nums',
                    active ? 'text-accent-hover' : 'text-ink-muted',
                  )}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <KindBadge kind={step.kind} />
              </span>
              <span className="text-[12.5px] font-medium leading-4 text-ink">{step.title}</span>
              <span className="font-mono text-[10.5px] leading-3 tabular-nums text-ink-muted">
                {formatClock(step.at)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function TraceDrawer({
  submission,
  liveTrace,
  open,
  onOpenChange,
}: {
  submission: Submission;
  liveTrace: AgentTrace | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trace = liveTrace ?? buildAgentTrace(submission);
  const [selectedId, setSelectedId] = useState<AgentTraceStepId>(trace.steps[0]?.id ?? 'intake');
  const activeStep = trace.steps.find((step) => step.id === selectedId) ?? trace.steps[0];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" style={{ zIndex: Z_INDEX.overlay }} />
        <Dialog.Content
          className="sheet-right flex flex-col bg-page outline-none"
          style={{ zIndex: Z_INDEX.modal }}
        >
          <header className="flex items-start justify-between gap-4 border-b border-line bg-panel px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-control border border-line bg-inset text-ink-soft"
              >
                <Terminal size={18} weight="regular" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Dialog.Title className="text-[15px] font-semibold leading-6 tracking-[-0.012em] text-ink">
                    Agent trace
                  </Dialog.Title>
                  <span className="inline-flex h-5 items-center rounded-control bg-ink px-1.5 font-mono text-[9px] font-medium uppercase leading-[1.35] tracking-[0.06em] text-white">
                    Dev only
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[12.5px] leading-5 text-ink-muted">
                  {submission.businessName} <span className="text-line-strong">/</span> {submission.id}
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close agent trace"
                className="press grid size-9 shrink-0 place-items-center rounded-control border border-transparent text-ink-soft outline-none transition-colors hover:border-line hover:bg-inset hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X size={18} weight="regular" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex items-start gap-2.5 rounded-panel border border-accent-line bg-accent-soft/45 px-4 py-3">
              <Info size={16} weight="regular" aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
              <Dialog.Description className="text-[12.5px] leading-5 text-ink-soft">
                <span className="font-semibold text-ink">{trace.notice}</span> {trace.noticeDetail}
              </Dialog.Description>
            </div>

            <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 rounded-panel border border-line bg-panel px-4 py-3 sm:grid-cols-3">
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">Provider</dt>
                <dd className="mt-0.5 text-[12px] leading-5 text-ink-soft">{trace.providerLabel}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">Model</dt>
                <dd className="mt-0.5 text-[12px] leading-5 text-ink-soft">{trace.modelLabel}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">Saved</dt>
                <dd className="mt-0.5 text-[12px] leading-5 text-ink-soft">
                  {formatDateTimeWithZone(trace.savedAt)}
                </dd>
              </div>
            </dl>

            <StepNav trace={trace} selectedId={activeStep?.id ?? 'intake'} onSelect={setSelectedId} />
            {activeStep ? <StepDetail step={activeStep} /> : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DevAgentTracePanel({
  submission,
  liveTrace,
}: {
  submission: Submission;
  liveTrace: AgentTrace | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open dev agent trace"
        title="Agent trace"
        className="press inline-flex size-9 shrink-0 items-center justify-center rounded-control border border-line-strong bg-panel text-ink-soft outline-none transition-colors hover:bg-inset hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-10 sm:w-auto sm:justify-start sm:gap-1.5 sm:px-2.5"
      >
        <Terminal size={15} weight="regular" aria-hidden="true" />
        <span className="hidden text-[12px] font-medium sm:inline">Agent trace</span>
        <span className="hidden rounded-control bg-ink px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase leading-[1.35] tracking-[0.06em] text-white sm:inline">
          Dev
        </span>
      </button>
      <TraceDrawer
        submission={submission}
        liveTrace={liveTrace}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

/**
 * Dev-only header control. AppShell lazy-loads this module behind `import.meta.env.DEV`,
 * so the toggle, drawer, and trace builder are absent from production builds.
 */
export default function DevAgentTrace() {
  const match = useMatch('/submissions/:submissionId');
  const submissionId = match?.params.submissionId;
  const query = useSubmission(submissionId);
  const trialQuery = useQuery({
    queryKey: liveTrialsQueryKey,
    queryFn: fetchLiveTrials,
    enabled: Boolean(submissionId),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  if (!submissionId || !query.data) return null;
  const liveTrial = trialQuery.data?.get(submissionId) ?? null;
  const liveTrace =
    liveTrial &&
    liveTrial.submission.id === submissionId &&
    liveTrial.trace &&
    liveTrial.trace.steps.length === 5 &&
    liveTrial.trace.submissionId === submissionId
      ? liveTrial.trace
      : null;
  return (
    <DevAgentTracePanel key={submissionId} submission={query.data} liveTrace={liveTrace} />
  );
}
