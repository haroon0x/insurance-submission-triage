import { Info } from '@phosphor-icons/react';
import type { DocumentParseStatus, Submission, SubmissionDocument } from '../../data/types';
import { cn } from '../../lib/cn';
import { formatDate, pluralize } from '../../lib/format';

const PARSE_STYLE: Record<DocumentParseStatus, { label: string; tone: string; dot: string }> = {
  parsed: { label: 'Parsed', tone: 'text-success', dot: 'bg-success' },
  parsed_scan: { label: 'Scan read', tone: 'text-success', dot: 'bg-success' },
  stale: { label: 'Stale', tone: 'text-warn', dot: 'bg-warn' },
  missing: { label: 'Missing', tone: 'text-danger', dot: 'bg-danger' },
};

function DocumentRow({ doc }: { doc: SubmissionDocument }) {
  const style = PARSE_STYLE[doc.parseStatus];
  const isMissing = doc.parseStatus === 'missing';
  const meta = [doc.format, doc.pageCount ? pluralize(doc.pageCount, 'page') : null, doc.sizeLabel]
    .filter(Boolean)
    .join(', ');

  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="text-small font-semibold text-ink">{doc.kindLabel}</h3>
          <span className="font-mono text-meta uppercase tracking-[0.05em] text-ink-muted">{doc.format}</span>
        </div>
        <p className="mt-0.5 break-all font-mono text-meta leading-5 text-ink-soft">
          {doc.name ?? 'No file received'}
        </p>
        <p className="mt-0.5 text-meta leading-5 text-ink-muted">
          {isMissing ? doc.statusNote : `${meta}. ${doc.statusNote}.`}
        </p>
        <p className="mt-0.5 text-meta leading-4 text-ink-muted">
          {doc.source.attachmentIndex !== null
            ? `Attachment ${doc.source.attachmentIndex} of ${doc.source.attachmentCount}`
            : 'No attachment'}
        </p>
      </div>

      <span className={cn('inline-flex shrink-0 items-baseline gap-1.5 text-meta font-semibold', style.tone)}>
        <span aria-hidden="true" className={cn('size-1.5 shrink-0 translate-y-[-1px] rounded-full', style.dot)} />
        {style.label}
      </span>
    </li>
  );
}

/**
 * Documents received in the packet, with parse state. Inbox and date are stated once here.
 */
export function DocumentsPanel({ submission }: { submission: Submission }) {
  const docs = submission.documents;
  const received = docs.filter((doc) => doc.parseStatus !== 'missing').length;
  const missing = docs.length - received;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-meta leading-5 text-ink-muted">
        Shared inbox, {submission.inboxMessageId}, {formatDate(submission.receivedAt)}.{' '}
        {pluralize(received, 'attachment')} received{missing > 0 ? `, ${missing} missing` : ''}.
      </p>

      <ul className="flex flex-col divide-y divide-line border-y border-line">
        {docs.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} />
        ))}
      </ul>

      <p className="flex items-start gap-2 text-meta leading-5 text-ink-muted">
        <Info size={14} weight="regular" aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>
          Mock attachments. Names, sizes, and source references are demo data. Content is summarized in Overview.
        </span>
      </p>
    </div>
  );
}
