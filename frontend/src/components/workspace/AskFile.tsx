import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUp, ArrowUpRight, ChatCircle, CircleNotch, X } from '@phosphor-icons/react';
import { askFile, type AskResult } from '../../api/askClient';
import type { Submission } from '../../data/types';
import {
  ASK_MAX_HISTORY_TURNS,
  ASK_MAX_QUESTION_CHARS,
  askSuggestions,
  resolveAskVisual,
  type AskHistoryTurn,
  type AskVisual,
} from '../../lib/ask';
import { formatCurrency } from '../../lib/format';
import { Z_INDEX } from '../../lib/layers';
import { Panel } from '../ui/Panel';
import { AuthorityPath } from './AuthorityPath';
import { ExposureBar } from './ExposureBar';

const ASK_LABEL = 'Ask AI about this file';

interface PendingExchange {
  id: number;
  question: string;
  status: 'pending';
}

interface DoneExchange {
  id: number;
  question: string;
  status: 'done';
  answer: string;
  citations: string[];
  visual: AskVisual | null;
}

interface FailedExchange {
  id: number;
  question: string;
  status: 'error';
  error: string;
}

type AskExchange = PendingExchange | DoneExchange | FailedExchange;

function historyFrom(exchanges: readonly AskExchange[]): AskHistoryTurn[] {
  return exchanges
    .filter((exchange): exchange is DoneExchange => exchange.status === 'done')
    .slice(-ASK_MAX_HISTORY_TURNS)
    .map((exchange) => ({ question: exchange.question, answer: exchange.answer }));
}

function AskVisualCard({
  visual,
  submission,
}: {
  visual: AskVisual | null;
  submission: Submission;
}) {
  const resolved = resolveAskVisual(visual, submission);
  if (!resolved) return null;

  if (resolved.type === 'authority_path') {
    return (
      <div className="mt-4">
        <AuthorityPath submission={submission} embedded />
      </div>
    );
  }

  const { location } = resolved;
  return (
    <div className="mt-4">
      <Panel className="rounded-[12px] px-4 py-4">
        <div className="flex items-start justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="text-meta text-ink-muted">{location.label}</p>
            <p className="mt-0.5 text-small font-medium leading-5 text-ink">{location.address}</p>
            <p className="text-meta text-ink-muted">
              {location.city}, {location.state} {location.zip}
            </p>
          </div>
          <p className="shrink-0 font-mono text-meta font-medium text-ink tabular-nums">
            {formatCurrency(location.values.total)}
          </p>
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <ExposureBar values={location.values} stacked />
        </div>
      </Panel>
    </div>
  );
}

/**
 * Read-only Ask AI drawer. Questions are answered from the current file's
 * structured context. Conversation state lives with the file and resets on file change.
 */
export function AskFile({ submission }: { submission: Submission }) {
  const [open, setOpen] = useState(false);
  const [exchanges, setExchanges] = useState<AskExchange[]>([]);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const nextId = useRef(1);

  const descriptionId = useId();
  const inputId = useId();
  const loading = exchanges.some((exchange) => exchange.status === 'pending');

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [exchanges, open]);

  const updateExchange = (id: number, next: AskExchange) => {
    setExchanges((current) => current.map((item) => (item.id === id ? next : item)));
  };

  const runQuestion = async (
    exchangeId: number,
    question: string,
    history: AskHistoryTurn[],
  ) => {
    try {
      const result: AskResult = await askFile(submission, question, history);
      updateExchange(exchangeId, {
        id: exchangeId,
        question,
        status: 'done',
        answer: result.answer,
        citations: result.citations,
        visual: result.visual,
      });
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim()
          ? error.message
          : 'The question could not be answered. Try again.';
      updateExchange(exchangeId, { id: exchangeId, question, status: 'error', error: message });
    } finally {
      busyRef.current = false;
    }
  };

  const send = (raw: string) => {
    if (busyRef.current) return;
    const question = raw.replace(/\s+/g, ' ').trim().slice(0, ASK_MAX_QUESTION_CHARS);
    if (!question) return;
    const id = nextId.current;
    nextId.current += 1;
    const history = historyFrom(exchanges);
    busyRef.current = true;
    setExchanges((current) => [...current, { id, question, status: 'pending' }]);
    setDraft('');
    void runQuestion(id, question, history);
  };

  const retry = (exchangeId: number) => {
    if (busyRef.current) return;
    const index = exchanges.findIndex((item) => item.id === exchangeId);
    if (index < 0) return;
    const target = exchanges[index];
    if (target.status !== 'error') return;
    const history = historyFrom(exchanges.slice(0, index));
    busyRef.current = true;
    updateExchange(exchangeId, { id: exchangeId, question: target.question, status: 'pending' });
    void runQuestion(exchangeId, target.question, history);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  };

  const suggestions = askSuggestions(submission);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="press inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] border border-ink bg-ink px-4 text-body font-medium text-white outline-none hover:border-ink-soft hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:bg-ink min-[560px]:w-auto"
        >
          <ChatCircle size={17} weight="regular" aria-hidden="true" />
          {ASK_LABEL}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" style={{ zIndex: Z_INDEX.overlay }} />
        <Dialog.Content
          className="ask-sheet"
          style={{ zIndex: Z_INDEX.modal }}
          aria-describedby={descriptionId}
          onOpenAutoFocus={(event) => {
            const input = inputRef.current;
            if (!input) return;
            event.preventDefault();
            input.focus();
          }}
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 pb-4 pt-5">
            <div className="min-w-0">
              <Dialog.Title className="text-section text-ink">{ASK_LABEL}</Dialog.Title>
              <Dialog.Description
                id={descriptionId}
                className="mt-1 text-small leading-5 text-ink-muted"
              >
                Read-only answers from this file. The agent does not recommend or decide.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={`Close ${ASK_LABEL}`}
                className="press -mr-1.5 -mt-1 grid size-9 shrink-0 place-items-center rounded-[10px] text-ink-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X size={17} weight="regular" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </header>

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            {exchanges.length === 0 ? (
              <div className="flex flex-col gap-2.5">
                <p className="text-meta font-medium text-ink-muted">Suggested questions</p>
                <div className="flex flex-col gap-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => send(suggestion)}
                      className="group press flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] border border-line bg-panel px-3.5 py-2.5 text-left text-body text-ink outline-none hover:border-line-strong hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <span>{suggestion}</span>
                      <ArrowUpRight
                        size={15}
                        weight="regular"
                        aria-hidden="true"
                        className="shrink-0 text-ink-muted transition-colors group-hover:text-ink"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {exchanges.map((exchange) => (
                  <article key={exchange.id}>
                    <div className="rounded-[12px] bg-inset px-3.5 py-3">
                      <p className="text-meta font-medium text-ink-muted">You</p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-body text-ink">
                        {exchange.question}
                      </p>
                    </div>
                    <div className="mt-3.5">
                      {exchange.status === 'pending' ? (
                        <p
                          role="status"
                          className="flex items-center gap-2 text-small text-ink-muted"
                        >
                          <CircleNotch
                            size={15}
                            weight="bold"
                            className="spin shrink-0"
                            aria-hidden="true"
                          />
                          Reading this file...
                        </p>
                      ) : null}

                      {exchange.status === 'error' ? (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center gap-x-3 gap-y-2"
                        >
                          <p className="text-small leading-5 text-danger">{exchange.error}</p>
                          <button
                            type="button"
                            onClick={() => retry(exchange.id)}
                            disabled={loading}
                            className="press rounded-[8px] border border-line-strong bg-panel px-2.5 py-1 text-meta font-medium text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:text-ink-disabled"
                          >
                            Retry
                          </button>
                        </div>
                      ) : null}

                      {exchange.status === 'done' ? (
                        <div aria-live="polite">
                          <p className="whitespace-pre-wrap break-words text-body leading-6 text-ink">
                            {exchange.answer}
                          </p>
                          {exchange.citations.length > 0 ? (
                            <p className="mt-2 text-meta leading-5 text-ink-muted">
                              From: {exchange.citations.join(', ')}
                            </p>
                          ) : null}
                          <AskVisualCard visual={exchange.visual} submission={submission} />
                        </div>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={onSubmit} className="shrink-0 border-t border-line px-5 pb-5 pt-4">
            <div className="rounded-[14px] border border-line-strong bg-panel px-3.5 pb-2.5 pt-3 transition-[border-color,box-shadow] duration-150 focus-within:border-ink focus-within:ring-[3px] focus-within:ring-ink/10">
              <label htmlFor={inputId} className="sr-only">
                Question
              </label>
              <textarea
                id={inputId}
                ref={inputRef}
                rows={2}
                maxLength={ASK_MAX_QUESTION_CHARS}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
                disabled={loading}
                placeholder="Ask about this file"
                className="block w-full resize-none bg-transparent text-body leading-6 text-ink outline-none placeholder:text-ink-muted disabled:cursor-not-allowed disabled:opacity-60"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="hidden text-meta text-ink-muted min-[420px]:inline">
                  Enter to send, Shift+Enter for a new line
                </span>
                <div className="ml-auto flex items-center gap-2.5">
                  <span className="font-mono text-meta text-ink-muted tabular-nums">
                    {draft.length}/{ASK_MAX_QUESTION_CHARS}
                  </span>
                  <button
                    type="submit"
                    aria-label="Send question"
                    disabled={loading || !draft.trim()}
                    className="press grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white outline-none hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-inset disabled:text-ink-disabled"
                  >
                    {loading ? (
                      <CircleNotch size={16} weight="bold" className="spin" aria-hidden="true" />
                    ) : (
                      <ArrowUp size={16} weight="bold" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
