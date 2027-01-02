import { useDocumentTitle } from '../hooks/useDocumentTitle';

/**
 * Desktop /queue right pane. The list itself is rendered beside this page by ConsoleLayout.
 */
export function QueuePage() {
  useDocumentTitle('Submission queue');

  return (
    <div className="queue-prompt">
      <p className="text-meta font-medium text-ink-muted">Triage console</p>
      <h1 className="mt-2 text-title font-bold text-ink">Submission queue</h1>
      <p className="mt-2.5 max-w-[38ch] text-body leading-6 text-ink-muted">
        Select a submission to review the file and record a decision.
      </p>
    </div>
  );
}
