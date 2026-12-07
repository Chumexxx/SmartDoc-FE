import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'react-toastify';
import { LuPaperclip, LuStar, LuX } from 'react-icons/lu';
import { useMe } from '../../auth/AuthContext';
import { Page } from '../../components/AppShell';
import { useMyTicket, useMyTickets, useOpenTicket, useRateTicket, useReplyToTicket, useResolveTicket, useSupportContext, useSupportInfo, useUploadSupportFile } from '../../hooks/support';
import { supportService } from '../../services/support.service';
import { Button, Card, Empty, ErrorNote, Field, Input, PageHeader, PageLoader, Select, Tabs, Textarea, cx, fmtDateTime, naira, timeAgo } from '../../ui';
import { ContactDetails, HelpSearch } from '../help/HelpPages';
import { EmergencyNotice, TicketConversation, TicketStatusPill, useDebounced } from './shared';

const audienceOf = (role: string) => (role === 'PATIENT' ? 'PATIENT' : role === 'DOCTOR' ? 'DOCTOR' : role === 'HOSPITAL' ? 'HOSPITAL' : undefined);

/** In-app Help & support: search the help centre, see your requests, contact us. */
export function SupportHome() {
  const me = useMe();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'open' | 'closed' | 'all'>('open');
  const tickets = useMyTickets(tab);
  return (
    <Page wide>
      <PageHeader title="Help & support" subtitle="Find an answer or message the SmartDoc team." action={<Button onClick={() => navigate('/app/support/new')}>New request</Button>} />
      <div className="mb-6"><HelpSearch audience={audienceOf(me.role)} /></div>
      <p className="mb-8 text-sm"><Link to="/help" className="underline">Browse the help centre</Link></p>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <section>
          <h2 className="mb-3 text-lg font-bold">My requests</h2>
          <Tabs value={tab} onChange={setTab} items={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Resolved & closed' }, { value: 'all', label: 'All' }]} />
          {tickets.isLoading ? <PageLoader /> : tickets.error ? <ErrorNote error={tickets.error} /> : !tickets.data?.length ? (
            <Empty>{tab === 'open' ? 'No open requests.' : 'Nothing here yet.'}</Empty>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {tickets.data.map((t) => (
                <li key={t.id}>
                  <Link to={`/app/support/${t.id}`} className="block px-4 py-3 hover:bg-surface">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted">{t.reference}</span>
                      <TicketStatusPill status={t.status} />
                      {t.lastFromSupport && t.status !== 'CLOSED' && <span className="rounded-full bg-black px-2 text-[11px] text-white">New reply</span>}
                    </div>
                    <p className="font-medium">{t.subject}</p>
                    <p className="text-xs text-muted">{t.categoryLabel} · {t.messageCount} message{t.messageCount === 1 ? '' : 's'} · updated {timeAgo(t.lastMessageAt)}{t.sla.message ? ` · ${t.sla.message}` : ''}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <ContactDetails />
      </div>
    </Page>
  );
}

const MAX_FILES = 3;
const MAX_MB = 10;

export function NewTicket() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const info = useSupportInfo();
  const ctx = useSupportContext();
  const [f, setF] = useState({ category: params.get('category') ?? '', subject: '', message: '', encounterId: params.get('consultation') ?? '', paymentId: params.get('payment') ?? '' });
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [emergency, setEmergency] = useState<string | null>(null);
  // Shown after a send attempt, next to each field, instead of a silently disabled button.
  const [tried, setTried] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const debounced = useDebounced(`${f.subject} ${f.message}`, 600);
  useEffect(() => {
    if (debounced.trim().length < 8) { setEmergency(null); return; }
    supportService.emergencyCheck(debounced).then((r) => setEmergency(r.emergency ? r.notice : null), () => undefined);
  }, [debounced]);

  const upload = useUploadSupportFile({ onError: (e) => toast.error(e.message) });
  const open = useOpenTicket({
    onSuccess: (t) => { toast.success(`Request ${t.reference} sent`); navigate(`/app/support/${t.id}`, { replace: true }); },
    onError: (e) => toast.error(e.message),
  });
  const category = info.data?.categories.find((c) => c.key === f.category);
  const wants = new Set(category?.context ?? []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const problems = {
    category: !f.category ? 'Choose what this is about' : undefined,
    subject: f.subject.trim().length < 4 ? `Write a short subject, at least 4 characters (${f.subject.trim().length}/4)` : undefined,
    message: f.message.trim().length < 2 ? 'Tell us what happened' : undefined,
  };
  const invalid = Object.values(problems).some(Boolean);

  async function addFiles(list: FileList | null) {
    for (const file of Array.from(list ?? [])) {
      if (files.length >= MAX_FILES) { toast.error(`Up to ${MAX_FILES} files`); break; }
      if (file.size > MAX_MB * 1024 * 1024) { toast.error(`${file.name} is larger than ${MAX_MB} MB`); continue; }
      const a = await upload.mutateAsync(file).catch(() => null);
      if (a) setFiles((fs) => [...fs, { id: a.id, name: file.name }]);
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <Page wide>
      <PageHeader title="New support request" subtitle="Tell us what happened. We reply in the app and by email." />
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <form noValidate onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (invalid) return;
          open.mutate({
            category: f.category as never, subject: f.subject.trim(), message: f.message.trim(),
            encounterId: wants.has('consultation') && f.encounterId ? f.encounterId : undefined,
            paymentId: wants.has('payment') && f.paymentId ? f.paymentId : undefined,
            attachmentIds: files.length ? files.map((x) => x.id) : undefined,
          });
        }}>
          <EmergencyNotice className="mb-6" />
          <Field label="What is it about?" error={tried ? problems.category : undefined}>
            <Select value={f.category} onChange={set('category')} required>
              <option value="">Choose a topic</option>
              {info.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </Select>
          </Field>
          {category && <p className="-mt-2 mb-4 text-xs text-muted">{category.hint}</p>}
          {wants.has('consultation') && !!ctx.data?.consultations.length && (
            <Field label="Which consultation? (optional)">
              <Select value={f.encounterId} onChange={set('encounterId')}>
                <option value="">Not about a specific consultation</option>
                {ctx.data.consultations.map((c) => <option key={c.id} value={c.id}>{c.title} · {fmtDateTime(c.createdAt)}</option>)}
              </Select>
            </Field>
          )}
          {wants.has('payment') && !!ctx.data?.payments.length && (
            <Field label="Which payment? (optional)">
              <Select value={f.paymentId} onChange={set('paymentId')}>
                <option value="">Not about a specific payment</option>
                {ctx.data.payments.map((p) => <option key={p.id} value={p.id}>{naira(p.amountKobo)} · {p.status.toLowerCase()} · {fmtDateTime(p.createdAt)} · {p.reference}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Subject" error={tried ? problems.subject : undefined}><Input value={f.subject} onChange={set('subject')} invalid={tried && !!problems.subject} maxLength={150} placeholder="e.g. I was charged twice for one consultation" /></Field>
          <Field label="Details" error={tried ? problems.message : undefined} hint="What happened, when, and what you expected. Never include card numbers, passwords or one-time codes."><Textarea rows={7} value={f.message} onChange={set('message')} /></Field>
          <div className="mb-6">
            <input ref={fileRef} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => void addFiles(e.target.files)} />
            <Button type="button" variant="secondary" loading={upload.isPending} disabled={files.length >= MAX_FILES} onClick={() => fileRef.current?.click()}><LuPaperclip aria-hidden /> Attach a screenshot or receipt</Button>
            <p className="mt-1 text-xs text-muted">Photos or PDF, up to {MAX_FILES} files, {MAX_MB} MB each.</p>
            {!!files.length && <ul className="mt-2 flex flex-wrap gap-2">{files.map((x) => <li key={x.id} className="flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-xs">{x.name}<button type="button" aria-label={`Remove ${x.name}`} onClick={() => setFiles(files.filter((y) => y.id !== x.id))}><LuX /></button></li>)}</ul>}
          </div>
          {emergency && <div className="mb-4 rounded-lg bg-red-600 p-4 text-sm text-white" role="alert"><b>This sounds urgent.</b> {emergency}</div>}
          {tried && invalid && <p className="mb-3 text-sm text-red-600" role="alert">Please fix the highlighted fields. Screenshots are optional.</p>}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => navigate(-1)}>Cancel</Button>
            <Button type="submit" loading={open.isPending}>Send request</Button>
          </div>
        </form>
        <ContactDetails />
      </div>
    </Page>
  );
}

export function TicketThread() {
  const { id = '' } = useParams();
  const q = useMyTicket(id);
  const [reply, setReply] = useState('');
  const send = useReplyToTicket(id, { onSuccess: () => setReply(''), onError: (e) => toast.error(e.message) });
  const resolve = useResolveTicket(id, { onSuccess: () => toast.success('Marked as resolved'), onError: (e) => toast.error(e.message) });

  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <Page><ErrorNote error={q.error ?? new Error('Not found')} /></Page>;
  const t = q.data;
  const resolvedOrClosed = t.status === 'RESOLVED' || t.status === 'CLOSED';
  return (
    <Page>
      <Link to="/app/support" className="mb-4 inline-block text-sm underline">← All requests</Link>
      <div className="mb-2 flex flex-wrap items-center gap-2"><span className="font-mono text-sm text-muted">{t.reference}</span><TicketStatusPill status={t.status} /></div>
      <h1 className="mb-1 text-2xl font-bold">{t.subject}</h1>
      <p className="mb-2 text-sm text-muted">{t.categoryLabel} · opened {fmtDateTime(t.createdAt)}</p>
      {t.sla.message && <p className={cx('mb-4 rounded-lg px-3 py-2 text-sm', t.sla.state === 'waiting_on_you' ? 'bg-orange-50 text-orange-900' : t.sla.state === 'delayed' ? 'bg-yellow-50 text-yellow-900' : 'bg-surface')}>{t.sla.message}</p>}
      {t.mergedInto && <p className="mb-4 rounded-lg bg-surface px-3 py-2 text-sm">This request was combined with <Link to={`/app/support/${t.mergedInto.id}`} className="underline">{t.mergedInto.reference}</Link>. Continue there.</p>}
      {(t.encounter || t.payment) && (
        <div className="mb-6 flex flex-wrap gap-2 text-xs">
          {t.encounter && <Link to={`/app/consultations/${t.encounter.id}`} className="rounded-full bg-surface px-3 py-1 underline">Consultation: {t.encounter.title}</Link>}
          {t.payment && <span className="rounded-full bg-surface px-3 py-1">Payment {naira(t.payment.amountKobo)} · {t.payment.status.toLowerCase()} · {t.payment.reference}</span>}
        </div>
      )}

      <TicketConversation messages={t.messages} />

      {t.canReply && (
        <Card className="mt-6">
          <Field label={resolvedOrClosed ? `Still need help? Replying reopens this request${t.reopenUntil ? ` (until ${fmtDateTime(t.reopenUntil)})` : ''}` : 'Reply'}>
            <Textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button disabled={reply.trim().length < 2} loading={send.isPending} onClick={() => send.mutate({ body: reply.trim() })}>{resolvedOrClosed ? 'Reopen and send' : 'Send'}</Button>
            {!resolvedOrClosed && <Button variant="secondary" loading={resolve.isPending} onClick={() => resolve.mutate()}>My problem is solved</Button>}
          </div>
        </Card>
      )}
      {!t.canReply && resolvedOrClosed && !t.mergedInto && <p className="mt-6 text-sm text-muted">This request is closed. <Link to="/app/support/new" className="underline">Start a new request</Link> if you need more help.</p>}
      {t.canRate && <RateTicket id={t.id} />}
      {t.rating && <p className="mt-6 text-sm text-muted">You rated this {t.rating.rating}/5{t.rating.comment ? `: “${t.rating.comment}”` : ''}. Thank you.</p>}
    </Page>
  );
}

function RateTicket({ id }: { id: string }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const rate = useRateTicket(id, { onSuccess: () => toast.success('Thanks for rating us'), onError: (e) => toast.error(e.message) });
  const labels = ['', 'Very poor', 'Poor', 'Okay', 'Good', 'Excellent'];
  return (
    <Card className="mt-6">
      <p className="mb-2 font-medium">How did we do?</p>
      <div className="mb-3 flex items-center gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} — ${labels[n]}`} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)} className="text-2xl">
            <LuStar className={cx((hover || rating) >= n ? 'fill-black text-black' : 'text-neutral-300')} />
          </button>
        ))}
        <span className="ml-2 text-sm text-muted">{labels[hover || rating]}</span>
      </div>
      {rating > 0 && (
        <>
          <Field label="Anything to add? (optional)"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} /></Field>
          <Button loading={rate.isPending} onClick={() => rate.mutate({ rating, comment: comment.trim() || undefined })}>Send rating</Button>
        </>
      )}
    </Card>
  );
}
