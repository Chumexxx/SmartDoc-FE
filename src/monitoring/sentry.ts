import * as Sentry from '@sentry/react';

/**
 * Error reporting for the web app. Off unless VITE_SENTRY_DSN is set at build time (so development reports nothing).
 *
 * Health data must stay out of Sentry, so: no session replay, no request or response bodies, no console breadcrumbs
 * (they can echo data), URLs without their query string or hash (invite and reset links carry tokens), and the user
 * is identified by id and role only.
 */
const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
let enabled = false;

const stripUrl = (url: string) => url.split(/[?#]/)[0];

/** Remove everything that could carry health data or secrets from an error report before it is sent. */
export function scrubEvent<E extends Sentry.ErrorEvent>(event: E): E {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = stripUrl(event.request.url);
  }
  if (event.user) event.user = { id: event.user.id, ...(event.user.role ? { role: event.user.role } : {}) };
  return event;
}

/** Drop console breadcrumbs (they can echo data) and strip query strings and hashes from URLs (they carry tokens). */
export function scrubBreadcrumb(crumb: Sentry.Breadcrumb): Sentry.Breadcrumb | null {
  if (crumb.category === 'console') return null;
  if (crumb.data) {
    for (const k of ['url', 'from', 'to']) if (typeof crumb.data[k] === 'string') crumb.data[k] = stripUrl(crumb.data[k] as string);
  }
  return crumb;
}

export function initMonitoring() {
  if (!DSN) return;
  Sentry.init({
    dsn: DSN,
    environment: (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ?? import.meta.env.MODE,
    release: import.meta.env.VITE_RELEASE as string | undefined,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
  enabled = true;
}

/** Tag errors with who was signed in (id and role only), or clear it on sign-out. */
export function setMonitoringUser(user: { id: string; role: string } | null) {
  if (enabled) Sentry.setUser(user ? { id: user.id, role: user.role } : null);
}

export function reportError(err: unknown, extra?: Record<string, unknown>) {
  if (enabled) Sentry.captureException(err, extra ? { extra } : undefined);
}

export const ErrorBoundary = Sentry.ErrorBoundary;
