import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { testPassword } from '../support/factories';
import { renderApp } from '../support/render';
import { apiError, respond } from '../support/server';

describe('passwords', () => {
  it('forgot password: sends a code and moves on to reset', async () => {
    const asked = respond('post', '/api/v1/auth/password/forgot', { message: 'If the account exists, we sent a code.' });
    const { user, screen } = renderApp('/forgot-password');
    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.click(screen.getByRole('button', { name: /send code/i }));
    await waitFor(() => expect(asked[0]!.body).toEqual({ email: 'ada@test.ng' }));
    await waitFor(() => expect(window.location.pathname).toBe('/reset-password'));
  });

  it('reset password: shows a wrong code next to the code field', async () => {
    respond('post', '/api/v1/auth/password/reset', apiError('Some fields are invalid', 'VALIDATION_ERROR', [{ path: 'code', message: 'That code is incorrect.' }]), 400);
    const { user, screen } = renderApp('/reset-password');
    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^code/i), '000000');
    await user.type(screen.getByLabelText(/new password/i), testPassword('new'));
    await user.click(screen.getByRole('button', { name: /reset|save|change/i }));
    expect(await screen.findByText('That code is incorrect.')).toBeInTheDocument();
  });
});

describe('verifying an email', () => {
  it('enters the code, then is sent to sign in', async () => {
    const verified = respond('post', '/api/v1/auth/verify-email', { ok: true });
    const { user, screen } = renderApp('/verify-email');
    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify/i }));
    await waitFor(() => expect(verified[0]!.body).toEqual({ email: 'ada@test.ng', code: '123456' }));
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });
});

describe('registering a hospital', () => {
  const facility = { facilityCode: '24/01/1/1/1/0001', name: 'Ikeja General', state: 'Lagos', lga: 'Ikeja', ownership: 'Public', facilityLevel: 'Secondary', operationalStatus: 'Operational', available: true };

  it('picks the facility from the national registry, then creates the account', async () => {
    respond('get', '/api/v1/facilities', [facility, { ...facility, facilityCode: '24/01/1/1/1/0002', name: 'Ikeja General Annex', available: false }]);
    const created = respond('post', '/api/v1/auth/register/hospital', { email: 'admin@ikeja.ng', message: 'Check your email' }, 201);
    const { user, screen } = renderApp('/register/hospital');
    await user.type(await screen.findByLabelText(/find your hospital/i), 'Ikeja');
    const taken = await screen.findByRole('button', { name: /ikeja general annex/i });
    expect(taken).toBeDisabled(); // already on SmartDoc
    await user.click(screen.getByRole('button', { name: /^ikeja general lagos|^ikeja general ikeja/i }));
    expect(screen.getByText(/registering as/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Hospital email'), 'info@ikeja.ng');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.type(await screen.findByLabelText('First name'), 'Bola');
    await user.type(screen.getByLabelText('Last name'), 'Ade');
    await user.type(screen.getByLabelText('Work email'), 'admin@ikeja.ng');
    await user.type(screen.getByLabelText(/^password/i), testPassword());
    const consent = screen.queryAllByRole('checkbox');
    for (const box of consent) await user.click(box);
    await user.click(screen.getByRole('button', { name: /create hospital account/i }));
    await waitFor(() => expect(created[0]!.body).toMatchObject({ hospital: { facilityCode: '24/01/1/1/1/0001', email: 'info@ikeja.ng' }, admin: { email: 'admin@ikeja.ng', firstName: 'Bola' } }));
  });

  it('says so when no facility matches', async () => {
    respond('get', '/api/v1/facilities', []);
    const { user, screen } = renderApp('/register/hospital');
    await user.type(await screen.findByLabelText(/find your hospital/i), 'Nowhere Clinic');
    expect(await screen.findByText(/no facility matches/i)).toBeInTheDocument();
  });
});

describe('accepting a hospital invitation (new doctor)', () => {
  it('sets up the account with the MDCN licence', async () => {
    respond('get', '/api/v1/auth/invites/:token', { email: 'musa@test.ng', firstName: 'Musa', lastName: 'Bello', role: 'DOCTOR', hospitalName: 'Lagos General', accountExists: false });
    const accepted = respond('post', '/api/v1/auth/invites/:token/accept', { ok: true });
    const { user, screen } = renderApp('/invite/abcdefghijklmnopqrstuvwxyz');
    expect(await screen.findByRole('heading', { name: /join lagos general/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/mdcn licence number/i), 'MDCN/12345');
    await user.type(screen.getByLabelText(/choose a password/i), testPassword());
    for (const box of screen.queryAllByRole('checkbox')) await user.click(box);
    await user.click(screen.getByRole('button', { name: /create account/i }));
    await waitFor(() => expect(accepted[0]!.body).toMatchObject({ mdcnLicenseNumber: 'MDCN/12345', password: testPassword() }));
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });
});
