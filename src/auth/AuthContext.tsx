import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, onSessionChange, refreshSession, setAccessToken, unwrap, type Me, type SessionPayload } from '../api/client';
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
    setMfaSetupRequired(s.mfaSetupRequired);
    if (s.user.preferredLanguage) setLanguage(s.user.preferredLanguage);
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
    setUser(unwrap(await api.GET('/api/v1/me')));
  }, []);

  const signOut = useCallback(async () => {
    await api.POST('/api/v1/auth/logout').catch(() => undefined);
    setAccessToken(null);
    setUser(null);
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
