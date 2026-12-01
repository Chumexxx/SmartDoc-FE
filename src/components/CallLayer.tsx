import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { LuPhone, LuPhoneOff, LuVideo } from 'react-icons/lu';
const CallRoom = lazy(() => import('./CallRoom'));
import { type CallCredentials } from '../types/api';
import { clinicalService } from '../services/care.service';
import { useSocket } from '../realtime/RealtimeContext';
import { Button } from '../ui';
import { RecordingControls } from './RecordingControls';

interface Ringing { callId: string; encounterId: string; type: 'AUDIO' | 'VIDEO'; from: { name: string } }

type Listener = (c: CallCredentials) => void;
const listeners = new Set<Listener>();
/** Called by the chat screen after it starts a call, so the shared call UI takes over. */
export const openCall = (c: CallCredentials) => listeners.forEach((l) => l(c));

export function CallLayer() {
  const { t } = useTranslation();
  const socket = useSocket();
  const [ringing, setRinging] = useState<Ringing | null>(null);
  const [active, setActive] = useState<CallCredentials | null>(null);

  useEffect(() => {
    const l: Listener = (c) => setActive(c);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onIncoming = (r: Ringing) => setRinging(r);
    const onEnded = (e: { callId: string }) => {
      setRinging((r) => (r?.callId === e.callId ? null : r));
      setActive((a) => (a?.callId === e.callId ? null : a));
    };
    socket.on('call:incoming', onIncoming);
    socket.on('call:ended', onEnded);
    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:ended', onEnded);
    };
  }, [socket]);

  async function answer() {
    if (!ringing) return;
    try {
      setActive(await clinicalService.joinCall(ringing.callId));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not join call');
    }
    setRinging(null);
  }

  async function end(callId: string) {
    await clinicalService.endCall(callId).catch(() => undefined);
    setRinging(null);
    setActive(null);
  }

  if (active) {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col bg-black" data-lk-theme="default">
        <Suspense fallback={<p className="m-auto text-white">{t('call.connecting')}</p>}>
          <CallRoom call={active} onDisconnected={() => void end(active.callId)} />
        </Suspense>
        <div className="pb-safe flex flex-col items-center gap-3 bg-black p-4 sm:flex-row sm:justify-center">
          <RecordingControls call={active} />
          <Button variant="danger" onClick={() => void end(active.callId)}><LuPhoneOff /> {t('call.end')}</Button>
        </div>
      </div>
    );
  }

  if (ringing) {
    return (
      <div className="fixed inset-x-0 bottom-0 z-[60] p-4 sm:right-6 sm:bottom-6 sm:left-auto sm:w-96" role="alertdialog" aria-label={t('call.incoming', { type: ringing.type === 'VIDEO' ? t('call.video') : t('call.voice') })}>
        <div className="rounded-2xl bg-black p-5 text-white shadow-2xl">
          <p className="text-sm text-neutral-300">{t('call.incoming', { type: ringing.type === 'VIDEO' ? t('call.video') : t('call.voice') })}</p>
          <p className="mb-4 text-lg font-semibold">{t('call.from', { name: ringing.from.name })}</p>
          <div className="flex gap-3">
            <button onClick={() => void end(ringing.callId)} className="flex flex-1 items-center justify-center gap-2 rounded-md bg-red-600 py-3 font-medium"><LuPhoneOff /> {t('call.decline')}</button>
            <button onClick={() => void answer()} className="flex flex-1 items-center justify-center gap-2 rounded-md bg-green-600 py-3 font-medium">{ringing.type === 'VIDEO' ? <LuVideo /> : <LuPhone />} {t('call.answer')}</button>
          </div>
        </div>
      </div>
    );
  }
  return null;
}
