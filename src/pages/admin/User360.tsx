import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { LuArrowLeft, LuCheck, LuX } from 'react-icons/lu';
import { FaWhatsapp } from 'react-icons/fa';
import { useAdminUser, useUserOverview } from '../../hooks/admin';
import { Page } from '../../components/AppShell';
import { Card, ErrorNote, PageLoader, Pill, Tabs, cx, fmtDateTime, naira } from '../../ui';

const ROLE: Record<string, string> = { PATIENT: 'Patient', DOCTOR: 'Doctor', HOSPITAL: 'Hospital staff', ADMIN: 'Admin', SUPER_ADMIN: 'Super admin' };
const STATUS_LABEL: Record<string, string> = {
  AI_INTAKE: 'With assistant', AWAITING_DOCTOR: 'Finding a doctor', AWAITING_PAYMENT: 'Awaiting payment', WITH_DOCTOR: 'With doctor', CLOSED: 'Closed',
  SCHEDULED: 'Scheduled', SENT: 'Waiting for answer', BETTER: 'Better', SAME: 'Same', WORSE: 'Worse', CANCELLED: 'Cancelled',
  SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed', WAIVED: 'Waived (emergency)', WEB: 'Web', MOBILE: 'Mobile app', WHATSAPP: 'WhatsApp',
};

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

const Yes = ({ on, label }: { on: boolean; label: string }) => (
  <li className="flex items-center gap-2 text-sm">{on ? <LuCheck className="text-green-600" aria-hidden /> : <LuX className="text-neutral-300" aria-hidden />}<span className={on ? '' : 'text-muted'}>{label}</span></li>
);

/** Counts as small tiles; empty blocks say so instead of showing zeros. */
function Counts({ data, empty }: { data: Record<string, number>; empty: string }) {
  const entries = Object.entries(data);
  if (!entries.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {entries.map(([k, v]) => (
        <div key={k} className="rounded-lg bg-surface p-2 text-center"><p className="text-xl font-bold tabular-nums">{v}</p><p className="text-xs text-muted">{STATUS_LABEL[k] ?? k}</p></div>
      ))}
    </div>
  );
}

type AuditRow = { id: string; action: string; resourceType: string; resourceId: string | null; ip: string | null; at: string; actor: { id: string; name: string; role: string } | null };

function AuditList({ rows, showActor }: { rows: AuditRow[]; showActor: boolean }) {
  if (!rows.length) return <p className="text-sm text-muted">Nothing recorded yet.</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {rows.map((a) => (
        <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
          <span className="font-mono text-xs">{a.action}</span>
          <span className="text-xs text-muted">
            {showActor && (a.actor ? <Link className="underline" to={`/app/admin/users/${a.actor.id}`}>{a.actor.name}</Link> : 'System')}
            {showActor && ' · '}
            {fmtDateTime(a.at)}{a.ip ? ` · ${a.ip}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * User 360: one page to understand an account. Who they are and how they sign in, what they've done on SmartDoc
 * (counts only, never clinical content), support history, and the audit trail by them and about them.
 * Opening it is itself recorded in the audit trail.
 */
export function User360() {
  const { id = '' } = useParams();
  const detail = useAdminUser(id);
  const overview = useUserOverview(id);
  const [auditTab, setAuditTab] = useState<'about' | 'by'>('about');

  if (detail.isLoading || overview.isLoading) return <PageLoader />;
  if (detail.error || overview.error || !detail.data || !overview.data) return <Page><ErrorNote error={detail.error ?? overview.error ?? new Error('Not found')} /></Page>;
  const u = detail.data;
  const o = overview.data;
  const wa = o.signIn.whatsapp;
  const isPatient = u.role === 'PATIENT';
  const isDoctor = u.role === 'DOCTOR';

  return (
    <Page wide>
      <Link to="/app/admin/users" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><LuArrowLeft aria-hidden /> All users</Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{u.firstName} {u.lastName}</h1>
          <p className="mt-1 text-sm text-muted">{[u.email, u.phone].filter(Boolean).join(' · ') || 'No contact details'}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={u.role === 'SUPER_ADMIN' ? 'red' : u.role === 'ADMIN' ? 'orange' : 'gray'}>{ROLE[u.role] ?? u.role}</Pill>
            <Pill tone={u.status === 'ACTIVE' ? 'green' : u.status === 'SUSPENDED' ? 'red' : 'gray'}>{u.status.toLowerCase()}</Pill>
            {wa.optedInAt && <Pill tone={wa.optedOutAt ? 'gray' : 'green'}><FaWhatsapp className="mr-1 inline" aria-hidden />WhatsApp{wa.optedOutAt ? ' (stopped)' : ''}</Pill>}
            {o.signIn.lockedUntil && <Pill tone="red">Locked until {fmtDateTime(o.signIn.lockedUntil)}</Pill>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
          <dt className="text-muted">Joined</dt><dd>{fmtDateTime(u.createdAt)}</dd>
          <dt className="text-muted">Last sign-in</dt><dd>{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—'}</dd>
          <dt className="text-muted">Last consultation</dt><dd>{o.lastConsultationAt ? fmtDateTime(o.lastConsultationAt) : '—'}</dd>
          {wa.lastMessageAt && <><dt className="text-muted">Last WhatsApp message</dt><dd>{fmtDateTime(wa.lastMessageAt)}</dd></>}
        </dl>
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <Section title="Signing in">
          <ul className="space-y-1.5">
            <Yes on={o.signIn.password} label="Email and password" />
            <Yes on={o.signIn.emailVerified} label="Email verified" />
            <Yes on={o.signIn.phoneVerified} label="Phone verified (can sign in with a code)" />
            <Yes on={o.signIn.google} label="Google" />
            <Yes on={o.signIn.apple} label="Apple" />
            <Yes on={o.signIn.twoStep} label="Two-step verification" />
          </ul>
          <p className="mt-3 text-xs text-muted">{u.sessions.length} live session{u.sessions.length === 1 ? '' : 's'} · {o.signIn.failedAttempts} failed attempt{o.signIn.failedAttempts === 1 ? '' : 's'} since the last success</p>
        </Section>

        {isPatient && (
          <Section title="Consultations" className="lg:col-span-2">
            <Counts data={o.patient.consultationsByStatus} empty="No consultations yet." />
            {!!Object.keys(o.patient.consultationsByChannel).length && (
              <p className="mt-3 text-sm text-muted">Started on: {Object.entries(o.patient.consultationsByChannel).map(([k, v]) => `${STATUS_LABEL[k] ?? k} (${v})`).join(', ')} · {o.patient.prescriptions} prescription{o.patient.prescriptions === 1 ? '' : 's'}</p>
            )}
          </Section>
        )}
        {isDoctor && (
          <Section title="Cases handled" className="lg:col-span-2">
            <Counts data={o.doctor.casesByStatus} empty="No cases yet." />
            <p className="mt-3 text-sm text-muted">{o.doctor.prescriptionsIssued} prescriptions issued{u.doctor ? ` · MDCN ${u.doctor.mdcnLicenseNumber} (${u.doctor.verificationStatus.toLowerCase()})${u.doctor.onDuty ? ' · on duty now' : ''}` : ''}</p>
            {!!u.memberships.length && <p className="mt-1 text-sm text-muted">Hospitals: {u.memberships.map((m) => `${m.hospital}${m.active ? '' : ' (left)'}`).join(', ')}</p>}
          </Section>
        )}
        {!isPatient && !isDoctor && (
          <Section title="Hospitals" className="lg:col-span-2">
            {u.memberships.length ? <ul className="text-sm">{u.memberships.map((m) => <li key={m.hospitalId}>{m.hospital} · {m.role === 'ADMIN' ? 'administrator' : m.role.toLowerCase()}{m.active ? '' : ' (left)'}</li>)}</ul> : <p className="text-sm text-muted">No hospital memberships.</p>}
          </Section>
        )}

        {isPatient && (
          <Section title="Payments">
            <Counts data={o.payments.byStatus} empty="No payments." />
            {o.payments.paidKobo > 0 && <p className="mt-3 text-sm">Paid in total: <b>{naira(o.payments.paidKobo)}</b></p>}
          </Section>
        )}
        {(isPatient || isDoctor) && (
          <Section title="Follow-up check-ins">
            <Counts data={o.followUps} empty="No check-ins." />
          </Section>
        )}
        {isPatient && (
          <Section title="Hospitals with access">
            {o.patient.consents.length ? (
              <ul className="space-y-1 text-sm">
                {o.patient.consents.map((c, i) => (
                  <li key={i} className={cx(c.revokedAt && 'text-muted line-through')}>{c.hospital} · {c.scope === 'FULL_RECORD' ? 'full record' : 'consultations only'} · since {fmtDateTime(c.grantedAt)}</li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No hospital has access to their record.</p>}
          </Section>
        )}

        <Section title={`Support (${o.support.open} open)`}>
          {o.support.recent.length ? (
            <ul className="space-y-1.5 text-sm">
              {o.support.recent.map((t) => (
                <li key={t.id}><Link className="underline" to={`/app/admin/support/${t.id}`}>{t.reference}</Link> · {t.subject} <span className="text-xs text-muted">· {t.status.toLowerCase().replace(/_/g, ' ')}</span></li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No support requests.</p>}
        </Section>

        <Section title="Internal notes">
          {u.notes.length ? <ul className="space-y-2">{u.notes.slice(0, 5).map((n) => <li key={n.id} className="rounded-lg bg-surface p-2 text-sm"><p className="whitespace-pre-wrap">{n.body}</p><p className="mt-1 text-xs text-muted">{n.author} · {fmtDateTime(n.createdAt)}</p></li>)}</ul> : <p className="text-sm text-muted">No notes. Add one from the users list.</p>}
        </Section>

        <Section title="Audit trail" className="lg:col-span-3">
          <Tabs value={auditTab} onChange={setAuditTab} items={[{ value: 'about', label: `About them (${o.audit.about.length})` }, { value: 'by', label: `By them (${o.audit.by.length})` }]} />
          <div className="mt-3">{auditTab === 'about' ? <AuditList rows={o.audit.about} showActor /> : <AuditList rows={o.audit.by} showActor={false} />}</div>
          <p className="mt-3 text-xs text-muted">Most recent 30 of each. The full, filterable trail is under <Link className="underline" to="/app/admin/audit">Audit</Link>.</p>
        </Section>
      </div>
    </Page>
  );
}
