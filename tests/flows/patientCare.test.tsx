import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { encounter, me, message } from '../support/factories';

const patient = me('PATIENT', { id: 'p-1' });
const iso = (minutesFromNow: number) => new Date(Date.now() + minutesFromNow * 60_000).toISOString();

const medicines = (over: { remindersEnabled?: boolean } = {}) => [
  {
    prescriptionId: 'rx-1',
    doctor: 'Dr Musa Bello',
    issuedAt: iso(-600),
    remindersEnabled: over.remindersEnabled ?? true,
    adherence: { due: 2, taken: 1 },
    items: [
      {
        id: 'it-1',
        name: 'Amoxicillin 500mg, 1 capsule',
        instructions: 'After food',
        timesPerDay: 3,
        doses: [
          { id: 'd-taken', dueAt: iso(-300), takenAt: iso(-290) },
          { id: 'd-due', dueAt: iso(-10), takenAt: null },
          { id: 'd-later', dueAt: iso(240), takenAt: null },
        ],
        remaining: 7,
      },
    ],
  },
];

describe('the patient home', () => {
  it('starts a health check and opens the new consultation', async () => {
    respond('get', '/api/v1/encounters', []);
    respond('get', '/api/v1/appointments', []);
    respond('get', '/api/v1/me/follow-ups', []);
    const started = respond('post', '/api/v1/encounters', encounter({ id: 'e-new' }), 201);
    respond('get', '/api/v1/encounters/e-new', encounter({ id: 'e-new' }));
    respond('get', '/api/v1/encounters/e-new/messages', [message({ encounterId: 'e-new' })]);
    respond('post', '/api/v1/encounters/e-new/read', { ok: true });
    respond('get', '/api/v1/encounters/voice', { transcription: false, speech: false });
    const { user, screen } = renderApp('/app', { user: patient });
    await user.click(await screen.findByRole('button', { name: /start now/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/app/consultations/e-new'));
    expect(started[0]!.body).toEqual({ channel: 'WEB', language: 'en' });
  });

  it("shows a doctor's check-in waiting for an answer", async () => {
    respond('get', '/api/v1/encounters', []);
    respond('get', '/api/v1/appointments', []);
    respond('get', '/api/v1/me/follow-ups', [{ id: 'f-1', encounterId: 'e-1', dueAt: iso(-60), note: 'Check the fever has gone', status: 'SENT', sentAt: iso(-60), respondedAt: null, followUpEncounterId: null }]);
    const { screen } = renderApp('/app', { user: patient });
    expect(await screen.findByText(/your doctor asked how you're feeling/i)).toBeInTheDocument();
    expect(screen.getByText('Check the fever has gone')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /answer/i })).toHaveAttribute('href', '/app/check-ins/f-1');
  });
});

describe('medicines and dose reminders', () => {
  it('lists doses, ticks one off, and shows progress', async () => {
    respond('get', '/api/v1/me/medicines', medicines());
    const taken = respond('post', '/api/v1/me/medicines/reminders/:id/taken', { ok: true });
    const { user, screen } = renderApp('/app/medicines', { user: patient });
    expect(await screen.findByText('Amoxicillin 500mg, 1 capsule')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /1 of 2 doses taken/i.test(el.textContent ?? ''))).toBeInTheDocument();
    expect(screen.getByText(/7 doses left/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /i took it/i }));
    await waitFor(() => expect(taken[0]!.params.id).toBe('d-due'));
  });

  it('turns reminders off for a prescription', async () => {
    respond('get', '/api/v1/me/medicines', medicines());
    const set = respond('post', '/api/v1/me/prescriptions/:id/reminders', { ok: true, enabled: false });
    const { user, screen } = renderApp('/app/medicines', { user: patient });
    await user.click(await screen.findByRole('button', { name: /reminders on/i }));
    await waitFor(() => expect(set[0]!.body).toEqual({ enabled: false }));
    expect(set[0]!.params.id).toBe('rx-1');
  });

  it('explains what to expect when there are no reminders yet', async () => {
    respond('get', '/api/v1/me/medicines', []);
    const { screen } = renderApp('/app/medicines', { user: patient });
    expect(await screen.findByText(/no reminders yet/i)).toBeInTheDocument();
  });
});

describe('answering a check-in', () => {
  const waiting = [{ id: 'f-1', encounterId: 'e-1', dueAt: iso(-60), note: null, status: 'SENT', sentAt: iso(-60), respondedAt: null, followUpEncounterId: null }];

  it('"Better" tells the doctor and returns home', async () => {
    respond('get', '/api/v1/me/follow-ups', waiting);
    const answer = respond('post', '/api/v1/me/follow-ups/:id/respond', { status: 'BETTER', encounterId: null });
    respond('get', '/api/v1/encounters', []);
    respond('get', '/api/v1/appointments', []);
    const { user, screen } = renderApp('/app/check-ins/f-1', { user: patient });
    await user.click(await screen.findByRole('button', { name: 'Better' }));
    await user.click(screen.getByRole('button', { name: /send/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/app'));
    expect(answer[0]!.body).toEqual({ feeling: 'BETTER', channel: 'WEB' });
  });

  it('"Worse" shows the emergency line and opens the new consultation', async () => {
    respond('get', '/api/v1/me/follow-ups', waiting);
    const answer = respond('post', '/api/v1/me/follow-ups/:id/respond', { status: 'WORSE', encounterId: 'e-2' });
    respond('get', '/api/v1/encounters/e-2', encounter({ id: 'e-2' }));
    respond('get', '/api/v1/encounters/e-2/messages', [message({ encounterId: 'e-2' })]);
    respond('post', '/api/v1/encounters/e-2/read', { ok: true });
    respond('get', '/api/v1/encounters/voice', { transcription: false, speech: false });
    const { user, screen } = renderApp('/app/check-ins/f-1', { user: patient });
    await user.click(await screen.findByRole('button', { name: 'Worse' }));
    expect(screen.getByText(/call 112/i)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox'), 'The fever is back');
    await user.click(screen.getByRole('button', { name: /send/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/app/consultations/e-2'));
    expect(answer[0]!.body).toEqual({ feeling: 'WORSE', note: 'The fever is back', channel: 'WEB' });
  });

  it('an answered check-in says so', async () => {
    respond('get', '/api/v1/me/follow-ups', []);
    const { screen } = renderApp('/app/check-ins/f-1', { user: patient });
    expect(await screen.findByText(/already been answered/i)).toBeInTheDocument();
  });
});
