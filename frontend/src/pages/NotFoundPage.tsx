import { Link } from 'react-router-dom';
import { Compass } from '@phosphor-icons/react';
import { buttonClassName } from '../components/ui/buttonStyles';
import { EmptyState } from '../components/ui/StateViews';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <div className="mx-auto w-full max-w-[640px] px-4 py-10 sm:px-6">
      <p className="font-mono text-meta text-ink-muted">404</p>
      <EmptyState
        className="mt-3"
        icon={<Compass size={19} weight="regular" />}
        title="Page not found"
        body={<p>The address may be mistyped.</p>}
        action={
          <>
            <Link to="/queue" className={buttonClassName({ variant: 'primary', size: 'md' })}>
              Queue
            </Link>
            <Link to="/guidelines" className={buttonClassName({ variant: 'secondary', size: 'md' })}>
              Guidelines
            </Link>
          </>
        }
      />
    </div>
  );
}
