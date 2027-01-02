import { useDocumentTitle } from '../hooks/useDocumentTitle';

/**
 * Desktop /queue right pane. The list itself is rendered beside this page by ConsoleLayout.
 */
export function QueuePage() {
  useDocumentTitle('Submission queue');

  return (
    <div className="queue-prompt">
      <p className="font-mono text-meta font-medium uppercase tracking-[0.08em] text-ink-muted">Triage console</p>
      <h1 className="mt-2 text-section text-ink">Submission queue</h1>
      <p className="mt-2 max-w-[38ch] text-small leading-5 text-ink-muted">
        Select a submission to review the file and record a decision.
      </p>
    </div>
  );
}
