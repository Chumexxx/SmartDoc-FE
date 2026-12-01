import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'react-toastify';
import { type TriageLevel } from '../../types/api';
import { useAuth, useMe } from '../../auth/AuthContext';
import { hospitalsService } from '../../services/hospitals.service';
import {
  useCancelInvite, useCloseHospital, useHospital, useHospitalDashboard, useHospitalEncounters, useHospitalPatients, useImportInvites,
  useInvite, useInvites, useMembers, useRevokeMember, useUpdateHospital, useUploadHospitalDocument, useVerifyDoctor,
} from '../../hooks/hospital';
import { useMfaStatus } from '../../hooks/account';
import { AuditViewer } from '../../components/AuditViewer';
import { Page } from '../../components/AppShell';
import { ReauthFields, reauthReady, useReauth } from '../../components/SecondFactor';
import { Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, PageLoader, Pill, Select, StatusPill, Tabs, Textarea, TriagePill, timeAgo, cx, fmtDateTime } from '../../ui';

/** The hospital account manages one hospital: the hospital it administers. */
function useHospitalId() {
  const me = useMe();
  return me.memberships.find((m) => m.role === 'ADMIN')?.hospitalId ?? me.memberships[0]?.hospitalId ?? '';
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
  const q = useHospitalDashboard(hospitalId);
  const recent = useHospitalEncounters(hospitalId, { page: 1, pageSize: 8 });
  if (!hospitalId) return <Page><Empty>You are not a member of a hospital.</Empty></Page>;
  return (
    <Page wide>
      <PageHeader title={membership?.hospitalName ?? 'Hospital'} subtitle={membership?.hospitalVerified ? 'Live overview' : 'Your hospital is awaiting verification by SmartDoc (usually within 48 hours). You can invite doctors once it is verified.'} />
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
  const q = useHospitalEncounters(hospitalId, { page: 1, pageSize: 100, triageLevel: triage || undefined, status: (status || undefined) as 'CLOSED' | undefined });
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
  const q = useHospitalPatients(hospitalId, search);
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

// ─── Doctors & administrators ──────────────────────────────────────────────

type Member = NonNullable<ReturnType<typeof useMembers>['data']>[number];
const ENDED_BY: Record<string, string> = { HOSPITAL: 'Access removed by the hospital', DOCTOR: 'Resigned', ADMIN: 'Removed by SmartDoc' };

/** Shown instead of the invite forms until SmartDoc has verified the hospital. */
function AwaitingVerification() {
  return (
    <Card className="bg-orange-50">
      <h2 className="mb-1 font-semibold">Invitations open once you're verified</h2>
      <p className="text-sm">SmartDoc checks every hospital against the national facility registry and its documents before its doctors can see patients. Upload your registration documents under Hospital settings; we usually review within 48 hours and email you the outcome.</p>
    </Card>
  );
}

export function HospitalTeam() {
  const hospitalId = useHospitalId();
  const me = useMe();
  const verified = !!me.memberships.find((m) => m.hospitalId === hospitalId)?.hospitalVerified;
  const [tab, setTab] = useState<'doctors' | 'former' | 'admins' | 'invites' | 'settings'>('doctors');
  const members = useMembers(hospitalId);
  const invites = useInvites(hospitalId);
  const verify = useVerifyDoctor(hospitalId, { onSuccess: () => toast.success('Licence decision saved'), onError: (e) => toast.error(e.message) });
  const cancelInvite = useCancelInvite(hospitalId, { onError: (e) => toast.error(e.message) });
  const [revoking, setRevoking] = useState<Member | null>(null);

  const all = members.data ?? [];
  const doctors = all.filter((m) => m.role === 'DOCTOR' && m.active);
  const former = all.filter((m) => !m.active);
  const admins = all.filter((m) => m.role === 'ADMIN' && m.active);

  return (
    <Page wide>
      <PageHeader title="Doctors" subtitle="Doctors join SmartDoc by invitation from a hospital. A doctor can work with several hospitals; removing one here only ends their access through your hospital." />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'doctors', label: `Doctors (${doctors.length})` },
          { value: 'former', label: `Former (${former.length})` },
          { value: 'admins', label: 'Administrators' },
          { value: 'invites', label: 'Invitations' },
          { value: 'settings', label: 'Hospital settings' },
        ]}
      />
      {members.isLoading ? <PageLoader /> : members.error ? <ErrorNote error={members.error} /> : (
        <>
          {tab === 'doctors' && (!doctors.length ? <Empty>No doctors yet. Invite your first doctor from the Invitations tab.</Empty> : (
            <div className="overflow-x-auto rounded-xl bg-surface">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs text-muted"><tr><th className="p-3">Doctor</th><th className="p-3">MDCN</th><th className="p-3">Licence</th><th className="p-3">Duty</th><th className="p-3">Open cases</th><th className="p-3">Joined</th><th className="p-3" /></tr></thead>
                <tbody className="divide-y divide-line">
                  {doctors.map((m) => (
                    <tr key={m.userId}>
                      <td className="p-3"><p className="font-medium">Dr {m.firstName} {m.lastName}</p><p className="text-xs text-muted">{m.email}{m.doctor?.specialty ? ` · ${m.doctor.specialty}` : ''}</p></td>
                      <td className="p-3">{m.doctor?.mdcnLicenseNumber ?? '—'}</td>
                      <td className="p-3">{m.doctor && <Pill tone={m.doctor.verificationStatus === 'VERIFIED' ? 'green' : m.doctor.verificationStatus === 'REJECTED' ? 'red' : 'orange'}>{m.doctor.verificationStatus.toLowerCase()}</Pill>}</td>
                      <td className="p-3">{m.doctor?.onDuty ? <Pill tone="green">on</Pill> : 'off'}</td>
                      <td className="p-3 tabular-nums">{m.openConsultations}</td>
                      <td className="p-3 text-muted">{fmtDateTime(m.joinedAt)}</td>
                      <td className="space-x-2 p-3 text-right whitespace-nowrap">
                        {m.doctor?.verificationStatus === 'PENDING' && (<><Button className="text-xs" onClick={() => verify.mutate({ userId: m.userId, decision: 'VERIFIED' })}>Verify licence</Button><Button variant="ghost" className="text-xs" onClick={() => verify.mutate({ userId: m.userId, decision: 'REJECTED' })}>Reject</Button></>)}
                        <Button variant="ghost" className="text-xs text-red-700" onClick={() => setRevoking(m)}>Remove access</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {tab === 'former' && (!former.length ? <Empty>No former doctors or administrators.</Empty> : (
            <ul className="space-y-2">
              {former.map((m) => (
                <li key={m.userId} className="rounded-xl bg-surface p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{m.role === 'DOCTOR' ? 'Dr ' : ''}{m.firstName} {m.lastName} <span className="text-muted">· {m.role === 'ADMIN' ? 'administrator' : 'doctor'}</span></p>
                    <Pill tone="gray">{ENDED_BY[m.endedBy ?? ''] ?? 'Ended'}</Pill>
                  </div>
                  <p className="text-xs text-muted">Joined {fmtDateTime(m.joinedAt)}{m.endedAt ? ` · left ${fmtDateTime(m.endedAt)}` : ''}</p>
                  {m.endReason && <p className="mt-1 text-xs">Reason: {m.endReason}</p>}
                </li>
              ))}
              <p className="text-xs text-muted">To work with a former doctor again, send them a new invitation. They keep their SmartDoc account and licence check.</p>
            </ul>
          ))}
          {tab === 'admins' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <h2 className="mb-1 font-semibold">Who manages this hospital</h2>
                <p className="mb-3 text-sm text-muted">Each administrator signs in with their own account, so the audit trail shows who did what. Invite a co-administrator from the Invitations tab.</p>
                <ul className="space-y-2 text-sm">
                  {admins.map((m) => (
                    <li key={m.userId} className="flex items-center justify-between gap-2 rounded-md bg-white p-3">
                      <div><p className="font-medium">{m.firstName} {m.lastName}{m.you ? ' (you)' : ''}</p><p className="text-xs text-muted">{m.email}</p></div>
                      {!m.you && admins.length > 1 && <Button variant="ghost" className="text-xs text-red-700" onClick={() => setRevoking(m)}>Remove</Button>}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )}
          {tab === 'invites' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-6">{verified ? <><InviteForm hospitalId={hospitalId} /><RosterImport hospitalId={hospitalId} /></> : <AwaitingVerification />}</div>
              <Card>
                <h2 className="mb-3 font-semibold">Sent invitations</h2>
                {!invites.data?.length ? <p className="text-sm text-muted">None yet.</p> : (
                  <ul className="space-y-2 text-sm">{invites.data.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 rounded-md bg-white p-3">
                      <div><p className="font-medium">{i.firstName} {i.lastName} · {i.role === 'ADMIN' ? 'administrator' : 'doctor'}</p><p className="text-xs text-muted">{i.email} · {timeAgo(i.createdAt)}</p></div>
                      <div className="flex items-center gap-2"><Pill tone={i.status === 'ACCEPTED' ? 'green' : i.status === 'PENDING' ? 'orange' : 'gray'}>{i.status.toLowerCase()}</Pill>{i.status === 'PENDING' && <button className="text-xs underline" onClick={() => cancelInvite.mutate(i.id)}>Cancel</button>}</div>
                    </li>
                  ))}</ul>
                )}
              </Card>
            </div>
          )}
          {tab === 'settings' && <HospitalSettings hospitalId={hospitalId} />}
        </>
      )}
      <RevokeModal hospitalId={hospitalId} member={revoking} onClose={() => setRevoking(null)} />
    </Page>
  );
}

function RevokeModal({ hospitalId, member, onClose }: { hospitalId: string; member: Member | null; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const m = useRevokeMember(hospitalId, {
    onSuccess: (r) => { toast.success(r.requeued ? `Access removed. ${r.requeued} open consultation(s) went back to the queue for another doctor.` : 'Access removed.'); setReason(''); onClose(); },
    onError: (e) => toast.error(e.message),
  });
  if (!member) return null;
  const isDoctor = member.role === 'DOCTOR';
  return (
    <Modal open onClose={onClose} title={isDoctor ? `Remove Dr ${member.lastName}?` : `Remove ${member.firstName} ${member.lastName}?`}>
      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
        {isDoctor ? (
          <>
            <li>They immediately lose access to your hospital's patients and cases.</li>
            {member.openConsultations > 0 && <li><b>{member.openConsultations} open consultation(s)</b> go back to the queue so another doctor picks them up. Emergencies go to the whole on-duty pool.</li>}
            <li>Their SmartDoc account stays. If they work with other hospitals, that continues.</li>
          </>
        ) : (
          <li>They can no longer manage this hospital. Their account is closed if they have no other hospital.</li>
        )}
        <li>This is recorded in your audit trail with the reason below.</li>
      </ul>
      <Field label="Reason" hint="For example: no longer works here, or concerns about clinical practice. The doctor does not see this."><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>Keep</Button>
        <Button variant="danger" className="flex-1" loading={m.isPending} disabled={reason.trim().length < 3} onClick={() => m.mutate({ userId: member.userId, reason: reason.trim() })}>Remove access</Button>
      </div>
    </Modal>
  );
}

function InviteForm({ hospitalId }: { hospitalId: string }) {
  const [f, setF] = useState({ email: '', firstName: '', lastName: '', role: 'DOCTOR' as 'DOCTOR' | 'ADMIN', specialty: '' });
  const m = useInvite(hospitalId, {
    onSuccess: () => { toast.success('Invitation sent'); setF({ ...f, email: '', firstName: '', lastName: '', specialty: '' }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Card>
      <h2 className="mb-1 font-semibold">Invite a doctor</h2>
      <p className="mb-3 text-sm text-muted">They get a secure link to join. Doctors already on SmartDoc (with another hospital) just accept and keep one account.</p>
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <Field label="First name"><Input value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
        <Field label="Last name"><Input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Joining as"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as 'DOCTOR' | 'ADMIN' })}><option value="DOCTOR">Doctor</option><option value="ADMIN">Co-administrator</option></Select></Field>
      </div>
      {f.role === 'DOCTOR' && <Field label="Specialty (optional)"><Input value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} /></Field>}
      <Button loading={m.isPending} disabled={!f.email || !f.firstName || !f.lastName} onClick={() => m.mutate({ ...f, specialty: f.specialty || undefined })}>Send invitation</Button>
    </Card>
  );
}

function RosterImport({ hospitalId }: { hospitalId: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const m = useImportInvites(hospitalId, { onError: (e) => toast.error(e.message) });
  return (
    <Card>
      <h2 className="mb-1 font-semibold">Import a list of doctors</h2>
      <p className="mb-3 text-sm text-muted">CSV or Excel with columns: first name, last name, email, specialty. Each doctor gets their own secure invitation link — no passwords are emailed.</p>
      <input ref={ref} type="file" accept=".csv,.xlsx" className="mb-3 block text-sm" />
      <Button variant="secondary" loading={m.isPending} onClick={() => {
        const file = ref.current?.files?.[0];
        if (!file) return;
        const form = new FormData();
        form.append('file', file);
        m.mutate(form);
      }}>Upload</Button>
      {m.data && (
        <div className="mt-3 text-sm"><p className="font-medium">{m.data.invited} invited</p>{m.data.skipped.map((s) => <p key={s.row} className="text-xs text-muted">Row {s.row}: {s.message}</p>)}</div>
      )}
    </Card>
  );
}

function HospitalSettings({ hospitalId }: { hospitalId: string }) {
  const q = useHospital(hospitalId);
  const [fee, setFee] = useState<string | null>(null);
  const save = useUpdateHospital(hospitalId, { onSuccess: () => toast.success('Saved'), onError: (e) => toast.error(e.message) });
  const uploadDoc = useUploadHospitalDocument(hospitalId, { onSuccess: () => toast.success('Uploaded'), onError: (e) => toast.error(e.message) });
  const [closing, setClosing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  if (q.isLoading || !q.data) return <PageLoader />;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <h2 className="mb-3 font-semibold">Consultation fee</h2>
        <Field label="Fee (₦)" hint="Charged before a non-emergency doctor consultation starts. Emergencies are never charged up-front."><Input type="number" min={0} value={fee ?? String((q.data.consultationFeeKobo ?? 0) / 100)} onChange={(e) => setFee(e.target.value)} /></Field>
        <Button loading={save.isPending} disabled={fee === null} onClick={() => save.mutate({ consultationFeeKobo: Math.round(Number(fee) * 100) })}>Save</Button>
      </Card>
      <Card>
        <h2 className="mb-1 font-semibold">Verification documents</h2>
        <p className="mb-3 text-sm text-muted">Status: <Pill tone={q.data.verificationStatus === 'VERIFIED' ? 'green' : 'orange'}>{q.data.verificationStatus.toLowerCase()}</Pill>. Upload your registration certificate or accreditation (PDF or photo).</p>
        <input ref={ref} type="file" accept=".pdf,image/*" className="mb-3 block text-sm" />
        <Button variant="secondary" loading={uploadDoc.isPending} onClick={() => {
          const file = ref.current?.files?.[0];
          if (!file) return;
          const form = new FormData();
          form.append('file', file);
          uploadDoc.mutate(form);
        }}>Upload document</Button>
      </Card>
      <Card className="border border-red-200 md:col-span-2">
        <h2 className="mb-1 font-semibold text-red-700">Close this hospital on SmartDoc</h2>
        <p className="mb-3 text-sm text-muted">All your doctors lose access through this hospital, open consultations go back to the queue, and patients' consent to share records with you ends. This cannot be undone.</p>
        <Button variant="danger" onClick={() => setClosing(true)}>Close hospital…</Button>
      </Card>
      <CloseHospitalModal open={closing} onClose={() => setClosing(false)} hospitalId={hospitalId} hospitalName={q.data.name} />
    </div>
  );
}

function CloseHospitalModal({ open, onClose, hospitalId, hospitalName }: { open: boolean; onClose: () => void; hospitalId: string; hospitalName: string }) {
  const { signOut } = useAuth();
  const mfa = useMfaStatus();
  const reauth = useReauth();
  const [confirmName, setConfirmName] = useState('');
  const [reason, setReason] = useState('');
  const needs2fa = !!mfa.data?.enabled;
  const m = useCloseHospital(hospitalId, {
    onSuccess: (r) => {
      toast.success(`${hospitalName} is closed. ${r.doctorsRemoved} doctor(s) removed${r.requeued ? `, ${r.requeued} consultation(s) re-queued` : ''}.`);
      void signOut();
    },
    onError: (e) => toast.error(e.message),
  });
  const matches = confirmName.trim().toLowerCase() === hospitalName.trim().toLowerCase();
  return (
    <Modal open={open} onClose={onClose} title="Close hospital">
      <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
        <p className="mb-1 font-semibold">This permanently closes {hospitalName} on SmartDoc.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Every doctor loses access through this hospital (doctors with other hospitals keep those).</li>
          <li>Open consultations go back to the queue; no patient is left without a doctor.</li>
          <li>Administrator accounts with no other hospital are closed. You will be signed out.</li>
          <li>Records stay in the audit trail as the law requires.</li>
        </ul>
      </div>
      <Field label={`Type the hospital name to confirm: ${hospitalName}`}><Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} /></Field>
      <Field label="Reason (optional)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <ReauthFields state={reauth} needsSecondFactor={needs2fa} />
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
        <Button
          variant="danger" className="flex-1"
          loading={m.isPending}
          disabled={!matches || !reauthReady(reauth.value, needs2fa)}
          onClick={() => m.mutate({ ...reauth.value, confirmName: confirmName.trim(), reason: reason.trim() || undefined })}
        >Close hospital</Button>
      </div>
    </Modal>
  );
}

export function HospitalAudit() {
  const hospitalId = useHospitalId();
  return (
    <Page wide>
      <PageHeader title="Audit trail" subtitle="What your doctors and administrators did on SmartDoc — including every patient record they opened." />
      <AuditViewer scope={`hospital:${hospitalId}`} load={(query) => hospitalsService.audit(hospitalId, query)} />
    </Page>
  );
}
