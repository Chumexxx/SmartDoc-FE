import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'react-toastify';
import { LuSearch, LuThumbsUp, LuThumbsDown, LuPhone, LuMail, LuMessageCircle, LuClock, LuChevronRight } from 'react-icons/lu';
import logo from '../../assets/logo.png';
import { useAuth } from '../../auth/AuthContext';
import { Markdown } from '../../components/Markdown';
import { useContactForm, useHelpArticle, useHelpFeedback, useHelpHome, useHelpSearch, usePublicReply, usePublicTicket, useSupportInfo, type Audience } from '../../hooks/support';
import { supportService } from '../../services/support.service';
import { Button, Card, Empty, ErrorNote, Field, Input, PageLoader, Select, Textarea, cx, fmtDateTime } from '../../ui';
import { EmergencyNotice, TicketConversation, TicketStatusPill, useDebounced } from '../support/shared';

/** Help centre and contact pages work signed in or out. */
export function PublicLayout({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const { user } = useAuth();
  return (
    <div className="min-h-full bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to={user ? '/app' : '/'} className="flex items-center gap-2"><img src={logo} alt="" className="h-6" /><span className="text-lg font-extrabold">SmartDoc</span></Link>
          <nav className="flex items-center gap-4 text-sm">
            <NavLink to="/help" className={({ isActive }) => cx(isActive && 'font-semibold')}>Help centre</NavLink>
            <NavLink to={user ? '/app/support' : '/contact'} className={({ isActive }) => cx(isActive && 'font-semibold')}>Contact us</NavLink>
            {user ? <Link to="/app" className="rounded-md bg-black px-3 py-1.5 text-white">Open SmartDoc</Link> : <Link to="/login" className="rounded-md bg-black px-3 py-1.5 text-white">Sign in</Link>}
          </nav>
        </div>
      </header>
      <main className={cx('mx-auto w-full px-4 py-8 sm:px-6', wide ? 'max-w-6xl' : 'max-w-3xl')}>{children}</main>
    </div>
  );
}

function audienceFor(role?: string): Audience | undefined {
  return role === 'PATIENT' ? 'PATIENT' : role === 'DOCTOR' ? 'DOCTOR' : role === 'HOSPITAL' ? 'HOSPITAL' : undefined;
}

/** Search box with instant results; used on the help home page and in the in-app support page. */
export function HelpSearch({ audience, autoFocus, onPick }: { audience?: Audience; autoFocus?: boolean; onPick?: (slug: string) => void }) {
  const [q, setQ] = useState('');
  const debounced = useDebounced(q.trim(), 300);
  const results = useHelpSearch({ q: debounced, audience, limit: 8, track: '1' }, debounced.length >= 2);
  const navigate = useNavigate();
  return (
    <div className="relative">
      <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 shadow-sm focus-within:border-black">
        <LuSearch className="text-muted" aria-hidden />
        <span className="sr-only">Search help</span>
        <input autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for answers, e.g. refund, recovery code, prescription" className="w-full bg-transparent outline-none" />
      </label>
      {debounced.length >= 2 && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-lg">
          {results.isLoading ? <div className="p-4"><PageLoader /></div> : !results.data?.length ? (
            <div className="p-4 text-sm">
              <p className="mb-1 font-medium">No articles match “{debounced}”.</p>
              <p className="text-muted">Try other words, or <Link to="/app/support/new" className="underline">contact support</Link>.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {results.data.map((a) => (
                <li key={a.id}>
                  <button className="block w-full px-4 py-3 text-left hover:bg-surface" onClick={() => (onPick ? onPick(a.slug) : navigate(`/help/${a.slug}`))}>
                    <p className="font-medium">{a.title}</p>
                    <p className="line-clamp-1 text-sm text-muted">{a.summary}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function HelpCentre() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const audience = audienceFor(user?.role);
  const home = useHelpHome(audience);
  const list = useHelpSearch({ category: (category || undefined) as never, audience, limit: 50, track: '0' }, !!category);
  const current = home.data?.categories.find((c) => c.key === category);

  return (
    <PublicLayout wide>
      <section className="mb-10 rounded-2xl bg-surface px-6 py-10 text-center">
        <h1 className="mb-2 text-3xl font-bold">How can we help?</h1>
        <p className="mb-6 text-muted">Answers about health checks, consultations, payments, your account and privacy.</p>
        <div className="mx-auto max-w-2xl text-left"><HelpSearch audience={audience} autoFocus /></div>
      </section>
      <EmergencyNotice className="mb-8" />
      {home.isLoading ? <PageLoader /> : home.error ? <ErrorNote error={home.error} /> : home.data && (
        <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
          <aside>
            <h2 className="mb-2 text-sm font-semibold text-muted">Topics</h2>
            <ul className="space-y-1">
              <li><button onClick={() => setParams({})} className={cx('w-full rounded-md px-3 py-2 text-left text-sm', !category ? 'bg-black text-white' : 'hover:bg-surface')}>All topics</button></li>
              {home.data.categories.filter((c) => c.articles > 0).map((c) => (
                <li key={c.key}><button onClick={() => setParams({ category: c.key })} className={cx('flex w-full justify-between rounded-md px-3 py-2 text-left text-sm', category === c.key ? 'bg-black text-white' : 'hover:bg-surface')}>{c.label}<span className="opacity-60">{c.articles}</span></button></li>
              ))}
            </ul>
          </aside>
          <div>
            {category ? (
              <>
                <h2 className="mb-1 text-xl font-bold">{current?.label}</h2>
                <p className="mb-4 text-sm text-muted">{current?.description}</p>
                {list.isLoading ? <PageLoader /> : !list.data?.length ? <Empty>No articles in this topic yet.</Empty> : <ArticleList items={list.data} />}
              </>
            ) : (
              <>
                {!!home.data.featured.length && (
                  <>
                    <h2 className="mb-3 text-lg font-bold">Start here</h2>
                    <div className="mb-8 grid gap-3 sm:grid-cols-2">
                      {home.data.featured.map((a) => (
                        <Link key={a.id} to={`/help/${a.slug}`} className="rounded-xl border border-line p-4 hover:border-black"><p className="mb-1 font-semibold">{a.title}</p><p className="text-sm text-muted">{a.summary}</p></Link>
                      ))}
                    </div>
                  </>
                )}
                <h2 className="mb-3 text-lg font-bold">Browse by topic</h2>
                <div className="mb-8 grid gap-3 sm:grid-cols-2">
                  {home.data.categories.filter((c) => c.articles > 0).map((c) => (
                    <button key={c.key} onClick={() => setParams({ category: c.key })} className="rounded-xl bg-surface p-4 text-left hover:bg-neutral-100"><p className="font-semibold">{c.label}</p><p className="text-sm text-muted">{c.description}</p><p className="mt-2 text-xs text-muted">{c.articles} article{c.articles === 1 ? '' : 's'}</p></button>
                  ))}
                </div>
                {!!home.data.popular.length && (<><h2 className="mb-3 text-lg font-bold">Most read</h2><ArticleList items={home.data.popular} /></>)}
              </>
            )}
            <ContactStrip />
          </div>
        </div>
      )}
    </PublicLayout>
  );
}

function ArticleList({ items }: { items: { id: string; slug: string; title: string; summary: string }[] }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {items.map((a) => (
        <li key={a.id}><Link to={`/help/${a.slug}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface"><span><span className="block font-medium">{a.title}</span><span className="block text-sm text-muted">{a.summary}</span></span><LuChevronRight className="shrink-0 text-muted" /></Link></li>
      ))}
    </ul>
  );
}

/** "Still need help?" with the real contact channels and hours. */
export function ContactStrip() {
  const { user } = useAuth();
  const info = useSupportInfo();
  const c = info.data?.contact;
  return (
    <Card className="mt-10">
      <h2 className="mb-1 text-lg font-bold">Still need help?</h2>
      <p className="mb-4 text-sm text-muted">Our team replies to most requests within a day.{c ? ` ${c.hours}` : ''}</p>
      <div className="mb-4 grid gap-2 text-sm sm:grid-cols-3">
        {c && <a href={`mailto:${c.email}`} className="flex items-center gap-2 rounded-md bg-white p-3"><LuMail aria-hidden />{c.email}</a>}
        {c && <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 rounded-md bg-white p-3"><LuPhone aria-hidden />{c.phone}</a>}
        {c && <a href={`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md bg-white p-3"><LuMessageCircle aria-hidden />WhatsApp</a>}
      </div>
      <Link to={user ? '/app/support/new' : '/contact'} className="inline-block rounded-md bg-black px-4 py-2 text-sm font-medium text-white">Send us a message</Link>
    </Card>
  );
}

export function HelpArticlePage() {
  const { slug = '' } = useParams();
  const q = useHelpArticle(slug);
  const [vote, setVote] = useState<boolean | null>(null);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const feedback = useHelpFeedback(slug, { onSuccess: () => setSent(true), onError: (e) => toast.error(e.message) });
  useEffect(() => { setVote(null); setSent(false); setComment(''); window.scrollTo(0, 0); }, [slug]);

  if (q.isLoading) return <PublicLayout><PageLoader /></PublicLayout>;
  if (q.error || !q.data) return <PublicLayout><Empty>We couldn't find that article. <Link to="/help" className="underline">Back to the help centre</Link></Empty></PublicLayout>;
  const a = q.data;
  return (
    <PublicLayout>
      <nav className="mb-4 text-sm text-muted"><Link to="/help" className="underline">Help centre</Link> › <Link to={`/help?category=${a.category}`} className="underline">{a.category.replace(/-/g, ' ')}</Link></nav>
      <article>
        <h1 className="mb-2 text-3xl font-bold">{a.title}</h1>
        <p className="mb-6 text-lg text-muted">{a.summary}</p>
        <Markdown text={a.body} className="text-[15px]" />
        <p className="mt-6 text-xs text-muted">Updated {fmtDateTime(a.updatedAt)}</p>
      </article>

      <Card className="mt-8">
        {sent ? <p className="text-sm">Thanks for the feedback — it helps us improve this article.</p> : (
          <>
            <p className="mb-3 font-medium">Was this helpful?</p>
            <div className="mb-3 flex gap-2">
              <Button variant={vote === true ? 'primary' : 'secondary'} onClick={() => { setVote(true); feedback.mutate({ helpful: true }); }}><LuThumbsUp aria-hidden /> Yes</Button>
              <Button variant={vote === false ? 'primary' : 'secondary'} onClick={() => setVote(false)}><LuThumbsDown aria-hidden /> No</Button>
            </div>
            {vote === false && (
              <>
                <Field label="What was missing or unclear? (optional)"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} /></Field>
                <Button loading={feedback.isPending} onClick={() => feedback.mutate({ helpful: false, comment: comment.trim() || undefined })}>Send feedback</Button>
              </>
            )}
          </>
        )}
      </Card>

      {!!a.related.length && (<><h2 className="mt-8 mb-3 text-lg font-bold">Related articles</h2><ArticleList items={a.related} /></>)}
      <ContactStrip />
    </PublicLayout>
  );
}

// ─── Contact form (signed out) ─────────────────────────────────────────────

export function ContactPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const info = useSupportInfo();
  const [f, setF] = useState({ name: '', email: '', phone: '', category: '', subject: '', message: '', website: '' });
  const [emergency, setEmergency] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; message: string; emergency: boolean } | null>(null);
  const debouncedMessage = useDebounced(`${f.subject} ${f.message}`, 600);
  useEffect(() => { if (user) navigate('/app/support/new', { replace: true }); }, [user, navigate]);
  useEffect(() => {
    if (debouncedMessage.trim().length < 8) { setEmergency(null); return; }
    supportService.emergencyCheck(debouncedMessage).then((r) => setEmergency(r.emergency ? r.notice : null), () => undefined);
  }, [debouncedMessage]);
  const send = useContactForm({ onSuccess: setDone, onError: (e) => toast.error(e.message) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const category = info.data?.categories.find((c) => c.key === f.category);

  if (done) {
    return (
      <PublicLayout>
        <Card>
          <h1 className="mb-2 text-2xl font-bold">We've got your message</h1>
          <p className="mb-2">Your reference is <b className="font-mono">{done.reference}</b>.</p>
          <p className="mb-4 text-sm text-muted">{done.message}</p>
          {done.emergency && <EmergencyNotice className="mb-4" />}
          <Link to="/help" className="underline">Back to the help centre</Link>
        </Card>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout wide>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div>
          <h1 className="mb-1 text-3xl font-bold">Contact us</h1>
          <p className="mb-6 text-muted">Have an account? <Link to="/login" state={{ from: '/app/support/new' }} className="underline">Sign in</Link> so we can see your consultation or payment and help faster.</p>
          <EmergencyNotice className="mb-6" />
          <form onSubmit={(e) => { e.preventDefault(); send.mutate({ ...f, category: f.category as never, phone: f.phone || undefined, website: f.website || undefined }); }}>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Field label="Your name"><Input value={f.name} onChange={set('name')} required autoComplete="name" /></Field>
              <Field label="Email (we reply here)"><Input type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></Field>
              <Field label="Phone (optional)"><Input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></Field>
              <Field label="What is it about?">
                <Select value={f.category} onChange={set('category')} required>
                  <option value="">Choose a topic</option>
                  {info.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </Select>
              </Field>
            </div>
            {category && <p className="-mt-2 mb-4 text-xs text-muted">{category.hint}</p>}
            <Field label="Subject"><Input value={f.subject} onChange={set('subject')} required minLength={4} maxLength={150} /></Field>
            <Field label="Message" hint="Please don't include card numbers, passwords or one-time codes — we never need them."><Textarea rows={6} value={f.message} onChange={set('message')} required minLength={2} /></Field>
            {/* Honeypot for bots: hidden from people and screen readers */}
            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={f.website} onChange={set('website')} />
            {emergency && <div className="mb-4 rounded-lg bg-red-600 p-4 text-sm text-white" role="alert"><b>This sounds urgent.</b> {emergency}</div>}
            <Button type="submit" loading={send.isPending}>Send message</Button>
          </form>
        </div>
        <ContactDetails />
      </div>
    </PublicLayout>
  );
}

export function ContactDetails() {
  const info = useSupportInfo();
  const c = info.data?.contact;
  if (!c) return null;
  return (
    <aside className="space-y-4 text-sm">
      <Card>
        <h2 className="mb-3 font-semibold">Other ways to reach us</h2>
        <ul className="space-y-3">
          <li className="flex gap-2"><LuMail className="mt-0.5" aria-hidden /><a href={`mailto:${c.email}`} className="underline">{c.email}</a></li>
          <li className="flex gap-2"><LuPhone className="mt-0.5" aria-hidden /><a href={`tel:${c.phone.replace(/\s/g, '')}`} className="underline">{c.phone}</a></li>
          <li className="flex gap-2"><LuMessageCircle className="mt-0.5" aria-hidden /><a href={`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp {c.whatsapp}</a></li>
          <li className="flex gap-2"><LuClock className="mt-0.5" aria-hidden />{c.hours}</li>
        </ul>
      </Card>
      {info.data && (
        <Card>
          <h2 className="mb-2 font-semibold">How fast we reply</h2>
          <ul className="space-y-1 text-muted">
            <li>Urgent account or payment problems: within {info.data.responseHours.URGENT} hour{info.data.responseHours.URGENT === 1 ? '' : 's'}</li>
            <li>Most questions: within {info.data.responseHours.NORMAL} hours</li>
          </ul>
        </Card>
      )}
      <Card>
        <h2 className="mb-1 font-semibold">Data protection</h2>
        <p className="text-muted">Questions about your data or a privacy request: <a href={`mailto:${c.dataProtectionEmail}`} className="underline">{c.dataProtectionEmail}</a></p>
        <p className="mt-2 text-xs text-muted">{c.address}</p>
      </Card>
    </aside>
  );
}

// ─── Following a contact-form request with its private link ────────────────

export function PublicTicketView() {
  const { reference = '' } = useParams();
  // The token is in the URL fragment, which browsers never send to servers or put in referrers.
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('t') ?? '');
  useEffect(() => { if (token) window.history.replaceState(null, '', window.location.pathname); }, [token]);
  const q = usePublicTicket(reference, token);
  const [reply, setReply] = useState('');
  const send = usePublicReply(reference, token, { onSuccess: () => { setReply(''); toast.success('Sent'); }, onError: (e) => toast.error(e.message) });

  if (!token) return <PublicLayout><Empty>This link is incomplete. Open the full link from your email, or <Link to="/contact" className="underline">contact us</Link> again.</Empty></PublicLayout>;
  if (q.isLoading) return <PublicLayout><PageLoader /></PublicLayout>;
  if (q.error || !q.data) return <PublicLayout><Empty>This link has expired or isn't valid. <Link to="/contact" className="underline">Contact us</Link> and quote your reference {reference}.</Empty></PublicLayout>;
  const t = q.data;
  return (
    <PublicLayout>
      <div className="mb-4 flex flex-wrap items-center gap-2"><span className="font-mono text-sm text-muted">{t.reference}</span><TicketStatusPill status={t.status} /></div>
      <h1 className="mb-1 text-2xl font-bold">{t.subject}</h1>
      <p className="mb-6 text-sm text-muted">{t.categoryLabel} · opened {fmtDateTime(t.createdAt)}{t.sla.message ? ` · ${t.sla.message}` : ''}</p>
      <TicketConversation messages={t.messages} />
      {t.canReply ? (
        <Card className="mt-6">
          <Field label={t.canReopen && (t.status === 'RESOLVED') ? 'Reply (this reopens your request)' : 'Reply'}><Textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} /></Field>
          <Button disabled={reply.trim().length < 2} loading={send.isPending} onClick={() => send.mutate(reply.trim())}>Send</Button>
        </Card>
      ) : <p className="mt-6 text-sm text-muted">This request is closed. If you still need help, <Link to="/contact" className="underline">send a new message</Link>.</p>}
    </PublicLayout>
  );
}
