import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastContainer } from 'react-toastify';
import { Composer } from '../../src/pages/consultation/Composer';
import '../../src/i18n';

/** A stand-in for the browser recorder: records a fixed clip when stopped. */
class FakeRecorder {
  static isTypeSupported = (type: string) => type.startsWith('audio/webm');
  static last: FakeRecorder | null = null;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  mimeType: string;
  constructor(_stream: unknown, opts?: { mimeType?: string }) {
    this.mimeType = opts?.mimeType ?? '';
    FakeRecorder.last = this;
  }
  start() {}
  stop() {
    this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

const track = { stop: vi.fn() };
const getUserMedia = vi.fn();

beforeEach(() => {
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  getUserMedia.mockResolvedValue({ getTracks: () => [track] });
  track.stop.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(props: Partial<Parameters<typeof Composer>[0]> = {}) {
  const handlers = { onText: vi.fn(), onVoice: vi.fn(), onMedia: vi.fn(), onTyping: vi.fn() };
  const user = userEvent.setup();
  render(<><Composer {...handlers} {...props} /><ToastContainer /></>);
  return { user, ...handlers };
}

describe('the message composer', () => {
  it('sends typed text with Enter and clears the box', async () => {
    const { user, onText, onTyping } = setup();
    const box = screen.getByRole('textbox', { name: /describe how you feel/i });
    await user.type(box, '  I have a headache  {Enter}');
    expect(onText).toHaveBeenCalledWith('I have a headache');
    expect(box).toHaveValue('');
    expect(onTyping).toHaveBeenCalledWith(true);
    expect(onTyping).toHaveBeenLastCalledWith(false);
  });

  it('Shift+Enter makes a new line instead of sending', async () => {
    const { user, onText } = setup();
    await user.type(screen.getByRole('textbox'), 'line one{Shift>}{Enter}{/Shift}line two');
    expect(onText).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toHaveValue('line one\nline two');
  });

  it('records a voice note and sends it with its length', async () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { user, onVoice } = setup();
    await user.click(screen.getByRole('button', { name: /record a voice note/i }));
    expect(await screen.findByText(/recording/i)).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(FakeRecorder.last!.mimeType).toMatch(/^audio\/webm/);
    now += 4_000;
    await user.click(screen.getByRole('button', { name: /stop and send/i }));
    expect(onVoice).toHaveBeenCalledTimes(1);
    const [blob, seconds] = onVoice.mock.calls[0]!;
    expect(blob).toBeInstanceOf(Blob);
    expect(seconds).toBe(4);
    expect(track.stop).toHaveBeenCalled(); // the microphone is released
  });

  it('drops an accidental tap shorter than a second', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(5_000);
    const { user, onVoice } = setup();
    await user.click(screen.getByRole('button', { name: /record a voice note/i }));
    await user.click(await screen.findByRole('button', { name: /stop and send/i }));
    expect(onVoice).not.toHaveBeenCalled();
  });

  it('explains when the microphone is blocked', async () => {
    getUserMedia.mockRejectedValue(new Error('NotAllowedError'));
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /record a voice note/i }));
    expect(await screen.findByText(/allow microphone access/i)).toBeInTheDocument();
  });

  it('passes a chosen photo on', async () => {
    const { user, onMedia } = setup();
    const file = new File(['img'], 'rash.jpg', { type: 'image/jpeg' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, file);
    await waitFor(() => expect(onMedia).toHaveBeenCalledWith(file));
  });

  it('is fully disabled while the consultation is closed', () => {
    setup({ disabled: true });
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('button', { name: /record a voice note/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /send a photo/i })).toBeDisabled();
  });
});
