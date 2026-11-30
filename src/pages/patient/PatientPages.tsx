import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { HiSparkles } from 'react-icons/hi';
import { RxAvatar } from 'react-icons/rx';
import hero from '../../assets/humanhealth.png';
import { api, openAuthenticatedFile, unwrap } from '../../api/client';
import { useMe } from '../../auth/AuthContext';
import { Page } from '../../components/AppShell';
import { Button, Card, Empty, ErrorNote, Field, Input, PageHeader, PageLoader, Pill, Select, StatusPill, TriagePill, fmtDateTime, timeAgo } from '../../ui';

function useStartConsultation() {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/encounters', { body: { channel: 'WEB', language: i18n.language as 'en' } })),
    onSuccess: (e) => navigate(`/app/consultations/${e.id}`),
    onError: (e) => toast.error(e.message),
  });
}

export function PatientHome() {
  const me = useMe();
  const { t } = useTranslation();
  const start = useStartConsultation();
  const list = useQuery({ queryKey: ['encounters', 'recent'], queryFn: async () => unwrap(await api.GET('/api/v1/encounters', { params: { query: { page: 1, pageSize: 5 } } })) });
  const appts = useQuery({ queryKey: ['appointments'], queryFn: async () => unwrap(await api.GET('/api/v1/appointments', { params: { query: { upcoming: true } } })) });

  return (
    <Page>
      <header className="mb-6 flex items-center gap-3">
        <RxAvatar className="text-5xl" aria-hidden />
        <div><h1 className="text-xl font-bold">{t('patient.greeting', { name: me.firstName })}</h1><p className="text-muted">{t('patient.howAreYou')}</p></div>
      </header>

      <section className="mb-8 flex items-center justify-between gap-4 overflow-hidden rounded-xl bg-surface p-5 sm:p-8">
        <div>
          <h2 className="text-xl font-bold sm:text-2xl">{t('patient.healthCheck')}</h2>
          <p className="mt-1 text-sm text-muted sm:text-base">{t('patient.healthCheckDesc')}</p>
          <Button className="mt-4" loading={start.isPending} onClick={() => start.mutate()}>{t('patient.startNow')} <HiSparkles /></Button>
        </div>
        <img src={hero} alt="" className="hidden w-32 shrink-0 sm:block md:w-44" />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">{t('patient.latest')}</h2><Link to="/app/consultations" className="text-sm underline">{t('common.viewAll')}</Link></div>
          {list.isLoading ? <PageLoader /> : list.error ? <ErrorNote error={list.error} /> : !list.data?.length ? <Empty>{t('patient.noActivity')}</Empty> : (
            <ul className="divide-y divide-line rounded-xl bg-surface">
              {list.data.map((e) => (
                <li key={e.id}>
                  <Link to={`/app/consultations/${e.id}`} className="flex items-start justify-between gap-3 p-4 hover:bg-neutral-100">
                    <div className="min-w-0"><p className="truncate font-semibold">{e.title}</p><p className="text-xs text-muted">{timeAgo(e.lastMessageAt ?? e.createdAt)}{e.doctor ? ` · Dr ${e.doctor.lastName}` : ''}</p></div>
                    <div className="flex shrink-0 flex-col items-end gap-1"><StatusPill status={e.status} /><TriagePill level={e.triageLevel} /></div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">{t('nav.appointments')}</h2><Link to="/app/appointments" className="text-sm underline">{t('common.viewAll')}</Link></div>
          {!appts.data?.length ? <Empty>{t('appointments.none')}</Empty> : appts.data.slice(0, 3).map((a) => (
            <Card key={a.id} className="mb-2"><p className="font-medium">Dr {a.doctor.firstName} {a.doctor.lastName}</p><p className="text-sm text-muted">{fmtDateTime(a.startsAt)}</p></Card>
          ))}
        </section>
      </div>
    </Page>
  );
}

export function ConsultationList() {
  const me = useMe();
  const { t } = useTranslation();
  const [active, setActive] = useState<'open' | 'closed'>('open');
  const start = useStartConsultation();
  const q = useQuery({ queryKey: ['encounters', active], queryFn: async () => unwrap(await api.GET('/api/v1/encounters', { params: { query: { page: 1, pageSize: 50, active: active === 'open' } } })) });
  return (
    <Page>
      <PageHeader title={me.role === 'DOCTOR' ? 'My cases' : t('nav.consultations')} action={me.role === 'PATIENT' ? <Button loading={start.isPending} onClick={() => start.mutate()}>{t('patient.startNow')} <HiSparkles /></Button> : undefined} />
      <div className="mb-4 flex gap-2">
        {(['open', 'closed'] as const).map((k) => <button key={k} onClick={() => setActive(k)} className={`rounded-full px-4 py-1.5 text-sm ${active === k ? 'bg-black text-white' : 'bg-surface'}`}>{k === 'open' ? 'Open' : 'Closed'}</button>)}
      </div>
      {q.isLoading ? <PageLoader /> : !q.data?.length ? <Empty>{t('patient.noActivity')}</Empty> : (
        <ul className="divide-y divide-line rounded-xl bg-surface">
          {q.data.map((e) => (
            <li key={e.id}>
              <Link to={`/app/consultations/${e.id}`} className="flex items-start justify-between gap-3 p-4 hover:bg-neutral-100">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{me.role === 'DOCTOR' ? `${e.patient.firstName} ${e.patient.lastName}` : e.title}</p>
                  <p className="truncate text-sm text-muted">{e.chiefComplaint ?? '—'}</p>
                  <p className="text-xs text-muted">{timeAgo(e.lastMessageAt ?? e.createdAt)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1"><StatusPill status={e.status} /><TriagePill level={e.triageLevel} /></div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

export function PrescriptionsPage() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['prescriptions'], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/prescriptions')) });
  return (
    <Page>
      <PageHeader title={t('nav.prescriptions')} />
      {q.isLoading ? <PageLoader /> : !q.data?.length ? <Empty>{t('prescriptions.none')}</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {q.data.map((p) => (
            <Card key={p.id}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <div><p className="font-semibold">Dr {p.doctor.firstName} {p.doctor.lastName}</p><p className="text-xs text-muted">{fmtDateTime(p.issuedAt)}</p></div>
                {p.revokedAt && <Pill tone="red">{t('prescriptions.revoked')}</Pill>}
              </div>
              <ul className="mb-3 space-y-1 text-sm">{p.items.map((i) => <li key={i.id}><b>{i.drugName}{i.strength ? ` ${i.strength}` : ''}</b> — {i.dose}, {i.frequency}{i.durationDays ? `, ${i.durationDays} days` : ''}</li>)}</ul>
              <Button variant="secondary" className="w-full" onClick={() => void openAuthenticatedFile(`/api/v1/clinical/prescriptions/${p.id}/pdf`)}>{t('prescriptions.download')}</Button>
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}

export function AppointmentsPage() {
  const me = useMe();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['appointments'], queryFn: async () => unwrap(await api.GET('/api/v1/appointments', { params: { query: { upcoming: true } } })) });
  const cancel = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'CANCELLED' | 'COMPLETED' | 'NO_SHOW' }) => unwrap(await api.PATCH('/api/v1/appointments/{id}', { params: { path: { id } }, body: { status } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['appointments'] }),
    onError: (e) => toast.error(e.message),
  });
  return (
    <Page>
      <PageHeader title={me.role === 'DOCTOR' ? 'Schedule' : t('nav.appointments')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          {q.isLoading ? <PageLoader /> : !q.data?.length ? <Empty>{t('appointments.none')}</Empty> : q.data.map((a) => (
            <Card key={a.id} className="mb-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{me.role === 'DOCTOR' ? `${a.patient.firstName} ${a.patient.lastName}` : `Dr ${a.doctor.firstName} ${a.doctor.lastName}`}</p>
                  <p className="text-sm text-muted">{fmtDateTime(a.startsAt)}</p>
                  {a.reason && <p className="mt-1 text-sm">{a.reason}</p>}
                </div>
                <div className="flex gap-2">
                  {me.role === 'DOCTOR' && <Button variant="secondary" className="text-xs" onClick={() => cancel.mutate({ id: a.id, status: 'COMPLETED' })}>Done</Button>}
                  <Button variant="ghost" className="text-xs text-red-600" onClick={() => cancel.mutate({ id: a.id, status: 'CANCELLED' })}>{t('appointments.cancel')}</Button>
                </div>
              </div>
            </Card>
          ))}
        </section>
        {me.role === 'PATIENT' ? <BookAppointment /> : <Availability />}
      </div>
    </Page>
  );
}

function BookAppointment() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [doctorId, setDoctorId] = useState('');
  const [reason, setReason] = useState('');
  const doctors = useQuery({ queryKey: ['doctors'], queryFn: async () => unwrap(await api.GET('/api/v1/doctors', { params: { query: {} } })) });
  const slots = useQuery({ queryKey: ['slots', doctorId], enabled: !!doctorId, queryFn: async () => unwrap(await api.GET('/api/v1/doctors/{id}/availability', { params: { path: { id: doctorId } } })) });
  const book = useMutation({
    mutationFn: async (slotId: string) => unwrap(await api.POST('/api/v1/appointments', { body: { slotId, reason: reason || undefined } })),
    onSuccess: () => { toast.success('Appointment booked'); void qc.invalidateQueries({ queryKey: ['appointments'] }); void qc.invalidateQueries({ queryKey: ['slots', doctorId] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Card>
      <h2 className="mb-4 font-semibold">{t('appointments.book')}</h2>
      <Field label={t('appointments.chooseDoctor')}>
        <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
          <option value="">—</option>
          {doctors.data?.map((d) => <option key={d.id} value={d.id}>Dr {d.firstName} {d.lastName}{d.specialty ? ` · ${d.specialty}` : ''}{d.hospitals[0] ? ` · ${d.hospitals[0].name}` : ''}</option>)}
        </Select>
      </Field>
      <Field label={`${t('appointments.reason')} (${t('common.optional')})`}><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      {doctorId && (
        <>
          <p className="mb-2 text-sm font-medium">{t('appointments.chooseSlot')}</p>
          {slots.isLoading ? <PageLoader /> : !slots.data?.filter((s) => !s.booked).length ? <p className="text-sm text-muted">No open times in the next 30 days.</p> : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {slots.data.filter((s) => !s.booked).map((s) => <Button key={s.id} variant="secondary" className="text-xs" loading={book.isPending && book.variables === s.id} onClick={() => book.mutate(s.id)}>{fmtDateTime(s.startsAt)}</Button>)}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function Availability() {
  const qc = useQueryClient();
  const me = useMe();
  const [date, setDate] = useState('');
  const [start, setStart] = useState('09:00');
  const [count, setCount] = useState(4);
  const [mins, setMins] = useState(30);
  const slots = useQuery({ queryKey: ['slots', me.id], queryFn: async () => unwrap(await api.GET('/api/v1/doctors/{id}/availability', { params: { path: { id: me.id } } })) });
  const add = useMutation({
    mutationFn: async () => {
      const first = new Date(`${date}T${start}:00`);
      const list = Array.from({ length: count }, (_, i) => ({ startsAt: new Date(first.getTime() + i * mins * 60_000).toISOString(), endsAt: new Date(first.getTime() + (i + 1) * mins * 60_000).toISOString() }));
      return unwrap(await api.POST('/api/v1/doctors/me/availability', { body: { slots: list } }));
    },
    onSuccess: () => { toast.success('Slots added'); void qc.invalidateQueries({ queryKey: ['slots', me.id] }); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/v1/doctors/me/availability/{id}', { params: { path: { id } } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['slots', me.id] }),
  });
  return (
    <Card>
      <h2 className="mb-4 font-semibold">My availability</h2>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="First slot"><Input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Number of slots"><Input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} /></Field>
        <Field label="Minutes each"><Select value={mins} onChange={(e) => setMins(Number(e.target.value))}>{[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
      </div>
      <Button className="mb-4 w-full" disabled={!date} loading={add.isPending} onClick={() => add.mutate()}>Add slots</Button>
      <ul className="space-y-1 text-sm">
        {slots.data?.map((s) => (
          <li key={s.id} className="flex items-center justify-between rounded-md bg-white px-3 py-2">
            <span>{fmtDateTime(s.startsAt)} {s.booked && <Pill tone="green">Booked</Pill>}</span>
            {!s.booked && <button className="text-xs text-red-600 underline" onClick={() => remove.mutate(s.id)}>Remove</button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function NotificationsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['notifications', 'list'], queryFn: async () => unwrap(await api.GET('/api/v1/me/notifications', { params: { query: { page: 1, pageSize: 50, unreadOnly: false } } })) });
  const readAll = useMutation({ mutationFn: async () => unwrap(await api.POST('/api/v1/me/notifications/read', { body: {} })), onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }) });
  return (
    <Page>
      <PageHeader title={t('nav.notifications')} action={<Button variant="secondary" onClick={() => readAll.mutate()}>Mark all read</Button>} />
      {q.isLoading ? <PageLoader /> : !q.data?.items.length ? <Empty>Nothing yet.</Empty> : (
        <ul className="divide-y divide-line rounded-xl bg-surface">
          {q.data.items.map((n) => {
            const encounterId = (n.data as { encounterId?: string } | null)?.encounterId;
            return (
              <li key={n.id}>
                <button className="flex w-full items-start gap-3 p-4 text-left hover:bg-neutral-100" onClick={() => encounterId && navigate(`/app/consultations/${encounterId}`)}>
                  {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-black" />}
                  <div><p className="font-medium">{n.title}</p><p className="text-sm text-muted">{n.body}</p><p className="text-xs text-muted">{timeAgo(n.createdAt)}</p></div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
