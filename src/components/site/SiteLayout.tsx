import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { HiBars3, HiXMark } from 'react-icons/hi2';
import logo from '../../assets/logo.png';
import { useAuth } from '../../auth/AuthContext';
import { cx } from '../../ui';

/** Sections of the landing page, linked from the header (they work from any page). */
const NAV = [
  { label: 'How it works', to: '/#how-it-works' },
  { label: 'For patients', to: '/#patients' },
  { label: 'For hospitals', to: '/#hospitals' },
  { label: 'About', to: '/about' },
  { label: 'Help', to: '/help' },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2', className)}>
      <img src={logo} alt="" className="h-7 w-auto" />
      <span className="text-xl font-bold tracking-tight">SmartDoc</span>
    </span>
  );
}

/** Scroll to `#section` after navigation (React Router doesn't do this for hash links). */
function useHashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0 });
      return;
    }
    // Wait a moment: a link in the mobile menu fires while the open menu is still locking page scroll.
    const id = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(id);
  }, [hash, pathname]);
}

export function SiteHeader() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname, hash } = useLocation();

  useEffect(() => setOpen(false), [pathname, hash]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  // No page scrolling behind the open mobile menu.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  // The menu is a sibling of the header, not inside it: the header's backdrop blur would make it the containing block
  // for the fixed-position menu and squash it to the header's height.
  return (
    <>
      <header className={cx('sticky top-0 z-40 border-b bg-white/85 backdrop-blur-md transition-colors', scrolled || open ? 'border-line' : 'border-transparent')}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
          <Link to="/" aria-label="SmartDoc home">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-7 text-[15px] lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className="text-neutral-600 transition-colors hover:text-ink">
                {n.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <Link to="/app" className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800">
                Open SmartDoc
              </Link>
            ) : (
              <>
                <Link to="/login" className="rounded-full px-4 py-2.5 text-sm font-medium hover:bg-surface">
                  Sign in
                </Link>
                <Link to="/register/patient" className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800">
                  Get started
                </Link>
              </>
            )}
          </div>

          <button
            className="-mr-2 rounded-full p-2 text-2xl lg:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <HiXMark /> : <HiBars3 />}
          </button>
        </div>
      </header>

      {open && (
        <div id="mobile-menu" className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-line bg-white px-5 pt-4 pb-10 lg:hidden">
          <nav className="flex flex-col" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} className="border-b border-line py-4 text-lg">
                {n.label}
              </Link>
            ))}
            <Link to="/contact" className="border-b border-line py-4 text-lg">
              Contact
            </Link>
          </nav>
          <div className="mt-8 flex flex-col gap-3">
            {user ? (
              <Link to="/app" className="rounded-full bg-ink py-3.5 text-center font-medium text-white">
                Open SmartDoc
              </Link>
            ) : (
              <>
                <Link to="/register/patient" className="rounded-full bg-ink py-3.5 text-center font-medium text-white">
                  Get started as a patient
                </Link>
                <Link to="/register/hospital" className="rounded-full border border-line py-3.5 text-center font-medium">
                  Register a hospital
                </Link>
                <Link to="/login" className="py-3 text-center font-medium">
                  Sign in
                </Link>
              </>
            )}
          </div>
          <p className="mt-8 text-center text-sm text-muted">
            In an emergency, call{' '}
            <a href="tel:112" className="font-semibold text-ink">
              112
            </a>
            .
          </p>
        </div>
      )}
    </>
  );
}

const FOOTER = [
  {
    title: 'SmartDoc',
    links: [
      { label: 'How it works', to: '/#how-it-works' },
      { label: 'For patients', to: '/#patients' },
      { label: 'For hospitals', to: '/#hospitals' },
      { label: 'Safety and triage', to: '/#safety' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About us', to: '/about' },
      { label: 'Contact', to: '/contact' },
      { label: 'Help centre', to: '/help' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy notice', to: '/privacy' },
      { label: 'Terms of use', to: '/terms' },
      { label: 'Security', to: '/privacy#security' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 pt-14 pb-10 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-muted">Health guidance in your language, any time, and a verified doctor when you need one. Made for Nigeria.</p>
            <div className="mt-6 rounded-2xl border border-red-200 bg-white p-4">
              <p className="text-sm font-semibold text-red-700">Medical emergency?</p>
              <p className="mt-1 text-sm text-neutral-700">
                Call{' '}
                <a href="tel:112" className="font-semibold underline">
                  112
                </a>{' '}
                or go to the nearest hospital emergency department. Don’t wait for an online reply.
              </p>
            </div>
          </div>
          {FOOTER.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold">{col.title}</h3>
              <ul className="mt-4 space-y-3 text-sm">
                {col.links.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="text-muted hover:text-ink">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} SmartDoc. All rights reserved.</p>
          <p>SmartDoc’s assistant gives guidance, not a diagnosis. Your data is protected under the Nigeria Data Protection Act 2023.</p>
        </div>
      </div>
    </footer>
  );
}

/** Public website pages: sticky header, content, footer. */
export function SiteLayout({ children }: { children: ReactNode }) {
  useHashScroll();
  return (
    <div className="flex min-h-full flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

/** Long-form pages (about, privacy, terms): title band plus readable column. */
export function ArticlePage({ eyebrow, title, intro, updated, children, aside }: { eyebrow: string; title: string; intro?: ReactNode; updated?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <SiteLayout>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 md:py-20">
          <p className="text-sm font-medium text-muted">{eyebrow}</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance md:text-5xl">{title}</h1>
          {intro && <div className="mt-5 max-w-2xl text-lg leading-relaxed text-neutral-600">{intro}</div>}
          {updated && <p className="mt-6 text-sm text-muted">Last updated {updated}</p>}
        </div>
      </section>
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">{aside && <div className="sticky top-24">{aside}</div>}</aside>
        <div className="prose-site max-w-3xl">{children}</div>
      </div>
    </SiteLayout>
  );
}
