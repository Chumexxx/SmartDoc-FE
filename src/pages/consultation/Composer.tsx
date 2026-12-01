import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { FaMicrophone, FaStop } from 'react-icons/fa';
import { MdAttachFile } from 'react-icons/md';
import { IoSend } from 'react-icons/io5';
import { cx } from '../../ui';
import { RECORDING_TYPES } from './speech';

interface Props {
  disabled?: boolean;
  onText: (text: string) => void;
  onVoice: (blob: Blob, durationSec: number) => void;
  /** A photo or video chosen from the device (or captured). */
  onMedia: (file: File) => void;
  onTyping?: (typing: boolean) => void;
  placeholder?: string;
}

/** Text box with voice-note recording (MediaRecorder) and photo upload. */
export function Composer({ disabled, onText, onVoice, onMedia, onTyping, placeholder }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds(Math.round((Date.now() - started.current) / 1000)), 500);
    return () => clearInterval(id);
  }, [recording]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = RECORDING_TYPES.find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const dur = Math.round((Date.now() - started.current) / 1000);
        if (dur >= 1) onVoice(new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' }), dur);
      };
      rec.start();
      recorder.current = rec;
      started.current = Date.now();
      setSeconds(0);
      setRecording(true);
    } catch {
      toast.error(t('chat.micDenied'));
    }
  }

  function stopRecording() {
    recorder.current?.stop();
    setRecording(false);
  }

  // Hard stop at 5 minutes (server limit is 10).
  useEffect(() => { if (seconds >= 300) stopRecording(); }, [seconds]);

  function submit() {
    const v = text.trim();
    if (!v) return;
    onText(v);
    setText('');
    onTyping?.(false);
  }

  return (
    <div className="pb-safe border-t border-line bg-white px-3 pt-3 sm:px-6">
      <div className="flex items-end gap-2">
        <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onMedia(f); e.target.value = ''; }} />
        <button type="button" disabled={disabled || recording} onClick={() => fileRef.current?.click()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl text-muted hover:bg-surface disabled:opacity-40" aria-label={t('chat.attachPhoto')}><MdAttachFile /></button>
        {recording ? (
          <div className="flex h-11 flex-1 items-center gap-2 rounded-full bg-red-50 px-4 text-sm text-red-700">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />{t('chat.recording')} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </div>
        ) : (
          <textarea
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(e) => {
              setText(e.target.value);
              onTyping?.(true);
              clearTimeout(typingTimer.current);
              typingTimer.current = setTimeout(() => onTyping?.(false), 2000);
            }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={placeholder ?? t('chat.placeholder')}
            className="max-h-40 min-h-11 flex-1 resize-none rounded-3xl border border-line bg-surface px-4 py-2.5 text-base outline-none focus:border-black sm:text-sm"
            aria-label={placeholder ?? t('chat.placeholder')}
          />
        )}
        {text.trim() && !recording ? (
          <button type="button" onClick={submit} disabled={disabled} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black text-white" aria-label={t('common.send')}><IoSend /></button>
        ) : (
          <button type="button" disabled={disabled} onClick={recording ? stopRecording : startRecording} className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40', recording ? 'bg-red-600' : 'bg-black')} aria-label={recording ? t('chat.stopRecording') : t('chat.record')}>
            {recording ? <FaStop /> : <FaMicrophone />}
          </button>
        )}
      </div>
    </div>
  );
}
