import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'react-toastify';
import { clinicalService } from '../../services/care.service';
import { useCancelFollowUp, useEncounterFollowUps, useEncounterPrescriptions, useIssuePrescription, useOverrideTriage, useRegenerateSummary, useScheduleFollowUp, useSummary } from '../../hooks/care';
import { type EncounterDetail, type TriageLevel } from '../../types/api';
import { Button, Field, Input, Select, Textarea, TriagePill, Modal, Spinner, fmtDateTime } from '../../ui';

const listify = (xs: string[]) => (xs.length ? xs.join('; ') : '—');

/** Right-hand panel for the doctor: AI handover note, triage, prescriptions, patient record. */
export function DoctorPanel({ encounter }: { encounter: EncounterDetail }) {
  const id = encounter.id;
  const assigned = encounter.status === 'WITH_DOCTOR' || encounter.status === 'AWAITING_PAYMENT' || encounter.status === 'CLOSED';
  const summary = useSummary(id);
  const regenerate = useRegenerateSummary(id);
  const rx = useEncounterPrescriptions(id);
  const [rxOpen, setRxOpen] = useState(false);
  const [triageOpen, setTriageOpen] = useState(false);

  const s = summary.data?.content;
  return (
    <aside className="min-h-full space-y-5 border-l border-line bg-white p-4 text-sm">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Handover note</h2>
          <button className="text-xs underline" disabled={regenerate.isPending} onClick={() => regenerate.mutate()}>{regenerate.isPending ? 'Refreshing…' : 'Refresh'}</button>
        </div>
        {summary.isLoading ? <Spinner small /> : !s ? <p className="text-muted">No summary yet.</p> : (
          <dl className="space-y-2">
            <div><dt className="text-xs text-muted">Presenting complaint</dt><dd>{s.presenting_complaint}</dd></div>
            <div><dt className="text-xs text-muted">History</dt><dd>{s.history_of_presenting_complaint}</dd></div>
            <div><dt className="text-xs text-muted">Associated symptoms</dt><dd>{listify(s.associated_symptoms)}</dd></div>
            <div><dt className="text-xs text-muted">Taken so far</dt><dd>{listify(s.medications_and_remedies_taken)}</dd></div>
            <div><dt className="text-xs text-muted">Allergies</dt><dd>{listify(s.allergies)}</dd></div>
            {!!s.red_flags.length && <div><dt className="text-xs text-red-600">Red flags</dt><dd className="text-red-700">{listify(s.red_flags)}</dd></div>}
            {!!s.gaps.length && <div><dt className="text-xs text-muted">Not yet asked</dt><dd>{listify(s.gaps)}</dd></div>}
            <p className="text-[11px] text-muted">{summary.data?.approvedAt ? `Approved ${fmtDateTime(summary.data.approvedAt)}` : 'AI-generated — verify with the patient.'}</p>
          </dl>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Triage</h2>
          {encounter.status === 'WITH_DOCTOR' && <button className="text-xs underline" onClick={() => setTriageOpen(true)}>Change</button>}
        </div>
        <TriagePill level={encounter.triageLevel} />
        <ul className="mt-2 space-y-1">
          {summary.data?.triageHistory.slice(-4).reverse().map((t, i) => <li key={i} className="text-xs text-muted"><b className="text-ink">{t.level}</b> · {t.source} · {t.rationale}</li>)}
        </ul>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Prescriptions</h2>
          {encounter.status === 'WITH_DOCTOR' && <button className="text-xs underline" onClick={() => setRxOpen(true)}>New</button>}
        </div>
        {rx.data?.length ? rx.data.map((p) => (
          <button key={p.id} className="mb-1 block w-full rounded-md bg-surface p-2 text-left" onClick={() => void clinicalService.openPrescriptionPdf(p.id)}>
            {p.items.map((i) => i.drugName).join(', ')}<span className="block text-xs text-muted">{fmtDateTime(p.issuedAt)}{p.revokedAt ? ' · revoked' : ''}</span>
          </button>
        )) : <p className="text-muted">None yet.</p>}
      </section>

      {(encounter.status === 'WITH_DOCTOR' || encounter.status === 'CLOSED') && <FollowUps encounterId={id} />}

      {assigned && <Link to={`/app/patients/${encounter.patient.id}`} className="block text-sm underline">Open full patient record →</Link>}

      <TriageModal open={triageOpen} onClose={() => setTriageOpen(false)} encounterId={id} />
      <PrescriptionModal open={rxOpen} onClose={() => setRxOpen(false)} encounterId={id} />
    </aside>
  );
}

function TriageModal({ open, onClose, encounterId }: { open: boolean; onClose: () => void; encounterId: string }) {
  const [level, setLevel] = useState<TriageLevel>('YELLOW');
  const [rationale, setRationale] = useState('');
  const m = useOverrideTriage(encounterId, { onSuccess: () => { toast.success('Triage updated'); onClose(); }, onError: (e) => toast.error(e.message) });
  return (
    <Modal open={open} onClose={onClose} title="Change triage level">
      <Field label="Level"><Select value={level} onChange={(e) => setLevel(e.target.value as TriageLevel)}>{(['RED', 'ORANGE', 'YELLOW', 'GREEN'] as const).map((l) => <option key={l}>{l}</option>)}</Select></Field>
      <Field label="Reason"><Textarea value={rationale} onChange={(e) => setRationale(e.target.value)} /></Field>
      <Button className="w-full" loading={m.isPending} onClick={() => m.mutate({ level, rationale })} disabled={rationale.trim().length < 3}>Save</Button>
    </Modal>
  );
}

const STATUS_LABEL: Record<string, string> = { SCHEDULED: 'Scheduled', SENT: 'Waiting for answer', BETTER: 'Feels better', SAME: 'Feels the same', WORSE: 'Feels worse', CANCELLED: 'Cancelled' };

/** Check-ins: on the chosen day the patient is asked how they feel (in the app and on WhatsApp). */
function FollowUps({ encounterId }: { encounterId: string }) {
  const list = useEncounterFollowUps(encounterId);
  const [days, setDays] = useState('3');
  const [note, setNote] = useState('');
  const schedule = useScheduleFollowUp(encounterId, { onSuccess: () => { toast.success('Check-in scheduled'); setNote(''); }, onError: (e) => toast.error(e.message) });
  const cancel = useCancelFollowUp(encounterId, { onError: (e) => toast.error(e.message) });
  return (
    <section>
      <h2 className="mb-2 font-semibold">Follow-up check-in</h2>
      <ul className="mb-2 space-y-1">
        {list.data?.map((f) => (
          <li key={f.id} className="flex items-center justify-between rounded-md bg-surface p-2 text-xs">
            <span><b className={f.status === 'WORSE' ? 'text-red-600' : 'text-ink'}>{STATUS_LABEL[f.status]}</b> · {fmtDateTime(f.dueAt)}{f.note ? ` · ${f.note}` : ''}</span>
            {f.status === 'SCHEDULED' && <button className="underline" onClick={() => cancel.mutate(f.id)}>Cancel</button>}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Select value={days} onChange={(e) => setDays(e.target.value)} aria-label="When">
          {[1, 2, 3, 5, 7, 14, 30].map((d) => <option key={d} value={d}>In {d} day{d > 1 ? 's' : ''}</option>)}
        </Select>
        <Button variant="secondary" loading={schedule.isPending} onClick={() => schedule.mutate({ afterDays: Number(days), note: note || undefined })}>Schedule</Button>
      </div>
      <Input className="mt-2" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Note for the patient (optional), e.g. check the fever has gone" />
    </section>
  );
}

const emptyItem = { drugName: '', strength: '', dose: '', frequency: '', durationDays: '', instructions: '', timesPerDay: '' };
function PrescriptionModal({ open, onClose, encounterId }: { open: boolean; onClose: () => void; encounterId: string }) {
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [notes, setNotes] = useState('');
  const m = useIssuePrescription(encounterId, {
    onSuccess: () => { toast.success('Prescription issued'); setItems([{ ...emptyItem }]); setNotes(''); onClose(); },
    onError: (e) => toast.error(e.message),
  });
  const issue = () => m.mutate({
    notes: notes || undefined,
    items: items.map((i) => ({ drugName: i.drugName, strength: i.strength || undefined, dose: i.dose, frequency: i.frequency, durationDays: i.durationDays ? Number(i.durationDays) : undefined, instructions: i.instructions || undefined, timesPerDay: i.timesPerDay && i.durationDays ? Number(i.timesPerDay) : undefined })),
  });
  const set = (i: number, k: keyof typeof emptyItem, v: string) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  return (
    <Modal open={open} onClose={onClose} title="New prescription">
      {items.map((it, i) => (
        <div key={i} className="mb-4 rounded-lg border border-line p-3">
          <div className="grid grid-cols-2 gap-x-2">
            <Field label="Drug"><Input value={it.drugName} onChange={(e) => set(i, 'drugName', e.target.value)} /></Field>
            <Field label="Strength"><Input value={it.strength} placeholder="500mg" onChange={(e) => set(i, 'strength', e.target.value)} /></Field>
            <Field label="Dose"><Input value={it.dose} placeholder="1 tablet" onChange={(e) => set(i, 'dose', e.target.value)} /></Field>
            <Field label="Frequency"><Input value={it.frequency} placeholder="twice daily" onChange={(e) => set(i, 'frequency', e.target.value)} /></Field>
            <Field label="Days"><Input type="number" min={1} value={it.durationDays} onChange={(e) => set(i, 'durationDays', e.target.value)} /></Field>
            <Field label="Instructions"><Input value={it.instructions} placeholder="after food" onChange={(e) => set(i, 'instructions', e.target.value)} /></Field>
          </div>
          <Field label="Reminders" hint={it.timesPerDay && !it.durationDays ? 'Add the number of days so reminders can be scheduled.' : 'The patient is reminded at each dose, in the app and on WhatsApp.'}>
            <Select value={it.timesPerDay} onChange={(e) => set(i, 'timesPerDay', e.target.value)}>
              <option value="">No reminders (e.g. when needed)</option>
              <option value="1">Once a day (08:00)</option>
              <option value="2">Twice a day (08:00, 20:00)</option>
              <option value="3">3 times a day (08:00, 14:00, 20:00)</option>
              <option value="4">4 times a day (08:00, 12:00, 16:00, 20:00)</option>
            </Select>
          </Field>
          {items.length > 1 && <button className="text-xs text-red-600 underline" onClick={() => setItems(items.filter((_, j) => j !== i))}>Remove</button>}
        </div>
      ))}
      <button className="mb-4 text-sm underline" onClick={() => setItems([...items, { ...emptyItem }])}>+ Add another medicine</button>
      <Field label="Notes (optional)"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button className="w-full" loading={m.isPending} disabled={items.some((i) => !i.drugName || !i.dose || !i.frequency)} onClick={issue}>Issue prescription</Button>
    </Modal>
  );
}
