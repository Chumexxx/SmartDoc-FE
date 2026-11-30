import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { api, fileUrl, unwrap } from '../../api/client';
import { Page } from '../../components/AppShell';
import { Button, Card, Empty, ErrorNote, Input, Modal, PageHeader, PageLoader, Pill, Select, Tabs, Field, Textarea, TriagePill, fmtDateTime, cx } from '../../ui';
import { AuditViewer } from '../../components/AuditViewer';
import { useMe } from '../../auth/AuthContext';

export function AdminOverview() {
  const q = useQuery({ queryKey: ['admin-stats'], queryFn: async () => unwrap(await api.GET('/api/v1/admin/stats')), refetchInterval: 60_000 });
  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <Page><ErrorNote error={q.error} /></Page>;
  const d = q.data;
  const tiles: [string, number, boolean?][] = [
    ['Patients', d.users.PATIENT ?? 0], ['Doctors', d.users.DOCTOR ?? 0], ['Verified hospitals', d.hospitals.verified], ['Hospitals to review', d.hospitals.pending, d.hospitals.pending > 0],
    ['Doctors to verify', d.doctorsPendingVerification, d.doctorsPendingVerification > 0], ['Consultations (24h)', d.encountersLast24h], ['Open handoffs', d.openHandoffs], ['Overdue handoffs', d.overdueHandoffs, d.overdueHandoffs > 0],
  ];
  return (
    <Page wide>
      <PageHeader title="Platform overview" subtitle="Administrators manage accounts and verification. Clinical records are not accessible from this console." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, alert]) => <Card key={label} className={cx(alert && 'bg-orange-50')}><p className="text-xs text-muted">{label}</p><p className="mt-1 text-3xl font-bold tabular-nums">{value}</p></Card>)}
      </div>
      <AttentionQueue />
    </Page>
  );
}

const SLA_BADGE = { ok: { tone: 'green', label: 'on time' }, due_soon: { tone: 'orange', label: 'due soon' }, breached: { tone: 'red', label: 'overdue' } } as const;
function Ageing({ state, ageHours, dueAt }: { state: keyof typeof SLA_BADGE; ageHours: number; dueAt: string }) {
  return <span title={`Due ${fmtDateTime(dueAt)}`} className="inline-flex items-center gap-2"><Pill tone={SLA_BADGE[state].tone}>{state === 'breached' ? '⚠ ' : ''}{SLA_BADGE[state].label}</Pill><span className="text-xs text-muted tabular-nums">{ageHours < 48 ? `${ageHours}h` : `${Math.round(ageHours / 24)}d`} waiting</span></span>;
}

/** What needs an administrator now, oldest first, aged against the admin SLAs. */
function AttentionQueue() {
  const q = useQuery({ queryKey: ['admin-attention'], queryFn: async () => unwrap(await api.GET('/api/v1/admin/attention')), refetchInterval: 60_000 });
  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const nothing = !d.hospitalsToVerify.length && !d.doctorsToVerify.length && !d.overdueCases.length && !d.failedPaymentsLast7Days;
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Needs attention</h2>
        <p className="text-xs text-muted">Targets: hospitals reviewed within {d.sla.hospitalReviewHours}h, doctor licences within {d.sla.doctorLicenceReviewHours}h</p>
      </div>
      {nothing ? <Empty>All clear. Nothing is waiting on an administrator.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {!!d.overdueCases.length && (
            <Card className="lg:col-span-2 bg-red-50">
              <h3 className="mb-2 font-semibold text-red-900">⚠ {d.overdueCases.length} patient{d.overdueCases.length === 1 ? '' : 's'} waiting past their triage target</h3>
              <ul className="divide-y divide-red-100 text-sm">{d.overdueCases.map((c) => <li key={c.encounterId} className="flex justify-between gap-2 py-1.5"><span><TriagePill level={c.triageLevel} /> <span className="ml-1">{c.title}</span></span><span className="text-xs tabular-nums">{c.waitingMinutes} min · {c.escalations} escalation{c.escalations === 1 ? '' : 's'}</span></li>)}</ul>
              <p className="mt-2 text-xs text-red-900">Ask on-duty doctors or the hospital to pick these up. Admins can't open the consultations.</p>
            </Card>
          )}
          <Card>
            <div className="mb-2 flex justify-between"><h3 className="font-semibold">Hospitals to verify ({d.hospitalsToVerify.length})</h3><Link to="/app/admin/verification" className="text-sm underline">Review</Link></div>
            {!d.hospitalsToVerify.length ? <p className="text-sm text-muted">None waiting.</p> : <ul className="divide-y divide-line text-sm">{d.hospitalsToVerify.map((h) => <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{h.name}<span className="text-xs text-muted"> · {h.location ?? '—'} · {h.documents} document{h.documents === 1 ? '' : 's'}</span></span><Ageing {...h} /></li>)}</ul>}
          </Card>
          <Card>
            <div className="mb-2 flex justify-between"><h3 className="font-semibold">Doctor licences to check ({d.doctorsToVerify.length})</h3><Link to="/app/admin/verification" className="text-sm underline">Review</Link></div>
            {!d.doctorsToVerify.length ? <p className="text-sm text-muted">None waiting.</p> : <ul className="divide-y divide-line text-sm">{d.doctorsToVerify.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{x.name}<span className="text-xs text-muted"> · MDCN {x.mdcn}{x.hospitals.length ? ` · ${x.hospitals.join(', ')}` : ''}</span></span><Ageing {...x} /></li>)}</ul>}
          </Card>
          {d.failedPaymentsLast7Days > 0 && <Card className="bg-orange-50"><p className="text-sm"><b>{d.failedPaymentsLast7Days}</b> failed payment{d.failedPaymentsLast7Days === 1 ? '' : 's'} in the last 7 days. <Link to="/app/admin/analytics?tab=revenue&period=last_7" className="underline">See revenue</Link></p></Card>}
        </div>
      )}
    </section>
  );
}

/** Side drawer: one account in detail, internal notes, and the sign-out-everywhere action. */
function UserDrawer({ id, onClose, canManage }: { id: string; onClose: () => void; canManage: boolean }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const q = useQuery({ queryKey: ['admin-user', id], queryFn: async () => unwrap(await api.GET('/api/v1/admin/users/{id}', { params: { path: { id } } })) });
  const addNote = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/admin/users/{id}/notes', { params: { path: { id } }, body: { body: note } })),
    onSuccess: () => { setNote(''); void qc.invalidateQueries({ queryKey: ['admin-user', id] }); },
    onError: (e) => toast.error(e.message),
  });
  const signOut = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/admin/users/{id}/sign-out', { params: { path: { id } }, body: { reason } })),
    onSuccess: (r) => { toast.success(`Signed out of ${r.sessionsEnded} session${r.sessionsEnded === 1 ? '' : 's'}`); setReason(''); void qc.invalidateQueries({ queryKey: ['admin-user', id] }); },
    onError: (e) => toast.error(e.message),
  });
  const u = q.data;
  const row = (k: string, v: ReactNode) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <aside className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Account details">
        <div className="mb-4 flex items-start justify-between gap-2"><h2 className="text-lg font-semibold">{u ? `${u.firstName} ${u.lastName}` : 'Account'}</h2><button onClick={onClose} className="text-sm underline">Close</button></div>
        {q.isLoading ? <PageLoader /> : q.error || !u ? <ErrorNote error={q.error} /> : (
          <div className="space-y-5">
            <dl className="divide-y divide-line">
              {row('Email', `${u.email}${u.emailVerified ? '' : ' (unverified)'}`)}{row('Phone', u.phone ?? '—')}{row('Role', ROLE_LABEL[u.role] ?? u.role)}{row('Status', u.status.toLowerCase())}
              {row('Two-step verification', u.mfaEnabled ? 'on' : 'off')}{row('Joined', fmtDateTime(u.createdAt))}{row('Last sign-in', u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—')}
              {u.doctor && row('Doctor', `MDCN ${u.doctor.mdcnLicenseNumber} · ${u.doctor.verificationStatus.toLowerCase()}${u.doctor.onDuty ? ' · on duty' : ''}`)}
            </dl>
            {!!u.memberships.length && <div><h3 className="mb-1 text-sm font-semibold">Hospitals</h3><ul className="text-sm">{u.memberships.map((m) => <li key={m.hospitalId}>{m.hospital} · {m.role === 'ADMIN' ? 'manager' : m.role.toLowerCase()}{m.active ? '' : ' (left)'}</li>)}</ul></div>}
            <div className="grid grid-cols-2 gap-2 text-center text-sm">
              {[['Consultations (patient)', u.counts.consultationsAsPatient], ['Consultations (doctor)', u.counts.consultationsAsDoctor], ['Prescriptions issued', u.counts.prescriptionsIssued], ['Payments', u.counts.payments]].map(([k, v]) => <div key={k} className="rounded-lg bg-surface p-2"><p className="text-xl font-bold tabular-nums">{v}</p><p className="text-xs text-muted">{k}</p></div>)}
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">Signed in on {u.sessions.length} device{u.sessions.length === 1 ? '' : 's'}</h3>
              <ul className="mb-2 space-y-1 text-xs text-muted">{u.sessions.map((s) => <li key={s.id}>{s.userAgent?.slice(0, 60) ?? 'Unknown device'} · {s.ip ?? '—'} · since {fmtDateTime(s.startedAt)}</li>)}</ul>
              {canManage && u.sessions.length > 0 && (
                <div className="flex gap-2"><Input placeholder="Reason (recorded)" value={reason} onChange={(e) => setReason(e.target.value)} /><Button variant="danger" disabled={reason.trim().length < 3} loading={signOut.isPending} onClick={() => signOut.mutate()} className="whitespace-nowrap">Sign out everywhere</Button></div>
              )}
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">Internal notes</h3>
              <p className="mb-2 text-xs text-muted">Visible to administrators only. Notes can't be edited or deleted.</p>
              <div className="mb-3 flex gap-2"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called to confirm licence details" /><Button disabled={note.trim().length < 3} loading={addNote.isPending} onClick={() => addNote.mutate()}>Add</Button></div>
              <ul className="space-y-2">{u.notes.map((n) => <li key={n.id} className="rounded-lg bg-surface p-2 text-sm"><p className="whitespace-pre-wrap">{n.body}</p><p className="mt-1 text-xs text-muted">{n.author} · {fmtDateTime(n.createdAt)}</p></li>)}</ul>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">Recent activity</h3>
              <ul className="space-y-0.5 text-xs">{u.recentActivity.length ? u.recentActivity.map((a) => <li key={a.id} className="flex justify-between gap-2"><span className="font-mono">{a.action}</span><span className="text-muted">{fmtDateTime(a.at)}</span></li>) : <li className="text-muted">Nothing recorded yet.</li>}</ul>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

export function AdminVerification() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'hospitals' | 'doctors'>('hospitals');
  const [status, setStatus] = useState<'PENDING' | 'VERIFIED' | 'REJECTED'>('PENDING');
  const hospitals = useQuery({ queryKey: ['admin-hospitals', status], queryFn: async () => unwrap(await api.GET('/api/v1/admin/hospitals', { params: { query: { page: 1, pageSize: 100, status } } })) });
  const doctors = useQuery({ queryKey: ['admin-doctors'], queryFn: async () => unwrap(await api.GET('/api/v1/admin/doctors/pending')) });
  const decideHospital = useMutation({
    mutationFn: async (v: { id: string; decision: 'VERIFIED' | 'REJECTED'; note?: string }) => unwrap(await api.POST('/api/v1/admin/hospitals/{id}/verification', { params: { path: { id: v.id } }, body: { decision: v.decision, note: v.note } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-hospitals'] }), onError: (e) => toast.error(e.message),
  });
  const decideDoctor = useMutation({
    mutationFn: async (v: { id: string; decision: 'VERIFIED' | 'REJECTED' }) => unwrap(await api.POST('/api/v1/admin/doctors/{id}/verification', { params: { path: { id: v.id } }, body: { decision: v.decision } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-doctors'] }), onError: (e) => toast.error(e.message),
  });
  return (
    <Page wide>
      <PageHeader title="Verification" />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'hospitals', label: 'Hospitals' }, { value: 'doctors', label: 'Doctors' }]} />
      {tab === 'hospitals' ? (
        <>
          <Select value={status} onChange={(e) => setStatus(e.target.value as 'PENDING')} className="mb-4 w-auto"><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option></Select>
          {hospitals.isLoading ? <PageLoader /> : !hospitals.data?.length ? <Empty>Nothing here.</Empty> : (
            <div className="grid gap-3 md:grid-cols-2">{hospitals.data.map((h) => (
              <Card key={h.id}>
                <p className="font-semibold">{h.name}</p>
                <p className="text-sm text-muted">Reg. {h.registrationNumber} · {h.state ?? '—'} · {h.email}</p>
                <p className="mb-3 text-xs text-muted">Registered {fmtDateTime(h.createdAt)}</p>
                <div className="mb-3 flex flex-wrap gap-2">{h.documentIds.length ? h.documentIds.map((d, i) => <button key={d} className="text-sm underline" onClick={async () => window.open(await fileUrl(d), '_blank', 'noopener')}>Document {i + 1}</button>) : <span className="text-xs text-orange-600">No documents uploaded</span>}</div>
                {h.verificationStatus === 'PENDING' && <div className="flex gap-2"><Button onClick={() => decideHospital.mutate({ id: h.id, decision: 'VERIFIED' })}>Approve</Button><Button variant="secondary" onClick={() => { const note = prompt('Reason for rejection (sent to the hospital)') ?? undefined; decideHospital.mutate({ id: h.id, decision: 'REJECTED', note }); }}>Reject</Button></div>}
              </Card>
            ))}</div>
          )}
        </>
      ) : doctors.isLoading ? <PageLoader /> : !doctors.data?.length ? <Empty>No doctors waiting.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">{doctors.data.map((d) => (
          <Card key={d.userId}>
            <p className="font-semibold">Dr {d.firstName} {d.lastName}</p>
            <p className="text-sm text-muted">MDCN {d.mdcnLicenseNumber} · {d.specialty ?? 'General'} · {d.hospitals.join(', ')}</p>
            <p className="mb-3 text-xs text-muted">{d.email}</p>
            <div className="flex gap-2"><Button onClick={() => decideDoctor.mutate({ id: d.userId, decision: 'VERIFIED' })}>Verified with MDCN</Button><Button variant="secondary" onClick={() => decideDoctor.mutate({ id: d.userId, decision: 'REJECTED' })}>Reject</Button></div>
          </Card>
        ))}</div>
      )}
    </Page>
  );
}

type UserAction = 'SUSPENDED' | 'ACTIVE' | 'MFA' | 'DELETE' | 'PROMOTE' | 'DEMOTE';
const ACTION_LABEL: Record<UserAction, string> = {
  SUSPENDED: 'Suspend account',
  ACTIVE: 'Reactivate account',
  MFA: 'Reset two-step verification',
  DELETE: 'Delete account',
  PROMOTE: 'Make administrator',
  DEMOTE: 'Remove administrator',
};
const ROLE_LABEL: Record<string, string> = {
  PATIENT: 'Patient', DOCTOR: 'Doctor', HOSPITAL: 'Hospital', ADMIN: 'Admin', SUPER_ADMIN: 'Super admin',
};

/**
 * Mirrors the API's rules so people only see buttons they can use:
 * the super admin is untouchable here; only the super admin can manage admins or promote anyone.
 */
export function AdminUsers() {
  const me = useMe();
  const isSuper = me.role === 'SUPER_ADMIN';
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [target, setTarget] = useState<{ id: string; name: string; action: UserAction } | null>(null);
  const [detail, setDetail] = useState<{ id: string; canManage: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const users = useQuery({ queryKey: ['admin-users', q], queryFn: async () => unwrap(await api.GET('/api/v1/admin/users', { params: { query: { page: 1, pageSize: 50, q: q || undefined } } })) });
  const act = useMutation({
    mutationFn: async () => {
      if (!target) return;
      const path = { params: { path: { id: target.id } }, body: { reason } };
      switch (target.action) {
        case 'MFA': return unwrap(await api.POST('/api/v1/admin/users/{id}/reset-mfa', path));
        case 'DELETE': return unwrap(await api.POST('/api/v1/admin/users/{id}/delete', path));
        case 'PROMOTE': return unwrap(await api.POST('/api/v1/admin/users/{id}/promote', path));
        case 'DEMOTE': return unwrap(await api.POST('/api/v1/admin/users/{id}/demote', path));
        default: return unwrap(await api.POST('/api/v1/admin/users/{id}/status', { params: { path: { id: target.id } }, body: { status: target.action, reason } }));
      }
    },
    onSuccess: () => { toast.success('Done — recorded in the audit log'); setTarget(null); setReason(''); void qc.invalidateQueries({ queryKey: ['admin-users'] }); },
    onError: (e) => toast.error(e.message),
  });
  const open = (u: { id: string; email: string }, action: UserAction) => setTarget({ id: u.id, name: u.email, action });

  return (
    <Page wide>
      <PageHeader title="Users" subtitle={isSuper ? 'You are the super admin: you can promote users to administrator and manage administrators.' : users.data ? `${users.data.total} accounts` : undefined} />
      <Input placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
      {users.isLoading ? <PageLoader /> : (
        <div className="overflow-x-auto rounded-xl bg-surface">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">MFA</th><th className="p-3">Last sign-in</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-line">{users.data?.items.map((u) => {
              const self = u.id === me.id;
              const protectedRow = u.role === 'SUPER_ADMIN' || (u.role === 'ADMIN' && !isSuper) || self;
              const live = u.status !== 'DEACTIVATED';
              return (
                <tr key={u.id}>
                  <td className="p-3"><button className="text-left hover:underline" onClick={() => setDetail({ id: u.id, canManage: !protectedRow && live })}><p className="font-medium">{u.firstName} {u.lastName}{self && <span className="text-muted"> (you)</span>}</p></button><p className="text-xs text-muted">{u.email}</p></td>
                  <td className="p-3"><Pill tone={u.role === 'SUPER_ADMIN' ? 'red' : u.role === 'ADMIN' ? 'orange' : 'gray'}>{ROLE_LABEL[u.role] ?? u.role}</Pill></td>
                  <td className="p-3"><Pill tone={u.status === 'ACTIVE' ? 'green' : u.status === 'SUSPENDED' ? 'red' : 'gray'}>{u.status.toLowerCase()}</Pill></td>
                  <td className="p-3">{u.mfaEnabled ? 'on' : 'off'}</td>
                  <td className="p-3 text-muted">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—'}</td>
                  <td className="space-x-1 p-3 text-right whitespace-nowrap">
                    {protectedRow || !live ? (
                      <span className="text-xs text-muted">{u.role === 'SUPER_ADMIN' ? 'Protected' : self ? '' : !live ? 'Deleted' : 'Super admin only'}</span>
                    ) : (
                      <>
                        {isSuper && u.role !== 'ADMIN' && u.status === 'ACTIVE' && <Button variant="ghost" className="text-xs" onClick={() => open(u, 'PROMOTE')}>Make admin</Button>}
                        {isSuper && u.role === 'ADMIN' && <Button variant="ghost" className="text-xs" onClick={() => open(u, 'DEMOTE')}>Remove admin</Button>}
                        {u.status === 'ACTIVE' && <Button variant="ghost" className="text-xs text-red-600" onClick={() => open(u, 'SUSPENDED')}>Suspend</Button>}
                        {u.status === 'SUSPENDED' && <Button variant="ghost" className="text-xs" onClick={() => open(u, 'ACTIVE')}>Reactivate</Button>}
                        {u.mfaEnabled && <Button variant="ghost" className="text-xs" onClick={() => open(u, 'MFA')}>Reset MFA</Button>}
                        <Button variant="ghost" className="text-xs text-red-600" onClick={() => open(u, 'DELETE')}>Delete</Button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {detail && <UserDrawer id={detail.id} canManage={detail.canManage} onClose={() => setDetail(null)} />}
      <Modal open={!!target} onClose={() => setTarget(null)} title={target ? ACTION_LABEL[target.action] : ''}>
        <p className="mb-1 text-sm">{target?.name}</p>
        {target?.action === 'PROMOTE' && <p className="mb-3 text-xs text-muted">They will be signed out and must set up two-step verification before using the admin console. Their clinical access ends while they are an admin.</p>}
        {target?.action === 'DELETE' && <p className="mb-3 text-xs text-red-600">Personal details are erased and the user is signed out everywhere. Clinical records are kept as the law requires.</p>}
        <Field label="Reason (recorded in the audit log)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Button className="w-full" variant={target?.action === 'SUSPENDED' || target?.action === 'DELETE' ? 'danger' : 'primary'} disabled={reason.trim().length < 3} loading={act.isPending} onClick={() => act.mutate()}>Confirm</Button>
      </Modal>
    </Page>
  );
}

export function AdminAudit() {
  return (
    <Page wide>
      <PageHeader title="Audit trail" subtitle="Every sign-in, record view and change on SmartDoc. Entries can't be edited or deleted, and each is chained to the one before it so tampering is detectable. Viewing this page is itself recorded." />
      <AuditViewer
        scope="platform"
        showIntegrity
        exportPath="/api/v1/admin/audit/export"
        load={async (query) => unwrap(await api.GET('/api/v1/admin/audit', { params: { query } }))}
      />
    </Page>
  );
}
