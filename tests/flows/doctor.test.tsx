import { describe, expect, it } from 'vitest';
import { waitFor, within } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { useGeneratedApi } from '../support/spec';
import { encounter, me, message } from '../support/factories';

const doctor = me('DOCTOR', { id: 'd-1' });
const queueItem = (over: object) => ({ encounterId: 'e-1', handoffId: 'h-1', triageLevel: 'RED', slaDeadline: '2026-12-01T09:02:00Z', overdue: true, escalationCount: 1, waitingSince: '2026-12-01T08:55:00Z', chiefComplaint: 'Chest pain', title: 'Chest pain', language: 'pcm', patient: { firstName: 'Ada', ageYears: 34, sex: 'FEMALE' }, targetedToMyHospital: true, ...over });

describe('the doctor queue', () => {
  it('shows urgency, overdue cases and the patient’s language, and accepts a case', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/clinical/queue', [queueItem({})]);
    respond('get', '/api/v1/encounters', []);
    const accepted = respond('post', '/api/v1/clinical/encounters/:id/accept', encounter({ id: 'e-1', status: 'WITH_DOCTOR' }));
    const { user, screen } = renderApp('/app', { user: doctor });
    expect(await screen.findByText('Ada, 34 · female')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText(/PCM/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(accepted[0]!.params.id).toBe('e-1'));
  });

  it('going on and off duty', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/clinical/queue', []);
    const duty = respond('post', '/api/v1/doctors/me/duty', { ok: true });
    const { user, screen } = renderApp('/app', { user: me('DOCTOR', { doctor: { mdcnLicenseNumber: 'MDCN/1', specialty: null, verificationStatus: 'VERIFIED', onDuty: false } }) });
    await user.click(await screen.findByRole('button', { name: /go on duty/i }));
    await waitFor(() => expect(duty[0]!.body).toEqual({ onDuty: true }));
  });
});

describe('the case panel', () => {
  function openCase() {
    useGeneratedApi();
    respond('get', '/api/v1/encounters/e-1', encounter({ status: 'WITH_DOCTOR', doctor: { id: 'd-1', firstName: 'Musa', lastName: 'Bello', role: 'DOCTOR' } as never }));
    respond('get', '/api/v1/encounters/e-1/messages', [message({ senderType: 'PATIENT', senderId: 'p-1', text: 'My chest hurts' })]);
    respond('get', '/api/v1/clinical/encounters/:id/prescriptions', []);
    respond('get', '/api/v1/clinical/encounters/:id/follow-ups', []);
    return renderApp('/app/consultations/e-1', { user: doctor });
  }

  it('issues a prescription with a dose-reminder schedule', async () => {
    const { user, screen } = openCase();
    const issued = respond('post', '/api/v1/clinical/encounters/:id/prescriptions', { id: 'rx-1', encounterId: 'e-1', items: [], issuedAt: '2026-12-01T09:00:00Z', revokedAt: null, remindersEnabled: true }, 201);
    const panel = within((await screen.findByRole('heading', { name: 'Prescriptions' })).closest('section')!);
    await user.click(panel.getByRole('button', { name: 'New' }));
    const dialog = within(await screen.findByRole('dialog', { name: /new prescription/i }));
    await user.type(dialog.getByLabelText('Drug'), 'Amoxicillin');
    await user.type(dialog.getByLabelText('Dose'), '1 capsule');
    await user.type(dialog.getByLabelText('Frequency'), 'three times daily');
    await user.type(dialog.getByLabelText('Days'), '5');
    await user.selectOptions(dialog.getByLabelText('Reminders'), '3');
    await user.click(dialog.getByRole('button', { name: /issue prescription/i }));
    await waitFor(() => expect(issued[0]!.body).toMatchObject({ items: [{ drugName: 'Amoxicillin', dose: '1 capsule', frequency: 'three times daily', durationDays: 5, timesPerDay: 3 }] }));
  });

  it('reminders are only scheduled when the number of days is given', async () => {
    const { user, screen } = openCase();
    const issued = respond('post', '/api/v1/clinical/encounters/:id/prescriptions', { id: 'rx-1' }, 201);
    const panel = within((await screen.findByRole('heading', { name: 'Prescriptions' })).closest('section')!);
    await user.click(panel.getByRole('button', { name: 'New' }));
    const dialog = within(await screen.findByRole('dialog', { name: /new prescription/i }));
    await user.type(dialog.getByLabelText('Drug'), 'Paracetamol');
    await user.type(dialog.getByLabelText('Dose'), '2 tablets');
    await user.type(dialog.getByLabelText('Frequency'), 'when needed');
    await user.selectOptions(dialog.getByLabelText('Reminders'), '2');
    expect(dialog.getByText(/add the number of days/i)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: /issue prescription/i }));
    await waitFor(() => expect((issued[0]!.body as { items: { timesPerDay?: number }[] }).items[0]!.timesPerDay).toBeUndefined());
  });

  it('schedules a follow-up check-in', async () => {
    const { user, screen } = openCase();
    const scheduled = respond('post', '/api/v1/clinical/encounters/:id/follow-ups', { id: 'f-1', encounterId: 'e-1', dueAt: '2026-12-08T09:00:00Z', note: 'Check the fever', status: 'SCHEDULED', sentAt: null, respondedAt: null, followUpEncounterId: null }, 201);
    const section = within((await screen.findByRole('heading', { name: /follow-up check-in/i })).closest('section')!);
    await user.selectOptions(section.getByRole('combobox'), '7');
    await user.type(section.getByPlaceholderText(/note for the patient/i), 'Check the fever');
    await user.click(section.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(scheduled[0]!.body).toEqual({ afterDays: 7, note: 'Check the fever' }));
  });

  it('changes the triage level with a reason', async () => {
    const { user, screen } = openCase();
    const triage = respond('post', '/api/v1/clinical/encounters/:id/triage', { ok: true });
    const section = within((await screen.findByRole('heading', { name: 'Triage' })).closest('section')!);
    await user.click(section.getByRole('button', { name: 'Change' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.selectOptions(dialog.getByLabelText('Level'), 'ORANGE');
    await user.type(dialog.getByLabelText('Reason'), 'Pain is worse on exertion');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(triage[0]!.body).toEqual({ level: 'ORANGE', rationale: 'Pain is worse on exertion' }));
  });
});
