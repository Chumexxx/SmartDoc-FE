/** Shown when the app hits an error it can't recover from. The error has already been reported (when Sentry is on). */
export function CrashScreen({ eventId, resetError }: { eventId?: string; resetError?: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#fbfbfb] px-6">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-neutral-600">
          SmartDoc hit an unexpected problem on this page. Your data is safe. Reload to carry on, and if it keeps happening, contact support.
        </p>
        <p className="mt-3 text-xs text-neutral-500">
          If this is an emergency, call <strong>112</strong> or go to the nearest emergency department now.
        </p>
        {eventId && <p className="mt-3 font-mono text-xs text-neutral-400">Reference: {eventId}</p>}
        <div className="mt-6 flex justify-center gap-3">
          <button
            className="rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white"
            onClick={() => {
              resetError?.();
              window.location.reload();
            }}
          >
            Reload
          </button>
          <a className="rounded-full border border-neutral-300 px-5 py-2.5 text-sm font-medium" href="/help">
            Get help
          </a>
        </div>
      </div>
    </main>
  );
}
