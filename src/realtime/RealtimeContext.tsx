import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { API_ORIGIN, getAccessToken } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const Ctx = createContext<Socket | null>(null);

/** One socket per signed-in session. Server events invalidate the matching cached queries. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, mfaSetupRequired } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    if (!user || mfaSetupRequired) return;
    const s = io(API_ORIGIN || window.location.origin, {
      path: '/realtime',
      // Read the latest token on every (re)connect so a refreshed token is used.
      auth: (cb) => cb({ token: getAccessToken() }),
      transports: ['websocket', 'polling'],
    });
    s.on('notification:new', (n: { title: string; body: string }) => {
      toast.info(`${n.title} — ${n.body}`);
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    });
    s.on('queue:updated', () => void qc.invalidateQueries({ queryKey: ['queue'] }));
    s.on('encounter:updated', (e: { id: string }) => {
      void qc.invalidateQueries({ queryKey: ['encounter', e.id] });
      void qc.invalidateQueries({ queryKey: ['encounters'] });
    });
    setSocket(s);
    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [user, mfaSetupRequired, qc]);

  return <Ctx.Provider value={socket}>{children}</Ctx.Provider>;
}

export const useSocket = () => useContext(Ctx);
