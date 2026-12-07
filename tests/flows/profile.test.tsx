import { describe, expect, it } from 'vitest';
import { waitFor, within } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { useGeneratedApi } from '../support/spec';
import { me, testPassword } from '../support/factories';

const patient = me('PATIENT', { id: 'p-1' });
const doctor = me('DOCTOR', { id: 'd-1' });

describe('profile: account details', () => {
  it('saves a changed name', async () => {
    useGeneratedApi();
    const saved = respond('patch', '/api/v1/me', patient);
    const { user, screen } = renderApp('/app/profile', { user: patient });
    const first = await screen.findByLabelText(/first name/i);
    await user.clear(first);
    await user.type(first, 'Adaeze');
    await user.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(saved[0]!.body).toMatchObject({ firstName: 'Adaeze' }));
  });
});

describe('profile: medical history', () => {
  it('adds an allergy', async () => {
    useGeneratedApi();
    const added = respond('post', '/api/v1/me/patient-profile/allergies', { id: 'al-1', substance: 'Penicillin', reaction: null, severity: null }, 201);
    const { user, screen } = renderApp('/app/profile', { user: patient });
    await user.click(await screen.findByRole('tab', { name: /medical profile/i }));
    const allergies = (await screen.findByRole('heading', { name: 'Allergies' })).closest('div')!;
    await user.type(within(allergies).getAllByRole('textbox')[0]!, 'Penicillin');
    await user.click(within(allergies).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(added[0]!.body).toMatchObject({ substance: 'Penicillin' }));
  });
});

describe('profile: deleting an account', () => {
  it('explains the consequences and needs "DELETE" and the password', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/me/delete-account', { canDelete: true, blockedReason: null, needsSecondFactor: false, soleAdminOf: [], hospitals: [], openConsultations: 2 });
    const del = respond('post', '/api/v1/me/delete-account', { ok: true, hospitalsClosed: 0 });
    respond('post', '/api/v1/auth/logout', { ok: true });
    const { user, screen } = renderApp('/app/profile', { user: patient });
    await user.click(await screen.findByRole('tab', { name: /privacy/i }));
    await user.click(screen.getByRole('button', { name: /delete my account/i }));
    const dialog = await screen.findByRole('dialog', { name: /delete your account/i });
    expect(dialog).toHaveTextContent(/can't be undone/i);
    expect(dialog).toHaveTextContent(/2 open consultation/i);
    const confirm = within(dialog).getByRole('button', { name: /delete my account/i });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/type "delete"/i), 'DELETE');
    await user.type(within(dialog).getByLabelText(/your password/i), testPassword());
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(del[0]!.body).toMatchObject({ confirm: 'DELETE', password: testPassword() }));
    // Signed out and out of the app (the sign-in page or the homepage).
    await waitFor(() => expect(window.location.pathname).not.toMatch(/^\/app/));
  });

  it('says why when deletion is blocked', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/me/delete-account', { canDelete: false, blockedReason: 'Finish your open consultation with a doctor first.', needsSecondFactor: false, soleAdminOf: [], hospitals: [], openConsultations: 1 });
    const { user, screen } = renderApp('/app/profile', { user: patient });
    await user.click(await screen.findByRole('tab', { name: /privacy/i }));
    await user.click(screen.getByRole('button', { name: /delete my account/i }));
    const dialog = await screen.findByRole('dialog', { name: /delete your account/i });
    expect(await within(dialog).findByText('Finish your open consultation with a doctor first.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /delete my account/i })).not.toBeInTheDocument();
  });
});

describe('profile: security', () => {
  it('two-step verification off: offers to turn it on', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/auth/mfa', { enabled: false, enabledAt: null, recoveryCodesLeft: 0, required: false, recommended: false });
    respond('get', '/api/v1/auth/mfa', { enabled: false, enabledAt: null, recoveryCodesLeft: 0, required: false, recommended: false });
    const { user, screen } = renderApp('/app/profile', { user: patient });
    await user.click(await screen.findByRole('tab', { name: /security/i }));
    await user.click(await screen.findByRole('button', { name: /turn on two-step verification/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/mfa/setup'));
  });

  it('new recovery codes need the password and a current code, then show the codes', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/auth/mfa', { enabled: true, enabledAt: '2026-11-01T09:00:00Z', recoveryCodesLeft: 2, required: true, recommended: true });
    const codes = respond('post', '/api/v1/auth/mfa/recovery-codes', { recoveryCodes: ['AAAAA-11111', 'BBBBB-22222'] });
    const { user, screen } = renderApp('/app/profile', { user: doctor });
    await user.click(await screen.findByRole('tab', { name: /security/i }));
    expect(await screen.findByText(/2 of 10 recovery codes left/i)).toBeInTheDocument();
    expect(screen.getByText(/can't be turned off/i)).toBeInTheDocument(); // required for doctors
    await user.click(screen.getByRole('button', { name: /get new recovery codes/i }));
    const dialog = await screen.findByRole('dialog', { name: /new recovery codes/i });
    await user.type(within(dialog).getByLabelText(/your password/i), testPassword('confirm'));
    await user.type(within(dialog).getByLabelText(/code from your authenticator/i), '123456');
    await user.click(within(dialog).getByRole('button', { name: /create new codes/i }));
    expect(await screen.findByText('AAAAA-11111')).toBeInTheDocument();
    expect(codes[0]!.body).toEqual({ password: testPassword('confirm'), code: '123456' });
  });

  it('changes the password', async () => {
    useGeneratedApi();
    const changed = respond('post', '/api/v1/auth/password/change', { ok: true });
    const { user, screen } = renderApp('/app/profile', { user: patient });
    await user.click(await screen.findByRole('tab', { name: /security/i }));
    await user.type(await screen.findByLabelText(/current password/i), testPassword('old'));
    await user.type(screen.getByLabelText(/new password/i), testPassword('new'));
    const card = screen.getByRole('heading', { name: /change password/i }).closest('div')!;
    await user.click(within(card).getByRole('button', { name: /save/i }));
    await waitFor(() => expect(changed[0]!.body).toEqual({ currentPassword: testPassword('old'), newPassword: testPassword('new') }));
  });
});
