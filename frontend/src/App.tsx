import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ConsoleLayout } from './components/layout/ConsoleLayout';
import { GuidelinesPage } from './pages/GuidelinesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { QueuePage } from './pages/QueuePage';
import { SubmissionPage } from './pages/SubmissionPage';
import { DemoStoreProvider } from './store/demoStore';
import { ToastProvider } from './store/toast';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <DemoStoreProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<Navigate to="/queue" replace />} />
                <Route element={<ConsoleLayout />}>
                  <Route path="/queue" element={<QueuePage />} />
                  <Route path="/submissions/:submissionId" element={<SubmissionPage />} />
                </Route>
                <Route path="/guidelines" element={<GuidelinesPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </DemoStoreProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
