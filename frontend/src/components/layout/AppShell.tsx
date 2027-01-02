import { Suspense, lazy, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Z_INDEX } from '../../lib/layers';
import { cn } from '../../lib/cn';
import { DemoDataMenu } from './DemoDataMenu';
import { RoleSwitcher } from './RoleSwitcher';

// Dev-only agent trace. The ternary collapses to null in production builds, so the
// drawer module and its trace data are left out of the production bundle.
const DevAgentTrace = import.meta.env.DEV ? lazy(() => import('../../dev/DevAgentTrace')) : null;

export function AppShell() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-page">
      <a
        href="#main-content"
        className="sr-only rounded-control bg-ink px-3 py-2 text-meta font-medium text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        style={{ zIndex: Z_INDEX.toast + 10 }}
      >
        Skip to main content
      </a>

      <header
        className="sticky top-0 z-20 h-12 shrink-0 border-b border-line bg-panel"
        style={{ zIndex: Z_INDEX.stickyHeader }}
      >
        <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4 lg:px-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              to="/queue"
              aria-label="Tarnfield Triage home"
              className="press rounded-control px-1 py-1 text-lead font-semibold leading-5 tracking-[-0.015em] text-ink outline-none hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Tarnfield
            </Link>
            <DemoDataMenu />
            <NavLink
              to="/guidelines"
              className={({ isActive }) =>
                cn(
                  'press hidden h-8 items-center rounded-control px-2 text-meta font-medium outline-none min-[380px]:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                  isActive ? 'font-semibold text-ink' : 'text-ink-soft hover:bg-hover hover:text-ink',
                )
              }
            >
              Guidelines
            </NavLink>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {DevAgentTrace ? (
              <Suspense fallback={null}>
                <DevAgentTrace />
              </Suspense>
            ) : null}
            <RoleSwitcher />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <Outlet />
      </main>
    </div>
  );
}
