import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { LuCircleDot, LuSquare } from 'react-icons/lu';
import type { CallCredentials } from '../types/api';
import { clinicalService } from '../services/care.service';
import { useSocket } from '../realtime/RealtimeContext';
import { useAuth } from '../auth/AuthContext';

type RecordingState = CallCredentials['recording'];

/**
 * Recording during a call. Nothing is recorded until both people have agreed: asking counts as your consent, and the
 * other person must accept on their own screen. Either can stop at any time.
 */
export function RecordingControls({ call }: { call: CallCredentials }) {
  const { user } = useAuth();
  const socket = useSocket();
  const [state, setState] = useState<RecordingState>(call.recording);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!socket) return;
    const onUpdate = (s: RecordingState) => {
      if (s.callId !== call.callId) return;
      setState((prev) => {
        if (prev.status === 'REQUESTED' && s.status === 'DECLINED' && s.requestedById === user?.id) toast.info('They chose not to record this call.');
        return s;
      });
    };
    socket.on('call:recording', onUpdate);
    return () => {
      socket.off('call:recording', onUpdate);
    };
  }, [socket, call.callId, user?.id]);

  if (!state.available) return null;

  async function run(action: () => Promise<RecordingState>) {
    setBusy(true);
    try {
      setState(await action());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const mine = state.requestedById === user?.id;
  const pill = 'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium';

  if (state.status === 'RECORDING') {
    return (
      <div className="flex items-center gap-3" role="status">
        <span className="flex items-center gap-2 text-sm text-red-400"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" aria-hidden /> Recording</span>
        <button disabled={busy} onClick={() => void run(() => clinicalService.stopRecording(call.callId))} className={`${pill} bg-white/10 text-white hover:bg-white/20`}>
          <LuSquare aria-hidden /> Stop recording
        </button>
      </div>
    );
  }

  if (state.status === 'REQUESTED' && mine) return <p className="text-sm text-neutral-300" role="status">Waiting for them to agree to recording…</p>;

  if (state.status === 'REQUESTED') {
    return (
      <div className="w-full max-w-md rounded-2xl bg-white p-4 text-ink shadow-xl" role="alertdialog" aria-label="Recording request">
        <p className="font-semibold">Record this call?</p>
        <p className="mt-1 text-sm text-neutral-600">
          The other person asked to record. If you agree, the recording is saved encrypted in this consultation, where only the people caring for you can play it. Either of you can stop it at any time.
        </p>
        <div className="mt-3 flex gap-2">
          <button disabled={busy} onClick={() => void run(() => clinicalService.respondToRecording(call.callId, false))} className="flex-1 rounded-full border border-line py-2.5 text-sm font-medium">Don’t record</button>
          <button disabled={busy} onClick={() => void run(() => clinicalService.respondToRecording(call.callId, true))} className="flex-1 rounded-full bg-ink py-2.5 text-sm font-medium text-white">Allow recording</button>
        </div>
      </div>
    );
  }

  if (state.status === 'PROCESSING') return <p className="text-sm text-neutral-300" role="status">Saving the recording to the consultation…</p>;
  if (state.status === 'SAVED') return <p className="text-sm text-neutral-300" role="status">Recording saved to the consultation.</p>;

  return (
    <button disabled={busy} onClick={() => void run(() => clinicalService.requestRecording(call.callId))} className={`${pill} bg-white/10 text-white hover:bg-white/20`}>
      <LuCircleDot aria-hidden className="text-red-400" /> {state.status === 'FAILED' ? 'Try recording again' : 'Record call'}
    </button>
  );
}
