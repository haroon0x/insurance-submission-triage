import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { MOCK_CONNECTORS } from '../../api/mockClient';
import { useDemoStore } from '../../store/useDemoStore';
import { useToast } from '../../store/useToast';

/**
 * Demo controls that used to live in the sidebar: what is mocked, what is saved,
 * and a reset for browser-stored decisions and audit additions.
 */
export function DemoDataMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { resetDemo } = useDemoStore();
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleReset = () => {
    resetDemo();
    toast('Demo reset. Decisions and audit entries cleared.', 'info');
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="press inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-control border border-line-strong bg-panel px-2.5 text-meta font-medium text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Demo data
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Demo data"
          className="fixed inset-x-3 top-14 z-10 rounded-panel border border-line bg-panel p-4 shadow-pop sm:absolute sm:inset-x-auto sm:left-0 sm:top-[calc(100%+8px)] sm:w-[19rem]"
        >
          <p className="text-small font-semibold text-ink">Demo data</p>
          <p className="mt-1 text-meta leading-5 text-ink-muted">
            Sample submissions, dated December 30, 2026. No real inbox, policy system, or broker email is connected.
          </p>

          <dl className="mt-3 border-t border-line pt-2.5">
            {MOCK_CONNECTORS.map((connector) => (
              <div key={connector.id} className="flex items-baseline justify-between gap-3 py-1">
                <dt className="text-meta text-ink-soft">{connector.name}</dt>
                <dd className="font-mono text-meta uppercase tracking-[0.05em] text-ink-muted">Mock</dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
            <Link
              to="/guidelines"
              onClick={() => setOpen(false)}
              className="press inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-control px-2 text-meta font-medium text-accent outline-none hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Guidelines
            </Link>
            <button
              type="button"
              onClick={handleReset}
              className="press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border border-line-strong bg-panel px-2.5 text-meta font-medium text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <ArrowCounterClockwise size={13} weight="bold" aria-hidden="true" />
              Reset demo
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
