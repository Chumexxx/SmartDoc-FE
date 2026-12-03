import { Link } from 'react-router';
import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { LuShieldCheck, LuShieldAlert, LuDownload, LuChevronDown, LuChevronRight } from 'react-icons/lu';
import { type paths } from '../types/api';
import { filesService } from '../services/files.service';
import { useAuditIntegrity } from '../hooks/admin';
import { keys } from '../hooks/keys';
import { Button, Empty, ErrorNote, Input, PageLoader, Pill, Select, cx, fmtDateTime } from '../ui';

type AuditPage = paths['/api/v1/admin/audit']['get']['responses'][200]['content']['application/json'];
type Row = AuditPage['items'][number];
export interface AuditQuery {
  actor?: string; patient?: string; action?: string; from?: string; to?: string; clinicalOnly?: boolean; page: number; pageSize: number;
}

const ACTION_GROUPS = [
  { value: '', label: 'All actions' },
  { value: 'patient.', label: 'Patient records' },
  { value: 'encounter.', label: 'Consultations' },
  { value: 'file.', label: 'Files (voice notes, photos, videos)' },
  { value: 'prescription.', label: 'Prescriptions' },
  { value: 'consent.', label: 'Consent' },
  { value: 'auth.', label: 'Sign-ins & security' },
  { value: 'admin.', label: 'Admin actions' },
  { value: 'hospital.', label: 'Hospital actions' },
  { value: 'data.', label: 'Data export & deletion' },
];

const ROLE: Record<string, string> = { PATIENT: 'Patient', DOCTOR: 'Doctor', HOSPITAL: 'Hospital', ADMIN: 'Admin', // older entries keep the role name they were written with:
  HOSPITAL_ADMIN: 'Hospital manager', HOSPITAL_STAFF: 'Hospital staff', PLATFORM_ADMIN: 'Admin', SUPER_ADMIN: 'Super admin' };
const toIso = (d: string, end = false) => (d ? new Date(`${d}T${end ? '23:59:59' : '00:00:00'}`).toISOString() : undefined);

/** Shared viewer for the platform and hospital audit logs. `load` hits the right endpoint. */
export function AuditViewer({ scope, load, showIntegrity, exportPath, personLink }: { scope: string; load: (q: AuditQuery) => Promise<AuditPage>; showIntegrity?: boolean; exportPath?: string; /** Admins: names open that person's User 360. */ personLink?: (id: string) => string }) {
  const [f, setF] = useState({ actor: '', patient: '', action: '', from: '', to: '', clinicalOnly: false });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const pageSize = 50;
  const query: AuditQuery = { actor: f.actor || undefined, patient: f.patient || undefined, action: f.action || undefined, from: toIso(f.from), to: toIso(f.to, true), clinicalOnly: f.clinicalOnly || undefined, page, pageSize };
  const q = useQuery({ queryKey: keys.audit(scope, query), queryFn: () => load(query) });
  const integrity = useAuditIntegrity(!!showIntegrity);
  const set = (k: keyof typeof f, v: string | boolean) => { setF({ ...f, [k]: v }); setPage(1); };
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / pageSize)) : 1;

  return (
    <div>
      {showIntegrity && (
        <div className={cx('mb-5 flex flex-wrap items-center gap-3 rounded-xl p-4', integrity.data?.ok === false ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-900')} role="status">
          {integrity.data?.ok === false ? <LuShieldAlert className="text-2xl" /> : <LuShieldCheck className="text-2xl" />}
          <div className="min-w-0 flex-1 text-sm">
            {integrity.isLoading ? 'Verifying the audit chain…' : integrity.data?.ok ? (
              <><b>Chain intact.</b> {integrity.data.checked.toLocaleString()} entries verified — none edited, inserted or removed.{integrity.data.unchained ? ` (${integrity.data.unchained} older entries predate hashing.)` : ''}<span className="block truncate font-mono text-xs opacity-70">Latest hash {integrity.data.lastHash}</span></>
            ) : integrity.data ? (
              <><b>Tampering detected</b> at entry #{integrity.data.firstBrokenId}: {integrity.data.problem}. {integrity.data.checked.toLocaleString()} entries before it are intact.</>
            ) : 'Could not verify the chain.'}
          </div>
          <Button variant="secondary" className="text-xs" loading={integrity.isFetching} onClick={() => void integrity.refetch()}>Verify again</Button>
        </div>
      )}

      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <Input placeholder="Who (name or email)" value={f.actor} onChange={(e) => set('actor', e.target.value)} aria-label="Filter by who" />
        <Input placeholder="Patient (name or email)" value={f.patient} onChange={(e) => set('patient', e.target.value)} aria-label="Filter by patient" />
        <Select value={f.action} onChange={(e) => set('action', e.target.value)} aria-label="Filter by action">{ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</Select>
        <Input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} aria-label="From date" />
        <Input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} aria-label="To date" />
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-black" checked={f.clinicalOnly} onChange={(e) => set('clinicalOnly', e.target.checked)} />Health data only</label>
          {exportPath && (
            <Button variant="secondary" className="text-xs" onClick={() => {
              const params = new URLSearchParams(Object.entries(query).filter(([k, v]) => v !== undefined && k !== 'page' && k !== 'pageSize').map(([k, v]) => [k, String(v)]));
              filesService.download(`${exportPath}?${params}`, `smartdoc-audit-${new Date().toISOString().slice(0, 10)}.csv`).catch((e: Error) => toast.error(e.message));
            }}><LuDownload /> CSV</Button>
          )}
        </div>
      </div>

      {q.isLoading ? <PageLoader /> : q.error ? <ErrorNote error={q.error} /> : !q.data?.items.length ? <Empty>No entries match these filters.</Empty> : (
        <>
          <p className="mb-2 text-xs text-muted">{q.data.total.toLocaleString()} entries · newest first · click a row for details</p>
          <div className="overflow-x-auto rounded-xl bg-surface">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="w-6 p-3" /><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">What</th><th className="p-3">Whose record</th><th className="p-3">From</th></tr></thead>
              <tbody className="divide-y divide-line">
                {q.data.items.map((r: Row) => (
                  <Fragment key={r.id}>
                    <tr className="cursor-pointer hover:bg-neutral-100" onClick={() => setOpen(open === r.id ? null : r.id)}>
                      <td className="p-3 text-muted">{open === r.id ? <LuChevronDown /> : <LuChevronRight />}</td>
                      <td className="p-3 whitespace-nowrap text-muted">{fmtDateTime(r.at)}</td>
                      <td className="p-3">{r.actor ? <><p className="font-medium">{personLink ? <Link to={personLink(r.actor.id)} onClick={(e) => e.stopPropagation()} className="hover:underline">{r.actor.name}</Link> : r.actor.name}</p><p className="text-xs text-muted">{ROLE[r.actor.role] ?? r.actor.role}</p></> : <span className="text-muted">System</span>}</td>
                      <td className="p-3"><p>{r.description} {r.clinical && <Pill tone="orange">health data</Pill>}</p><p className="font-mono text-xs text-muted">{r.action}</p></td>
                      <td className="p-3">{r.patient ? (personLink ? <Link to={personLink(r.patient.id)} onClick={(e) => e.stopPropagation()} className="hover:underline">{r.patient.name}</Link> : r.patient.name) : <span className="text-muted">—</span>}</td>
                      <td className="p-3 font-mono text-xs text-muted">{r.ip ?? '—'}</td>
                    </tr>
                    {open === r.id && (
                      <tr className="bg-white">
                        <td />
                        <td colSpan={5} className="p-3">
                          <dl className="grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                            <div><dt className="text-muted">Entry</dt><dd className="font-mono">#{r.id}</dd></div>
                            <div><dt className="text-muted">Resource</dt><dd className="font-mono">{r.resourceType} {r.resourceId ?? ''}</dd></div>
                            {r.actor && <div><dt className="text-muted">Actor email</dt><dd>{r.actor.email}</dd></div>}
                            {r.patient && <div><dt className="text-muted">Patient email</dt><dd>{r.patient.email}</dd></div>}
                            <div className="sm:col-span-2"><dt className="text-muted">Device</dt><dd className="break-all">{r.userAgent ?? '—'}</dd></div>
                            {r.metadata !== null && <div className="sm:col-span-2"><dt className="text-muted">Details</dt><dd><pre className="overflow-x-auto rounded bg-surface p-2 font-mono">{JSON.stringify(r.metadata, null, 2)}</pre></dd></div>}
                            <div className="sm:col-span-2"><dt className="text-muted">Chain hash</dt><dd className="break-all font-mono">{r.hash ?? 'not chained (written before hashing was enabled)'}</dd></div>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-end gap-2 text-sm">
            <Button variant="secondary" className="text-xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-muted">Page {page} of {pages}</span>
            <Button variant="secondary" className="text-xs" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </>
      )}
    </div>
  );
}
