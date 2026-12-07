import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NoVoiceError, RECORDING_TYPES, extensionFor, speak, stopSpeaking } from '../../src/pages/consultation/speech';
import { apiError, respond } from '../support/server';

/** A fake <audio> element that "plays" and finishes straight away. */
class FakeAudio {
  static last: FakeAudio | null = null;
  onended: (() => void) | null = null;
  onpause: (() => void) | null = null;
  onerror: (() => void) | null = null;
  paused = false;
  constructor(public src: string) {
    FakeAudio.last = this;
  }
  play() {
    setTimeout(() => this.onended?.(), 0);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

function fakeSpeechSynthesis(voices: { lang: string; name: string }[]) {
  const spoken: { text: string; lang: string }[] = [];
  const synth = {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: (u: { text: string; lang: string; onend?: () => void }) => {
      spoken.push({ text: u.text, lang: u.lang });
      setTimeout(() => u.onend?.(), 0);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  vi.stubGlobal('SpeechSynthesisUtterance', function (this: Record<string, unknown>, text: string) {
    this.text = text;
  });
  return spoken;
}

beforeEach(() => {
  vi.stubGlobal('Audio', FakeAudio);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
});

describe('recording formats', () => {
  it('prefers AAC (MP4) so voice notes play on iPhones, then Opus', () => {
    expect(RECORDING_TYPES[0]).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(extensionFor('audio/mp4;codecs=mp4a.40.2')).toBe('m4a');
    expect(extensionFor('audio/ogg;codecs=opus')).toBe('ogg');
    expect(extensionFor('audio/webm;codecs=opus')).toBe('webm');
  });
});

describe('reading replies aloud', () => {
  it("plays SmartDoc's natural voice when the server has one", async () => {
    respond('post', '/api/v1/encounters/:id/messages/:messageId/speech', { url: 'http://api.test/files/a/content?sig=x', expiresAt: '' });
    await speak('e-1', 'm-1', 'Drink water', 'yo');
    expect(FakeAudio.last?.src).toBe('http://api.test/files/a/content?sig=x');
  });

  it("falls back to the device's voice when the server has none", async () => {
    respond('post', '/api/v1/encounters/:id/messages/:messageId/speech', apiError('No voice', 'SPEECH_UNAVAILABLE'), 503);
    const spoken = fakeSpeechSynthesis([{ lang: 'en-NG', name: 'Nigerian English' }]);
    await speak('e-1', 'm-1', '**Drink** plenty of [water](https://x)', 'en');
    expect(spoken).toEqual([{ text: 'Drink plenty of water', lang: 'en-NG' }]);
  });

  it("refuses rather than read Yoruba with an English voice", async () => {
    respond('post', '/api/v1/encounters/:id/messages/:messageId/speech', apiError('No voice', 'SPEECH_UNAVAILABLE'), 503);
    fakeSpeechSynthesis([{ lang: 'en-GB', name: 'English' }]);
    await expect(speak('e-1', 'm-1', 'Mu omi', 'yo')).rejects.toBeInstanceOf(NoVoiceError);
  });

  it('other server errors are passed on, and stopping pauses playback', async () => {
    respond('post', '/api/v1/encounters/:id/messages/:messageId/speech', apiError('Forbidden', 'FORBIDDEN'), 403);
    await expect(speak('e-1', 'm-1', 'x', 'en')).rejects.toThrow('Forbidden');
    stopSpeaking();
  });
});
