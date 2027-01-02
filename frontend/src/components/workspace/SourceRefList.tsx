import { Files } from '@phosphor-icons/react';
import type { SourceRef } from '../../data/types';
import { cn } from '../../lib/cn';

interface SourceRefListProps {
  sources: SourceRef[];
  className?: string;
}

export function SourceRefList({ sources, className }: SourceRefListProps) {
  if (sources.length === 0) return null;

  return (
    <ul className={cn('flex flex-col gap-1', className)}>
      {sources.map((source, index) => (
        <li
          key={`${source.label}-${source.locator}-${index}`}
          className="flex items-start gap-2 text-meta leading-[1.45] text-ink-soft"
        >
          <Files size={13} weight="regular" aria-hidden="true" className="mt-[3px] shrink-0 text-ink-muted" />
          <span className="min-w-0">
            <span className="font-medium">{source.label}</span>
            {source.documentId ? (
              <>
                {', '}
                <span className="font-mono text-meta text-ink-muted">{source.documentId}</span>
              </>
            ) : null}
            <span className="block text-ink-muted">{source.locator}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
