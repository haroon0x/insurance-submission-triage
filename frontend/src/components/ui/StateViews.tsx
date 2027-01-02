import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action?: ReactNode;
  tone?: 'default' | 'positive';
  className?: string;
}

export function EmptyState({ icon, title, body, action, tone = 'default', className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-3 rounded-panel border border-dashed border-line-strong bg-panel px-5 py-6',
        className,
      )}
    >
      <span
        className={cn(
          'grid size-9 place-items-center rounded-control border',
          tone === 'positive'
            ? 'border-success-line bg-success-soft text-success'
            : 'border-line bg-inset text-ink-soft',
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="max-w-[58ch]">
        <h3 className="text-lead text-ink">{title}</h3>
        <div className="mt-1 text-small text-ink-muted">{body}</div>
      </div>
      {action ? <div className="mt-1 flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

interface ErrorStateProps {
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({ icon, title, body, action, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-panel border border-danger-line bg-danger-soft px-5 py-6',
        className,
      )}
    >
      <span
        className="grid size-9 place-items-center rounded-control border border-danger-line bg-panel text-danger"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="max-w-[58ch]">
        <h3 className="text-lead text-ink">{title}</h3>
        <div className="mt-1 text-small text-ink-soft">{body}</div>
      </div>
      {action ? <div className="mt-1 flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
