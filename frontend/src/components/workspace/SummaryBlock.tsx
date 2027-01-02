import type { ReportBlock, Submission } from '../../data/types';
import { formatDateTime } from '../../lib/format';
import { Chip } from '../ui/Chip';
import { Panel } from '../ui/Panel';

interface SummaryBlockProps {
  submission: Submission;
  block: Extract<ReportBlock, { type: 'summary' }>;
}

/**
 * The agent-composed summary. Its text is shown as written and never carries a recommendation.
 */
export function SummaryBlock({ submission, block }: SummaryBlockProps) {
  const paragraphs = block.body
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <Panel aria-labelledby="report-summary-title">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-5 pb-2 pt-5 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 id="report-summary-title" className="text-lead text-ink">
            Preparation report
          </h2>
          <p className="text-meta text-ink-muted">{formatDateTime(submission.report.preparedAt)}</p>
        </div>
        <Chip tone="neutral">No decision</Chip>
      </header>
      <div className="px-5 pb-6 pt-2 sm:px-6">
        {paragraphs.map((paragraph, index) => (
          <p key={index} className="mt-2.5 text-body text-ink first:mt-0">
            {paragraph}
          </p>
        ))}
      </div>
    </Panel>
  );
}
