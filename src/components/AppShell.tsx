import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LuHouse, LuStethoscope, LuCalendar, LuPill, LuUser, LuUsers, LuBuilding2, LuShieldCheck, LuScrollText, LuBell, LuLayoutDashboard, LuInbox, LuChartLine, LuLifeBuoy, LuHeadphones, LuEllipsis } from 'react-icons/lu';
import { HiSparkles } from 'react-icons/hi';
import logo from '../assets/logo.png';
import { type Me } from '../types/api';
import { useUnreadCount } from '../hooks/account';
import { useMe } from '../auth/AuthContext';
import { cx } from '../ui';
import { LanguagePicker } from './LanguagePicker';
import { CallLayer } from './CallLayer';

interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean }

function navFor(me: Me, t: (k: string) => string): NavItem[] {
  switch (me.role) {
    case 'PATIENT':
      return [
        { to: '/app', label: t('nav.home'), icon: <LuHouse />, end: true },
        { to: '/app/consultations', label: t('nav.consultations'), icon: <HiSparkles /> },
        { to: '/app/appointments', label: t('nav.appointments'), icon: <LuCalendar /> },
        { to: '/app/medicines', label: 'Medicines', icon: <LuPill /> },
        { to: '/app/prescriptions', label: t('nav.prescriptions'), icon: <LuScrollText /> },
        { to: '/app/profile', label: t('nav.profile'), icon: <LuUser /> },
      ];
    case 'DOCTOR':
      return [
        { to: '/app', label: 'Queue', icon: <LuInbox />, end: true },
        { to: '/app/consultations', label: 'My cases', icon: <LuStethoscope /> },
        { to: '/app/patients', label: 'Patients', icon: <LuUsers /> },
        { to: '/app/appointments', label: 'Schedule', icon: <LuCalendar /> },
        { to: '/app/prescriptions', label: 'Prescriptions', icon: <LuPill /> },
        { to: '/app/profile', label: 'Profile', icon: <LuUser /> },
      ];
    case 'HOSPITAL':
      return [
        { to: '/app', label: 'Overview', icon: <LuLayoutDashboard />, end: true },
        { to: '/app/hospital/encounters', label: 'Cases', icon: <LuStethoscope /> },
        { to: '/app/hospital/patients', label: 'Patients', icon: <LuUsers /> },
        // Hospital administrators manage doctors and read the hospital's audit trail.
        ...(me.memberships.some((m) => m.role === 'ADMIN') ? [{ to: '/app/hospital/team', label: 'Doctors', icon: <LuBuilding2 /> }, { to: '/app/hospital/audit', label: 'Audit', icon: <LuScrollText /> }] : []),
        { to: '/app/profile', label: 'Profile', icon: <LuUser /> },
      ];
    case 'ADMIN':
    case 'SUPER_ADMIN':
      return [
        { to: '/app', label: 'Overview', icon: <LuLayoutDashboard />, end: true },
        { to: '/app/admin/analytics', label: 'Analytics', icon: <LuChartLine /> },
        { to: '/app/admin/verification', label: 'Verification', icon: <LuShieldCheck /> },
        { to: '/app/admin/support', label: 'Support', icon: <LuHeadphones /> },
        { to: '/app/admin/users', label: 'Users', icon: <LuUsers /> },
        { to: '/app/admin/audit', label: 'Audit', icon: <LuScrollText /> },
        { to: '/app/profile', label: 'Profile', icon: <LuUser /> },
      ];
  }
}

export function AppShell() {
  const me = useMe();
  const { t } = useTranslation();
  const items = navFor(me, t);
  const inChat = /^\/app\/consultations\/[^/]+/.test(useLocation().pathname);
  const unread = useUnreadCount(true);
  const isAdmin = me.role === 'ADMIN' || me.role === 'SUPER_ADMIN';
  const [more, setMore] = useState(false);
  // Phones show at most five tabs; the rest sit behind "More".
  const primary = items.length > 5 ? items.slice(0, 4) : items;
  const overflow = items.length > 5 ? items.slice(4) : [];

  return (
    <div className="flex h-full">
      {/* Desktop / tablet sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-white px-3 py-5 md:flex lg:w-64">
        <NavLink to="/app" className="mb-8 flex items-center gap-2 px-3">
          <img src={logo} alt="" className="h-7" />
          <span className="text-xl font-extrabold">SmartDoc</span>
        </NavLink>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => cx('flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium', isActive ? 'bg-black text-white' : 'text-ink hover:bg-surface')}>
              <span className="text-lg">{i.icon}</span>{i.label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-3 px-3">
          {!isAdmin && <NavLink to="/app/support" className="flex items-center gap-2 text-sm"><LuLifeBuoy /> Help & support</NavLink>}
          <NavLink to="/app/notifications" className="flex items-center gap-2 text-sm"><LuBell /> {t('nav.notifications')}{!!unread.data && <span className="rounded-full bg-black px-1.5 text-xs text-white">{unread.data}</span>}</NavLink>
          {me.role === 'PATIENT' && <LanguagePicker />}
          <p className="truncate text-xs text-muted">{me.firstName} {me.lastName}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className={cx('flex items-center justify-between border-b border-line px-4 py-3 md:hidden', inChat && 'hidden')}>
          <NavLink to="/app" className="flex items-center gap-2"><img src={logo} alt="" className="h-6" /><span className="text-lg font-extrabold">SmartDoc</span></NavLink>
          <div className="flex items-center gap-4">
          {!isAdmin && <NavLink to="/app/support" className="text-xl" aria-label="Help & support"><LuLifeBuoy /></NavLink>}
          <NavLink to="/app/notifications" className="relative text-xl" aria-label={t('nav.notifications')}>
            <LuBell />{!!unread.data && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-500" />}
          </NavLink>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
        {/* Mobile bottom tab bar (as in the original design); hidden inside a chat so the composer has room */}
        <nav className={cx('pb-safe grid border-t border-line bg-white md:hidden', inChat && 'hidden')} style={{ gridTemplateColumns: `repeat(${primary.length + (overflow.length ? 1 : 0)}, minmax(0, 1fr))` }} aria-label="Main">
          {primary.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => cx('flex flex-col items-center gap-0.5 pt-2 text-[11px]', isActive ? 'text-black' : 'text-neutral-400')}>
              <span className="text-xl">{i.icon}</span><span className="truncate">{i.label}</span>
            </NavLink>
          ))}
          {!!overflow.length && (
            <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 pt-2 text-[11px] text-neutral-400" aria-haspopup="dialog">
              <span className="text-xl"><LuEllipsis /></span><span>More</span>
            </button>
          )}
        </nav>
        {more && (
          <div className="fixed inset-0 z-50 flex items-end bg-black/30 md:hidden" onClick={() => setMore(false)}>
            <div role="dialog" aria-label="More" className="pb-safe w-full rounded-t-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
              {overflow.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setMore(false)} className={({ isActive }) => cx('flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium', isActive ? 'bg-black text-white' : 'hover:bg-surface')}>
                  <span className="text-lg">{i.icon}</span>{i.label}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </div>
      <CallLayer />
    </div>
  );
}

/** Standard padded page container used inside the shell. */
export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={cx('mx-auto w-full px-4 py-6 sm:px-6 md:py-8', wide ? 'max-w-7xl' : 'max-w-4xl')}>{children}</div>;
}
