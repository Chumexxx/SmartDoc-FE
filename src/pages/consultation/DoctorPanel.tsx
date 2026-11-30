import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { api, openAuthenticatedFile, unwrap, type EncounterDetail, type TriageLevel } from '../../api/client';
import { Button, Field, Input, Select, Textarea, TriagePill, Modal, Spinner, fmtDateTime } from '../../ui';

const listify = (xs: string[]) => (xs.length ? xs.join('; ') : '—');

/** Right-hand panel for the doctor: AI handover note, triage, prescriptions, patient record. */
export function DoctorPanel({ encounter }: { encounter: EncounterDetail }) {
  const qc = useQueryClient();
  const id = encounter.id;
  const assigned = encounter.status === 'WITH_DOCTOR' || encounter.status === 'AWAITING_PAYMENT' || encounter.status === 'CLOSED';
  const summary = useQuery({ queryKey: ['summary', id], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/encounters/{id}/summary', { params: { path: { id }, query: { regenerate: false } } })) });
  const rx = useQuery({ queryKey: ['rx', id], queryFn: async () => unwrap(await api.GET('/api/v1/clinical/encounters/{id}/prescriptions', { params: { path: { id } } })) });
  const [rxOpen, setRxOpen] = useState(false);
  const [triageOpen, setTriageOpen] = useState(false);

  const s = summary.data?.content;
  return (
    <aside className="min-h-full space-y-5 border-l border-line bg-white p-4 text-sm">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Handover note</h2>
          <button className="text-xs underline" onClick={async () => { await api.GET('/api/v1/clinical/encounters/{id}/summary', { params: { path: { id }, query: { regenerate: true } } }); void qc.invalidateQueries({ queryKey: ['summary', id] }); }}>Refresh</button>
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
          <button key={p.id} className="mb-1 block w-full rounded-md bg-surface p-2 text-left" onClick={() => void openAuthenticatedFile(`/api/v1/clinical/prescriptions/${p.id}/pdf`)}>
            {p.items.map((i) => i.drugName).join(', ')}<span className="block text-xs text-muted">{fmtDateTime(p.issuedAt)}{p.revokedAt ? ' · revoked' : ''}</span>
          </button>
        )) : <p className="text-muted">None yet.</p>}
      </section>

      {assigned && <Link to={`/app/patients/${encounter.patient.id}`} className="block text-sm underline">Open full patient record →</Link>}

      <TriageModal open={triageOpen} onClose={() => setTriageOpen(false)} encounterId={id} />
      <PrescriptionModal open={rxOpen} onClose={() => setRxOpen(false)} encounterId={id} />
    </aside>
  );
}

function TriageModal({ open, onClose, encounterId }: { open: boolean; onClose: () => void; encounterId: string }) {
  const qc = useQueryClient();
  const [level, setLevel] = useState<TriageLevel>('YELLOW');
  const [rationale, setRationale] = useState('');
  const m = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/clinical/encounters/{id}/triage', { params: { path: { id: encounterId } }, body: { level, rationale } })),
    onSuccess: () => { toast.success('Triage updated'); void qc.invalidateQueries({ queryKey: ['encounter', encounterId] }); void qc.invalidateQueries({ queryKey: ['summary', encounterId] }); onClose(); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Modal open={open} onClose={onClose} title="Change triage level">
      <Field label="Level"><Select value={level} onChange={(e) => setLevel(e.target.value as TriageLevel)}>{(['RED', 'ORANGE', 'YELLOW', 'GREEN'] as const).map((l) => <option key={l}>{l}</option>)}</Select></Field>
      <Field label="Reason"><Textarea value={rationale} onChange={(e) => setRationale(e.target.value)} /></Field>
      <Button className="w-full" loading={m.isPending} onClick={() => m.mutate()} disabled={rationale.trim().length < 3}>Save</Button>
    </Modal>
  );
}

const emptyItem = { drugName: '', strength: '', dose: '', frequency: '', durationDays: '', instructions: '' };
function PrescriptionModal({ open, onClose, encounterId }: { open: boolean; onClose: () => void; encounterId: string }) {
  const qc = useQueryClient();
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [notes, setNotes] = useState('');
  const m = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/clinical/encounters/{id}/prescriptions', {
      params: { path: { id: encounterId } },
      body: {
        notes: notes || undefined,
        items: items.map((i) => ({ drugName: i.drugName, strength: i.strength || undefined, dose: i.dose, frequency: i.frequency, durationDays: i.durationDays ? Number(i.durationDays) : undefined, instructions: i.instructions || undefined })),
      },
    })),
    onSuccess: () => { toast.success('Prescription issued'); void qc.invalidateQueries({ queryKey: ['rx', encounterId] }); setItems([{ ...emptyItem }]); setNotes(''); onClose(); },
    onError: (e) => toast.error(e.message),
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
          {items.length > 1 && <button className="text-xs text-red-600 underline" onClick={() => setItems(items.filter((_, j) => j !== i))}>Remove</button>}
        </div>
      ))}
      <button className="mb-4 text-sm underline" onClick={() => setItems([...items, { ...emptyItem }])}>+ Add another medicine</button>
      <Field label="Notes (optional)"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button className="w-full" loading={m.isPending} disabled={items.some((i) => !i.drugName || !i.dose || !i.frequency)} onClick={() => m.mutate()}>Issue prescription</Button>
    </Modal>
  );
}
