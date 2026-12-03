import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { FaWhatsapp } from 'react-icons/fa';
import { LuSmartphone } from 'react-icons/lu';
import type { SessionPayload } from '../../api/http';
import { ApiError } from '../../api/errors';
import { useAuth } from '../../auth/AuthContext';
import { authService } from '../../services/auth.service';
import { Button, ErrorNote, Field, Input, Modal, PageLoader } from '../../ui';
import { AuthLayout } from './AuthLayout';

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

type SignInResult = { mfaRequired: true; mfaToken: string } | ({ mfaRequired: false } & SessionPayload);

/** After any sign-in: two-step verification if it's on, otherwise straight into the app. */
function useFinishSignIn() {
  const { applySession } = useAuth();
  const navigate = useNavigate();
  return (r: SignInResult, next = '/app') => {
    if (r.mfaRequired) {
      navigate('/login', { state: { mfaToken: r.mfaToken, from: next } });
      return;
    }
    applySession(r);
    navigate(r.mfaSetupRequired ? '/mfa/setup' : next, { replace: true });
  };
}

export const useSignInOptions = () => useQuery({ queryKey: ['sign-in-options'], queryFn: authService.options, staleTime: 10 * 60_000 });

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup' }): void;
          renderButton(el: HTMLElement, o: Record<string, unknown>): void;
        };
      };
    };
  }
}

/** Google's own sign-in button (Google Identity Services). Gives us an ID token the API verifies. */
export function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const render = () => {
      if (!window.google || !ref.current) return;
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => cb.current(r.credential), ux_mode: 'popup' });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: ref.current.offsetWidth || 320 });
    };
    if (window.google) return render();
    const existing = document.querySelector<HTMLScriptElement>('script[data-gsi]');
    const s = existing ?? Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true, defer: true });
    s.dataset.gsi = '1';
    s.addEventListener('load', render);
    if (!existing) document.head.appendChild(s);
    return () => s.removeEventListener('load', render);
  }, []);
  return <div ref={ref} className="flex h-11 w-full justify-center" />;
}

/**
 * Sign in without a password (patients): Google, a code to your phone, or chatting on WhatsApp.
 * New Google accounts are asked to accept the terms first.
 */
export function SignInAlternatives({ next }: { next?: string }) {
  const options = useSignInOptions();
  const finish = useFinishSignIn();
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function google(idToken: string, acceptTerms?: boolean) {
    setBusy(true);
    setError(null);
    try {
      finish((await authService.social('google', { idToken, acceptTerms })) as SignInResult, next);
    } catch (e) {
      if (e instanceof ApiError && (e.details as { code?: string } | undefined)?.code === 'TERMS_REQUIRED') setPendingToken(idToken);
      else setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  const wa = options.data?.whatsappNumber?.replace(/\D/g, '');
  const showGoogle = options.data?.google && !!GOOGLE_CLIENT_ID;
  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      {error && <div className="mb-3"><ErrorNote error={new Error(error)} /></div>}
      <div className="flex flex-col gap-3">
        {showGoogle && <GoogleButton onToken={(t) => void google(t)} />}
        <Link to="/login/phone" className="flex h-11 items-center justify-center gap-2 rounded-full border border-line text-sm font-medium hover:bg-surface"><LuSmartphone aria-hidden /> Continue with your phone number</Link>
        {wa && (
          <a href={`https://wa.me/${wa}?text=${encodeURIComponent('Hi SmartDoc')}`} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] text-sm font-medium text-white hover:opacity-90">
            <FaWhatsapp aria-hidden className="text-lg" /> Chat with SmartDoc on WhatsApp
          </a>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-muted">For patients. Doctors and hospitals sign in with email and password.</p>

      <Modal open={!!pendingToken} onClose={() => setPendingToken(null)} title="One last step">
        <p className="text-sm text-neutral-600">We'll create your SmartDoc account with your Google details.</p>
        <label className="mt-4 flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            I agree to the <Link to="/terms" target="_blank" className="underline">terms of use</Link> and the <Link to="/privacy" target="_blank" className="underline">privacy notice</Link>, including SmartDoc keeping my health information securely.
          </span>
        </label>
        <Button className="mt-5 w-full" disabled={!agreed} loading={busy} onClick={() => pendingToken && void google(pendingToken, true).then(() => setPendingToken(null))}>Create my account</Button>
      </Modal>
    </div>
  );
}

/** Sign in with a code sent to your phone (on WhatsApp if you use SmartDoc there, otherwise by SMS). */
export function PhoneSignIn() {
  const finish = useFinishSignIn();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!sent) setSent((await authService.phoneStart(phone.trim())).message);
      else finish((await authService.phoneVerify(phone.trim(), code.trim())) as SignInResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title={sent ? 'Enter your code' : 'Sign in with your phone'}
      subtitle={sent ?? 'Use the number you chat with SmartDoc on WhatsApp, or the one on your account. We’ll send you a 6-digit code.'}
      footer={<Link to="/login" className="underline">Sign in with email instead</Link>}
    >
      <form onSubmit={submit} className="flex flex-1 flex-col">
        {error && <div className="mb-4"><ErrorNote error={new Error(error)} /></div>}
        {!sent ? (
          <Field label="Phone number" htmlFor="phone" hint="For example 0803 123 4567">
            <Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, ''))} autoFocus required />
          </Field>
        ) : (
          <Field label="6-digit code" htmlFor="code">
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus required />
          </Field>
        )}
        <Button type="submit" className="mt-auto w-full" loading={busy}>{sent ? 'Sign in' : 'Send code'}</Button>
        {sent && <button type="button" className="mt-3 text-sm underline" onClick={() => { setSent(null); setCode(''); }}>Use a different number</button>}
      </form>
    </AuthLayout>
  );
}

/** A one-time link from WhatsApp ("LINK", or a link to pay, join a call or see a prescription). */
export function MagicLinkPage() {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const finish = useFinishSignIn();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const next = params.get('next')?.startsWith('/app') ? params.get('next')! : '/app';

  useEffect(() => {
    if (started.current) return; // React strict mode runs effects twice; the link works once.
    started.current = true;
    authService
      .magicLink(token)
      .then((r) => finish(r as SignInResult, next))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'This link did not work'));
  }, [token, next, finish]);

  if (!error) return <PageLoader />;
  return (
    <AuthLayout title="This link has expired" subtitle={error} footer={<Link to="/login/phone" className="underline">Sign in with your phone number</Link>}>
      <p className="text-sm text-muted">Links from WhatsApp work once, for 15 minutes. Send “LINK” to SmartDoc on WhatsApp for a new one.</p>
    </AuthLayout>
  );
}
