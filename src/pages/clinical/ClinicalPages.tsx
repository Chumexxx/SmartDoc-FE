import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { api, unwrap } from '../../api/client';
import { useAuth, useMe } from '../../auth/AuthContext';
import { Page } from '../../components/AppShell';
import { Button, Card, Empty, ErrorNote, PageHeader, PageLoader, Pill, StatusPill, TriagePill, cx, timeAgo } from '../../ui';

export function DoctorQueue() {
  const me = useMe();
  const { reloadUser } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const queue = useQuery({ queryKey: ['queue'], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/queue')), refetchInterval: 30_000 });
  const mine = useQuery({ queryKey: ['encounters', 'open'], queryFn: async () => unwrap(await api.GET('/api/v1/encounters', { params: { query: { page: 1, pageSize: 20, active: true } } })) });
  const duty = useMutation({ mutationFn: async (onDuty: boolean) => unwrap(await api.POST('/api/v1/doctors/me/duty', { body: { onDuty } })), onSuccess: () => void reloadUser(), onError: (e) => toast.error(e.message) });
  const accept = useMutation({
    mutationFn: async (id: string) => unwrap(await api.POST('/api/v1/clinical/encounters/{id}/accept', { params: { path: { id } } })),
    onSuccess: (_r, id) => { void qc.invalidateQueries({ queryKey: ['queue'] }); navigate(`/app/consultations/${id}`); },
    onError: (e) => { toast.error(e.message); void qc.invalidateQueries({ queryKey: ['queue'] }); },
  });
  const verified = me.doctor?.verificationStatus === 'VERIFIED';

  return (
    <Page wide>
      <PageHeader
        title={`Hi, Dr ${me.lastName}`}
        subtitle={verified ? (me.doctor?.onDuty ? 'You are on duty and receiving new cases.' : 'You are off duty.') : 'Your MDCN licence is awaiting verification by your hospital.'}
        action={verified && (
          <button onClick={() => duty.mutate(!me.doctor?.onDuty)} className={cx('flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium', me.doctor?.onDuty ? 'bg-green-600 text-white' : 'bg-surface')}>
            <span className={cx('h-2.5 w-2.5 rounded-full', me.doctor?.onDuty ? 'bg-white' : 'bg-neutral-400')} />{me.doctor?.onDuty ? 'On duty' : 'Go on duty'}
          </button>
        )}
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <h2 className="mb-3 text-lg font-bold">Waiting for a doctor</h2>
          {queue.isLoading ? <PageLoader /> : queue.error ? <ErrorNote error={queue.error} /> : !queue.data?.length ? <Empty>No one is waiting right now.</Empty> : (
            <ul className="space-y-2">
              {queue.data.map((c) => (
                <li key={c.encounterId} className={cx('rounded-xl border p-4', c.triageLevel === 'RED' ? 'border-red-300 bg-red-50' : 'border-line bg-surface')}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-2"><TriagePill level={c.triageLevel} />{c.overdue && <Pill tone="red">Overdue</Pill>}{c.targetedToMyHospital && <Pill>Your hospital</Pill>}</div>
                      <p className="font-semibold">{c.patient.firstName}{c.patient.ageYears !== null ? `, ${c.patient.ageYears}` : ''}{c.patient.sex ? ` · ${c.patient.sex.toLowerCase()}` : ''}</p>
                      <p className="text-sm">{c.chiefComplaint ?? c.title}</p>
                      <p className="text-xs text-muted">Waiting {timeAgo(c.waitingSince)} · {c.language.toUpperCase()}</p>
                    </div>
                    <div className="flex gap-2">
                      <Link to={`/app/consultations/${c.encounterId}`} className="rounded-md border border-line bg-white px-3 py-2 text-sm">Review</Link>
                      <Button loading={accept.isPending && accept.variables === c.encounterId} onClick={() => accept.mutate(c.encounterId)}>Accept</Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="lg:col-span-2">
          <h2 className="mb-3 text-lg font-bold">My active cases</h2>
          {!mine.data?.length ? <Empty>No active cases.</Empty> : (
            <ul className="divide-y divide-line rounded-xl bg-surface">
              {mine.data.map((e) => (
                <li key={e.id}><Link to={`/app/consultations/${e.id}`} className="flex items-center justify-between gap-2 p-3 hover:bg-neutral-100">
                  <div className="min-w-0"><p className="truncate font-medium">{e.patient.firstName} {e.patient.lastName}</p><p className="truncate text-xs text-muted">{e.chiefComplaint ?? e.title}</p></div>
                  <div className="flex flex-col items-end gap-1"><StatusPill status={e.status} /><TriagePill level={e.triageLevel} /></div>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Page>
  );
}

export function PatientRecord() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['patient-record', id], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/patients/{id}', { params: { path: { id } } })) });
  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <Page><ErrorNote error={q.error ?? new Error('Not found')} /></Page>;
  const { patient, profile, encounters } = q.data;
  const row = (k: string, v: string | number | null | undefined) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-muted">{k}</dt><dd className="text-right">{v ?? '—'}</dd></div>;
  return (
    <Page wide>
      <PageHeader title={`${patient.firstName} ${patient.lastName}`} subtitle="Every view of this record is logged and visible to the patient." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h2 className="mb-2 font-semibold">Profile</h2>
          <dl className="divide-y divide-line">
            {row('Age', profile?.ageYears)}{row('Sex', profile?.sex?.toLowerCase())}{row('Genotype', profile?.genotype)}{row('Blood group', profile?.bloodGroup)}
            {row('Height', profile?.heightCm ? `${profile.heightCm} cm` : null)}{row('Weight', profile?.weightKg ? `${profile.weightKg} kg` : null)}{row('State', profile?.state)}
            {row('Emergency contact', profile?.emergencyContactName ? `${profile.emergencyContactName} (${profile.emergencyContactRelation ?? ''}) ${profile.emergencyContactPhone ?? ''}` : null)}
          </dl>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">History</h2>
          <p className="text-xs text-muted">Allergies</p><p className="mb-2 text-sm">{profile?.allergies.map((a) => a.substance).join(', ') || 'None recorded'}</p>
          <p className="text-xs text-muted">Medicines</p><p className="mb-2 text-sm">{profile?.medications.map((m) => m.name).join(', ') || 'None recorded'}</p>
          <p className="text-xs text-muted">Conditions</p><p className="text-sm">{profile?.conditions.map((c) => c.name).join(', ') || 'None recorded'}</p>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">Consultations</h2>
          <ul className="space-y-2">{encounters.map((e) => <li key={e.id}><Link to={`/app/consultations/${e.id}`} className="block rounded-md bg-white p-2 text-sm hover:bg-neutral-50"><div className="flex justify-between gap-2"><span className="truncate">{e.title}</span><TriagePill level={e.triageLevel} /></div><span className="text-xs text-muted">{timeAgo(e.createdAt)}</span></Link></li>)}</ul>
        </Card>
      </div>
    </Page>
  );
}
