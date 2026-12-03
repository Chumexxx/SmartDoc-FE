import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { LuShieldCheck, LuShieldAlert } from 'react-icons/lu';
import { fieldErrors } from '../../api/errors';
import { type PatientProfile } from '../../types/api';
import { useAuth, useMe } from '../../auth/AuthContext';
import { meService } from '../../services/me.service';
import {
  useAccessLog, useAddHistory, useChangeAuthenticatorConfirm, useChangeAuthenticatorStart, useChangePassword, useConsents, useDeleteAccount,
  useDeletionPreview, useDisableMfa, useGrantConsent, useHospitalSearch, useMfaStatus, useNewRecoveryCodes, usePatientProfile, useRemoveHistory,
  useRevokeConsent, useSignOutEverywhere, useUpdateMe, useUpdatePatientProfile,
} from '../../hooks/account';
import { useMyHospitals, useResignHospital, useSetDuty } from '../../hooks/care';
import { Page } from '../../components/AppShell';
import { GOOGLE_CLIENT_ID, GoogleButton, useSignInOptions } from '../auth/AltSignIn';
import { authService } from '../../services/auth.service';
import { AuthenticatorEnrol, RecoveryCodes } from '../../components/RecoveryCodes';
import { ReauthFields, reauthReady, useReauth } from '../../components/SecondFactor';
import { Button, Card, ErrorNote, Field, Input, Modal, PageHeader, PageLoader, Pill, Select, Tabs, Textarea, fmtDateTime } from '../../ui';

type Tab = 'account' | 'medical' | 'consents' | 'privacy' | 'security';

export default function ProfilePage() {
  const me = useMe();
  const { t } = useTranslation();
  const patient = me.role === 'PATIENT';
  const [tab, setTab] = useState<Tab>('account');
  const tabs = [
    { value: 'account' as const, label: t('profile.account') },
    ...(patient ? [{ value: 'medical' as const, label: t('profile.medical') }, { value: 'consents' as const, label: t('profile.consents') }] : []),
    { value: 'privacy' as const, label: t('profile.privacy') },
    { value: 'security' as const, label: t('profile.security') },
  ];
  return (
    <Page>
      <PageHeader title={t('nav.profile')} subtitle={me.email ?? me.phone ?? undefined} />
      <Tabs value={tab} onChange={setTab} items={tabs} />
      {tab === 'account' && <Account />}
      {tab === 'medical' && <Medical />}
      {tab === 'consents' && <Consents />}
      {tab === 'privacy' && <Privacy />}
      {tab === 'security' && <Security />}
    </Page>
  );
}

// ─── Account ───────────────────────────────────────────────────────────────

/** Patients who joined on WhatsApp or by phone can connect Google (which also gives the account an email). */
function SignInMethods() {
  const me = useMe();
  const { reloadUser } = useAuth();
  const options = useSignInOptions();
  if (!options.data?.google || !GOOGLE_CLIENT_ID) return null;
  return (
    <Card className="md:col-span-2">
      <h2 className="font-semibold">Ways to sign in</h2>
      <p className="mt-1 text-sm text-muted">
        {me.email ? `Email: ${me.email}` : 'No email on your account yet.'} {me.phone ? `Phone: ${me.phone} (sign in with a code).` : ''} Connect Google to sign in with one tap{me.email ? '' : ' and add your Google email'}.
      </p>
      <div className="mt-3 max-w-xs">
        <GoogleButton
          onToken={(idToken) =>
            void authService
              .linkSocial('google', idToken)
              .then(async () => { await reloadUser(); toast.success('Google connected'); })
              .catch((e: unknown) => toast.error(e instanceof Error ? e.message : 'Could not connect Google'))
          }
        />
      </div>
    </Card>
  );
}

function Account() {
  const me = useMe();
  const { reloadUser, signOut } = useAuth();
  const { t } = useTranslation();
  const [f, setF] = useState({ firstName: me.firstName, lastName: me.lastName, phone: me.phone ?? '' });
  const save = useUpdateMe({
    onSuccess: async () => { await reloadUser(); toast.success('Saved'); },
    onError: (e) => toast.error(Object.values(fieldErrors(e))[0] ?? e.message),
  });
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {me.role === 'PATIENT' && <SignInMethods />}
      <Card>
        <Field label={t('common.firstName')}><Input value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
        <Field label={t('common.lastName')}><Input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
        <Field label={t('common.phone')} hint="International format, e.g. +2348012345678"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Button loading={save.isPending} onClick={() => save.mutate({ firstName: f.firstName, lastName: f.lastName, phone: f.phone || null })}>{t('common.save')}</Button>
      </Card>
      <div className="space-y-4">
        {me.role === 'DOCTOR' && <DoctorCard />}
        {me.role === 'DOCTOR' && <MyHospitals />}
        {me.role === 'HOSPITAL' && me.memberships.map((m) => <Card key={m.hospitalId}><p className="font-medium">{m.hospitalName}</p><p className="text-sm text-muted">Administrator{m.hospitalVerified ? '' : ' · hospital awaiting verification'}</p></Card>)}
        <Button variant="secondary" className="w-full" onClick={() => void signOut()}>{t('common.signOut')}</Button>
      </div>
    </div>
  );
}

function DoctorCard() {
  const me = useMe();
  const { reloadUser } = useAuth();
  const duty = useSetDuty({ onSuccess: () => void reloadUser(), onError: (e) => toast.error(e.message) });
  if (!me.doctor) return null;
  return (
    <Card>
      <p className="font-medium">MDCN {me.doctor.mdcnLicenseNumber}</p>
      <p className="mb-3 text-sm text-muted">{me.doctor.specialty ?? 'General practice'} · <Pill tone={me.doctor.verificationStatus === 'VERIFIED' ? 'green' : 'orange'}>{me.doctor.verificationStatus.toLowerCase()}</Pill></p>
      <label className="flex items-center justify-between text-sm">
        <span>On duty (receive new cases)</span>
        <input type="checkbox" className="h-5 w-5 accent-black" checked={me.doctor.onDuty} disabled={me.doctor.verificationStatus !== 'VERIFIED' || !me.memberships.length} onChange={(e) => duty.mutate(e.target.checked)} />
      </label>
      {!me.memberships.length && <p className="mt-2 text-xs text-muted">You are not with any hospital right now. A hospital needs to invite you before you can take cases.</p>}
    </Card>
  );
}

type MyHospital = NonNullable<ReturnType<typeof useMyHospitals>['data']>[number];

/** Doctors can work with several hospitals, and leave any of them. */
function MyHospitals() {
  const q = useMyHospitals();
  const [leaving, setLeaving] = useState<MyHospital | null>(null);
  const active = q.data?.filter((h) => h.active) ?? [];
  const past = q.data?.filter((h) => !h.active) ?? [];
  return (
    <Card>
      <h3 className="mb-1 font-semibold">My hospitals</h3>
      <p className="mb-3 text-xs text-muted">Hospitals invite doctors to SmartDoc. To join another hospital, ask it to send you an invitation — you keep this one account.</p>
      {q.isLoading ? <PageLoader /> : q.error ? <ErrorNote error={q.error} /> : (
        <>
          {!active.length && <p className="mb-2 text-sm text-muted">You are not with any hospital right now.</p>}
          <ul className="space-y-2">
            {active.map((h) => (
              <li key={h.hospitalId} className="flex items-center justify-between gap-2 rounded-md bg-white p-3 text-sm">
                <div><p className="font-medium">{h.name}</p><p className="text-xs text-muted">{[h.city, h.state].filter(Boolean).join(', ')} · since {fmtDateTime(h.joinedAt)}{h.openConsultations ? ` · ${h.openConsultations} open case(s)` : ''}</p></div>
                <button className="text-xs text-red-600 underline" onClick={() => setLeaving(h)}>Leave</button>
              </li>
            ))}
          </ul>
          {!!past.length && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted">Past hospitals ({past.length})</summary>
              <ul className="mt-2 space-y-1">{past.map((h) => <li key={h.hospitalId} className="text-xs text-muted">{h.name} · {h.endedBy === 'DOCTOR' ? 'you left' : h.endedBy === 'HOSPITAL' ? 'access ended by the hospital' : 'ended'}{h.endedAt ? ` ${fmtDateTime(h.endedAt)}` : ''}</li>)}</ul>
            </details>
          )}
        </>
      )}
      <ResignModal hospital={leaving} onClose={() => setLeaving(null)} />
    </Card>
  );
}

function ResignModal({ hospital, onClose }: { hospital: MyHospital | null; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const m = useResignHospital({
    onSuccess: (r) => { toast.success(r.requeued ? `You left. ${r.requeued} open case(s) went back to the queue for another doctor.` : 'You left the hospital.'); setReason(''); onClose(); },
    onError: (e) => toast.error(e.message),
  });
  if (!hospital) return null;
  return (
    <Modal open onClose={onClose} title={`Leave ${hospital.name}?`}>
      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
        <li>You stop receiving cases through {hospital.name} and lose access to its patients.</li>
        {hospital.openConsultations > 0 && <li><b>{hospital.openConsultations} open consultation(s)</b> go back to the queue so another doctor continues the care.</li>}
        <li>Your SmartDoc account and any other hospitals are not affected.</li>
      </ul>
      <Field label="Note to the hospital (optional)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>Stay</Button>
        <Button variant="danger" className="flex-1" loading={m.isPending} onClick={() => m.mutate({ hospitalId: hospital.hospitalId, reason: reason.trim() || undefined })}>Leave hospital</Button>
      </div>
    </Modal>
  );
}

// ─── Medical history ───────────────────────────────────────────────────────

function Medical() {
  const { t } = useTranslation();
  const q = usePatientProfile();
  const [f, setF] = useState<Partial<PatientProfile>>({});
  useEffect(() => { if (q.data) setF(q.data); }, [q.data]);
  const save = useUpdatePatientProfile({
    onSuccess: () => toast.success('Saved'),
    onError: (e) => toast.error(Object.values(fieldErrors(e))[0] ?? e.message),
  });
  if (q.isLoading || !q.data) return <PageLoader />;
  const s = (k: keyof PatientProfile) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const n = (k: keyof PatientProfile) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value ? Number(e.target.value) : null });
  const submit = () => {
    const { dateOfBirth, sex, bloodGroup, genotype, heightCm, weightKg, address, state, lga, emergencyContactName, emergencyContactPhone, emergencyContactRelation, insuranceProvider, insuranceNumber } = f;
    const body = Object.fromEntries(Object.entries({ dateOfBirth, sex, bloodGroup, genotype, heightCm, weightKg, address, state, lga, emergencyContactName, emergencyContactPhone, emergencyContactRelation, insuranceProvider, insuranceNumber }).filter(([, v]) => v !== null && v !== undefined && v !== ''));
    save.mutate(body as never);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <div className="grid grid-cols-2 gap-x-3">
          <Field label={t('profile.dob')}><Input type="date" value={f.dateOfBirth ?? ''} onChange={s('dateOfBirth')} /></Field>
          <Field label={t('profile.sex')}><Select value={f.sex ?? ''} onChange={s('sex')}><option value="">—</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="INTERSEX">Intersex</option><option value="UNDISCLOSED">Prefer not to say</option></Select></Field>
          <Field label={t('profile.bloodGroup')}><Select value={f.bloodGroup ?? ''} onChange={s('bloodGroup')}><option value="">—</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}</Select></Field>
          <Field label={t('profile.genotype')}><Select value={f.genotype ?? ''} onChange={s('genotype')}><option value="">—</option>{['AA', 'AS', 'AC', 'SS', 'SC', 'UNKNOWN'].map((g) => <option key={g}>{g}</option>)}</Select></Field>
          <Field label={t('profile.height')}><Input type="number" value={f.heightCm ?? ''} onChange={n('heightCm')} /></Field>
          <Field label={t('profile.weight')}><Input type="number" step="0.1" value={f.weightKg ?? ''} onChange={n('weightKg')} /></Field>
          <Field label={t('profile.state')}><Input value={f.state ?? ''} onChange={s('state')} /></Field>
          <Field label={t('profile.lga')}><Input value={f.lga ?? ''} onChange={s('lga')} /></Field>
        </div>
        <Field label={t('profile.address')}><Input value={f.address ?? ''} onChange={s('address')} /></Field>
        <div className="grid grid-cols-2 gap-x-3">
          <Field label={t('profile.emergencyContact')}><Input value={f.emergencyContactName ?? ''} onChange={s('emergencyContactName')} /></Field>
          <Field label={t('common.phone')}><Input value={f.emergencyContactPhone ?? ''} onChange={s('emergencyContactPhone')} /></Field>
          <Field label={t('profile.relation')}><Input value={f.emergencyContactRelation ?? ''} onChange={s('emergencyContactRelation')} /></Field>
          <Field label={t('profile.insurance')}><Input value={f.insuranceProvider ?? ''} onChange={s('insuranceProvider')} /></Field>
        </div>
        <Field label={t('profile.insuranceNumber')}><Input value={f.insuranceNumber ?? ''} onChange={s('insuranceNumber')} /></Field>
        <Button loading={save.isPending} onClick={submit}>{t('common.save')}</Button>
      </Card>
      <div className="space-y-4">
        <HistoryList kind="allergies" title={t('profile.allergies')} items={q.data.allergies.map((a) => ({ id: a.id, label: `${a.substance}${a.reaction ? ` — ${a.reaction}` : ''}` }))} fields={[{ key: 'substance', label: 'Substance' }, { key: 'reaction', label: 'Reaction' }]} />
        <HistoryList kind="medications" title={t('profile.medications')} items={q.data.medications.map((m) => ({ id: m.id, label: [m.name, m.dose, m.frequency].filter(Boolean).join(' · ') }))} fields={[{ key: 'name', label: 'Medicine' }, { key: 'dose', label: 'Dose' }, { key: 'frequency', label: 'How often' }]} />
        <HistoryList kind="conditions" title={t('profile.conditions')} items={q.data.conditions.map((c) => ({ id: c.id, label: c.name }))} fields={[{ key: 'name', label: 'Condition' }]} />
      </div>
    </div>
  );
}

function HistoryList({ kind, title, items, fields }: { kind: 'allergies' | 'medications' | 'conditions'; title: string; items: { id: string; label: string }[]; fields: { key: string; label: string }[] }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const add = useAddHistory(kind, { onSuccess: () => setDraft({}), onError: (e) => toast.error(e.message) });
  const remove = useRemoveHistory(kind, { onError: (e) => toast.error(e.message) });
  return (
    <Card>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="mb-3 space-y-1 text-sm">{items.length ? items.map((i) => <li key={i.id} className="flex justify-between rounded-md bg-white px-3 py-2">{i.label}<button className="text-xs text-red-600 underline" onClick={() => remove.mutate(i.id)}>Remove</button></li>) : <li className="text-muted">{t('common.none')}</li>}</ul>
      <div className="flex flex-wrap gap-2">
        {fields.map((f) => <Input key={f.key} placeholder={f.label} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="min-w-32 flex-1" />)}
        <Button variant="secondary" disabled={!draft[fields[0]!.key]?.trim()} loading={add.isPending} onClick={() => add.mutate(Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim())))}>{t('profile.add')}</Button>
      </div>
    </Card>
  );
}

// ─── Consent ───────────────────────────────────────────────────────────────

function Consents() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const consents = useConsents();
  const hospitals = useHospitalSearch(q);
  const profile = usePatientProfile();
  const onError = (e: Error) => toast.error(e.message);
  const grant = useGrantConsent({ onError });
  const revoke = useRevokeConsent({ onError });
  const prefer = useUpdatePatientProfile({ onError });
  const active = consents.data?.filter((c) => !c.revokedAt) ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h3 className="mb-1 font-semibold">{t('profile.consents')}</h3>
        <p className="mb-3 text-sm text-muted">Hospitals can only see your information if you allow it here. Your preferred hospital gets your cases first.</p>
        {!active.length ? <p className="text-sm text-muted">{t('common.none')}</p> : active.map((c) => (
          <div key={c.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-white p-3 text-sm">
            <div><p className="font-medium">{c.hospitalName} {profile.data?.preferredHospitalId === c.hospitalId && <Pill tone="green">Preferred</Pill>}</p><p className="text-xs text-muted">{c.scope === 'FULL_RECORD' ? t('profile.fullRecord') : t('profile.encountersOnly')} · since {fmtDateTime(c.grantedAt)}</p></div>
            <div className="flex gap-2">
              {profile.data?.preferredHospitalId !== c.hospitalId && <button className="text-xs underline" onClick={() => prefer.mutate({ preferredHospitalId: c.hospitalId })}>Make preferred</button>}
              <button className="text-xs text-red-600 underline" onClick={() => revoke.mutate(c.id)}>{t('profile.revoke')}</button>
            </div>
          </div>
        ))}
      </Card>
      <Card>
        <h3 className="mb-3 font-semibold">{t('profile.grantAccess')}</h3>
        <Input placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
        <ul className="space-y-2">
          {hospitals.data?.map((h) => (
            <li key={h.id} className="rounded-md bg-white p-3 text-sm">
              <p className="font-medium">{h.name}</p><p className="mb-2 text-xs text-muted">{[h.city, h.state].filter(Boolean).join(', ')}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" className="text-xs" onClick={() => grant.mutate({ hospitalId: h.id, scope: 'ENCOUNTERS_ONLY' })}>{t('profile.encountersOnly')}</Button>
                <Button variant="secondary" className="text-xs" onClick={() => grant.mutate({ hospitalId: h.id, scope: 'FULL_RECORD' })}>{t('profile.fullRecord')}</Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ─── Privacy & data rights ─────────────────────────────────────────────────

function Privacy() {
  const me = useMe();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const log = useAccessLog(me.role === 'PATIENT');
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {me.role === 'PATIENT' && (
        <Card>
          <h3 className="mb-3 font-semibold">{t('profile.accessLog')}</h3>
          {!log.data?.length ? <p className="text-sm text-muted">No one else has opened your records.</p> : (
            <ul className="max-h-96 space-y-1 overflow-y-auto text-sm">{log.data.map((r, i) => <li key={i} className="rounded-md bg-white px-3 py-2"><b>{r.actorName ?? 'System'}</b> <span className="text-muted">({r.actorRole?.toLowerCase().replace('_', ' ')})</span><br /><span className="text-xs text-muted">{r.description} · {fmtDateTime(r.at)}</span></li>)}</ul>
          )}
        </Card>
      )}
      <Card>
        <h3 className="mb-2 font-semibold">{t('profile.privacy')}</h3>
        <p className="mb-4 text-sm text-muted">Under the Nigeria Data Protection Act you can get a copy of your data or ask us to delete it.</p>
        <Button variant="secondary" className="mb-3 w-full" onClick={() => void meService.exportData().catch((e: Error) => toast.error(e.message))}>{t('profile.export')}</Button>
        {me.role !== 'SUPER_ADMIN' ? (
          <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>{t('profile.deleteAccount')}</Button>
        ) : (
          <p className="text-xs text-muted">The super administrator account can't be deleted from the app. Transfer the role first.</p>
        )}
      </Card>
      {open && <DeleteAccountModal onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Explains exactly what deletion does for this account, then asks for "DELETE", the password and (if on) a second factor. */
function DeleteAccountModal({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const preview = useDeletionPreview(true);
  const reauth = useReauth();
  const [typed, setTyped] = useState('');
  const [closeHospitals, setCloseHospitals] = useState(false);
  const del = useDeleteAccount({
    onSuccess: async (r) => {
      await signOut();
      navigate('/');
      toast.success(r.hospitalsClosed ? `Your account and ${r.hospitalsClosed} hospital(s) were closed.` : 'Your account has been deleted.');
    },
    onError: (e) => toast.error(e.message),
  });
  const p = preview.data;
  const needs2fa = !!p?.needsSecondFactor;
  const soleAdmin = !!p?.soleAdminOf.length;
  const ready = typed === 'DELETE' && reauthReady(reauth.value, needs2fa) && (!soleAdmin || closeHospitals);

  return (
    <Modal open onClose={onClose} title="Delete your account">
      {preview.isLoading ? <PageLoader /> : preview.error ? <ErrorNote error={preview.error} /> : p && (
        <>
          {!p.canDelete ? (
            <p className="mb-4 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">{p.blockedReason}</p>
          ) : (
            <>
              <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                <p className="mb-1 font-semibold">This can't be undone.</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Your name, contact details{me.role === 'PATIENT' ? ', medical profile' : ''} and sign-in are erased, and you are signed out everywhere.</li>
                  {me.role === 'PATIENT' && <li>Hospitals you shared records with lose access. Clinical notes doctors wrote are kept, de-identified, as the law requires.</li>}
                  {me.role === 'DOCTOR' && p.hospitals.length > 0 && <li>You leave {p.hospitals.map((h) => h.name).join(', ')}.</li>}
                  {p.openConsultations > 0 && <li><b>{p.openConsultations} open consultation(s)</b> {me.role === 'PATIENT' ? 'will be closed' : 'go back to the queue so another doctor continues the care'}.</li>}
                  <li>The audit trail keeps a record that the account existed.</li>
                </ul>
              </div>
              {soleAdmin && (
                <label className="mb-4 flex gap-3 rounded-lg border border-red-200 p-3 text-sm">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-red-600" checked={closeHospitals} onChange={(e) => setCloseHospitals(e.target.checked)} />
                  <span>
                    You are the only administrator of <b>{p.soleAdminOf.map((h) => h.name).join(', ')}</b>. Deleting your account <b>closes {p.soleAdminOf.length > 1 ? 'these hospitals' : 'this hospital'}</b>: {p.soleAdminOf.reduce((n, h) => n + h.doctors, 0)} doctor(s) lose access through it. To avoid this, invite a co-administrator first.
                  </span>
                </label>
              )}
              <Field label='Type "DELETE" to confirm'><Input value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></Field>
              <ReauthFields state={reauth} needsSecondFactor={needs2fa} />
            </>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
            {p.canDelete && (
              <Button variant="danger" className="flex-1" disabled={!ready} loading={del.isPending} onClick={() => del.mutate({ ...reauth.value, confirm: 'DELETE', closeHospitals })}>Delete my account</Button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

// ─── Security ──────────────────────────────────────────────────────────────

function Security() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [f, setF] = useState({ currentPassword: '', newPassword: '' });
  const change = useChangePassword({
    onSuccess: () => { toast.success('Password changed. Other devices were signed out.'); setF({ currentPassword: '', newPassword: '' }); },
    onError: (e) => toast.error(Object.values(fieldErrors(e))[0] ?? e.message),
  });
  const logoutAll = useSignOutEverywhere({ onSuccess: () => navigate('/login') });
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <TwoStepCard />
      <Card>
        <h3 className="mb-3 font-semibold">{t('profile.changePassword')}</h3>
        <Field label={t('profile.currentPassword')}><Input type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></Field>
        <Field label={t('auth.newPassword')} hint={t('auth.passwordHint')}><Input type="password" autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></Field>
        <Button loading={change.isPending} onClick={() => change.mutate(f)}>{t('common.save')}</Button>
        <hr className="my-5 border-line" />
        <p className="mb-2 text-sm text-muted">Lost a device, or signed in somewhere you shouldn't have?</p>
        <Button variant="secondary" className="w-full" loading={logoutAll.isPending} onClick={() => logoutAll.mutate()}>Sign out of all devices</Button>
      </Card>
    </div>
  );
}

type MfaAction = 'codes' | 'change' | 'disable' | null;

function TwoStepCard() {
  const navigate = useNavigate();
  const status = useMfaStatus();
  const [action, setAction] = useState<MfaAction>(null);
  if (status.isLoading) return <Card><PageLoader /></Card>;
  if (status.error || !status.data) return <Card><ErrorNote error={status.error} /></Card>;
  const s = status.data;

  return (
    <Card>
      <div className="mb-2 flex items-center gap-2">
        {s.enabled ? <LuShieldCheck className="text-2xl text-green-700" aria-hidden /> : <LuShieldAlert className="text-2xl text-orange-600" aria-hidden />}
        <h3 className="font-semibold">Two-step verification</h3>
        {s.enabled ? <Pill tone="green">On</Pill> : <Pill tone="orange">Off</Pill>}
      </div>
      {!s.enabled ? (
        <>
          <p className="mb-4 text-sm text-muted">
            {s.recommended
              ? 'Recommended for your account because you can see patient information. After your password, you also enter a code from an app on your phone.'
              : 'Add a code from an app on your phone after your password, so a stolen password alone is not enough to get in.'}
          </p>
          <Button className="w-full" onClick={() => navigate('/mfa/setup')}>Turn on two-step verification</Button>
        </>
      ) : (
        <>
          <p className="mb-1 text-sm text-muted">On since {s.enabledAt ? fmtDateTime(s.enabledAt) : '—'}. You'll enter a code from your authenticator app when you sign in.</p>
          <p className={`mb-4 text-sm ${s.recoveryCodesLeft <= 2 ? 'font-medium text-orange-700' : 'text-muted'}`}>
            {s.recoveryCodesLeft} of 10 recovery codes left{s.recoveryCodesLeft <= 2 ? ' — create new ones now.' : '.'}
          </p>
          <div className="space-y-2">
            <Button variant="secondary" className="w-full" onClick={() => setAction('codes')}>Get new recovery codes</Button>
            <Button variant="secondary" className="w-full" onClick={() => setAction('change')}>Move to a new phone or app</Button>
            {s.required
              ? <p className="text-xs text-muted">Your organisation requires two-step verification for your role, so it can't be turned off.</p>
              : <Button variant="ghost" className="w-full text-red-700" onClick={() => setAction('disable')}>Turn off</Button>}
          </div>
        </>
      )}
      {action && <MfaActionModal action={action} onClose={() => setAction(null)} />}
    </Card>
  );
}

/** Every change to two-step verification needs the password and a current code (or a recovery code). */
function MfaActionModal({ action, onClose }: { action: Exclude<MfaAction, null>; onClose: () => void }) {
  const reauth = useReauth();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [enrol, setEnrol] = useState<{ otpauthUrl: string; secret: string } | null>(null);
  const [newCode, setNewCode] = useState('');
  const onError = (e: Error) => toast.error(e.message);
  const newCodes = useNewRecoveryCodes({ onSuccess: (r) => setCodes(r.recoveryCodes), onError });
  const start = useChangeAuthenticatorStart({ onSuccess: setEnrol, onError });
  const confirm = useChangeAuthenticatorConfirm({ onSuccess: () => { toast.success('Your new authenticator is set up. The old one no longer works.'); onClose(); }, onError });
  const disable = useDisableMfa({ onSuccess: () => { toast.success('Two-step verification is off.'); onClose(); }, onError });

  const title = action === 'codes' ? 'New recovery codes' : action === 'change' ? 'Move to a new phone or app' : 'Turn off two-step verification';
  const ready = reauthReady(reauth.value, true);

  if (codes) return <Modal open onClose={onClose} title={title}><RecoveryCodes codes={codes} onDone={onClose} doneLabel="Done" /></Modal>;
  if (enrol) {
    return (
      <Modal open onClose={onClose} title={title}>
        <AuthenticatorEnrol otpauthUrl={enrol.otpauthUrl} secret={enrol.secret} />
        <Field label="6-digit code from the new app"><Input inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={newCode} onChange={(e) => setNewCode(e.target.value.replace(/\D/g, ''))} /></Field>
        <Button className="w-full" disabled={newCode.length !== 6} loading={confirm.isPending} onClick={() => confirm.mutate(newCode)}>Switch to this app</Button>
      </Modal>
    );
  }
  return (
    <Modal open onClose={onClose} title={title}>
      <p className="mb-4 text-sm">
        {action === 'codes' && 'Your old recovery codes stop working as soon as new ones are created.'}
        {action === 'change' && "Confirm it's you with your current app (or a recovery code). Your old app keeps working until the new one is confirmed."}
        {action === 'disable' && 'Your account will be protected by your password alone. We will email you to confirm the change.'}
      </p>
      <ReauthFields state={reauth} needsSecondFactor />
      {action === 'codes' && <Button className="w-full" disabled={!ready} loading={newCodes.isPending} onClick={() => newCodes.mutate(reauth.value)}>Create new codes</Button>}
      {action === 'change' && <Button className="w-full" disabled={!ready} loading={start.isPending} onClick={() => start.mutate(reauth.value)}>Continue</Button>}
      {action === 'disable' && <Button variant="danger" className="w-full" disabled={!ready} loading={disable.isPending} onClick={() => disable.mutate(reauth.value)}>Turn off</Button>}
    </Modal>
  );
}
