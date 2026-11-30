import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { api, fileUrl, unwrap } from '../../api/client';
import { Page } from '../../components/AppShell';
import { Button, Card, Empty, ErrorNote, Input, Modal, PageHeader, PageLoader, Pill, Select, Tabs, Field, Textarea, fmtDateTime, cx } from '../../ui';
import { AuditTable } from '../hospital/HospitalPages';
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
    </Page>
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
  PATIENT: 'Patient', DOCTOR: 'Doctor', HOSPITAL_ADMIN: 'Hospital admin', HOSPITAL_STAFF: 'Hospital staff', PLATFORM_ADMIN: 'Admin', SUPER_ADMIN: 'Super admin',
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
              const protectedRow = u.role === 'SUPER_ADMIN' || (u.role === 'PLATFORM_ADMIN' && !isSuper) || self;
              const live = u.status !== 'DEACTIVATED';
              return (
                <tr key={u.id}>
                  <td className="p-3"><p className="font-medium">{u.firstName} {u.lastName}{self && <span className="text-muted"> (you)</span>}</p><p className="text-xs text-muted">{u.email}</p></td>
                  <td className="p-3"><Pill tone={u.role === 'SUPER_ADMIN' ? 'red' : u.role === 'PLATFORM_ADMIN' ? 'orange' : 'gray'}>{ROLE_LABEL[u.role] ?? u.role}</Pill></td>
                  <td className="p-3"><Pill tone={u.status === 'ACTIVE' ? 'green' : u.status === 'SUSPENDED' ? 'red' : 'gray'}>{u.status.toLowerCase()}</Pill></td>
                  <td className="p-3">{u.mfaEnabled ? 'on' : 'off'}</td>
                  <td className="p-3 text-muted">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—'}</td>
                  <td className="space-x-1 p-3 text-right whitespace-nowrap">
                    {protectedRow || !live ? (
                      <span className="text-xs text-muted">{u.role === 'SUPER_ADMIN' ? 'Protected' : self ? '' : !live ? 'Deleted' : 'Super admin only'}</span>
                    ) : (
                      <>
                        {isSuper && u.role !== 'PLATFORM_ADMIN' && u.status === 'ACTIVE' && <Button variant="ghost" className="text-xs" onClick={() => open(u, 'PROMOTE')}>Make admin</Button>}
                        {isSuper && u.role === 'PLATFORM_ADMIN' && <Button variant="ghost" className="text-xs" onClick={() => open(u, 'DEMOTE')}>Remove admin</Button>}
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
  const [action, setAction] = useState('');
  const q = useQuery({ queryKey: ['admin-audit', action], queryFn: async () => unwrap(await api.GET('/api/v1/admin/audit', { params: { query: { page: 1, pageSize: 100, action: action || undefined } } })) });
  return (
    <Page wide>
      <PageHeader title="Audit log" subtitle="Append-only. Entries cannot be edited or deleted." />
      <Input placeholder="Filter by action prefix, e.g. patient. or admin." value={action} onChange={(e) => setAction(e.target.value)} className="mb-4 max-w-sm" />
      {q.isLoading ? <PageLoader /> : <AuditTable rows={(q.data ?? []).map((r) => ({ at: r.at, who: `${r.actorRole ?? 'system'} ${r.actorId?.slice(0, 8) ?? ''}`, action: r.action, resource: `${r.resourceType} ${r.resourceId?.slice(0, 8) ?? ''}` }))} />}
    </Page>
  );
}
