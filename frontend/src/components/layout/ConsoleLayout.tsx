import { Outlet, useLocation } from 'react-router-dom';
import { QueuePane } from '../queue/QueuePane';

/**
 * Split shell for the queue and submission routes.
 * Desktop (1100 px and up): queue stays left, the selected page fills the right pane.
 * Narrow screens: the list and the file swap, with the list shown on /queue.
 */
export function ConsoleLayout() {
  const { pathname } = useLocation();
  const view = pathname.startsWith('/submissions/') ? 'file' : 'queue';

  return (
    <div className="console-shell" data-view={view}>
      <aside className="console-list" aria-label="Submission queue">
        <QueuePane />
      </aside>
      <div className="console-outlet">
        <Outlet />
      </div>
    </div>
  );
}
