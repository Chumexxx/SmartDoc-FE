import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { api, unwrap, upload, type TriageLevel } from '../../api/client';
import { useMe } from '../../auth/AuthContext';
import { Page } from '../../components/AppShell';
import { Button, Card, Empty, ErrorNote, Field, Input, PageHeader, PageLoader, Pill, Select, StatusPill, Tabs, TriagePill, fmtDateTime, timeAgo, cx } from '../../ui';

/** Hospital users belong to exactly one hospital in v1; take the first active membership. */
function useHospitalId() {
  const me = useMe();
  return me.memberships.find((m) => m.role !== 'DOCTOR')?.hospitalId ?? me.memberships[0]?.hospitalId ?? '';
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: 'red' | 'orange' }) {
  return (
    <Card className={cx(tone === 'red' && 'bg-red-50', tone === 'orange' && 'bg-orange-50')}>
      <p className="text-xs text-muted">{label}</p>
      <p className={cx('mt-1 text-3xl font-bold tabular-nums', tone === 'red' && 'text-red-700', tone === 'orange' && 'text-orange-700')}>{value}</p>
    </Card>
  );
}

export function HospitalDashboard() {
  const me = useMe();
  const hospitalId = useHospitalId();
  const membership = me.memberships.find((m) => m.hospitalId === hospitalId);
  const q = useQuery({ queryKey: ['hospital-dashboard', hospitalId], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/dashboard', { params: { path: { hospitalId } } })), refetchInterval: 30_000 });
  const recent = useQuery({ queryKey: ['hospital-encounters', hospitalId, 'active'], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/encounters', { params: { path: { hospitalId }, query: { page: 1, pageSize: 8 } } })) });
  if (!hospitalId) return <Page><Empty>You are not a member of a hospital.</Empty></Page>;
  return (
    <Page wide>
      <PageHeader title={membership?.hospitalName ?? 'Hospital'} subtitle={membership?.hospitalVerified ? 'Live overview' : 'Your hospital is awaiting verification by SmartDoc. You can invite your team in the meantime.'} />
      {q.isLoading ? <PageLoader /> : q.error ? <ErrorNote error={q.error} /> : q.data && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Emergency (active)" value={q.data.activeByTriage.RED} tone={q.data.activeByTriage.RED ? 'red' : undefined} />
            <Stat label="Very urgent" value={q.data.activeByTriage.ORANGE} tone={q.data.activeByTriage.ORANGE ? 'orange' : undefined} />
            <Stat label="Waiting for doctor" value={q.data.waitingForDoctor} />
            <Stat label="Past response time" value={q.data.slaBreaches} tone={q.data.slaBreaches ? 'red' : undefined} />
            <Stat label="Doctors on duty" value={`${q.data.doctorsOnDuty} / ${q.data.doctorsTotal}`} />
            <Stat label="Awaiting licence check" value={q.data.doctorsPendingVerification} tone={q.data.doctorsPendingVerification ? 'orange' : undefined} />
            <Stat label="Consenting patients" value={q.data.consentedPatients} />
            <Stat label="Appointments today" value={q.data.appointmentsToday} />
          </div>
          <h2 className="mb-3 text-lg font-bold">Recent cases</h2>
          <EncounterTable rows={recent.data ?? []} />
        </>
      )}
    </Page>
  );
}

function EncounterTable({ rows }: { rows: { id: string; title: string; status: string; triageLevel: TriageLevel | null; patient: { firstName: string; lastName: string }; doctor: { lastName: string } | null; createdAt: string }[] }) {
  if (!rows.length) return <Empty>No cases yet.</Empty>;
  return (
    <div className="overflow-x-auto rounded-xl bg-surface">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-xs text-muted"><tr><th className="p-3">Patient</th><th className="p-3">Case</th><th className="p-3">Triage</th><th className="p-3">Status</th><th className="p-3">Doctor</th><th className="p-3">Started</th></tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((e) => (
            <tr key={e.id} className="hover:bg-neutral-100">
              <td className="p-3"><Link className="font-medium underline-offset-2 hover:underline" to={`/app/consultations/${e.id}`}>{e.patient.firstName} {e.patient.lastName}</Link></td>
              <td className="max-w-56 truncate p-3">{e.title}</td>
              <td className="p-3"><TriagePill level={e.triageLevel} /></td>
              <td className="p-3"><StatusPill status={e.status} /></td>
              <td className="p-3">{e.doctor ? `Dr ${e.doctor.lastName}` : '—'}</td>
              <td className="p-3 text-muted">{timeAgo(e.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HospitalEncounters() {
  const hospitalId = useHospitalId();
  const [triage, setTriage] = useState<TriageLevel | ''>('');
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['hospital-encounters', hospitalId, triage, status],
    queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/encounters', { params: { path: { hospitalId }, query: { page: 1, pageSize: 100, triageLevel: triage || undefined, status: (status || undefined) as 'CLOSED' | undefined } } })),
  });
  return (
    <Page wide>
      <PageHeader title="Cases" subtitle="Consultations routed to your hospital, for patients who consented." />
      <div className="mb-4 flex flex-wrap gap-3">
        <Select value={triage} onChange={(e) => setTriage(e.target.value as TriageLevel | '')} className="w-auto"><option value="">All triage levels</option>{(['RED', 'ORANGE', 'YELLOW', 'GREEN'] as const).map((l) => <option key={l}>{l}</option>)}</Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto"><option value="">All statuses</option>{['AWAITING_DOCTOR', 'AWAITING_PAYMENT', 'WITH_DOCTOR', 'CLOSED'].map((s) => <option key={s}>{s}</option>)}</Select>
      </div>
      {q.isLoading ? <PageLoader /> : <EncounterTable rows={q.data ?? []} />}
    </Page>
  );
}

export function HospitalPatients() {
  const hospitalId = useHospitalId();
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['hospital-patients', hospitalId, search], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/patients', { params: { path: { hospitalId }, query: { page: 1, pageSize: 100, q: search || undefined } } })) });
  return (
    <Page wide>
      <PageHeader title="Patients" subtitle="Patients who have given your hospital access to their records." />
      <Input placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-4 max-w-sm" />
      {q.isLoading ? <PageLoader /> : !q.data?.length ? <Empty>No patients have granted access yet.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.map((p) => (
            <Card key={p.id}>
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{p.firstName} {p.lastName}</p><TriagePill level={p.lastTriageLevel} /></div>
              <p className="text-sm text-muted">{[p.ageYears !== null ? `${p.ageYears} yrs` : null, p.sex?.toLowerCase()].filter(Boolean).join(' · ')}</p>
              <p className="mb-3 text-xs text-muted">{p.scope === 'FULL_RECORD' ? 'Full record' : 'Consultations only'}{p.lastEncounterAt ? ` · last seen ${timeAgo(p.lastEncounterAt)}` : ''}</p>
              {p.scope === 'FULL_RECORD' && <Link to={`/app/patients/${p.id}`} className="text-sm underline">Open record</Link>}
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}

export function HospitalTeam() {
  const hospitalId = useHospitalId();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'members' | 'invites' | 'settings'>('members');
  const members = useQuery({ queryKey: ['members', hospitalId], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/members', { params: { path: { hospitalId }, query: {} } })) });
  const invites = useQuery({ queryKey: ['invites', hospitalId], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/invites', { params: { path: { hospitalId } } })) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['members', hospitalId] }); void qc.invalidateQueries({ queryKey: ['invites', hospitalId] }); };
  const verify = useMutation({
    mutationFn: async (v: { userId: string; decision: 'VERIFIED' | 'REJECTED' }) => unwrap(await api.POST('/api/v1/hospitals/{hospitalId}/doctors/{userId}/verification', { params: { path: { hospitalId, userId: v.userId } }, body: { decision: v.decision } })),
    onSuccess: refresh, onError: (e) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async (v: { userId: string; active: boolean }) => unwrap(await api.PATCH('/api/v1/hospitals/{hospitalId}/members/{userId}', { params: { path: { hospitalId, userId: v.userId } }, body: { active: v.active } })),
    onSuccess: refresh, onError: (e) => toast.error(e.message),
  });
  const revoke = useMutation({ mutationFn: async (inviteId: string) => unwrap(await api.DELETE('/api/v1/hospitals/{hospitalId}/invites/{inviteId}', { params: { path: { hospitalId, inviteId } } })), onSuccess: refresh });

  return (
    <Page wide>
      <PageHeader title="Team" />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'members', label: 'Members' }, { value: 'invites', label: 'Invitations' }, { value: 'settings', label: 'Hospital settings' }]} />
      {tab === 'members' && (members.isLoading ? <PageLoader /> : (
        <div className="overflow-x-auto rounded-xl bg-surface">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">MDCN</th><th className="p-3">Licence</th><th className="p-3">Duty</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-line">
              {members.data?.map((m) => (
                <tr key={m.userId}>
                  <td className="p-3"><p className="font-medium">{m.firstName} {m.lastName}</p><p className="text-xs text-muted">{m.email}</p></td>
                  <td className="p-3">{m.role.toLowerCase()}</td>
                  <td className="p-3">{m.doctor?.mdcnLicenseNumber ?? '—'}</td>
                  <td className="p-3">{m.doctor && <Pill tone={m.doctor.verificationStatus === 'VERIFIED' ? 'green' : m.doctor.verificationStatus === 'REJECTED' ? 'red' : 'orange'}>{m.doctor.verificationStatus.toLowerCase()}</Pill>}</td>
                  <td className="p-3">{m.doctor ? (m.doctor.onDuty ? <Pill tone="green">on</Pill> : 'off') : '—'}</td>
                  <td className="space-x-2 p-3 text-right whitespace-nowrap">
                    {m.doctor?.verificationStatus === 'PENDING' && (<><Button className="text-xs" onClick={() => verify.mutate({ userId: m.userId, decision: 'VERIFIED' })}>Verify licence</Button><Button variant="ghost" className="text-xs" onClick={() => verify.mutate({ userId: m.userId, decision: 'REJECTED' })}>Reject</Button></>)}
                    {m.role !== 'ADMIN' && <Button variant="ghost" className="text-xs" onClick={() => toggle.mutate({ userId: m.userId, active: !m.active })}>{m.active ? 'Deactivate' : 'Reactivate'}</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {tab === 'invites' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6"><InviteForm hospitalId={hospitalId} onDone={refresh} /><RosterImport hospitalId={hospitalId} onDone={refresh} /></div>
          <Card>
            <h2 className="mb-3 font-semibold">Sent invitations</h2>
            {!invites.data?.length ? <p className="text-sm text-muted">None yet.</p> : (
              <ul className="space-y-2 text-sm">{invites.data.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 rounded-md bg-white p-3">
                  <div><p className="font-medium">{i.firstName} {i.lastName} · {i.role.toLowerCase()}</p><p className="text-xs text-muted">{i.email} · {timeAgo(i.createdAt)}</p></div>
                  <div className="flex items-center gap-2"><Pill tone={i.status === 'ACCEPTED' ? 'green' : i.status === 'PENDING' ? 'orange' : 'gray'}>{i.status.toLowerCase()}</Pill>{i.status === 'PENDING' && <button className="text-xs underline" onClick={() => revoke.mutate(i.id)}>Cancel</button>}</div>
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      )}
      {tab === 'settings' && <HospitalSettings hospitalId={hospitalId} />}
    </Page>
  );
}

function InviteForm({ hospitalId, onDone }: { hospitalId: string; onDone: () => void }) {
  const [f, setF] = useState({ email: '', firstName: '', lastName: '', role: 'DOCTOR' as 'DOCTOR' | 'STAFF' | 'ADMIN', specialty: '' });
  const m = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/hospitals/{hospitalId}/invites', { params: { path: { hospitalId } }, body: { ...f, specialty: f.specialty || undefined } })),
    onSuccess: () => { toast.success('Invitation sent'); setF({ ...f, email: '', firstName: '', lastName: '', specialty: '' }); onDone(); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Invite someone</h2>
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <Field label="First name"><Input value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
        <Field label="Last name"><Input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as 'DOCTOR' })}><option value="DOCTOR">Doctor</option><option value="STAFF">Staff</option><option value="ADMIN">Administrator</option></Select></Field>
      </div>
      {f.role === 'DOCTOR' && <Field label="Specialty (optional)"><Input value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} /></Field>}
      <Button loading={m.isPending} disabled={!f.email || !f.firstName || !f.lastName} onClick={() => m.mutate()}>Send invitation</Button>
    </Card>
  );
}

function RosterImport({ hospitalId, onDone }: { hospitalId: string; onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<{ invited: number; skipped: { row: number; message: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <h2 className="mb-1 font-semibold">Import a staff list</h2>
      <p className="mb-3 text-sm text-muted">CSV or Excel with columns: first name, last name, email, specialty, role. Each person gets their own secure invitation link — no passwords are emailed.</p>
      <input ref={ref} type="file" accept=".csv,.xlsx" className="mb-3 block text-sm" />
      <Button variant="secondary" loading={busy} onClick={async () => {
        const file = ref.current?.files?.[0];
        if (!file) return;
        setBusy(true);
        try {
          const form = new FormData();
          form.append('file', file);
          setResult(await upload(`/api/v1/hospitals/${hospitalId}/invites/import`, form));
          onDone();
        } catch (e) { toast.error(e instanceof Error ? e.message : 'Import failed'); } finally { setBusy(false); }
      }}>Upload</Button>
      {result && (
        <div className="mt-3 text-sm"><p className="font-medium">{result.invited} invited</p>{result.skipped.map((s) => <p key={s.row} className="text-xs text-muted">Row {s.row}: {s.message}</p>)}</div>
      )}
    </Card>
  );
}

function HospitalSettings({ hospitalId }: { hospitalId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['hospital', hospitalId], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}', { params: { path: { hospitalId } } })) });
  const [fee, setFee] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PATCH('/api/v1/hospitals/{hospitalId}', { params: { path: { hospitalId } }, body: { consultationFeeKobo: Math.round(Number(fee) * 100) } })),
    onSuccess: () => { toast.success('Saved'); void qc.invalidateQueries({ queryKey: ['hospital', hospitalId] }); },
    onError: (e) => toast.error(e.message),
  });
  const ref = useRef<HTMLInputElement>(null);
  if (q.isLoading || !q.data) return <PageLoader />;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <h2 className="mb-3 font-semibold">Consultation fee</h2>
        <Field label="Fee (₦)" hint="Charged before a non-emergency doctor consultation starts. Emergencies are never charged up-front."><Input type="number" min={0} value={fee ?? String((q.data.consultationFeeKobo ?? 0) / 100)} onChange={(e) => setFee(e.target.value)} /></Field>
        <Button loading={save.isPending} disabled={fee === null} onClick={() => save.mutate()}>Save</Button>
      </Card>
      <Card>
        <h2 className="mb-1 font-semibold">Verification documents</h2>
        <p className="mb-3 text-sm text-muted">Status: <Pill tone={q.data.verificationStatus === 'VERIFIED' ? 'green' : 'orange'}>{q.data.verificationStatus.toLowerCase()}</Pill>. Upload your registration certificate or accreditation (PDF or photo).</p>
        <input ref={ref} type="file" accept=".pdf,image/*" className="mb-3 block text-sm" />
        <Button variant="secondary" onClick={async () => {
          const file = ref.current?.files?.[0];
          if (!file) return;
          const form = new FormData();
          form.append('file', file);
          try { await upload(`/api/v1/hospitals/${hospitalId}/documents`, form); toast.success('Uploaded'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Upload failed'); }
        }}>Upload document</Button>
      </Card>
    </div>
  );
}

export function HospitalAudit() {
  const hospitalId = useHospitalId();
  const q = useQuery({ queryKey: ['hospital-audit', hospitalId], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals/{hospitalId}/audit', { params: { path: { hospitalId }, query: { page: 1, pageSize: 100 } } })) });
  return (
    <Page wide>
      <PageHeader title="Audit log" subtitle="Actions taken by members of your hospital." />
      {q.isLoading ? <PageLoader /> : <AuditTable rows={(q.data ?? []).map((r) => ({ at: r.at, who: r.actorName, action: r.action, resource: `${r.resourceType}${r.resourceId ? ` ${r.resourceId.slice(0, 8)}` : ''}` }))} />}
    </Page>
  );
}

export function AuditTable({ rows }: { rows: { at: string; who: string; action: string; resource: string }[] }) {
  if (!rows.length) return <Empty>No entries.</Empty>;
  return (
    <div className="overflow-x-auto rounded-xl bg-surface">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="text-xs text-muted"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">Resource</th></tr></thead>
        <tbody className="divide-y divide-line">{rows.map((r, i) => <tr key={i}><td className="p-3 whitespace-nowrap text-muted">{fmtDateTime(r.at)}</td><td className="p-3">{r.who}</td><td className="p-3 font-mono text-xs">{r.action}</td><td className="p-3 font-mono text-xs">{r.resource}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
