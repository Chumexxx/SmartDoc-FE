import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { IoArrowBack } from 'react-icons/io5';
import { LuPhone, LuVideo, LuPanelRight } from 'react-icons/lu';
import { api, unwrap, upload, type Message, type SendResult } from '../../api/client';
import { useMe } from '../../auth/AuthContext';
import { useSocket } from '../../realtime/RealtimeContext';
import { Button, ErrorNote, PageLoader, StatusPill, TriagePill, naira, cx } from '../../ui';
import { openCall } from '../../components/CallLayer';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import { DoctorPanel } from './DoctorPanel';

const newKey = (): string => crypto.randomUUID();

export default function Consultation() {
  const { id = '' } = useParams();
  const me = useMe();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const socket = useSocket();
  const [aiThinking, setAiThinking] = useState(false);
  const [typing, setTyping] = useState(false);
  const [pending, setPending] = useState<{ key: string; text: string }[]>([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [panelOpen, setPanelOpen] = useState(false);
  const isDoctor = me.role === 'DOCTOR';

  const encounter = useQuery({ queryKey: ['encounter', id], queryFn: async () => unwrap(await api.GET('/api/v1/encounters/{id}', { params: { path: { id } } })) });
  const messages = useQuery({ queryKey: ['messages', id], queryFn: async () => unwrap(await api.GET('/api/v1/encounters/{id}/messages', { params: { path: { id }, query: { limit: 200 } } })) });

  const addMessage = (m: Message) =>
    qc.setQueryData<Message[]>(['messages', id], (old = []) => (old.some((x) => x.id === m.id) ? old : [...old, m]));

  // Live updates for this consultation
  useEffect(() => {
    if (!socket) return;
    const join = () => socket.emit('encounter:join', { encounterId: id });
    join();
    socket.on('connect', join);
    const onMsg = (m: Message) => { if (m.encounterId === id) { addMessage(m); setTyping(false); } };
    const onTyping = (e: { encounterId: string; userId: string; typing: boolean }) => { if (e.encounterId === id && e.userId !== me.id) setTyping(e.typing); };
    socket.on('message:new', onMsg);
    socket.on('typing', onTyping);
    return () => {
      socket.emit('encounter:leave', { encounterId: id });
      socket.off('connect', join);
      socket.off('message:new', onMsg);
      socket.off('typing', onTyping);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, id, me.id]);

  // Mark as read when opened / when new messages arrive
  useEffect(() => { if (messages.data?.length) void api.POST('/api/v1/encounters/{id}/read', { params: { path: { id } } }); }, [id, messages.data?.length]);

  // Offline outbox: queued texts are retried with the same idempotency key, so nothing is duplicated.
  async function sendText(text: string, key = newKey()) {
    setPending((p) => (p.some((x) => x.key === key) ? p : [...p, { key, text }]));
    if (!navigator.onLine) return;
    if (!isDoctor) setAiThinking(encounter.data?.status === 'AI_INTAKE' || encounter.data?.status === 'AWAITING_DOCTOR');
    try {
      const res = unwrap(await api.POST('/api/v1/encounters/{id}/messages', { params: { path: { id } }, body: { text, idempotencyKey: key } }));
      afterSend(res);
      setPending((p) => p.filter((x) => x.key !== key));
    } catch (e) {
      if (navigator.onLine) {
        setPending((p) => p.filter((x) => x.key !== key));
        toast.error(e instanceof Error ? e.message : 'Message not sent');
      }
    } finally {
      setAiThinking(false);
    }
  }

  useEffect(() => {
    const on = () => { setOnline(true); pending.forEach((p) => void sendText(p.text, p.key)); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  });

  function afterSend(res: SendResult) {
    addMessage(res.message);
    if (res.aiMessage) addMessage(res.aiMessage);
    if (res.emergency || res.triageLevel !== encounter.data?.triageLevel) void qc.invalidateQueries({ queryKey: ['encounter', id] });
    void qc.invalidateQueries({ queryKey: ['messages', id] });
  }

  async function sendFile(kind: 'voice' | 'image' | 'video', blob: Blob, durationSec?: number) {
    const limitMb = kind === 'video' ? 50 : 15;
    if (blob.size > limitMb * 1024 * 1024) {
      toast.error(`That file is too large (max ${limitMb} MB).`);
      return;
    }
    const form = new FormData();
    form.append('kind', kind);
    form.append('idempotencyKey', newKey());
    if (durationSec) form.append('durationSec', String(durationSec));
    form.append('file', blob, kind === 'voice' ? 'voice-note.webm' : (blob as File).name || 'photo.jpg');
    if (!isDoctor) setAiThinking(true);
    try {
      afterSend(await upload<SendResult>(`/api/v1/encounters/${id}/attachments`, form));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setAiThinking(false);
    }
  }

  const accept = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/clinical/encounters/{id}/accept', { params: { path: { id } } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['encounter', id] }); void qc.invalidateQueries({ queryKey: ['queue'] }); },
    onError: (e) => toast.error(e.message),
  });
  const requestDoctor = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/encounters/{id}/request-doctor', { params: { path: { id } } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['encounter', id] }),
    onError: (e) => toast.error(e.message),
  });
  const pay = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/payments/encounters/{id}', { params: { path: { id } }, body: { callbackUrl: `${window.location.origin}/payments/return` } })),
    onSuccess: (p) => { if (p.authorizationUrl) window.location.href = p.authorizationUrl; },
    onError: (e) => toast.error(e.message),
  });
  const close = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/encounters/{id}/close', { params: { path: { id } }, body: {} })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['encounter', id] }),
  });
  const startCall = useMutation({
    mutationFn: async (type: 'AUDIO' | 'VIDEO') => unwrap(await api.POST('/api/v1/clinical/encounters/{id}/calls', { params: { path: { id } }, body: { type } })),
    onSuccess: (c) => openCall(c),
    onError: (e) => toast.error(e.message),
  });

  if (encounter.isLoading || messages.isLoading) return <PageLoader />;
  if (encounter.error || !encounter.data) return <div className="p-6"><ErrorNote error={encounter.error ?? new Error('Not found')} /></div>;
  const e = encounter.data;
  const isParticipant = e.patient.id === me.id || e.doctor?.id === me.id;
  const waitingForMe = isDoctor && !e.doctor && e.status === 'AWAITING_DOCTOR';
  const canCall = e.status === 'WITH_DOCTOR' && isParticipant;
  const showPanel = me.role !== 'PATIENT';

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-line px-3 py-3 sm:px-6">
          <button onClick={() => navigate(-1)} className="text-xl md:hidden" aria-label={t('common.back')}><IoArrowBack /></button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-semibold">{isDoctor || me.role !== 'PATIENT' ? `${e.patient.firstName} ${e.patient.lastName}` : e.doctor ? `Dr ${e.doctor.firstName} ${e.doctor.lastName}` : e.title}</h1>
            <div className="mt-0.5 flex flex-wrap gap-1.5"><StatusPill status={e.status} /><TriagePill level={e.triageLevel} /></div>
          </div>
          {canCall && (
            <>
              <button onClick={() => startCall.mutate('AUDIO')} className="rounded-full p-2 text-xl hover:bg-surface" aria-label={t('chat.voiceCall')}><LuPhone /></button>
              <button onClick={() => startCall.mutate('VIDEO')} className="rounded-full p-2 text-xl hover:bg-surface" aria-label={t('chat.videoCall')}><LuVideo /></button>
            </>
          )}
          {showPanel && <button onClick={() => setPanelOpen((o) => !o)} className="rounded-full p-2 text-xl hover:bg-surface lg:hidden" aria-label="Case details"><LuPanelRight /></button>}
        </header>

        {e.triageLevel === 'RED' && e.status !== 'CLOSED' && me.role === 'PATIENT' && (
          <div className="flex flex-wrap items-center gap-3 bg-red-600 px-4 py-3 text-white sm:px-6" role="alert">
            <div className="flex-1"><p className="font-semibold">{t('chat.emergencyTitle')}</p><p className="text-sm">{t('chat.emergencyBody')}</p></div>
            <a href="tel:112" className="rounded-md bg-white px-4 py-2 font-semibold text-red-700">{t('chat.call112')}</a>
          </div>
        )}
        {!online && <div className="bg-yellow-50 px-4 py-2 text-sm text-yellow-800">{t('chat.offline')}</div>}

        <div className="min-h-0 flex-1 overflow-y-auto">
          <MessageList messages={messages.data ?? []} meId={me.id} typing={typing} aiThinking={aiThinking} pending={pending} />
        </div>

        {/* Context-specific action bars */}
        {me.role === 'PATIENT' && e.status === 'AI_INTAKE' && (
          <div className="flex justify-center px-4 pt-2"><Button variant="secondary" className="text-xs" loading={requestDoctor.isPending} onClick={() => requestDoctor.mutate()}>{t('chat.askDoctor')}</Button></div>
        )}
        {me.role === 'PATIENT' && e.status === 'AWAITING_DOCTOR' && <p className="px-4 pt-2 text-center text-xs text-muted">{t('chat.waitingDoctor')}</p>}
        {me.role === 'PATIENT' && e.status === 'AWAITING_PAYMENT' && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3 sm:px-6">
            <p className="text-sm font-medium">{t('chat.payToStart', { amount: naira(e.feeKobo ?? 0).slice(1) })}</p>
            <Button loading={pay.isPending} onClick={() => pay.mutate()}>{t('chat.pay')}</Button>
          </div>
        )}
        {waitingForMe && (
          <div className="flex items-center justify-between gap-3 bg-surface px-4 py-3 sm:px-6">
            <p className="text-sm">This patient is waiting for a doctor.</p>
            <Button loading={accept.isPending} onClick={() => accept.mutate()}>Accept case</Button>
          </div>
        )}
        {e.status === 'CLOSED' && <p className="py-3 text-center text-sm text-muted">{t('chat.closed')}</p>}

        {isParticipant && e.canMessage && (
          <Composer
            onText={(text) => void sendText(text)}
            onVoice={(blob, d) => void sendFile('voice', blob, d)}
            onMedia={(f) => void sendFile(f.type.startsWith('video/') ? 'video' : 'image', f)}
            onTyping={(typing) => socket?.emit('typing', { encounterId: id, typing })}
            placeholder={isDoctor ? 'Write a message to the patient…' : undefined}
          />
        )}
        {isParticipant && e.status !== 'CLOSED' && (
          <div className="flex justify-center bg-white pb-2"><button className="text-xs text-muted underline" onClick={() => { if (confirm(t('chat.confirmEnd'))) close.mutate(); }}>{t('chat.endConsultation')}</button></div>
        )}
      </div>

      {showPanel && (
        <div className={cx('fixed inset-y-0 right-0 z-40 w-full max-w-sm bg-white shadow-2xl transition-transform lg:static lg:z-auto lg:w-96 lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none', panelOpen ? 'translate-x-0' : 'translate-x-full')}>
          <button className="absolute top-3 right-3 text-2xl lg:hidden" onClick={() => setPanelOpen(false)} aria-label="Close">×</button>
          <div className="h-full overflow-y-auto"><DoctorPanel encounter={e} /></div>
        </div>
      )}
    </div>
  );
}
