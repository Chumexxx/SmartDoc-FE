import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'react-toastify';
import { LuBellOff, LuBellRing, LuCheck, LuHeartPulse } from 'react-icons/lu';
import { useAnswerCheckIn, useCheckIns, useMarkTaken, useMedicines, useSetReminders } from '../../hooks/care';
import { clinicalService } from '../../services/care.service';
import { openCall } from '../../components/CallLayer';
import { Button, Card, Empty, ErrorNote, PageHeader, PageLoader, Textarea, cx } from '../../ui';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? 'Today' : new Date(today.getTime() + 86400_000).toDateString() === d.toDateString() ? 'Tomorrow' : d.toLocaleDateString('en-NG', { weekday: 'short' });
};

/** Medicines with reminders: today's doses to tick off, what's next, and how well the course is going. */
export function MedicinesPage() {
  const meds = useMedicines();
  const taken = useMarkTaken({ onError: (e) => toast.error(e.message) });
  const toggle = useSetReminders({ onError: (e) => toast.error(e.message) });

  if (meds.isLoading) return <PageLoader />;
  if (meds.error) return <ErrorNote error={meds.error} onRetry={() => void meds.refetch()} />;
  return (
    <div>
      <PageHeader title="Medicines" subtitle="Reminders for each dose your doctor prescribed. You'll get them here, as notifications, and on WhatsApp if you use it." />
      {!meds.data?.length ? (
        <Empty>No reminders yet. When a doctor prescribes a course with set times, your doses appear here. <Link className="underline" to="/app/prescriptions">See all prescriptions</Link></Empty>
      ) : (
        <div className="space-y-4">
          {meds.data.map((rx) => (
            <Card key={rx.prescriptionId}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-muted">From {rx.doctor} · {new Date(rx.issuedAt).toLocaleDateString('en-NG', { dateStyle: 'medium' })}</p>
                  {rx.adherence.due > 0 && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">{rx.adherence.taken}</span> of {rx.adherence.due} doses taken so far
                    </p>
                  )}
                </div>
                <button
                  className={cx('flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm', rx.remindersEnabled ? 'border-line' : 'border-orange-300 bg-orange-50 text-orange-700')}
                  onClick={() => toggle.mutate({ prescriptionId: rx.prescriptionId, enabled: !rx.remindersEnabled })}
                  aria-pressed={rx.remindersEnabled}
                >
                  {rx.remindersEnabled ? <LuBellRing aria-hidden /> : <LuBellOff aria-hidden />}
                  {rx.remindersEnabled ? 'Reminders on' : 'Reminders off'}
                </button>
              </div>
              <ul className="mt-4 divide-y divide-line">
                {rx.items.map((item) => (
                  <li key={item.id} className="py-3">
                    <p className="font-medium">{item.name}</p>
                    {item.instructions && <p className="text-sm text-muted">{item.instructions}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {item.doses.map((d) => {
                        const due = new Date(d.dueAt) <= new Date();
                        return d.takenAt ? (
                          <span key={d.id} className="flex items-center gap-1 rounded-full bg-green-50 px-3 py-1.5 text-xs text-green-700"><LuCheck aria-hidden /> {day(d.dueAt)} {time(d.dueAt)}</span>
                        ) : due ? (
                          <button key={d.id} onClick={() => taken.mutate(d.id)} className="rounded-full bg-ink px-3 py-1.5 text-xs text-white" title="Mark as taken">
                            {day(d.dueAt)} {time(d.dueAt)} · I took it
                          </button>
                        ) : (
                          <span key={d.id} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted">{day(d.dueAt)} {time(d.dueAt)}</span>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-xs text-muted">{item.remaining} dose{item.remaining === 1 ? '' : 's'} left in this course</p>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

const FEELINGS = [
  { value: 'BETTER' as const, label: 'Better', tone: 'border-green-500 text-green-700' },
  { value: 'SAME' as const, label: 'About the same', tone: 'border-neutral-300' },
  { value: 'WORSE' as const, label: 'Worse', tone: 'border-red-500 text-red-600' },
];

/** Check-ins from doctors waiting for an answer (shown on the patient home page). */
export function CheckInsCard() {
  const checkIns = useCheckIns();
  if (!checkIns.data?.length) return null;
  return (
    <Card className="mb-6 border-orange-200 bg-orange-50/60">
      <div className="flex items-start gap-3">
        <LuHeartPulse className="mt-1 text-xl text-orange-600" aria-hidden />
        <div className="flex-1">
          <p className="font-semibold">Your doctor asked how you're feeling</p>
          {checkIns.data[0]!.note && <p className="mt-1 text-sm text-neutral-700">{checkIns.data[0]!.note}</p>}
          <Link to={`/app/check-ins/${checkIns.data[0]!.id}`} className="mt-3 inline-block rounded-full bg-ink px-4 py-2 text-sm font-medium text-white">Answer</Link>
        </div>
      </div>
    </Card>
  );
}

/** Answer a check-in. "Worse" opens a new consultation with the assistant, which also tells the doctor. */
export function CheckInPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const checkIns = useCheckIns();
  const [feeling, setFeeling] = useState<'BETTER' | 'SAME' | 'WORSE' | null>(null);
  const [note, setNote] = useState('');
  const answer = useAnswerCheckIn({
    onSuccess: (r) => {
      if (r.encounterId) {
        toast.info('We opened a consultation so the assistant can check how serious this is. Your doctor has been told.');
        navigate(`/app/consultations/${r.encounterId}`, { replace: true });
      } else {
        toast.success('Thank you. Your doctor has been told.');
        navigate('/app', { replace: true });
      }
    },
    onError: (e) => toast.error(e.message),
  });
  if (checkIns.isLoading) return <PageLoader />;
  const c = checkIns.data?.find((x) => x.id === id);
  if (!c) return <Empty>This check-in has already been answered. <Link className="underline" to="/app">Back home</Link></Empty>;
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="How are you feeling?" subtitle="Since your last consultation." />
      {c.note && <Card className="mb-4"><p className="text-sm text-muted">Your doctor’s note</p><p className="mt-1">{c.note}</p></Card>}
      <div className="grid gap-2 sm:grid-cols-3">
        {FEELINGS.map((f) => (
          <button key={f.value} onClick={() => setFeeling(f.value)} className={cx('rounded-2xl border-2 px-4 py-4 font-medium', feeling === f.value ? f.tone + ' bg-white' : 'border-line')} aria-pressed={feeling === f.value}>
            {f.label}
          </button>
        ))}
      </div>
      <label className="mt-5 block text-sm font-medium" htmlFor="note">Anything to add? <span className="font-normal text-muted">(optional)</span></label>
      <Textarea id="note" rows={4} className="mt-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder={feeling === 'WORSE' ? 'What has changed? For example: the fever came back last night.' : ''} />
      {feeling === 'WORSE' && <p className="mt-2 text-sm text-red-600">If this is an emergency, call 112 or go to the nearest hospital now.</p>}
      <Button className="mt-5 w-full" disabled={!feeling} loading={answer.isPending} onClick={() => feeling && answer.mutate({ id, feeling, note })}>Send</Button>
    </div>
  );
}

/** Join a call from a link (patients who only use WhatsApp get one when their doctor calls). */
export function JoinCallPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    clinicalService
      .joinCall(id)
      .then((c) => {
        openCall(c);
        navigate('/app/consultations', { replace: true });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not join the call'));
  }, [id, navigate]);
  return error ? <Empty>{error} <Link className="underline" to="/app/consultations">Go to your consultations</Link></Empty> : <PageLoader />;
}
