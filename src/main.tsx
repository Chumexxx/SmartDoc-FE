import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './index.css';
import './i18n';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { RealtimeProvider } from './realtime/RealtimeContext';
import { ApiError } from './api/errors';
import { ErrorBoundary, initMonitoring, reportError } from './monitoring/sentry';
import { CrashScreen } from './components/CrashScreen';
import { SpeedInsights } from '@vercel/speed-insights/react';

initMonitoring();

/** Server errors are reported by the API itself; report only client-side bugs (not offline / network failures). */
const reportUnexpected = (err: unknown) => {
  if (err instanceof ApiError) return;
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) return;
  reportError(err);
};

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportUnexpected }),
  mutationCache: new MutationCache({ onError: reportUnexpected }),
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // Don't retry requests the server rejected on purpose.
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={({ eventId, resetError }) => <CrashScreen eventId={eventId} resetError={resetError} />}>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RealtimeProvider>
          <App />
          <ToastContainer position="top-center" autoClose={4000} hideProgressBar closeOnClick theme="light" />
          <SpeedInsights />
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
