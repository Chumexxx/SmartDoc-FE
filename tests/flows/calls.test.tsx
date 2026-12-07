import { describe, expect, it, vi } from 'vitest';
import { act, waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { me } from '../support/factories';
import { fakeSocket } from '../support/socket';

// The LiveKit room needs real WebRTC; the call controls around it are what these tests cover.
vi.mock('../../src/components/CallRoom', () => ({ default: () => <div>[call room]</div> }));

const patient = me('PATIENT', { id: 'p-1' });
const credentials = (recording: object) => ({ callId: 'c-1', roomName: 'r', type: 'AUDIO', url: 'wss://lk', token: 't', recording: { callId: 'c-1', available: true, status: 'OFF', requestedById: null, ...recording } });

function homeData() {
  respond('get', '/api/v1/encounters', []);
  respond('get', '/api/v1/appointments', []);
  respond('get', '/api/v1/me/follow-ups', []);
}

async function answerIncomingCall(recording: object = {}) {
  homeData();
  respond('post', '/api/v1/clinical/calls/:id/join', credentials(recording));
  const view = renderApp('/app', { user: patient });
  await view.screen.findByRole('heading', { level: 1 });
  await waitFor(() => expect(fakeSocket.listensTo('call:incoming')).toBe(true));
  act(() => fakeSocket.emitFromServer('call:incoming', { callId: 'c-1', encounterId: 'e-1', type: 'AUDIO', from: { name: 'Dr Bello' } }));
  await view.user.click(await view.screen.findByRole('button', { name: /answer/i }));
  await view.screen.findByText('[call room]');
  return view;
}

describe('calls', () => {
  it('an incoming call rings; declining ends it', async () => {
    homeData();
    const ended = respond('post', '/api/v1/clinical/calls/:id/end', { ok: true });
    const { user, screen } = renderApp('/app', { user: patient });
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(fakeSocket.listensTo('call:incoming')).toBe(true));
    act(() => fakeSocket.emitFromServer('call:incoming', { callId: 'c-1', encounterId: 'e-1', type: 'VIDEO', from: { name: 'Dr Bello' } }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(/dr bello/i);
    await user.click(screen.getByRole('button', { name: /decline/i }));
    await waitFor(() => expect(ended[0]!.params.id).toBe('c-1'));
  });

  it('answering joins the call; ending it hangs up', async () => {
    const { user, screen } = await answerIncomingCall({ available: false });
    const ended = respond('post', '/api/v1/clinical/calls/:id/end', { ok: true });
    expect(screen.queryByRole('button', { name: /record call/i })).not.toBeInTheDocument(); // recording not set up
    await user.click(screen.getByRole('button', { name: /end call/i }));
    await waitFor(() => expect(ended).toHaveLength(1));
  });
});

describe('recording a call needs both people to agree', () => {
  it('asking shows "waiting for them"; nothing records until they agree', async () => {
    const { user, screen } = await answerIncomingCall();
    respond('post', '/api/v1/clinical/calls/:id/recording', { callId: 'c-1', available: true, status: 'REQUESTED', requestedById: 'p-1' });
    await user.click(screen.getByRole('button', { name: /record call/i }));
    expect(await screen.findByText(/waiting for them to agree/i)).toBeInTheDocument();
    act(() => fakeSocket.emitFromServer('call:recording', { callId: 'c-1', available: true, status: 'RECORDING', requestedById: 'p-1' }));
    expect(await screen.findByText('Recording')).toBeInTheDocument();
  });

  it('when the doctor asks, the patient sees what recording means and can allow it', async () => {
    const { user, screen } = await answerIncomingCall();
    act(() => fakeSocket.emitFromServer('call:recording', { callId: 'c-1', available: true, status: 'REQUESTED', requestedById: 'd-1' }));
    expect(await screen.findByRole('alertdialog', { name: /recording request/i })).toHaveTextContent(/saved encrypted in this consultation/i);
    const answer = respond('post', '/api/v1/clinical/calls/:id/recording/respond', { callId: 'c-1', available: true, status: 'RECORDING', requestedById: 'd-1' });
    await user.click(screen.getByRole('button', { name: /allow recording/i }));
    await waitFor(() => expect(answer[0]!.body).toEqual({ agree: true }));
    expect(await screen.findByRole('button', { name: /stop recording/i })).toBeInTheDocument();
  });

  it('either person can stop it; the recording is then saved', async () => {
    const { user, screen } = await answerIncomingCall({ status: 'RECORDING', requestedById: 'd-1' });
    const stop = respond('post', '/api/v1/clinical/calls/:id/recording/stop', { callId: 'c-1', available: true, status: 'PROCESSING', requestedById: 'd-1' });
    await user.click(screen.getByRole('button', { name: /stop recording/i }));
    expect(await screen.findByText(/saving the recording/i)).toBeInTheDocument();
    expect(stop).toHaveLength(1);
  });

  it('declining is respected, and the asker is told', async () => {
    const { screen } = await answerIncomingCall({ status: 'REQUESTED', requestedById: 'p-1' });
    act(() => fakeSocket.emitFromServer('call:recording', { callId: 'c-1', available: true, status: 'DECLINED', requestedById: 'p-1' }));
    expect(await screen.findByText(/chose not to record/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /record call/i })).toBeInTheDocument();
  });
});
