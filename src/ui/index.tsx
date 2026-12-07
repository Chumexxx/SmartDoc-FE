import { Children, cloneElement, forwardRef, isValidElement, useEffect, useId, type ButtonHTMLAttributes, type ReactElement, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import type { TriageLevel } from '../types/api';
import { ApiError } from '../api/errors';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({ variant = 'primary', loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-black text-white hover:bg-neutral-800',
        variant === 'secondary' && 'border border-line bg-white text-ink hover:bg-surface',
        variant === 'ghost' && 'text-ink hover:bg-surface',
        variant === 'danger' && 'bg-red-600 text-white hover:bg-red-700',
        className,
      )}
    >
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

/**
 * A labelled form field. The label is always tied to its input (so screen readers announce it and clicking the label
 * focuses the field), and the hint or error is announced with it. Pass `htmlFor` when the input sets its own id.
 */
export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  const auto = useId();
  const id = htmlFor ?? auto;
  const noteId = `${id}-note`;
  let attached = !!htmlFor;
  const content = Children.map(children, (child) => {
    if (attached || !isValidElement<{ id?: string }>(child) || child.props.id) return child;
    attached = true;
    return cloneElement(child as ReactElement<Record<string, unknown>>, { id, 'aria-describedby': hint || error ? noteId : undefined, 'aria-invalid': error ? true : undefined });
  });
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {content}
      {hint && !error && <p id={noteId} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={noteId} className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const inputCls = 'w-full rounded-md border border-line bg-white px-3 py-2.5 text-base shadow-sm outline-none focus:border-black focus:ring-2 focus:ring-black/10 sm:text-sm';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...rest }, ref) {
  return <input ref={ref} {...rest} aria-invalid={invalid || undefined} className={cx(inputCls, invalid && 'border-red-500', className)} />;
});
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...rest} className={cx(inputCls, className)}>{children}</select>;
}
export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(inputCls, 'min-h-24', className)} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-lg bg-surface p-4', className)}>{children}</div>;
}

export function Spinner({ small }: { small?: boolean }) {
  return <span aria-label="Loading" className={cx('inline-block animate-spin rounded-full border-2 border-current border-t-transparent', small ? 'h-4 w-4' : 'h-8 w-8')} />;
}

export function PageLoader() {
  return <div className="flex min-h-[40vh] items-center justify-center text-muted"><Spinner /></div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-surface p-6 text-center text-sm text-muted">{children}</p>;
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
      {error instanceof Error ? error.message : 'Something went wrong.'}
      {error instanceof ApiError && error.status >= 500 && error.requestId && <span className="mt-1 block font-mono text-xs text-red-500">Reference: {error.requestId}</span>}
      {onRetry && <button className="ml-2 underline" onClick={onRetry}>Try again</button>}
    </div>
  );
}

const pill: Record<string, string> = {
  green: 'border-green-500 text-green-700',
  orange: 'border-orange-400 text-orange-600',
  red: 'border-red-500 text-red-600',
  gray: 'border-neutral-300 text-neutral-600',
  yellow: 'border-yellow-500 text-yellow-700',
};
export function Pill({ tone = 'gray', children }: { tone?: keyof typeof pill; children: ReactNode }) {
  return <span className={cx('inline-flex h-fit items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium', pill[tone])}>{children}</span>;
}

const triageTone: Record<TriageLevel, keyof typeof pill> = { RED: 'red', ORANGE: 'orange', YELLOW: 'yellow', GREEN: 'green' };
export function TriagePill({ level }: { level: TriageLevel | null | undefined }) {
  const { t } = useTranslation();
  if (!level) return null;
  return (
    <Pill tone={triageTone[level]}>
      <span className={cx('mr-1 inline-block h-2 w-2 rounded-full', level === 'RED' ? 'bg-red-triage' : level === 'ORANGE' ? 'bg-orange-triage' : level === 'YELLOW' ? 'bg-yellow-triage' : 'bg-green-triage')} />
      {t(`triage.${level}`)}
    </Pill>
  );
}

const statusTone: Record<string, keyof typeof pill> = { AI_INTAKE: 'gray', AWAITING_DOCTOR: 'orange', AWAITING_PAYMENT: 'orange', WITH_DOCTOR: 'green', CLOSED: 'gray' };
export function StatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Pill tone={statusTone[status] ?? 'gray'}>{t(`status.${status}`)}</Pill>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div className="mb-4 flex gap-4 overflow-x-auto border-b border-line" role="tablist">
      {items.map((i) => (
        <button key={i.value} role="tab" aria-selected={value === i.value} onClick={() => onChange(i.value)}
          className={cx('whitespace-nowrap pb-2 text-sm font-medium', value === i.value ? 'border-b-2 border-black text-black' : 'text-muted')}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return <OpenModal onClose={onClose} title={title}>{children}</OpenModal>;
}

/** The open dialog: closes on Escape, on the × button, or on a click outside it. */
function OpenModal({ onClose, title, children }: { onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[90vh] w-full overflow-y-auto rounded-t-sheet bg-white p-6 sm:max-w-lg sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-2xl leading-none text-muted">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;
export const timeAgo = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
