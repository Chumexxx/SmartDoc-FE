import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { IoArrowBack } from 'react-icons/io5';
import { LuPhone, LuVideo, LuPanelRight } from 'react-icons/lu';
import { HiOutlineSpeakerWave, HiOutlineSpeakerXMark } from 'react-icons/hi2';
import { type Message, type SendResult } from '../../types/api';
import { useMe } from '../../auth/AuthContext';
import { encountersService } from '../../services/care.service';
import { keys } from '../../hooks/keys';
import { useAcceptCase, useCloseConsultation, useEncounter, useMessages, usePayForConsultation, useRequestDoctor, useStartCall, useVoiceCapabilities } from '../../hooks/care';
import { useSocket } from '../../realtime/RealtimeContext';
import { Button, ErrorNote, PageLoader, StatusPill, TriagePill, naira, cx } from '../../ui';
import { openCall } from '../../components/CallLayer';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import { DoctorPanel } from './DoctorPanel';
import { ChatLanguage } from './ChatLanguage';
import { NoVoiceError, extensionFor, speak, stopSpeaking, type Lang } from './speech';

const VOICE_REPLIES_KEY = 'smartdoc.voiceReplies';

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
  const isPatient = me.role === 'PATIENT';
  // Patients who can't read comfortably can have every reply read aloud (remembered on this device).
  const [voiceReplies, setVoiceReplies] = useState(() => localStorage.getItem(VOICE_REPLIES_KEY) === '1');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const voice = useVoiceCapabilities();

  const encounter = useEncounter(id);
  const messages = useMessages(id);

  useEffect(() => () => stopSpeaking(), []);

  function toggleVoiceReplies() {
    const next = !voiceReplies;
    setVoiceReplies(next);
    localStorage.setItem(VOICE_REPLIES_KEY, next ? '1' : '0');
    if (!next) {
      stopSpeaking();
      setSpeakingId(null);
    }
  }

  function listen(m: Message) {
    if (!m.text) return;
    setSpeakingId(m.id);
    speak(id, m.id, m.text, (encounter.data?.language ?? 'en') as Lang)
      .catch((err: unknown) => toast.error(err instanceof NoVoiceError ? t('chat.noVoice') : err instanceof Error ? err.message : 'Could not play the reply'))
      .finally(() => setSpeakingId((cur) => (cur === m.id ? null : cur)));
  }

  function stopListening() {
    stopSpeaking();
    setSpeakingId(null);
  }

  const addMessage = (m: Message) =>
    qc.setQueryData<Message[]>(keys.messages(id), (old = []) => (old.some((x) => x.id === m.id) ? old : [...old, m]));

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
  useEffect(() => { if (messages.data?.length) void encountersService.markRead(id).catch(() => undefined); }, [id, messages.data?.length]);

  // Offline outbox: queued texts are retried with the same idempotency key, so nothing is duplicated.
  async function sendText(text: string, key = newKey()) {
    setPending((p) => (p.some((x) => x.key === key) ? p : [...p, { key, text }]));
    if (!navigator.onLine) return;
    if (!isDoctor) setAiThinking(encounter.data?.status === 'AI_INTAKE' || encounter.data?.status === 'AWAITING_DOCTOR');
    try {
      const res = await encountersService.sendText(id, text, key);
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
    if (isPatient && voiceReplies && res.aiMessage?.text) listen(res.aiMessage);
    if (res.emergency || res.triageLevel !== encounter.data?.triageLevel) void qc.invalidateQueries({ queryKey: keys.encounter(id) });
    void qc.invalidateQueries({ queryKey: keys.messages(id) });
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
    form.append('file', blob, kind === 'voice' ? `voice-note.${extensionFor(blob.type)}` : (blob as File).name || 'photo.jpg');
    if (!isDoctor) setAiThinking(true);
    try {
      afterSend(await encountersService.sendAttachment(id, form));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setAiThinking(false);
    }
  }

  const onError = (e: Error) => toast.error(e.message);
  const accept = useAcceptCase({ onError });
  const requestDoctor = useRequestDoctor(id, { onError });
  const pay = usePayForConsultation(id, { onSuccess: (p) => { if (p.authorizationUrl) window.location.href = p.authorizationUrl; }, onError });
  const close = useCloseConsultation(id, { onError });
  const startCall = useStartCall(id, { onSuccess: (c) => openCall(c), onError });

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
          {isPatient && e.status !== 'CLOSED' && <ChatLanguage encounterId={id} value={e.language} />}
          {isPatient && e.status !== 'CLOSED' && (
            <button
              onClick={toggleVoiceReplies}
              aria-pressed={voiceReplies}
              title={t('chat.voiceReplies')}
              className={cx('flex items-center gap-1.5 rounded-full px-3 py-2 text-sm', voiceReplies ? 'bg-black text-white' : 'hover:bg-surface')}
            >
              {voiceReplies ? <HiOutlineSpeakerWave aria-hidden className="text-lg" /> : <HiOutlineSpeakerXMark aria-hidden className="text-lg" />}
              <span className="hidden sm:inline">{t('chat.voiceReplies')}</span>
            </button>
          )}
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
          <MessageList
            messages={messages.data ?? []}
            meId={me.id}
            typing={typing}
            aiThinking={aiThinking}
            pending={pending}
            onListen={isPatient ? listen : undefined}
            onStop={stopListening}
            speakingId={speakingId}
          />
        </div>

        {/* Context-specific action bars */}
        {isPatient && e.status === 'AI_INTAKE' && voice.data && (
          <p className="px-4 pt-2 text-center text-xs text-muted sm:px-6">{voice.data.transcription ? t('chat.talkHint') : t('chat.talkHintNoStt')}</p>
        )}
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
            <Button loading={accept.isPending} onClick={() => accept.mutate(id)}>Accept case</Button>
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
