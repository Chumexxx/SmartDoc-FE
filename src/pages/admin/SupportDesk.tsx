import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'react-toastify';
import { LuArrowLeft, LuLock, LuMerge, LuEye, LuPencil, LuTrash2, LuPlus } from 'react-icons/lu';
import { useMe } from '../../auth/AuthContext';
import { Page } from '../../components/AppShell';
import { Markdown } from '../../components/Markdown';
import {
  useCannedReplies, useDeleteCanned, useDeleteHelpArticle, useDeskAgents, useDeskBulk, useDeskMerge, useDeskMetrics, useDeskNote, useDeskQueue, useDeskReply,
  useDeskTicket, useDeskUpdate, useHelpAdminArticle, useHelpAdminList, useHelpHome, useHelpInsights, useRenderCanned, useSaveCanned, useSaveHelpArticle,
  useSupportInfo, type DeskQuery,
} from '../../hooks/support';
import { Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, PageLoader, Pill, Select, Tabs, Textarea, cx, fmtDateTime, naira, timeAgo } from '../../ui';
import { AttachmentLink, TicketStatusPill } from '../support/shared';
import { BarList, Kpi, LineChart, Loadable, Section, Toolbar, ready, useRange } from './Analytics';

type Status = 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_USER' | 'RESOLVED' | 'CLOSED';
type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
const STATUSES: { value: Status; label: string }[] = [
  { value: 'OPEN', label: 'Open' }, { value: 'IN_PROGRESS', label: 'In progress' }, { value: 'WAITING_ON_USER', label: 'Waiting on requester' }, { value: 'RESOLVED', label: 'Resolved' }, { value: 'CLOSED', label: 'Closed' },
];
const PRIORITIES: Priority[] = ['URGENT', 'HIGH', 'NORMAL', 'LOW'];
const PRIORITY_TONE: Record<Priority, 'red' | 'orange' | 'gray' | 'green'> = { URGENT: 'red', HIGH: 'orange', NORMAL: 'gray', LOW: 'gray' };
const VIEWS = { mine: 'Assigned to me', unassigned: 'Unassigned', open: 'All open', urgent: 'Urgent', breached: 'Overdue', waiting: 'Waiting on requester', resolved: 'Resolved', all: 'Everything' } as const;
type View = keyof typeof VIEWS;
const SOURCE: Record<string, string> = { APP: 'In app', CONTACT_FORM: 'Contact form', SYSTEM: 'System' };

/** Sub-navigation shared by every support-desk screen. */
function DeskNav() {
  const items = [
    { to: '/app/admin/support', label: 'Queue', end: true },
    { to: '/app/admin/support/canned', label: 'Saved replies' },
    { to: '/app/admin/support/metrics', label: 'Performance' },
    { to: '/app/admin/help', label: 'Help centre' },
    { to: '/app/admin/help/insights', label: 'Search insights' },
  ];
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Support desk">
      {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => cx('-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap', isActive ? 'border-black font-semibold' : 'border-transparent text-muted hover:text-ink')}>{i.label}</NavLink>)}
    </nav>
  );
}

function SlaBadge({ sla }: { sla: { state: 'ok' | 'due_soon' | 'breached' | 'paused' | 'done'; phase: 'first_response' | 'resolution' | null; dueAt: string | null; ageHours: number } }) {
  const what = sla.phase === 'first_response' ? 'first reply' : 'resolution';
  if (sla.state === 'done') return <span className="text-xs text-muted">done</span>;
  if (sla.state === 'paused') return <span className="text-xs text-muted">paused · waiting on requester</span>;
  const tone = sla.state === 'breached' ? 'red' : sla.state === 'due_soon' ? 'orange' : 'green';
  return (
    <span title={sla.dueAt ? `${what} due ${fmtDateTime(sla.dueAt)}` : undefined} className="inline-flex items-center gap-1">
      <Pill tone={tone}>{sla.state === 'breached' ? `⚠ ${what} overdue` : sla.state === 'due_soon' ? `${what} due soon` : `${what} on time`}</Pill>
    </span>
  );
}

// ─── Queue ─────────────────────────────────────────────────────────────────

export function SupportQueue() {
  const me = useMe();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const info = useSupportInfo();
  const agents = useDeskAgents();
  const view = ((sp.get('view') as View) in VIEWS ? sp.get('view') : 'open') as View;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const query: DeskQuery = {
    view,
    priority: (sp.get('priority') || undefined) as Priority | undefined,
    category: (sp.get('category') || undefined) as never,
    assignee: sp.get('assignee') || undefined,
    source: (sp.get('source') || undefined) as never,
    q: sp.get('q') || undefined,
    sort: (sp.get('sort') as DeskQuery['sort']) || 'priority',
    page: Number(sp.get('page') ?? 1),
    pageSize: 50,
  };
  const q = useDeskQueue(query);
  const bulk = useDeskBulk({
    onSuccess: (r) => { toast.success(`${r.updated} updated${r.skipped.length ? `, ${r.skipped.length} skipped` : ''}`); setSelected(new Set()); },
    onError: (e) => toast.error(e.message),
  });
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n, { replace: true }); setSelected(new Set()); };
  const rows = q.data?.items ?? [];
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ids = [...selected];
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / 50)) : 1;

  return (
    <Page wide>
      <PageHeader title="Support desk" subtitle="Requests from patients, doctors, hospitals and the public contact form, ordered by urgency and response target." />
      <DeskNav />
      <div className="mb-4 flex gap-1 overflow-x-auto">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <button key={v} onClick={() => set('view', v)} className={cx('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm', view === v ? 'bg-black text-white' : 'bg-surface hover:bg-neutral-100', v === 'breached' && (q.data?.counts.breached ?? 0) > 0 && view !== v && 'text-red-700')}>
            {VIEWS[v]}<span className="tabular-nums opacity-70">{q.data?.counts[v] ?? '·'}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="Search reference, subject, name or email" defaultValue={query.q} onKeyDown={(e) => { if (e.key === 'Enter') set('q', (e.target as HTMLInputElement).value.trim()); }} className="w-72" />
        <Select value={query.priority ?? ''} onChange={(e) => set('priority', e.target.value)} className="w-auto"><option value="">Any priority</option>{PRIORITIES.map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}</Select>
        <Select value={sp.get('category') ?? ''} onChange={(e) => set('category', e.target.value)} className="w-auto"><option value="">Any topic</option>{info.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
        <Select value={query.assignee ?? ''} onChange={(e) => set('assignee', e.target.value)} className="w-auto"><option value="">Anyone</option><option value="none">Unassigned</option>{agents.data?.map((a) => <option key={a.id} value={a.id}>{a.id === me.id ? 'Me' : a.name}</option>)}</Select>
        <Select value={sp.get('source') ?? ''} onChange={(e) => set('source', e.target.value)} className="w-auto"><option value="">Any channel</option><option value="APP">In app</option><option value="CONTACT_FORM">Contact form</option><option value="SYSTEM">System</option></Select>
        <Select value={query.sort} onChange={(e) => set('sort', e.target.value)} className="w-auto"><option value="priority">Most urgent first</option><option value="oldest">Oldest first</option><option value="newest">Newest first</option><option value="updated">Recently updated</option></Select>
      </div>

      {!!ids.length && (
        <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-black px-4 py-2 text-sm text-white">
          <span className="mr-2">{ids.length} selected</span>
          <Button variant="secondary" className="text-xs" onClick={() => bulk.mutate({ ticketIds: ids, action: 'assign', assignedToId: me.id })}>Assign to me</Button>
          <Select className="w-auto bg-white text-xs text-black" value="" onChange={(e) => e.target.value && bulk.mutate({ ticketIds: ids, action: 'assign', assignedToId: e.target.value })}><option value="">Assign to…</option>{agents.data?.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.open} open)</option>)}</Select>
          <Button variant="secondary" className="text-xs" onClick={() => bulk.mutate({ ticketIds: ids, action: 'unassign' })}>Unassign</Button>
          <Select className="w-auto bg-white text-xs text-black" value="" onChange={(e) => e.target.value && bulk.mutate({ ticketIds: ids, action: 'priority', priority: e.target.value as Priority })}><option value="">Set priority…</option>{PRIORITIES.map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}</Select>
          <Button variant="secondary" className="text-xs" onClick={() => bulk.mutate({ ticketIds: ids, action: 'resolve' })}>Resolve</Button>
          <Button variant="secondary" className="text-xs" onClick={() => { if (confirm(`Close ${ids.length} request(s)? Requesters can't reopen closed requests.`)) bulk.mutate({ ticketIds: ids, action: 'close' }); }}>Close</Button>
          <button className="ml-auto text-xs underline" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {q.isLoading ? <PageLoader /> : q.error ? <ErrorNote error={q.error} /> : !rows.length ? <Empty>Nothing in this view.</Empty> : (
        <div className="overflow-x-auto rounded-xl bg-surface">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="w-8 p-3"><input type="checkbox" aria-label="Select all" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
                <th className="p-3">Request</th><th className="p-3">Requester</th><th className="p-3">Priority</th><th className="p-3">Status</th><th className="p-3">Target</th><th className="p-3">Assignee</th><th className="p-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((t) => (
                <tr key={t.id} className={cx('cursor-pointer hover:bg-neutral-100', t.waitingOnUs && 'font-medium')} onClick={() => navigate(`/app/admin/support/${t.id}`)}>
                  <td className="p-3" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${t.reference}`} checked={selected.has(t.id)} onChange={() => toggle(t.id)} /></td>
                  <td className="max-w-80 p-3">
                    <p className="truncate">{t.subject}</p>
                    <p className="text-xs font-normal text-muted"><span className="font-mono">{t.reference}</span> · {info.data?.categories.find((c) => c.key === t.category)?.label ?? t.category} · {SOURCE[t.source]}{t.reopenedCount ? ` · reopened ×${t.reopenedCount}` : ''}{t.escalatedAt ? ' · escalated' : ''}</p>
                  </td>
                  <td className="p-3 font-normal"><p className="truncate">{t.requester.name}</p><p className="text-xs text-muted">{t.requester.role?.toLowerCase() ?? 'no account'}</p></td>
                  <td className="p-3"><Pill tone={PRIORITY_TONE[t.priority]}>{t.priority.toLowerCase()}</Pill></td>
                  <td className="p-3"><TicketStatusPill status={t.status} staff /></td>
                  <td className="p-3"><SlaBadge sla={t.sla} /></td>
                  <td className="p-3 font-normal">{t.assignee ? (t.assignee.id === me.id ? 'Me' : t.assignee.name) : <span className="text-muted">—</span>}</td>
                  <td className="p-3 text-xs font-normal text-muted">{timeAgo(t.lastMessageAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <Button variant="secondary" disabled={(query.page ?? 1) <= 1} onClick={() => set('page', String((query.page ?? 1) - 1))}>Previous</Button>
          <span>Page {query.page} of {pages}</span>
          <Button variant="secondary" disabled={(query.page ?? 1) >= pages} onClick={() => set('page', String((query.page ?? 1) + 1))}>Next</Button>
        </div>
      )}
    </Page>
  );
}

// ─── One ticket ────────────────────────────────────────────────────────────

export function DeskTicket() {
  const { id = '' } = useParams();
  const me = useMe();
  const navigate = useNavigate();
  const info = useSupportInfo();
  const agents = useDeskAgents();
  const q = useDeskTicket(id);
  const [tab, setTab] = useState<'reply' | 'note'>('reply');
  const [reply, setReply] = useState('');
  const [cannedId, setCannedId] = useState<string | undefined>();
  const [then, setThen] = useState<Status>('WAITING_ON_USER');
  const [note, setNote] = useState('');
  const [merging, setMerging] = useState(false);
  const onError = (e: Error) => toast.error(e.message);
  const send = useDeskReply(id, { onSuccess: () => { setReply(''); setCannedId(undefined); toast.success('Reply sent'); }, onError });
  const update = useDeskUpdate(id, { onError });
  const addNote = useDeskNote(id, { onSuccess: () => setNote(''), onError });
  const canned = useCannedReplies(q.data ? { category: q.data.category } : {});
  const render = useRenderCanned(id, { onSuccess: (r) => { setReply((cur) => (cur.trim() ? `${cur}\n\n${r.body}` : r.body)); setCannedId(r.id); }, onError });

  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <Page><ErrorNote error={q.error ?? new Error('Not found')} /></Page>;
  const t = q.data;
  const closed = t.status === 'CLOSED';
  const timeline = [
    ...t.messages.map((m) => ({ kind: 'message' as const, at: m.createdAt, m })),
    ...t.notes.map((n) => ({ kind: 'note' as const, at: n.createdAt, n })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <Page wide>
      <button onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1 text-sm underline"><LuArrowLeft aria-hidden /> Back to queue</button>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-muted">{t.reference}</span>
        <TicketStatusPill status={t.status} staff />
        <Pill tone={PRIORITY_TONE[t.priority]}>{t.priority.toLowerCase()}</Pill>
        <SlaBadge sla={t.sla} />
        {t.escalatedAt && <Pill tone="red" >escalated {timeAgo(t.escalatedAt)}</Pill>}
      </div>
      <h1 className="mb-1 text-2xl font-bold">{t.subject}</h1>
      <p className="mb-6 text-sm text-muted">{SOURCE[t.source]} · opened {fmtDateTime(t.createdAt)}{t.firstResponseAt ? ` · first reply ${fmtDateTime(t.firstResponseAt)}` : ''}{t.escalationReason ? ` · ${t.escalationReason}` : ''}</p>
      {t.mergedIntoId && <p className="mb-4 rounded-lg bg-surface p-3 text-sm">Merged into another request. <Link to={`/app/admin/support/${t.mergedIntoId}`} className="underline">Open it</Link></p>}

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <ol className="mb-6 space-y-3">
            {timeline.map((x) => x.kind === 'note' ? (
              <li key={`n${x.n.id}`} className="rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm">
                <p className="mb-1 flex items-center gap-1 text-xs text-yellow-900"><LuLock aria-hidden /> Internal note · {x.n.author} · {fmtDateTime(x.n.createdAt)}</p>
                <p className="whitespace-pre-wrap">{x.n.body}</p>
              </li>
            ) : x.m.authorType === 'SYSTEM' ? (
              <li key={x.m.id} className="text-center text-xs text-muted">{x.m.body} · {fmtDateTime(x.m.createdAt)}</li>
            ) : (
              <li key={x.m.id} className={cx('rounded-xl px-4 py-3 text-sm', x.m.authorType === 'STAFF' ? 'ml-8 bg-black text-white' : 'mr-8 bg-surface')}>
                <p className={cx('mb-1 text-xs', x.m.authorType === 'STAFF' ? 'text-white/70' : 'text-muted')}>{x.m.authorName}{x.m.authorType === 'STAFF' ? ' · support' : ''} · {fmtDateTime(x.m.createdAt)}</p>
                {x.m.authorType === 'STAFF' ? <Markdown text={x.m.body} className="[&_p]:my-1" /> : <p className="whitespace-pre-wrap">{x.m.body}</p>}
                {!!x.m.attachments.length && <div className="mt-2 flex flex-wrap gap-1">{x.m.attachments.map((a) => <AttachmentLink key={a.id} a={a} />)}</div>}
              </li>
            ))}
          </ol>

          {!closed && !t.mergedIntoId && (
            <Card>
              <Tabs value={tab} onChange={setTab} items={[{ value: 'reply', label: 'Reply to requester' }, { value: 'note', label: 'Internal note' }]} />
              {tab === 'reply' ? (
                <>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Select className="w-auto text-sm" value="" onChange={(e) => e.target.value && render.mutate(e.target.value)} disabled={render.isPending}>
                      <option value="">Insert saved reply…</option>
                      {canned.data?.items.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                    </Select>
                    <span className="text-xs text-muted">Placeholders like the requester's name are filled in for you.</span>
                  </div>
                  <Textarea rows={7} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply. **bold**, lists and links work." />
                  <p className="mt-1 mb-3 text-xs text-muted">The requester gets this in the app{t.source === 'CONTACT_FORM' ? ' (via their private link)' : ''} and by email. Card numbers and one-time codes are removed automatically.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-sm">Then set status
                      <Select className="ml-2 w-auto" value={then} onChange={(e) => setThen(e.target.value as Status)}>{STATUSES.filter((s) => s.value !== 'CLOSED' && s.value !== 'OPEN').map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
                    </label>
                    <Button className="ml-auto" disabled={!reply.trim()} loading={send.isPending} onClick={() => send.mutate({ body: reply.trim(), status: then, cannedReplyId: cannedId })}>Send reply</Button>
                  </div>
                </>
              ) : (
                <>
                  <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only administrators see notes. Use them for hand-overs and findings." />
                  <Button className="mt-3" disabled={!note.trim()} loading={addNote.isPending} onClick={() => addNote.mutate(note.trim())}>Add note</Button>
                </>
              )}
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="mb-3 font-semibold">Properties</h2>
            <Field label="Status"><Select value={t.status} disabled={update.isPending || !!t.mergedIntoId} onChange={(e) => update.mutate({ status: e.target.value as Status })}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select></Field>
            <Field label="Priority"><Select value={t.priority} disabled={update.isPending || closed} onChange={(e) => update.mutate({ priority: e.target.value as Priority })}>{PRIORITIES.map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}</Select></Field>
            <Field label="Topic"><Select value={t.category} disabled={update.isPending || closed} onChange={(e) => update.mutate({ category: e.target.value as never })}>{info.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
            <Field label="Assignee">
              <Select value={t.assignee?.id ?? ''} disabled={update.isPending || closed} onChange={(e) => update.mutate({ assignedToId: e.target.value || null })}>
                <option value="">Unassigned</option>
                {agents.data?.map((a) => <option key={a.id} value={a.id}>{a.id === me.id ? `Me (${a.open} open)` : `${a.name} (${a.open} open)`}</option>)}
              </Select>
            </Field>
            {!t.assignee && !closed && <Button variant="secondary" className="w-full" onClick={() => update.mutate({ assignedToId: me.id })}>Take it</Button>}
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold">Requester</h2>
            <p className="font-medium">{t.requester.name}</p>
            <p className="text-sm text-muted">{t.requester.email ?? 'No email'}{t.contactPhone ? ` · ${t.contactPhone}` : ''}</p>
            <p className="mb-2 text-sm text-muted">{t.requester.role ? t.requester.role.toLowerCase() : 'No SmartDoc account (contact form)'}</p>
            {t.requesterAccount && (
              <>
                <p className="text-xs text-muted">Account {t.requesterAccount.status.toLowerCase()} · joined {fmtDateTime(t.requesterAccount.createdAt)} · two-step {t.requesterAccount.mfaEnabled ? 'on' : 'off'}</p>
                {!!t.requesterAccount.hospitals.length && <p className="text-xs text-muted">Hospitals: {t.requesterAccount.hospitals.join(', ')}</p>}
                {!!t.requesterAccount.otherTickets.length && (
                  <div className="mt-3">
                    <p className="mb-1 text-xs font-semibold">Other requests</p>
                    <ul className="space-y-1 text-xs">{t.requesterAccount.otherTickets.map((o) => <li key={o.id}><Link to={`/app/admin/support/${o.id}`} className="underline">{o.reference}</Link> · {o.subject} · {o.status.toLowerCase().replace(/_/g, ' ')}</li>)}</ul>
                  </div>
                )}
              </>
            )}
          </Card>

          {(t.context.encounter || t.context.payment) && (
            <Card>
              <h2 className="mb-2 font-semibold">Linked</h2>
              {t.context.encounter && (
                <div className="mb-3 text-sm">
                  <p className="font-medium">Consultation</p>
                  <p className="text-muted">{t.context.encounter.title} · {t.context.encounter.status.toLowerCase().replace(/_/g, ' ')}{t.context.encounter.triageLevel ? ` · ${t.context.encounter.triageLevel.toLowerCase()}` : ''}</p>
                  <p className="text-xs text-muted">{t.context.encounter.hospital ?? 'No hospital'} · {t.context.encounter.doctor ?? 'no doctor yet'} · {fmtDateTime(t.context.encounter.createdAt)}</p>
                  <p className="mt-1 text-xs text-muted">Admins can't open consultation content.</p>
                </div>
              )}
              {t.context.payment && (
                <div className="text-sm">
                  <p className="font-medium">Payment</p>
                  <p className="text-muted">{naira(t.context.payment.amountKobo)} · {t.context.payment.status.toLowerCase()} · <span className="font-mono">{t.context.payment.reference}</span></p>
                  <p className="text-xs text-muted">{t.context.payment.paidAt ? `paid ${fmtDateTime(t.context.payment.paidAt)}` : `started ${fmtDateTime(t.context.payment.createdAt)}`}</p>
                </div>
              )}
            </Card>
          )}

          {t.csatRating !== null && <Card><h2 className="mb-1 font-semibold">Rating</h2><p className="text-sm">{'★'.repeat(t.csatRating)}{'☆'.repeat(5 - t.csatRating)} {t.csatComment ? `— “${t.csatComment}”` : ''}</p></Card>}

          {!closed && !t.mergedIntoId && <Button variant="secondary" className="w-full" onClick={() => setMerging(true)}><LuMerge aria-hidden /> Merge into another request</Button>}

          <details className="rounded-xl bg-surface p-4 text-sm">
            <summary className="cursor-pointer font-semibold">History ({t.history.length})</summary>
            <ul className="mt-2 space-y-1 text-xs">{t.history.map((h, i) => <li key={i} className="flex justify-between gap-2"><span><span className="font-mono">{h.action}</span>{h.actor ? ` · ${h.actor}` : ''}</span><span className="text-muted">{fmtDateTime(h.at)}</span></li>)}</ul>
          </details>
        </aside>
      </div>
      {merging && <MergeModal id={t.id} reference={t.reference} onClose={() => setMerging(false)} />}
    </Page>
  );
}

function MergeModal({ id, reference, onClose }: { id: string; reference: string; onClose: () => void }) {
  const navigate = useNavigate();
  const [into, setInto] = useState('');
  const merge = useDeskMerge(id, { onSuccess: (r) => { toast.success(`Merged — ${r.messagesMoved} message(s) moved`); navigate(`/app/admin/support/${r.survivorId}`); }, onError: (e) => toast.error(e.message) });
  return (
    <Modal open onClose={onClose} title={`Merge ${reference}`}>
      <p className="mb-4 text-sm">Use this when the same person wrote twice about the same thing. The conversation moves into the other request and this one closes. The requester is told which reference to use.</p>
      <Field label="Merge into reference"><Input value={into} onChange={(e) => setInto(e.target.value.toUpperCase())} placeholder="SD-XXXXXX" /></Field>
      <Button className="w-full" disabled={!/^SD-[A-Z0-9]{6}$/.test(into) || into === reference} loading={merge.isPending} onClick={() => merge.mutate(into)}>Merge</Button>
    </Modal>
  );
}

// ─── Saved replies ─────────────────────────────────────────────────────────

type Canned = NonNullable<ReturnType<typeof useCannedReplies>['data']>['items'][number];

export function CannedReplies() {
  const info = useSupportInfo();
  const [q, setQ] = useState('');
  const list = useCannedReplies({ q: q || undefined });
  const [editing, setEditing] = useState<Canned | 'new' | null>(null);
  const del = useDeleteCanned({ onSuccess: () => toast.success('Deleted'), onError: (e) => toast.error(e.message) });
  return (
    <Page wide>
      <PageHeader title="Saved replies" subtitle="Answers the team reuses. Placeholders are filled in when inserted into a reply." action={<Button onClick={() => setEditing('new')}><LuPlus aria-hidden /> New saved reply</Button>} />
      <DeskNav />
      <Input placeholder="Search saved replies" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
      {list.data && <p className="mb-4 text-xs text-muted">Placeholders: {list.data.placeholders.map((p) => <code key={p} className="mr-2 rounded bg-surface px-1">{`{{${p}}}`}</code>)}</p>}
      {list.isLoading ? <PageLoader /> : !list.data?.items.length ? <Empty>No saved replies yet.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.data.items.map((c) => (
            <Card key={c.id}>
              <div className="mb-1 flex items-start justify-between gap-2">
                <p className="font-semibold">{c.title}</p>
                <div className="flex gap-1">
                  <button aria-label={`Edit ${c.title}`} onClick={() => setEditing(c)} className="rounded p-1 hover:bg-white"><LuPencil /></button>
                  <button aria-label={`Delete ${c.title}`} onClick={() => { if (confirm(`Delete “${c.title}”?`)) del.mutate(c.id); }} className="rounded p-1 hover:bg-white"><LuTrash2 /></button>
                </div>
              </div>
              <p className="mb-2 text-xs text-muted">{c.category ? info.data?.categories.find((x) => x.key === c.category)?.label : 'Any topic'} · used {c.useCount}× · by {c.createdBy}</p>
              <p className="line-clamp-4 text-sm whitespace-pre-wrap">{c.body}</p>
            </Card>
          ))}
        </div>
      )}
      {editing && <CannedEditor value={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function CannedEditor({ value, onClose }: { value: Canned | null; onClose: () => void }) {
  const info = useSupportInfo();
  const [f, setF] = useState({ title: value?.title ?? '', body: value?.body ?? '', category: value?.category ?? '' });
  const save = useSaveCanned({ onSuccess: () => { toast.success('Saved'); onClose(); }, onError: (e) => toast.error(e.message) });
  return (
    <Modal open onClose={onClose} title={value ? 'Edit saved reply' : 'New saved reply'}>
      <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Topic"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Any topic</option>{info.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
      <Field label="Reply" hint="Use {{firstName}}, {{reference}} and the other placeholders."><Textarea rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      <Button className="w-full" disabled={!f.title.trim() || !f.body.trim()} loading={save.isPending} onClick={() => save.mutate({ id: value?.id, body: { title: f.title.trim(), body: f.body.trim(), category: (f.category || null) as never } })}>Save</Button>
    </Modal>
  );
}

// ─── Performance ───────────────────────────────────────────────────────────

export function SupportMetrics() {
  const [q, set] = useRange();
  const r = useDeskMetrics(q, ready(q));
  const [series, setSeries] = useState<'opened' | 'resolved'>('opened');
  const hrs = (v: number | null) => (v === null ? '—' : v < 1 ? `${Math.round(v * 60)} min` : `${v.toFixed(1)} h`);
  return (
    <Page wide>
      <PageHeader title="Support performance" subtitle="How quickly and how well the team answers. Response targets pause while a request waits on the requester." />
      <DeskNav />
      <Toolbar q={q} set={set} range={r.data?.range} />
      {!ready(q) ? <Empty>Pick both dates for a custom period.</Empty> : (
        <Loadable q={r}>{(d) => (
          <>
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi label="Requests opened" m={d.totals.opened} goodWhen="neither" />
              <Kpi label="Resolved" m={d.totals.resolved} />
              <Kpi label="Missed a response target" m={d.totals.slaBreachedPct} f="pct" goodWhen="down" />
              <Kpi label="Reopened" m={d.totals.reopenRatePct} f="pct" goodWhen="down" />
              <Kpi label="Satisfaction (1–5)" m={d.totals.csatAverage} goodWhen="up" />
              <Kpi label="Ratings received" m={d.totals.csatResponses} />
              <Kpi label="From the contact form" m={d.totals.contactFormSharePct} f="pct" goodWhen="neither" hint="Share of requests from people who weren't signed in" />
              <Card>
                <p className="text-xs text-muted">Backlog now</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{d.backlog.open}</p>
                <p className="mt-1 text-xs text-muted">{d.backlog.urgent} urgent · {d.backlog.waitingOnRequester} waiting on requester</p>
              </Card>
            </div>
            <div className="mb-6 grid gap-4 md:grid-cols-2">
              <Section title="First reply time">
                <p className="text-sm">Median <b>{hrs(d.firstResponseHours.p50)}</b> · 90% within <b>{hrs(d.firstResponseHours.p90)}</b> · {d.firstResponseHours.n} requests</p>
              </Section>
              <Section title="Time to resolve">
                <p className="text-sm">Median <b>{hrs(d.resolutionHours.p50)}</b> · 90% within <b>{hrs(d.resolutionHours.p90)}</b> · {d.resolutionHours.n} requests</p>
              </Section>
            </div>
            <Section title="Over time" className="mb-6" action={<Select value={series} onChange={(e) => setSeries(e.target.value as 'opened')} className="w-auto text-sm"><option value="opened">Opened</option><option value="resolved">Resolved</option></Select>}>
              <LineChart rows={d.series} value={((x: (typeof d.series)[number]) => x[series]) as never} unit={`requests ${series}`} height={200} />
            </Section>
            <div className="mb-6 grid gap-4 lg:grid-cols-2">
              <Section title="By topic">
                <GroupTable rows={d.byCategory.map((g) => ({ ...g, name: g.label }))} />
              </Section>
              <Section title="By team member">
                <GroupTable rows={d.byAgent} />
              </Section>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Open requests by age"><BarList rows={d.backlog.buckets.map((b) => ({ label: b.label, value: b.count }))} empty="No open requests." /></Section>
              <Section title="Ratings"><BarList rows={[...d.csatDistribution].sort((a, b) => b.rating - a.rating).map((c) => ({ label: `${'★'.repeat(c.rating)}${'☆'.repeat(5 - c.rating)}`, value: c.count }))} empty="No ratings in this period." /></Section>
            </div>
            <p className="mt-6 text-xs text-muted">Targets (hours, first reply / resolution): {Object.entries(d.targets).map(([k, v]) => `${k.toLowerCase()} ${v.firstResponse}/${v.resolution}`).join(' · ')}</p>
          </>
        )}</Loadable>
      )}
    </Page>
  );
}

function GroupTable({ rows }: { rows: { key: string; name: string; opened: number; resolved: number; breached: number; medianFirstResponseHours: number | null; csatAverage: number | null }[] }) {
  if (!rows.length) return <Empty>Nothing in this period.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted"><tr><th className="py-1">Name</th><th className="py-1 text-right">Opened</th><th className="py-1 text-right">Resolved</th><th className="py-1 text-right">Missed target</th><th className="py-1 text-right">Median first reply</th><th className="py-1 text-right">Rating</th></tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((g) => (
            <tr key={g.key}><td className="py-1.5">{g.name}</td><td className="py-1.5 text-right tabular-nums">{g.opened}</td><td className="py-1.5 text-right tabular-nums">{g.resolved}</td><td className="py-1.5 text-right tabular-nums">{g.breached}</td><td className="py-1.5 text-right tabular-nums">{g.medianFirstResponseHours === null ? '—' : `${g.medianFirstResponseHours.toFixed(1)} h`}</td><td className="py-1.5 text-right tabular-nums">{g.csatAverage === null ? '—' : g.csatAverage.toFixed(1)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Help centre editor ────────────────────────────────────────────────────

export function HelpAdmin() {
  const navigate = useNavigate();
  const home = useHelpHome();
  const [f, setF] = useState<{ status: '' | 'DRAFT' | 'PUBLISHED'; category: string; q: string }>({ status: '', category: '', q: '' });
  const list = useHelpAdminList({ status: f.status || undefined, category: (f.category || undefined) as never, q: f.q || undefined });
  const label = (key: string) => home.data?.categories.find((c) => c.key === key)?.label ?? key;
  return (
    <Page wide>
      <PageHeader title="Help centre" subtitle="Articles people read before contacting support. Drafts are only visible here." action={<Button onClick={() => navigate('/app/admin/help/new')}><LuPlus aria-hidden /> New article</Button>} />
      <DeskNav />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="Search titles" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} className="w-64" />
        <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as '' })} className="w-auto"><option value="">Drafts and published</option><option value="PUBLISHED">Published</option><option value="DRAFT">Drafts</option></Select>
        <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className="w-auto"><option value="">All topics</option>{home.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
      </div>
      {list.isLoading ? <PageLoader /> : !list.data?.length ? <Empty>No articles match.</Empty> : (
        <div className="overflow-x-auto rounded-xl bg-surface">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="p-3">Article</th><th className="p-3">Topic</th><th className="p-3">For</th><th className="p-3">Status</th><th className="p-3 text-right">Views</th><th className="p-3 text-right">Helpful</th><th className="p-3">Updated</th></tr></thead>
            <tbody className="divide-y divide-line">
              {list.data.map((a) => {
                const votes = a.helpfulYes + a.helpfulNo;
                return (
                  <tr key={a.id} className="cursor-pointer hover:bg-neutral-100" onClick={() => navigate(`/app/admin/help/${a.id}`)}>
                    <td className="p-3"><p className="font-medium">{a.title}{a.featured && <span className="ml-2 text-xs text-muted">★ featured</span>}</p><p className="text-xs text-muted">/help/{a.slug}</p></td>
                    <td className="p-3">{label(a.category)}</td>
                    <td className="p-3 text-xs">{a.audiences.map((x) => x.toLowerCase()).join(', ')}</td>
                    <td className="p-3"><Pill tone={a.status === 'PUBLISHED' ? 'green' : 'gray'}>{a.status.toLowerCase()}</Pill></td>
                    <td className="p-3 text-right tabular-nums">{a.views}</td>
                    <td className="p-3 text-right tabular-nums">{votes ? `${Math.round((a.helpfulYes / votes) * 100)}% of ${votes}` : '—'}</td>
                    <td className="p-3 text-xs text-muted">{timeAgo(a.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  );
}

const AUDIENCES = ['EVERYONE', 'PATIENT', 'DOCTOR', 'HOSPITAL'] as const;
type ArticleForm = { slug: string; title: string; summary: string; body: string; category: string; audiences: (typeof AUDIENCES)[number][]; status: 'DRAFT' | 'PUBLISHED'; featured: boolean; sortOrder: number };
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

export function HelpArticleEditor() {
  const { id = 'new' } = useParams();
  const navigate = useNavigate();
  const home = useHelpHome();
  const existing = useHelpAdminArticle(id);
  const [f, setF] = useState<ArticleForm>({ slug: '', title: '', summary: '', body: '', category: 'getting-started', audiences: ['EVERYONE'], status: 'DRAFT', featured: false, sortOrder: 0 });
  const [slugTouched, setSlugTouched] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (existing.data) {
      const a = existing.data;
      setF({ slug: a.slug, title: a.title, summary: a.summary, body: a.body, category: a.category, audiences: a.audiences, status: a.status, featured: a.featured, sortOrder: a.sortOrder });
      setSlugTouched(true);
    }
  }, [existing.data]);
  const save = useSaveHelpArticle({ onSuccess: (a) => { toast.success('Saved'); if (id === 'new') navigate(`/app/admin/help/${a.id}`, { replace: true }); }, onError: (e) => toast.error(e.message) });
  const del = useDeleteHelpArticle({ onSuccess: () => { toast.success('Deleted'); navigate('/app/admin/help'); }, onError: (e) => toast.error(e.message) });
  const set = <K extends keyof ArticleForm>(k: K, v: ArticleForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggleAudience = (a: (typeof AUDIENCES)[number]) => set('audiences', f.audiences.includes(a) ? f.audiences.filter((x) => x !== a) : [...f.audiences, a]);
  const valid = f.title.trim().length >= 3 && f.summary.trim().length >= 3 && f.body.trim().length >= 10 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug) && f.audiences.length > 0;
  const words = useMemo(() => f.body.trim().split(/\s+/).filter(Boolean).length, [f.body]);

  if (id !== 'new' && existing.isLoading) return <PageLoader />;
  if (id !== 'new' && existing.error) return <Page><ErrorNote error={existing.error} /></Page>;
  return (
    <Page wide>
      <Link to="/app/admin/help" className="mb-4 inline-flex items-center gap-1 text-sm underline"><LuArrowLeft aria-hidden /> All articles</Link>
      <PageHeader
        title={id === 'new' ? 'New article' : 'Edit article'}
        subtitle={existing.data ? `${existing.data.views} views · ${existing.data.helpfulYes} found it helpful, ${existing.data.helpfulNo} didn't` : undefined}
        action={<div className="flex gap-2">
          {existing.data?.status === 'PUBLISHED' && <a href={`/help/${existing.data.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-line px-3 py-2 text-sm"><LuEye aria-hidden /> View live</a>}
          {id !== 'new' && <Button variant="ghost" className="text-red-700" onClick={() => { if (confirm('Delete this article? Links to it will stop working.')) del.mutate(id); }}>Delete</Button>}
          <Button disabled={!valid} loading={save.isPending} onClick={() => save.mutate({ id: id === 'new' ? undefined : id, body: { ...f, category: f.category as never, title: f.title.trim(), summary: f.summary.trim(), body: f.body.trim() } })}>Save</Button>
        </div>}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div>
          <Field label="Title"><Input value={f.title} onChange={(e) => { set('title', e.target.value); if (!slugTouched) set('slug', slugify(e.target.value)); }} /></Field>
          <Field label="Summary" hint="One sentence shown in search results and lists."><Input value={f.summary} maxLength={300} onChange={(e) => set('summary', e.target.value)} /></Field>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium">Article</span>
            <div className="flex gap-1 text-sm"><button className={cx('rounded px-2 py-1', !preview && 'bg-black text-white')} onClick={() => setPreview(false)}>Write</button><button className={cx('rounded px-2 py-1', preview && 'bg-black text-white')} onClick={() => setPreview(true)}>Preview</button></div>
          </div>
          {preview ? <Card><Markdown text={f.body || '_Nothing yet_'} /></Card> : <Textarea rows={22} value={f.body} onChange={(e) => set('body', e.target.value)} className="font-mono text-sm" />}
          <p className="mt-1 text-xs text-muted">{words} words · Markdown: ## heading, **bold**, *italic*, 1. numbered and - bulleted lists, [link](/help/another-article)</p>
        </div>
        <aside className="space-y-4">
          <Card>
            <Field label="Status"><Select value={f.status} onChange={(e) => set('status', e.target.value as 'DRAFT')}><option value="DRAFT">Draft (hidden)</option><option value="PUBLISHED">Published</option></Select></Field>
            <Field label="Topic"><Select value={f.category} onChange={(e) => set('category', e.target.value)}>{home.data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
            <fieldset className="mb-4"><legend className="mb-1 text-sm font-medium">Shown to</legend>
              {AUDIENCES.map((a) => <label key={a} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.audiences.includes(a)} onChange={() => toggleAudience(a)} />{a === 'EVERYONE' ? 'Everyone' : `${a.charAt(0)}${a.slice(1).toLowerCase()}s`}</label>)}
            </fieldset>
            <Field label="Address" hint="Lowercase words joined by hyphens."><Input value={f.slug} onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase()); }} /></Field>
            <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.featured} onChange={(e) => set('featured', e.target.checked)} /> Feature on the help centre home</label>
            <Field label="Order within topic" hint="Lower numbers first."><Input type="number" min={0} max={1000} value={f.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} /></Field>
          </Card>
          {!!existing.data?.comments.length && (
            <Card>
              <h2 className="mb-2 font-semibold">Reader comments</h2>
              <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">{existing.data.comments.map((c, i) => <li key={i} className="rounded-md bg-white p-2"><p>{c.helpful ? '👍' : '👎'} {c.comment}</p><p className="text-xs text-muted">{fmtDateTime(c.createdAt)}</p></li>)}</ul>
            </Card>
          )}
        </aside>
      </div>
    </Page>
  );
}

export function HelpInsights() {
  const q = useHelpInsights();
  const navigate = useNavigate();
  return (
    <Page wide>
      <PageHeader title="Search insights" subtitle="What people look for in the help centre, and where articles fall short. Write articles for frequent searches with no results." />
      <DeskNav />
      <Loadable q={q}>{(d) => (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card><p className="text-xs text-muted">Searches (last 30 days)</p><p className="mt-1 text-2xl font-bold tabular-nums">{d.searches.toLocaleString()}</p></Card>
            <Card><p className="text-xs text-muted">Found nothing</p><p className="mt-1 text-2xl font-bold tabular-nums">{d.zeroResultRatePct === null ? '—' : `${d.zeroResultRatePct.toFixed(1)}%`}</p></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Searches with no results"><SimpleList rows={d.noResults.map((r) => ({ key: r.query, label: `“${r.query}”`, value: `${r.count}×` }))} empty="Every search found something." /></Section>
            <Section title="Top searches"><SimpleList rows={d.topSearches.map((r) => ({ key: r.query, label: `“${r.query}”`, value: `${r.count}× · ${r.avgResults.toFixed(1)} results` }))} /></Section>
            <Section title="Least helpful articles"><SimpleList rows={d.leastHelpful.map((a) => ({ key: a.id, label: a.title, value: `${a.helpfulPct}% helpful of ${a.votes}`, onClick: () => navigate(`/app/admin/help/${a.id}`) }))} empty="Not enough votes yet." /></Section>
            <Section title="Most read"><SimpleList rows={d.mostRead.map((a) => ({ key: a.id, label: a.title, value: `${a.views} views`, onClick: () => navigate(`/app/admin/help/${a.id}`) }))} /></Section>
          </div>
        </>
      )}</Loadable>
    </Page>
  );
}

function SimpleList({ rows, empty = 'Nothing yet.' }: { rows: { key: string; label: string; value: ReactNode; onClick?: () => void }[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {rows.map((r) => (
        <li key={r.key} className="flex justify-between gap-3 py-2">
          {r.onClick ? <button className="truncate text-left underline-offset-2 hover:underline" onClick={r.onClick}>{r.label}</button> : <span className="truncate">{r.label}</span>}
          <span className="shrink-0 text-muted tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
