import { describe, expect, it } from 'vitest';
import { waitFor, within } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { useGeneratedApi } from '../support/spec';
import { me, testPassword } from '../support/factories';

const admin = (verified = true) => me('HOSPITAL', { memberships: [{ hospitalId: 'h-1', hospitalName: 'Lagos General', role: 'ADMIN', hospitalVerified: verified }] });
const member = (over: object) => ({ userId: 'u-1', firstName: 'Musa', lastName: 'Bello', email: 'musa@test.ng', role: 'DOCTOR', active: true, you: false, joinedAt: '2026-11-01T09:00:00Z', leftAt: null, leftReason: null, doctor: { mdcnLicenseNumber: 'MDCN/1', specialty: null, verificationStatus: 'VERIFIED', onDuty: true }, ...over });

describe('hospital dashboard', () => {
  it('shows live numbers, highlighting emergencies', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/hospitals/:id/dashboard', { activeByTriage: { RED: 2, ORANGE: 1, YELLOW: 0, GREEN: 3 }, waitingForDoctor: 4, slaBreaches: 1, doctorsOnDuty: 3, doctorsTotal: 5, doctorsPendingVerification: 1, consentedPatients: 40, appointmentsToday: 6, recent: [] });
    const { screen } = renderApp('/app', { user: admin() });
    const stat = (await screen.findByText('Emergency (active)')).parentElement!;
    expect(stat).toHaveTextContent('2');
    expect(screen.getByText('3 / 5')).toBeInTheDocument();
  });
});

describe('inviting doctors', () => {
  it('a verified hospital sends an invitation', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/hospitals/:id/members', [member({ userId: 'me', role: 'ADMIN', you: true, doctor: null })]);
    respond('get', '/api/v1/hospitals/:id/invites', []);
    const sent = respond('post', '/api/v1/hospitals/:id/invites', { id: 'inv-1' }, 201);
    const { user, screen } = renderApp('/app/hospital/team', { user: admin() });
    await user.click(await screen.findByRole('tab', { name: /invitations/i }));
    await user.type(screen.getByLabelText('First name'), 'Musa');
    await user.type(screen.getByLabelText('Last name'), 'Bello');
    await user.type(screen.getByLabelText('Email'), 'musa@test.ng');
    await user.click(screen.getByRole('button', { name: /send invitation/i }));
    await waitFor(() => expect(sent[0]!.body).toMatchObject({ firstName: 'Musa', lastName: 'Bello', email: 'musa@test.ng', role: 'DOCTOR' }));
  });

  it('an unverified hospital is told invitations open after verification', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/hospitals/:id/members', []);
    respond('get', '/api/v1/hospitals/:id/invites', []);
    const { user, screen } = renderApp('/app/hospital/team', { user: admin(false) });
    await user.click(await screen.findByRole('tab', { name: /invitations/i }));
    expect(await screen.findByText(/invitations open once you're verified/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send invitation/i })).not.toBeInTheDocument();
  });
});

describe('managing doctors', () => {
  it('verifies a pending licence', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/hospitals/:id/members', [member({ doctor: { mdcnLicenseNumber: 'MDCN/9', specialty: null, verificationStatus: 'PENDING', onDuty: false } })]);
    respond('get', '/api/v1/hospitals/:id/invites', []);
    const decided = respond('post', '/api/v1/hospitals/:id/doctors/:userId/verification', { ok: true });
    const { user, screen } = renderApp('/app/hospital/team', { user: admin() });
    await user.click(await screen.findByRole('button', { name: /verify licence/i }));
    await waitFor(() => expect(decided[0]!.body).toEqual({ decision: 'VERIFIED' }));
  });

  it('removing a doctor needs a reason', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/hospitals/:id/members', [member({})]);
    respond('get', '/api/v1/hospitals/:id/invites', []);
    const revoked = respond('post', '/api/v1/hospitals/:id/members/:userId/revoke', { ok: true });
    const { user, screen } = renderApp('/app/hospital/team', { user: admin() });
    await user.click(await screen.findByRole('button', { name: /remove access/i }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getAllByRole('button').find((b) => /remove/i.test(b.textContent ?? '') && b.getAttribute('aria-label') !== 'Close')!;
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Reason'), 'No longer works here');
    await user.click(confirm);
    await waitFor(() => expect(revoked[0]!.body).toMatchObject({ reason: 'No longer works here' }));
  });
});

describe('closing a hospital', () => {
  it('needs the exact hospital name and the password, then signs out', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/hospitals/:id/members', []);
    respond('get', '/api/v1/hospitals/:id/invites', []);
    respond('get', '/api/v1/hospitals/:id', { id: 'h-1', name: 'Lagos General', consultationFeeKobo: 500000, verificationStatus: 'VERIFIED' });
    respond('get', '/api/v1/auth/mfa', { enabled: false, enabledAt: null, recoveryCodesLeft: 0, required: false, recommended: true });
    const closed = respond('post', '/api/v1/hospitals/:id/close', { ok: true, doctorsRemoved: 3, requeued: 1 });
    respond('post', '/api/v1/auth/logout', { ok: true });
    const { user, screen } = renderApp('/app/hospital/team', { user: admin() });
    await user.click(await screen.findByRole('tab', { name: /settings/i }));
    await user.click(await screen.findByRole('button', { name: /close hospital/i }));
    const dialog = await screen.findByRole('dialog', { name: /close hospital/i });
    const confirm = within(dialog).getAllByRole('button').at(-1)!;
    await user.type(within(dialog).getByLabelText(/type the hospital name/i), 'Wrong name');
    await user.type(within(dialog).getByLabelText(/your password/i), testPassword('confirm'));
    expect(confirm).toBeDisabled();
    await user.clear(within(dialog).getByLabelText(/type the hospital name/i));
    await user.type(within(dialog).getByLabelText(/type the hospital name/i), 'lagos general');
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(closed[0]!.body).toMatchObject({ confirmName: 'lagos general', password: testPassword('confirm') }));
    await waitFor(() => expect(window.location.pathname).not.toMatch(/^\/app/));
  });
});
