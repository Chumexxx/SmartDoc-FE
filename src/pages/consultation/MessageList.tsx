import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { filesService } from '../../services/files.service';
import { type Message } from '../../types/api';
import { HiOutlineSpeakerWave, HiOutlineStop } from 'react-icons/hi2';
import { cx } from '../../ui';

function Attachment({ m }: { m: Message }) {
  const [url, setUrl] = useState<string | null>(null);
  const { t } = useTranslation();
  useEffect(() => {
    if (m.attachment) void filesService.url(m.attachment.id).then(setUrl).catch(() => setUrl(null));
  }, [m.attachment]);
  if (!m.attachment) return null;
  if (!url) return <p className="text-xs opacity-70">{m.type === 'VOICE_NOTE' ? t('chat.voiceNote') : m.type === 'VIDEO' ? t('chat.video') : t('chat.photo')}…</p>;
  if (m.type === 'VOICE_NOTE') return <audio controls preload="none" src={url} className="w-60 max-w-full" />;
  // preload="metadata" shows the first frame and length without downloading the whole video on slow networks.
  if (m.type === 'VIDEO') return <video controls preload="metadata" playsInline src={url} className="max-h-80 w-72 max-w-full rounded-md bg-black" />;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={t('chat.photo')} className="max-h-64 rounded-md" /></a>;
}

interface ListenProps {
  /** Shown to patients: read an assistant or doctor reply aloud. */
  onListen?: (m: Message) => void;
  onStop?: () => void;
  speakingId?: string | null;
}

export function MessageList({ messages, meId, typing, aiThinking, pending, onListen, onStop, speakingId }: { messages: Message[]; meId: string; typing: boolean; aiThinking: boolean; pending: { key: string; text: string }[] } & ListenProps) {
  const { t } = useTranslation();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, aiThinking, typing, pending.length]);

  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:px-6" aria-live="polite">
      {messages.map((m) => {
        if (m.senderType === 'SYSTEM') {
          return (
            <div key={m.id} className="mx-auto flex max-w-md flex-col items-center gap-2 rounded-md bg-surface px-3 py-2 text-center text-xs text-muted">
              <p>{m.text}</p>
              {m.attachment && <Attachment m={m} />}
            </div>
          );
        }
        const mine = m.senderId === meId;
        return (
          <div key={m.id} className={cx('flex flex-col', mine ? 'items-end' : 'items-start')}>
            {!mine && <span className="mb-0.5 text-[11px] text-muted">{m.senderType === 'AI' ? t('chat.assistant') : m.senderType === 'DOCTOR' ? 'Doctor' : 'Patient'}</span>}
            <div className={cx('max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[70%]', mine ? 'rounded-br-sm bg-black text-white' : 'rounded-bl-sm bg-surface text-ink')}>
              {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
              <Attachment m={m} />
              {m.transcript && <p className="mt-1 text-xs italic opacity-80">“{m.transcript}”</p>}
            </div>
            {!mine && onListen && m.text && (m.senderType === 'AI' || m.senderType === 'DOCTOR') && (
              <button
                type="button"
                onClick={() => (speakingId === m.id ? onStop?.() : onListen(m))}
                className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted hover:bg-surface hover:text-ink"
              >
                {speakingId === m.id ? <HiOutlineStop aria-hidden /> : <HiOutlineSpeakerWave aria-hidden />}
                {speakingId === m.id ? t('chat.stopListening') : t('chat.listen')}
              </button>
            )}
            <span className="mt-0.5 text-[10px] text-muted">{new Date(m.createdAt).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}{mine && m.readAt ? ' · Read' : ''}</span>
          </div>
        );
      })}
      {pending.map((p) => (
        <div key={p.key} className="flex flex-col items-end opacity-60">
          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-black px-4 py-2.5 text-[15px] text-white sm:max-w-[70%]">{p.text}</div>
          <span className="mt-0.5 text-[10px] text-muted">Sending…</span>
        </div>
      ))}
      {(aiThinking || typing) && <div className="self-start rounded-2xl bg-surface px-4 py-2.5 text-sm text-muted"><span className="animate-pulse">{aiThinking ? t('chat.aiTyping') : 'Typing…'}</span></div>}
      <div ref={end} />
    </div>
  );
}
