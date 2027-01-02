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
        className="sr-only rounded-full bg-ink px-4 py-2 text-meta font-medium text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        style={{ zIndex: Z_INDEX.toast + 10 }}
      >
        Skip to main content
      </a>

      <header
        className="sticky top-0 z-20 h-14 shrink-0 bg-page"
        style={{ zIndex: Z_INDEX.stickyHeader }}
      >
        <div className="flex h-14 items-center justify-between gap-2 px-4 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              to="/queue"
              aria-label="Tarnfield Triage home"
              className="press rounded-full px-1 py-1 text-[1.0625rem] font-bold leading-6 tracking-[-0.04em] text-ink outline-none hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Tarnfield
            </Link>
            <DemoDataMenu />
            <NavLink
              to="/guidelines"
              className={({ isActive }) =>
                cn(
                  'press hidden h-9 items-center rounded-full px-3 text-small font-medium outline-none min-[520px]:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                  isActive ? 'bg-hover font-semibold text-ink' : 'text-ink-soft hover:bg-hover hover:text-ink',
                )
              }
            >
              Guidelines
            </NavLink>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
