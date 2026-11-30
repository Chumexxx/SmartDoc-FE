import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { api, fieldErrors, openAuthenticatedFile, unwrap, type PatientProfile } from '../../api/client';
import { useAuth, useMe } from '../../auth/AuthContext';
import { Page } from '../../components/AppShell';
import { Button, Card, Field, Input, Modal, PageHeader, PageLoader, Pill, Select, Tabs, fmtDateTime } from '../../ui';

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
      <PageHeader title={t('nav.profile')} subtitle={me.email} />
      <Tabs value={tab} onChange={setTab} items={tabs} />
      {tab === 'account' && <Account />}
      {tab === 'medical' && <Medical />}
      {tab === 'consents' && <Consents />}
      {tab === 'privacy' && <Privacy />}
      {tab === 'security' && <Security />}
    </Page>
  );
}

function Account() {
  const me = useMe();
  const { reloadUser, signOut } = useAuth();
  const { t } = useTranslation();
  const [f, setF] = useState({ firstName: me.firstName, lastName: me.lastName, phone: me.phone ?? '' });
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PATCH('/api/v1/me', { body: { firstName: f.firstName, lastName: f.lastName, phone: f.phone || null } })),
    onSuccess: async () => { await reloadUser(); toast.success('Saved'); },
    onError: (e) => toast.error(Object.values(fieldErrors(e))[0] ?? e.message),
  });
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <Field label={t('common.firstName')}><Input value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
        <Field label={t('common.lastName')}><Input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
        <Field label={t('common.phone')} hint="International format, e.g. +2348012345678"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Button loading={save.isPending} onClick={() => save.mutate()}>{t('common.save')}</Button>
      </Card>
      <div className="space-y-4">
        {me.role === 'DOCTOR' && <DoctorCard />}
        {me.memberships.map((m) => <Card key={m.hospitalId}><p className="font-medium">{m.hospitalName}</p><p className="text-sm text-muted">{m.role.toLowerCase()} {m.hospitalVerified ? '' : '· hospital awaiting verification'}</p></Card>)}
        <Button variant="secondary" className="w-full" onClick={() => void signOut()}>{t('common.signOut')}</Button>
      </div>
    </div>
  );
}

function DoctorCard() {
  const me = useMe();
  const { reloadUser } = useAuth();
  const duty = useMutation({
    mutationFn: async (onDuty: boolean) => unwrap(await api.POST('/api/v1/doctors/me/duty', { body: { onDuty } })),
    onSuccess: () => void reloadUser(),
    onError: (e) => toast.error(e.message),
  });
  if (!me.doctor) return null;
  return (
    <Card>
      <p className="font-medium">MDCN {me.doctor.mdcnLicenseNumber}</p>
      <p className="mb-3 text-sm text-muted">{me.doctor.specialty ?? 'General practice'} · <Pill tone={me.doctor.verificationStatus === 'VERIFIED' ? 'green' : 'orange'}>{me.doctor.verificationStatus.toLowerCase()}</Pill></p>
      <label className="flex items-center justify-between text-sm">
        <span>On duty (receive new cases)</span>
        <input type="checkbox" className="h-5 w-5 accent-black" checked={me.doctor.onDuty} disabled={me.doctor.verificationStatus !== 'VERIFIED'} onChange={(e) => duty.mutate(e.target.checked)} />
      </label>
    </Card>
  );
}

function Medical() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['patient-profile'], queryFn: async () => unwrap(await api.GET('/api/v1/me/patient-profile')) });
  const [f, setF] = useState<Partial<PatientProfile>>({});
  useEffect(() => { if (q.data) setF(q.data); }, [q.data]);
  const save = useMutation({
    mutationFn: async () => {
      const { dateOfBirth, sex, bloodGroup, genotype, heightCm, weightKg, address, state, lga, emergencyContactName, emergencyContactPhone, emergencyContactRelation, insuranceProvider, insuranceNumber } = f;
      const body = Object.fromEntries(Object.entries({ dateOfBirth, sex, bloodGroup, genotype, heightCm, weightKg, address, state, lga, emergencyContactName, emergencyContactPhone, emergencyContactRelation, insuranceProvider, insuranceNumber }).filter(([, v]) => v !== null && v !== undefined && v !== ''));
      return unwrap(await api.PATCH('/api/v1/me/patient-profile', { body: body as never }));
    },
    onSuccess: () => { toast.success('Saved'); void qc.invalidateQueries({ queryKey: ['patient-profile'] }); },
    onError: (e) => toast.error(Object.values(fieldErrors(e))[0] ?? e.message),
  });
  if (q.isLoading || !q.data) return <PageLoader />;
  const s = (k: keyof PatientProfile) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const n = (k: keyof PatientProfile) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value ? Number(e.target.value) : null });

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
        <Button loading={save.isPending} onClick={() => save.mutate()}>{t('common.save')}</Button>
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
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const refresh = () => void qc.invalidateQueries({ queryKey: ['patient-profile'] });
  const add = useMutation({
    mutationFn: async () => {
      const body = Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim()));
      return unwrap(await api.POST(`/api/v1/me/patient-profile/${kind}` as '/api/v1/me/patient-profile/allergies', { body: body as never }));
    },
    onSuccess: () => { setDraft({}); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: async (id: string) => unwrap(await api.DELETE(`/api/v1/me/patient-profile/${kind}/{id}` as '/api/v1/me/patient-profile/allergies/{id}', { params: { path: { id } } })), onSuccess: refresh });
  return (
    <Card>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="mb-3 space-y-1 text-sm">{items.length ? items.map((i) => <li key={i.id} className="flex justify-between rounded-md bg-white px-3 py-2">{i.label}<button className="text-xs text-red-600 underline" onClick={() => remove.mutate(i.id)}>Remove</button></li>) : <li className="text-muted">{t('common.none')}</li>}</ul>
      <div className="flex flex-wrap gap-2">
        {fields.map((f) => <Input key={f.key} placeholder={f.label} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="min-w-32 flex-1" />)}
        <Button variant="secondary" disabled={!draft[fields[0]!.key]?.trim()} loading={add.isPending} onClick={() => add.mutate()}>{t('profile.add')}</Button>
      </div>
    </Card>
  );
}

function Consents() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const consents = useQuery({ queryKey: ['consents'], queryFn: async () => unwrap(await api.GET('/api/v1/me/consents')) });
  const hospitals = useQuery({ queryKey: ['hospitals', q], queryFn: async () => unwrap(await api.GET('/api/v1/hospitals', { params: { query: { page: 1, pageSize: 20, q: q || undefined } } })) });
  const profile = useQuery({ queryKey: ['patient-profile'], queryFn: async () => unwrap(await api.GET('/api/v1/me/patient-profile')) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['consents'] }); void qc.invalidateQueries({ queryKey: ['patient-profile'] }); };
  const grant = useMutation({ mutationFn: async (v: { hospitalId: string; scope: 'FULL_RECORD' | 'ENCOUNTERS_ONLY' }) => unwrap(await api.POST('/api/v1/me/consents', { body: v })), onSuccess: refresh, onError: (e) => toast.error(e.message) });
  const revoke = useMutation({ mutationFn: async (id: string) => unwrap(await api.DELETE('/api/v1/me/consents/{id}', { params: { path: { id } } })), onSuccess: refresh });
  const prefer = useMutation({ mutationFn: async (hospitalId: string | null) => unwrap(await api.PATCH('/api/v1/me/patient-profile', { body: { preferredHospitalId: hospitalId } })), onSuccess: refresh });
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
              {profile.data?.preferredHospitalId !== c.hospitalId && <button className="text-xs underline" onClick={() => prefer.mutate(c.hospitalId)}>Make preferred</button>}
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

function Privacy() {
  const me = useMe();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const log = useQuery({ queryKey: ['access-log'], enabled: me.role === 'PATIENT', queryFn: async () => unwrap(await api.GET('/api/v1/me/access-log', { params: { query: { page: 1, pageSize: 50 } } })) });
  const del = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/me/delete-account', { body: { password } })),
    onSuccess: async () => { await signOut(); navigate('/'); toast.success('Your account has been deleted.'); },
    onError: (e) => toast.error(e.message),
  });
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
        <Button variant="secondary" className="mb-3 w-full" onClick={() => void openAuthenticatedFile('/api/v1/me/export')}>{t('profile.export')}</Button>
        {me.role === 'PATIENT' && <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>{t('profile.deleteAccount')}</Button>}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title={t('profile.deleteAccount')}>
        <p className="mb-4 text-sm">{t('profile.deleteWarn')}</p>
        <Field label={t('common.password')}><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button variant="danger" className="w-full" disabled={!password} loading={del.isPending} onClick={() => del.mutate()}>{t('profile.deleteAccount')}</Button>
      </Modal>
    </div>
  );
}

function Security() {
  const me = useMe();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [f, setF] = useState({ currentPassword: '', newPassword: '' });
  const change = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/auth/password/change', { body: f })),
    onSuccess: () => { toast.success('Password changed. Other devices were signed out.'); setF({ currentPassword: '', newPassword: '' }); },
    onError: (e) => toast.error(Object.values(fieldErrors(e))[0] ?? e.message),
  });
  const logoutAll = useMutation({ mutationFn: async () => unwrap(await api.POST('/api/v1/auth/logout-all')), onSuccess: () => navigate('/login') });
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <h3 className="mb-3 font-semibold">{t('profile.changePassword')}</h3>
        <Field label={t('profile.currentPassword')}><Input type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></Field>
        <Field label={t('auth.newPassword')} hint={t('auth.passwordHint')}><Input type="password" autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></Field>
        <Button loading={change.isPending} onClick={() => change.mutate()}>{t('common.save')}</Button>
      </Card>
      <Card>
        <h3 className="mb-1 font-semibold">{t('profile.mfa')}</h3>
        <p className="mb-4 text-sm">{me.mfaEnabled ? <Pill tone="green">{t('profile.mfaOn')}</Pill> : <Pill>{t('profile.mfaOff')}</Pill>}</p>
        {!me.mfaEnabled && <Button variant="secondary" className="mb-4 w-full" onClick={() => navigate('/mfa/setup')}>{t('profile.enableMfa')}</Button>}
        <Button variant="secondary" className="w-full" loading={logoutAll.isPending} onClick={() => logoutAll.mutate()}>Sign out of all devices</Button>
      </Card>
    </div>
  );
}
