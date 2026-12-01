import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { onSessionChange, refreshSession, setAccessToken, type SessionPayload } from '../api/http';
import { type Me } from '../types/api';
import { meService } from '../services/me.service';
import { authService } from '../services/auth.service';
import { setMonitoringUser } from '../monitoring/sentry';
import { setLanguage } from '../i18n';

interface AuthState {
  user: Me | null;
  ready: boolean;
  /** Staff/admin roles must enrol an authenticator before using the app. */
  mfaSetupRequired: boolean;
  applySession: (s: SessionPayload) => void;
  reloadUser: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [mfaSetupRequired, setMfaSetupRequired] = useState(false);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();

  const applySession = useCallback((s: SessionPayload) => {
    setAccessToken(s.accessToken);
    setUser(s.user);
    setMonitoringUser({ id: s.user.id, role: s.user.role });
    setMfaSetupRequired(s.mfaSetupRequired);
    // Translations are for patients. Clinicians, hospitals and admins always use English (patients' messages and
    // the AI conversation stay in the patient's language).
    setLanguage(s.user.role === 'PATIENT' ? (s.user.preferredLanguage ?? 'en') : 'en');
  }, []);

  useEffect(() => {
    // Restore the session from the httpOnly refresh cookie on page load.
    void refreshSession().then((s) => {
      if (s) applySession(s);
      setReady(true);
    });
    return onSessionChange((s) => {
      if (s) applySession(s);
      else {
        setUser(null);
        setMonitoringUser(null);
        qc.clear();
      }
    });
  }, [applySession, qc]);

  // Refresh a minute before the 15-minute access token expires.
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => void refreshSession(), 13 * 60_000);
    return () => clearInterval(id);
  }, [user]);

  const reloadUser = useCallback(async () => {
    setUser(await meService.me());
  }, []);

  const signOut = useCallback(async () => {
    await authService.logout().catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    setMonitoringUser(null);
    qc.clear();
  }, [qc]);

  const value = useMemo(() => ({ user, ready, mfaSetupRequired, applySession, reloadUser, signOut }), [user, ready, mfaSetupRequired, applySession, reloadUser, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

export function useMe(): Me {
  const { user } = useAuth();
  if (!user) throw new Error('Not signed in');
  return user;
}
