import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle, Copy } from '@phosphor-icons/react';
import type { Submission } from '../../data/types';
import { buildClarificationDraft } from '../../lib/clarification';
import { pluralize } from '../../lib/format';
import { useToast } from '../../store/useToast';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { EmptyState } from '../ui/StateViews';

/**
 * Copyable broker clarification draft built from open items. Nothing is sent from this demo.
 */
export function ClarificationPanel({ submission }: { submission: Submission }) {
  const { toast } = useToast();
  const draft = useMemo(() => buildClarificationDraft(submission), [submission]);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (!draft) return;
    const text = `To: ${draft.to}\nSubject: ${draft.subject}\n\n${draft.body}`;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard is not available in this browser.');
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast('Draft copied.', 'success');
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2400);
    } catch {
      toast('Could not copy. Select the text and copy manually.', 'error');
    }
  };

  if (!draft) {
    return (
      <EmptyState
        tone="positive"
        icon={<CheckCircle size={19} weight="regular" />}
        title="No broker clarification needed"
        body={<p>No missing items or unresolved conflicts. Appetite exceptions stay internal.</p>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta leading-5 text-ink-muted">
          {pluralize(draft.items.length, 'broker request')} from open items. Nothing sent from this demo.
        </p>
        <Chip tone="outline">Draft only</Chip>
      </div>

      <div className="overflow-hidden rounded-control border border-line">
        <dl className="border-b border-line bg-inset px-3.5 py-2.5 text-meta leading-5">
          <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-2">
            <dt className="text-ink-muted">To</dt>
            <dd className="min-w-0 break-words text-ink">
              {draft.toName} <span className="break-all text-ink-muted">&lt;{draft.to}&gt;</span>
            </dd>
          </div>
          <div className="mt-1 grid grid-cols-[3.25rem_minmax(0,1fr)] gap-2">
            <dt className="text-ink-muted">Subject</dt>
            <dd className="min-w-0 break-words text-ink">{draft.subject}</dd>
          </div>
        </dl>
        <div className="px-3.5 py-3.5">
          <pre className="whitespace-pre-wrap break-words font-sans text-small leading-[1.65] text-ink-soft">
            {draft.body}
          </pre>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="max-w-[42ch] text-meta leading-5 text-ink-muted">
          Copy into your broker email. Sending stays with you.
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void handleCopy();
          }}
          leadingIcon={
            copied ? (
              <Check size={14} weight="bold" aria-hidden="true" />
            ) : (
              <Copy size={14} weight="regular" aria-hidden="true" />
            )
          }
        >
          {copied ? 'Copied' : 'Copy draft'}
        </Button>
      </div>
    </div>
  );
}
