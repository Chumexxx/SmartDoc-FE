import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastContainer } from 'react-toastify';
import type { ReactNode } from 'react';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { RealtimeProvider } from './realtime/RealtimeContext';
import { ApiError } from './api/errors';
import { ErrorBoundary, reportError } from './monitoring/sentry';
import { CrashScreen } from './components/CrashScreen';

/** Server errors are reported by the API itself; report only client-side bugs (not offline / network failures). */
const reportUnexpected = (err: unknown) => {
  if (err instanceof ApiError) return;
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) return;
  reportError(err);
};

export function createQueryClient(opts: { retry?: boolean } = {}) {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportUnexpected }),
    mutationCache: new MutationCache({ onError: reportUnexpected }),
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: true,
        // Don't retry requests the server rejected on purpose.
        retry: opts.retry === false ? false : (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      },
    },
  });
}

/**
 * The whole app with its providers: crash screen, data cache, session, realtime and notifications.
 * main.tsx renders it in the browser, and the tests render exactly the same tree.
 */
export function Root({ queryClient, extra }: { queryClient: QueryClient; extra?: ReactNode }) {
  return (
    <ErrorBoundary fallback={({ eventId, resetError }) => <CrashScreen eventId={eventId} resetError={resetError} />}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RealtimeProvider>
            <App />
            <ToastContainer position="top-center" autoClose={4000} hideProgressBar closeOnClick theme="light" />
            {extra}
          </RealtimeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
