import { describe, expect, it } from 'vitest';
import { act, waitFor, within } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { encounter, me, message } from '../support/factories';
import { fakeSocket } from '../support/socket';

const patient = me('PATIENT', { id: 'p-1' });
const store: ReturnType<typeof message>[] = [];

/** A consultation screen with the given state and messages. */
function openChat(over: Parameters<typeof encounter>[0] = {}, messages = [message({ text: "Hello, I'm SmartDoc's assistant. Tell me what's bothering you." })]) {
  respond('get', '/api/v1/encounters/e-1', encounter(over));
  // Like the real server, the conversation grows as messages are sent.
  store.length = 0;
  store.push(...messages);
  respond('get', '/api/v1/encounters/e-1/messages', () => [...store]);
  respond('post', '/api/v1/encounters/e-1/read', { ok: true });
  respond('get', '/api/v1/encounters/voice', { transcription: true, speech: false });
  return renderApp('/app/consultations/e-1', { user: patient });
}

describe('chatting with the assistant', () => {
  it('shows the conversation and sends a message; the assistant’s reply appears', async () => {
    const { user, screen } = openChat();
    expect(await screen.findByText(/tell me what's bothering you/i)).toBeInTheDocument();
    const sent = respond('post', '/api/v1/encounters/e-1/messages', ({ body }) => {
      const mine = message({ senderType: 'PATIENT', senderId: 'p-1', text: (body as { text: string }).text });
      const reply = message({ text: 'How long have you had the headache?' });
      store.push(mine, reply);
      return { message: mine, aiMessage: reply, emergency: false, triageLevel: 'GREEN' };
    });
    await user.type(screen.getByPlaceholderText(/describe how you feel/i), 'I have a headache');
    await user.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText('How long have you had the headache?')).toBeInTheDocument();
    expect(sent[0]!.body).toMatchObject({ text: 'I have a headache' });
    expect((sent[0]!.body as { idempotencyKey: string }).idempotencyKey).toBeTruthy(); // safe to retry offline
  });

  it('an emergency shows the 112 banner straight away', async () => {
    const { screen } = openChat({ triageLevel: 'RED' });
    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent(/emergency/i);
    expect(within(banner).getByRole('link', { name: /call 112/i })).toHaveAttribute('href', 'tel:112');
  });

  it('there is no language selector in the chat: the assistant detects the language', async () => {
    const { screen } = openChat();
    await screen.findByText(/tell me what's bothering you/i);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText(/can’t type\? tap the microphone/i)).toBeInTheDocument();
  });

  it('the patient can ask for a doctor', async () => {
    const { user, screen } = openChat();
    const asked = respond('post', '/api/v1/encounters/e-1/request-doctor', { ok: true });
    await user.click(await screen.findByRole('button', { name: /talk to a doctor/i }));
    await waitFor(() => expect(asked).toHaveLength(1));
  });

  it('messages from the doctor arrive live', async () => {
    const { screen } = openChat({ status: 'WITH_DOCTOR', doctor: { id: 'd-1', firstName: 'Musa', lastName: 'Bello', role: 'DOCTOR' } as never });
    await screen.findByText(/tell me what's bothering you/i);
    await waitFor(() => expect(fakeSocket.listensTo('message:new')).toBe(true));
    act(() => fakeSocket.emitFromServer('message:new', message({ encounterId: 'e-1', senderType: 'DOCTOR', senderId: 'd-1', text: 'I am Dr Bello. How are you now?' })));
    expect(await screen.findByText('I am Dr Bello. How are you now?')).toBeInTheDocument();
  });

  it('a closed consultation says so and has no message box', async () => {
    const { screen } = openChat({ status: 'CLOSED', canMessage: false });
    expect(await screen.findByText(/this consultation is closed/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/describe how you feel/i)).not.toBeInTheDocument();
  });

  it('patients can have replies read aloud, and the choice is remembered', async () => {
    const { user, screen } = openChat();
    const toggle = await screen.findByRole('button', { name: /read replies aloud/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('smartdoc.voiceReplies')).toBe('1');
  });

  it('assistant replies have a Listen button', async () => {
    const { screen } = openChat();
    expect(await screen.findByRole('button', { name: /listen/i })).toBeInTheDocument();
  });

  it('a saved call recording plays inside the consultation', async () => {
    respond('get', '/api/v1/files/a-1/url', { url: 'http://api.test/api/v1/files/a-1/content?sig=x', expiresAt: '' });
    const { container, screen } = openChat({}, [
      message({ senderType: 'SYSTEM', type: 'VOICE_NOTE', text: 'Recording of the voice call (3 min)', attachment: { id: 'a-1', mimeType: 'audio/mp4', sizeBytes: 100, durationSec: 185 } }),
    ]);
    expect(await screen.findByText('Recording of the voice call (3 min)')).toBeInTheDocument();
    await waitFor(() => expect(container.querySelector('audio')).toHaveAttribute('src', 'http://api.test/api/v1/files/a-1/content?sig=x'));
  });
});
