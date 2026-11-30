import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'react-toastify';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { api, ApiError, fieldErrors, unwrap, type SessionPayload } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Button, Field, Input, PageLoader, ErrorNote } from '../../ui';
import { AuthLayout } from './AuthLayout';
import i18n from '../../i18n';

function PasswordInput(props: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={props.id} type={show ? 'text' : 'password'} value={props.value} onChange={(e) => props.onChange(e.target.value)} autoComplete={props.autoComplete} invalid={props.invalid} required className="pr-11" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <FiEyeOff /> : <FiEye />}
      </button>
    </div>
  );
}

const lang = () => (['en', 'pcm', 'yo', 'ha', 'ig'].includes(i18n.language) ? i18n.language : 'en') as 'en';

// ─── Login (+ MFA step) ────────────────────────────────────────────────────

export function Login() {
  const { t } = useTranslation();
  const { applySession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = (location.state as { from?: string } | null)?.from ?? '/app';

  const finish = (s: SessionPayload) => {
    applySession(s);
    navigate(s.mfaSetupRequired ? '/mfa/setup' : next, { replace: true });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mfaToken) {
        finish(unwrap(await api.POST('/api/v1/auth/login/mfa', { body: { mfaToken, code } })) as SessionPayload);
        return;
      }
      const res = unwrap(await api.POST('/api/v1/auth/login', { body: { email, password } }));
      if (res.mfaRequired) setMfaToken(res.mfaToken);
      else finish(res as unknown as SessionPayload);
    } catch (err) {
      if (err instanceof ApiError && (err.details as { code?: string } | undefined)?.code === 'EMAIL_NOT_VERIFIED') {
        await api.POST('/api/v1/auth/verify-email/resend', { body: { email } });
        navigate('/verify-email', { state: { email } });
        return;
      }
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  if (mfaToken) {
    return (
      <AuthLayout title={t('auth.mfaTitle')} subtitle={t('auth.mfaSubtitle')}>
        <form onSubmit={submit} className="flex flex-1 flex-col">
          {error && <ErrorNote error={new Error(error)} />}
          <Field label={t('auth.code')} htmlFor="code">
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus required />
          </Field>
          <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-4">{t('auth.verify')}</Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')} footer={<>{t('auth.noAccount')} <Link className="font-semibold text-ink underline" to="/">{t('auth.register')}</Link></>}>
      <form onSubmit={submit} className="flex flex-1 flex-col">
        {error && <div className="mb-4"><ErrorNote error={new Error(error)} /></div>}
        <Field label={t('common.email')} htmlFor="email"><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label={t('common.password')} htmlFor="password"><PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" /></Field>
        <Link to="/forgot-password" className="mb-6 self-end text-sm underline">{t('auth.forgot')}</Link>
        <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-0">{busy ? t('auth.loggingIn') : t('auth.login')}</Button>
      </form>
    </AuthLayout>
  );
}

// ─── Patient registration ──────────────────────────────────────────────────

export function RegisterPatient() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      unwrap(await api.POST('/api/v1/auth/register/patient', {
        body: { ...f, phone: f.phone || undefined, preferredLanguage: lang(), acceptDataProcessing: consent as true },
      }));
      navigate('/verify-email', { state: { email: f.email } });
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(Object.keys(fe).length ? fe : { general: err instanceof Error ? err.message : 'Registration failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')} footer={<>{t('landing.haveAccount')} <Link className="font-semibold text-ink underline" to="/login">{t('landing.loginInstead')}</Link></>}>
      <form onSubmit={submit} className="flex flex-1 flex-col">
        {errors.general && <div className="mb-4"><ErrorNote error={new Error(errors.general)} /></div>}
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
          <Field label={t('common.firstName')} htmlFor="fn" error={errors.firstName}><Input id="fn" autoComplete="given-name" value={f.firstName} onChange={set('firstName')} required /></Field>
          <Field label={t('common.lastName')} htmlFor="ln" error={errors.lastName}><Input id="ln" autoComplete="family-name" value={f.lastName} onChange={set('lastName')} required /></Field>
        </div>
        <Field label={t('common.email')} htmlFor="em" error={errors.email}><Input id="em" type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></Field>
        <Field label={`${t('common.phone')} (${t('common.optional')})`} htmlFor="ph" error={errors.phone}><Input id="ph" type="tel" autoComplete="tel" placeholder="0803 123 4567" value={f.phone} onChange={set('phone')} /></Field>
        <Field label={t('common.password')} htmlFor="pw" error={errors.password} hint={t('auth.passwordHint')}><PasswordInput id="pw" value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" invalid={!!errors.password} /></Field>
        <label className="mb-6 flex gap-3 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-black" required />
          <span>{t('auth.consent')} <Link to="/privacy" className="underline">Privacy notice</Link></span>
        </label>
        {errors.acceptDataProcessing && <p className="mb-3 text-xs text-red-600">{errors.acceptDataProcessing}</p>}
        <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-0">{t('landing.createAccount')}</Button>
      </form>
    </AuthLayout>
  );
}

// ─── Hospital registration (two steps on one page) ─────────────────────────

export function RegisterHospital() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [h, setH] = useState({ name: '', registrationNumber: '', email: '', phone: '', address: '', city: '', state: '', website: '', specialties: '', emergencyServices: false, bedCapacity: '' });
  const [a, setA] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step === 1) return setStep(2);
    setBusy(true);
    setErrors({});
    try {
      unwrap(await api.POST('/api/v1/auth/register/hospital', {
        body: {
          hospital: {
            name: h.name, registrationNumber: h.registrationNumber, email: h.email, phone: h.phone || undefined, address: h.address || undefined, city: h.city || undefined,
            state: h.state || undefined, website: h.website || undefined, specialties: h.specialties.split(',').map((s) => s.trim()).filter(Boolean),
            emergencyServices: h.emergencyServices, bedCapacity: h.bedCapacity ? Number(h.bedCapacity) : undefined,
          },
          admin: { ...a, phone: a.phone || undefined },
          acceptTerms: terms as true,
        },
      }));
      navigate('/verify-email', { state: { email: a.email, hospital: true } });
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(Object.keys(fe).length ? fe : { general: err instanceof Error ? err.message : 'Registration failed' });
      if (Object.keys(fe).some((k) => k.startsWith('hospital.'))) setStep(1);
    } finally {
      setBusy(false);
    }
  }

  const hs = (k: keyof typeof h) => (e: { target: { value: string } }) => setH({ ...h, [k]: e.target.value });
  const as = (k: keyof typeof a) => (e: { target: { value: string } }) => setA({ ...a, [k]: e.target.value });

  return (
    <AuthLayout title={step === 1 ? 'Register your hospital' : 'Your administrator account'} subtitle={`Step ${step} of 2 · Your hospital is reviewed before it can receive patients.`}>
      <form onSubmit={submit} className="flex flex-1 flex-col">
        {errors.general && <div className="mb-4"><ErrorNote error={new Error(errors.general)} /></div>}
        {step === 1 ? (
          <>
            <Field label="Hospital name" htmlFor="hn" error={errors['hospital.name']}><Input id="hn" value={h.name} onChange={hs('name')} required /></Field>
            <Field label="Registration number" htmlFor="hr" error={errors['hospital.registrationNumber']} hint="As issued by your state Ministry of Health / HEFAMAA etc."><Input id="hr" value={h.registrationNumber} onChange={hs('registrationNumber')} required /></Field>
            <Field label="Hospital email" htmlFor="he" error={errors['hospital.email']}><Input id="he" type="email" value={h.email} onChange={hs('email')} required /></Field>
            <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
              <Field label="Phone" htmlFor="hp" error={errors['hospital.phone']}><Input id="hp" type="tel" value={h.phone} onChange={hs('phone')} /></Field>
              <Field label="State" htmlFor="hs" error={errors['hospital.state']}><Input id="hs" value={h.state} onChange={hs('state')} /></Field>
            </div>
            <Field label="Address" htmlFor="ha"><Input id="ha" value={h.address} onChange={hs('address')} /></Field>
            <Field label="Specialties" htmlFor="hsp" hint="Comma-separated, e.g. Paediatrics, Obstetrics"><Input id="hsp" value={h.specialties} onChange={hs('specialties')} /></Field>
            <label className="mb-6 flex items-center gap-3 text-sm"><input type="checkbox" checked={h.emergencyServices} onChange={(e) => setH({ ...h, emergencyServices: e.target.checked })} className="h-4 w-4 accent-black" />24-hour emergency services</label>
            <Button type="submit" className="mt-auto w-full sm:mt-0">Continue</Button>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
              <Field label="First name" htmlFor="af" error={errors['admin.firstName']}><Input id="af" value={a.firstName} onChange={as('firstName')} required /></Field>
              <Field label="Last name" htmlFor="al" error={errors['admin.lastName']}><Input id="al" value={a.lastName} onChange={as('lastName')} required /></Field>
            </div>
            <Field label="Work email" htmlFor="ae" error={errors['admin.email']}><Input id="ae" type="email" autoComplete="email" value={a.email} onChange={as('email')} required /></Field>
            <Field label="Password" htmlFor="ap" error={errors['admin.password']} hint="At least 10 characters with upper and lower case, a number and a symbol."><PasswordInput id="ap" value={a.password} onChange={(v) => setA({ ...a, password: v })} autoComplete="new-password" /></Field>
            <label className="mb-6 flex gap-3 text-sm"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4 accent-black" required />I confirm I’m authorised to register this hospital and accept SmartDoc’s terms and data-processing agreement.</label>
            <div className="mt-auto flex gap-3 sm:mt-0">
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button>
              <Button type="submit" loading={busy} className="flex-1">Create hospital account</Button>
            </div>
          </>
        )}
      </form>
    </AuthLayout>
  );
}

// ─── Email verification ────────────────────────────────────────────────────

export function VerifyEmail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = useLocation().state as { email?: string } | null;
  const [email, setEmail] = useState(state?.email ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      unwrap(await api.POST('/api/v1/auth/verify-email', { body: { email, code } }));
      toast.success(t('auth.verified'));
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t('auth.verifyTitle')} subtitle={email ? t('auth.verifySubtitle', { email }) : undefined}>
      <form onSubmit={submit} className="flex flex-1 flex-col">
        {error && <div className="mb-4"><ErrorNote error={new Error(error)} /></div>}
        {!state?.email && <Field label={t('common.email')} htmlFor="ve"><Input id="ve" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>}
        <Field label={t('auth.code')} htmlFor="vc"><Input id="vc" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center text-2xl tracking-[0.5em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus /></Field>
        <button type="button" className="mb-6 self-start text-sm underline" onClick={async () => { await api.POST('/api/v1/auth/verify-email/resend', { body: { email } }); toast.info(t('auth.resent')); }}>{t('auth.resend')}</button>
        <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-0">{t('auth.verify')}</Button>
      </form>
    </AuthLayout>
  );
}

// ─── Password reset ────────────────────────────────────────────────────────

export function ForgotPassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <AuthLayout title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')}>
      <form className="flex flex-1 flex-col" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await api.POST('/api/v1/auth/password/forgot', { body: { email } });
        setBusy(false);
        navigate('/reset-password', { state: { email } });
      }}>
        <Field label={t('common.email')} htmlFor="fe"><Input id="fe" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-2">{t('auth.sendCode')}</Button>
      </form>
    </AuthLayout>
  );
}

export function ResetPassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = useLocation().state as { email?: string } | null;
  const [f, setF] = useState({ email: state?.email ?? '', code: '', newPassword: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  return (
    <AuthLayout title={t('auth.resetTitle')}>
      <form className="flex flex-1 flex-col" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
          unwrap(await api.POST('/api/v1/auth/password/reset', { body: f }));
          toast.success(t('auth.resetDone'));
          navigate('/login', { replace: true });
        } catch (err) {
          const fe = fieldErrors(err);
          setErrors(Object.keys(fe).length ? fe : { general: err instanceof Error ? err.message : 'Failed' });
        } finally {
          setBusy(false);
        }
      }}>
        {errors.general && <div className="mb-4"><ErrorNote error={new Error(errors.general)} /></div>}
        <Field label={t('common.email')} htmlFor="re"><Input id="re" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
        <Field label={t('auth.code')} htmlFor="rc" error={errors.code}><Input id="rc" inputMode="numeric" maxLength={6} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '') })} required /></Field>
        <Field label={t('auth.newPassword')} htmlFor="rp" error={errors.newPassword} hint={t('auth.passwordHint')}><PasswordInput id="rp" value={f.newPassword} onChange={(v) => setF({ ...f, newPassword: v })} autoComplete="new-password" /></Field>
        <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-2">{t('common.save')}</Button>
      </form>
    </AuthLayout>
  );
}

// ─── Invitation acceptance (doctors / staff) ───────────────────────────────

export function AcceptInvite() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const invite = useQuery({ queryKey: ['invite', token], queryFn: async () => unwrap(await api.GET('/api/v1/auth/invites/{token}', { params: { path: { token } } })), retry: false });
  const [f, setF] = useState({ password: '', phone: '', mdcnLicenseNumber: '', specialty: '' });
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (invite.isLoading) return <PageLoader />;
  if (invite.isError || !invite.data) return <AuthLayout title="Invitation not found"><p className="text-sm text-muted">This link has expired or was already used. Ask your hospital administrator to send a new invitation.</p></AuthLayout>;
  const isDoctor = invite.data.role === 'DOCTOR';

  return (
    <AuthLayout title={`Join ${invite.data.hospitalName}`} subtitle={`You’re setting up ${invite.data.email} as ${isDoctor ? 'a doctor' : invite.data.role === 'ADMIN' ? 'an administrator' : 'a staff member'}.`}>
      <form className="flex flex-1 flex-col" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
          unwrap(await api.POST('/api/v1/auth/invites/{token}/accept', {
            params: { path: { token } },
            body: { password: f.password, phone: f.phone || undefined, mdcnLicenseNumber: isDoctor ? f.mdcnLicenseNumber : undefined, specialty: f.specialty || undefined, acceptTerms: terms as true },
          }));
          toast.success('Account created. Sign in to set up two-step verification.');
          navigate('/login', { replace: true });
        } catch (err) {
          const fe = fieldErrors(err);
          setErrors(Object.keys(fe).length ? fe : { general: err instanceof Error ? err.message : 'Failed' });
        } finally {
          setBusy(false);
        }
      }}>
        {errors.general && <div className="mb-4"><ErrorNote error={new Error(errors.general)} /></div>}
        {isDoctor && (
          <>
            <Field label="MDCN licence number" htmlFor="md" error={errors.mdcnLicenseNumber} hint="Your hospital checks this before you can see patients."><Input id="md" value={f.mdcnLicenseNumber} onChange={(e) => setF({ ...f, mdcnLicenseNumber: e.target.value })} required /></Field>
            <Field label="Specialty (optional)" htmlFor="sp"><Input id="sp" value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} /></Field>
          </>
        )}
        <Field label="Phone (for urgent case alerts)" htmlFor="iph" error={errors.phone}><Input id="iph" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Choose a password" htmlFor="ipw" error={errors.password} hint="At least 10 characters with upper and lower case, a number and a symbol."><PasswordInput id="ipw" value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" /></Field>
        <label className="mb-6 flex gap-3 text-sm"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4 accent-black" required />I agree to SmartDoc’s terms and confidentiality obligations for patient data.</label>
        <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-0">Create account</Button>
      </form>
    </AuthLayout>
  );
}

// ─── MFA enrolment (mandatory for staff) ───────────────────────────────────

export function MfaSetup() {
  const { applySession, signOut } = useAuth();
  const navigate = useNavigate();
  const [setup, setSetup] = useState<{ otpauthUrl: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.POST('/api/v1/auth/mfa/setup').then((r) => {
      try { setSetup(unwrap(r)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not start setup'); }
    });
  }, []);

  return (
    <AuthLayout title="Protect your account" subtitle="SmartDoc requires two-step verification for anyone who can see patient records." footer={<button className="underline" onClick={() => void signOut().then(() => navigate('/'))}>Sign out</button>}>
      {error && <div className="mb-4"><ErrorNote error={new Error(error)} /></div>}
      {!setup ? <PageLoader /> : (
        <form className="flex flex-1 flex-col" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            applySession(unwrap(await api.POST('/api/v1/auth/mfa/enable', { body: { code } })) as SessionPayload);
            toast.success('Two-step verification is on.');
            navigate('/app', { replace: true });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Invalid code');
          } finally {
            setBusy(false);
          }
        }}>
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm">
            <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, Authy).</li>
            <li>Scan this code, or enter the key manually.</li>
            <li>Type the 6-digit code it shows.</li>
          </ol>
          <div className="mb-4 flex justify-center rounded-lg bg-surface p-4"><QRCodeSVG value={setup.otpauthUrl} size={176} /></div>
          <p className="mb-4 break-all rounded-md bg-surface p-2 text-center font-mono text-xs">{setup.secret}</p>
          <Field label="6-digit code" htmlFor="mc"><Input id="mc" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required /></Field>
          <Button type="submit" loading={busy} className="mt-auto w-full sm:mt-0">Turn on</Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function PaymentReturn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const reference = params.get('reference') ?? params.get('trxref') ?? '';
  const q = useQuery({
    queryKey: ['payment', reference],
    queryFn: async () => unwrap(await api.GET('/api/v1/payments/{reference}', { params: { path: { reference } } })),
    enabled: !!reference,
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 3000 : false),
  });
  useEffect(() => {
    if (q.data?.status === 'SUCCESS') {
      toast.success('Payment received.');
      navigate('/app/consultations', { replace: true });
    }
  }, [q.data?.status, navigate]);
  return <AuthLayout title="Confirming payment…">{q.data?.status === 'FAILED' ? <ErrorNote error={new Error('Payment failed. You can try again from your consultation.')} /> : <PageLoader />}</AuthLayout>;
}
