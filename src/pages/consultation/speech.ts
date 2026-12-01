import { ApiError } from '../../api/errors';
import { encountersService } from '../../services/care.service';

export type Lang = 'en' | 'pcm' | 'yo' | 'ha' | 'ig';

/** BCP 47 tags for the device's own voices (used when SmartDoc's natural Nigerian voices are not switched on). */
const DEVICE_LANG: Record<Lang, string[]> = { en: ['en-NG', 'en-GB', 'en'], pcm: ['en-NG', 'en-GB', 'en'], yo: ['yo'], ha: ['ha'], ig: ['ig'] };

/** Markdown symbols read badly aloud. */
const plain = (s: string) =>
  s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_#>`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

let audio: HTMLAudioElement | null = null;

export function stopSpeaking() {
  audio?.pause();
  audio = null;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function deviceVoice(lang: Lang): SpeechSynthesisVoice | null | undefined {
  if (!('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  for (const tag of DEVICE_LANG[lang]) {
    const v = voices.find((x) => x.lang.toLowerCase().replace('_', '-').startsWith(tag.toLowerCase()));
    if (v) return v;
  }
  return null;
}

/** Neither SmartDoc nor the device has a voice for this language. */
export class NoVoiceError extends Error {}

/**
 * Read a reply aloud: SmartDoc's natural Nigerian voice when the server has one, otherwise the device's own voice.
 * Resolves when playback ends or is stopped.
 */
export async function speak(encounterId: string, messageId: string, text: string, lang: Lang): Promise<void> {
  stopSpeaking();
  try {
    const { url } = await encountersService.speech(encounterId, messageId);
    const el = new Audio(url);
    audio = el;
    await new Promise<void>((resolve, reject) => {
      el.onended = () => resolve();
      el.onpause = () => resolve();
      el.onerror = () => reject(new Error('Could not play the voice reply'));
      void el.play().catch(reject);
    });
    return;
  } catch (e) {
    if (!(e instanceof ApiError && e.code === 'SPEECH_UNAVAILABLE')) throw e;
  }
  const voice = deviceVoice(lang);
  // An English voice reading Yoruba, Hausa or Igbo would be unintelligible, so don't pretend.
  if (voice === undefined || (voice === null && lang !== 'en' && lang !== 'pcm')) throw new NoVoiceError();
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(plain(text));
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? 'en-NG';
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
  });
}

/** Voice-note format: AAC (MP4) first, because iPhones can't play WebM; then Opus for browsers that can't record AAC. */
export const RECORDING_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'];
export const extensionFor = (mime: string) => (mime.startsWith('audio/mp4') ? 'm4a' : mime.startsWith('audio/ogg') ? 'ogg' : 'webm');
