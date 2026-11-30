import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { LuShieldCheck } from 'react-icons/lu';
import { api, openAuthenticatedFile, unwrap } from '../../api/client';
import { Page } from '../../components/AppShell';
import { Card, Empty, ErrorNote, Input, PageHeader, PageLoader, Pill, StatusPill, Tabs, TriagePill, fmtDateTime, timeAgo } from '../../ui';

const BASIS_SHORT = { TREATING_DOCTOR: 'Your patient', CARE_TEAM: 'Your hospital’s patient', HOSPITAL_CONSENT: 'Shared with your hospital', PENDING_CASE: 'Waiting case', SELF: 'You' } as const;

/** Doctors' "My patients": people they treated, plus patients who shared their full record with the doctor's hospital. */
export function MyPatients() {
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['my-patients', q], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/patients', { params: { query: { q: q || undefined } } })) });
  return (
    <Page wide>
      <PageHeader title="My patients" subtitle="Patients you are caring for (and for 30 days after their consultation closes), patients under your hospital’s care, and patients who shared their full record with your hospital. Every record you open is logged and the patient can see it." />
      <Input placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
      {list.isLoading ? <PageLoader /> : list.error ? <ErrorNote error={list.error} /> : !list.data?.length ? <Empty>No patients yet. Patients appear here once you take their case or they share their record with your hospital.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((p) => (
            <Link key={p.id} to={`/app/patients/${p.id}`} className="rounded-xl bg-surface p-4 hover:bg-neutral-100">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{p.firstName} {p.lastName}</p><TriagePill level={p.lastTriageLevel} /></div>
              <p className="text-sm text-muted">{[p.ageYears !== null ? `${p.ageYears} yrs` : null, p.sex?.toLowerCase()].filter(Boolean).join(' · ') || '—'}</p>
              <p className="mt-2 text-xs text-muted">{p.consultations} consultation{p.consultations === 1 ? '' : 's'}{p.lastSeenAt ? ` · last ${timeAgo(p.lastSeenAt)}` : ''}</p>
              <div className="mt-2"><Pill tone={p.basis === 'TREATING_DOCTOR' ? 'green' : 'gray'}>{BASIS_SHORT[p.basis]}</Pill></div>
            </Link>
          ))}
        </div>
      )}
    </Page>
  );
}

const list = (xs: string[] | undefined) => (xs?.length ? xs.join('; ') : '—');

/** A patient's full record, pulled with a recorded access basis. */
export function PatientRecord() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState<'consultations' | 'prescriptions' | 'appointments'>('consultations');
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['patient-record', id], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/patients/{id}', { params: { path: { id } } })) });
  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <Page><ErrorNote error={q.error ?? new Error('Not found')} /></Page>;
  const { patient, profile, encounters, prescriptions, appointments, basisLabel, accessUntil } = q.data;
  const row = (k: string, v: string | number | null | undefined) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-muted">{k}</dt><dd className="text-right">{v ?? '—'}</dd></div>;

  return (
    <Page wide>
      <PageHeader title={`${patient.firstName} ${patient.lastName}`} />
      <div className="mb-6 flex items-center gap-3 rounded-xl bg-green-50 p-3 text-sm text-green-900">
        <LuShieldCheck className="shrink-0 text-xl" />
        <p><b>Access basis:</b> {basisLabel}. {accessUntil ? <>Access ends <b>{fmtDateTime(accessUntil)}</b> unless the patient is seen again. </> : null}This view is recorded in the audit trail and visible to the patient. The full history below includes every hospital and doctor.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <h2 className="mb-2 font-semibold">Profile</h2>
            <dl className="divide-y divide-line">
              {row('Age', profile?.ageYears)}{row('Sex', profile?.sex?.toLowerCase())}{row('Genotype', profile?.genotype)}{row('Blood group', profile?.bloodGroup)}
              {row('Height', profile?.heightCm ? `${profile.heightCm} cm` : null)}{row('Weight', profile?.weightKg ? `${profile.weightKg} kg` : null)}{row('State', profile?.state)}
              {row('Emergency contact', profile?.emergencyContactName ? `${profile.emergencyContactName} (${profile.emergencyContactRelation ?? ''}) ${profile.emergencyContactPhone ?? ''}` : null)}
              {row('Insurance', profile?.insuranceProvider ? `${profile.insuranceProvider} ${profile.insuranceNumber ?? ''}` : null)}
            </dl>
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">History</h2>
            <p className="text-xs text-muted">Allergies</p>
            <p className="mb-2 text-sm">{profile?.allergies.length ? profile.allergies.map((a) => `${a.substance}${a.reaction ? ` (${a.reaction})` : ''}`).join(', ') : 'None recorded'}</p>
            <p className="text-xs text-muted">Current medicines</p>
            <p className="mb-2 text-sm">{profile?.medications.length ? profile.medications.map((m) => [m.name, m.dose, m.frequency].filter(Boolean).join(' ')).join(', ') : 'None recorded'}</p>
            <p className="text-xs text-muted">Conditions</p>
            <p className="text-sm">{profile?.conditions.length ? profile.conditions.map((c) => c.name).join(', ') : 'None recorded'}</p>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Tabs value={tab} onChange={setTab} items={[
            { value: 'consultations', label: `Consultations (${encounters.length})` },
            { value: 'prescriptions', label: `Prescriptions (${prescriptions.length})` },
            { value: 'appointments', label: `Appointments (${appointments.length})` },
          ]} />
          {tab === 'consultations' && (!encounters.length ? <Empty>No consultations.</Empty> : (
            <ul className="space-y-2">
              {encounters.map((e) => (
                <li key={e.id} className="rounded-xl bg-surface p-4">
                  <button className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                    <div className="min-w-0"><p className="font-medium">{e.title}</p><p className="text-xs text-muted">{fmtDateTime(e.createdAt)}{e.doctor ? ` · Dr ${e.doctor.lastName}` : ''}</p></div>
                    <div className="flex shrink-0 flex-col items-end gap-1"><StatusPill status={e.status} /><TriagePill level={e.triageLevel} /></div>
                  </button>
                  {open === e.id && (
                    <div className="mt-3 space-y-3 border-t border-line pt-3 text-sm">
                      {e.summary ? (
                        <dl className="space-y-1">
                          <div><dt className="text-xs text-muted">Presenting complaint</dt><dd>{e.summary.presenting_complaint}</dd></div>
                          <div><dt className="text-xs text-muted">History</dt><dd>{e.summary.history_of_presenting_complaint}</dd></div>
                          <div><dt className="text-xs text-muted">Associated symptoms</dt><dd>{list(e.summary.associated_symptoms)}</dd></div>
                          <div><dt className="text-xs text-muted">Taken so far</dt><dd>{list(e.summary.medications_and_remedies_taken)}</dd></div>
                          {!!e.summary.red_flags.length && <div><dt className="text-xs text-red-600">Red flags</dt><dd className="text-red-700">{list(e.summary.red_flags)}</dd></div>}
                          <p className="text-[11px] text-muted">{e.summaryApproved ? 'Approved by the treating doctor' : 'AI-generated handover note'}</p>
                        </dl>
                      ) : <p className="text-muted">No handover note.</p>}
                      {!!e.triage.length && (
                        <div><p className="text-xs text-muted">Triage history</p>
                          <ul>{e.triage.map((t, i) => <li key={i} className="text-xs"><b>{t.level}</b> · {t.source} · {fmtDateTime(t.createdAt)} — {t.rationale}</li>)}</ul>
                        </div>
                      )}
                      <Link to={`/app/consultations/${e.id}`} className="text-sm underline">Open conversation</Link>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ))}
          {tab === 'prescriptions' && (!prescriptions.length ? <Empty>No prescriptions.</Empty> : (
            <ul className="space-y-2">{prescriptions.map((p) => (
              <li key={p.id} className="rounded-xl bg-surface p-4 text-sm">
                <div className="flex justify-between gap-2"><p className="font-medium">Dr {p.doctor.firstName} {p.doctor.lastName} · {fmtDateTime(p.issuedAt)}</p>{p.revokedAt && <Pill tone="red">revoked</Pill>}</div>
                <ul className="my-2">{p.items.map((i) => <li key={i.id}><b>{i.drugName}{i.strength ? ` ${i.strength}` : ''}</b> — {i.dose}, {i.frequency}{i.durationDays ? `, ${i.durationDays} days` : ''}</li>)}</ul>
                <button className="text-xs underline" onClick={() => void openAuthenticatedFile(`/api/v1/clinical/prescriptions/${p.id}/pdf`)}>PDF</button>
              </li>
            ))}</ul>
          ))}
          {tab === 'appointments' && (!appointments.length ? <Empty>No appointments.</Empty> : (
            <ul className="divide-y divide-line rounded-xl bg-surface">{appointments.map((a) => <li key={a.id} className="flex justify-between gap-2 p-3 text-sm"><span>{fmtDateTime(a.startsAt)} · {a.doctorName}{a.reason ? ` · ${a.reason}` : ''}</span><Pill>{a.status.toLowerCase()}</Pill></li>)}</ul>
          ))}
        </div>
      </div>
    </Page>
  );
}
