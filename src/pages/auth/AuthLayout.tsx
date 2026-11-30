import type { ReactNode } from 'react';
import { Link } from 'react-router';
import logo from '../../assets/logo.png';
import { LanguagePicker } from '../../components/LanguagePicker';

/** Mobile: full-screen form with the action pinned low. Desktop: a centred card. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-white sm:items-center sm:justify-center sm:bg-surface sm:py-10">
      <div className="flex w-full flex-1 flex-col px-5 py-8 sm:max-w-md sm:flex-none sm:rounded-2xl sm:bg-white sm:p-8 sm:shadow-sm">
        <div className="mb-8 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="" className="h-7" />
            <span className="text-xl font-extrabold">SmartDoc</span>
          </Link>
          <LanguagePicker compact />
        </div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 mb-6 text-sm text-muted">{subtitle}</p>}
        {!subtitle && <div className="mb-6" />}
        <div className="flex flex-1 flex-col">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}
