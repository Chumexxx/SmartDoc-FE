import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { apiError, respond } from '../support/server';
import { me, testPassword } from '../support/factories';

const homeData = () => {
  respond('get', '/api/v1/encounters', []);
  respond('get', '/api/v1/appointments', []);
  respond('get', '/api/v1/me/follow-ups', []);
};

describe('two-step verification at sign-in', () => {
  it('asks for the authenticator code, then signs in', async () => {
    const { user, screen } = renderApp('/login');
    respond('post', '/api/v1/auth/login', { mfaRequired: true, mfaToken: 'mfa-token' });
    const second = respond('post', '/api/v1/auth/login/mfa', { accessToken: 't', expiresIn: 900, mfaSetupRequired: false, user: me('PATIENT'), recoveryCodesLeft: null });
    homeData();
    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^password/i), testPassword());
    await user.click(screen.getByRole('button', { name: /log in/i }));
    await user.type(await screen.findByLabelText(/code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify|continue|sign in|log in/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/app'));
    expect(second[0]!.body).toEqual({ mfaToken: 'mfa-token', code: '123456' });
  });

  it('an unverified email is sent to the verification page with a fresh code', async () => {
    const { user, screen } = renderApp('/login');
    respond('post', '/api/v1/auth/login', apiError('Verify your email before signing in', 'BAD_REQUEST', { code: 'EMAIL_NOT_VERIFIED', email: 'ada@test.ng' }), 400);
    const resend = respond('post', '/api/v1/auth/verify-email/resend', { message: 'sent' });
    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^password/i), 'x');
    await user.click(screen.getByRole('button', { name: /log in/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/verify-email'));
    expect(resend[0]!.body).toEqual({ email: 'ada@test.ng' });
  });
});

describe('creating a patient account', () => {
  it('shows the server’s field errors next to the fields', async () => {
    const { user, screen } = renderApp('/register/patient');
    respond('post', '/api/v1/auth/register/patient', apiError('Some fields are invalid', 'VALIDATION_ERROR', [{ path: 'password', message: 'Use at least 10 characters' }]), 400);
    await user.type(await screen.findByLabelText(/first name/i), 'Ada');
    await user.type(screen.getByLabelText(/last name/i), 'Eze');
    await user.type(screen.getByLabelText(/^email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^password/i), 'short');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create an account/i }));
    expect(await screen.findByText('Use at least 10 characters')).toBeInTheDocument();
  });

  it('sends the details (accounts start in English) and moves on to email verification', async () => {
    const { user, screen } = renderApp('/register/patient');
    const calls = respond('post', '/api/v1/auth/register/patient', { email: 'ada@test.ng', message: 'Check your email' }, 201);
    await user.type(await screen.findByLabelText(/first name/i), 'Ada');
    await user.type(screen.getByLabelText(/last name/i), 'Eze');
    await user.type(screen.getByLabelText(/^email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^password/i), testPassword());
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create an account/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/verify-email'));
    expect(calls[0]!.body).toMatchObject({ firstName: 'Ada', lastName: 'Eze', email: 'ada@test.ng', preferredLanguage: 'en', acceptDataProcessing: true });
  });
});

describe('signing in without a password', () => {
  it('phone: sends a code, then signs in with it', async () => {
    const { user, screen } = renderApp('/login/phone');
    const start = respond('post', '/api/v1/auth/phone/start', { message: 'If this number has a SmartDoc account, we sent it a 6-digit code.' });
    const verify = respond('post', '/api/v1/auth/phone/verify', { mfaRequired: false, accessToken: 't', expiresIn: 900, mfaSetupRequired: false, user: me('PATIENT') });
    homeData();
    await user.type(await screen.findByLabelText(/phone number/i), '0803 123 4567');
    await user.click(screen.getByRole('button', { name: /send code/i }));
    expect(await screen.findByText(/we sent it a 6-digit code/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/6-digit code/i), '123456');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/app'));
    expect(start[0]!.body).toEqual({ phone: '08031234567' });
    expect(verify[0]!.body).toEqual({ phone: '08031234567', code: '123456' });
  });

  it('a WhatsApp link signs in once and opens the page it points to', async () => {
    respond('post', '/api/v1/auth/magic-link', { mfaRequired: false, accessToken: 't', expiresIn: 900, mfaSetupRequired: false, user: me('PATIENT') });
    respond('get', '/api/v1/me/medicines', []);
    const { screen } = renderApp('/m/abcdefghijklmnopqrstuvwxyz123456?next=%2Fapp%2Fmedicines');
    await waitFor(() => expect(window.location.pathname).toBe('/app/medicines'));
    expect(await screen.findByRole('heading', { name: 'Medicines' })).toBeInTheDocument();
  });

  it('an expired WhatsApp link explains how to get a new one', async () => {
    respond('post', '/api/v1/auth/magic-link', apiError('This link has expired or was already used.'), 400);
    const { screen } = renderApp('/m/abcdefghijklmnopqrstuvwxyz123456?next=%2Fapp');
    expect(await screen.findByRole('heading', { name: /this link has expired/i })).toBeInTheDocument();
    expect(screen.getByText(/send “LINK” to SmartDoc on WhatsApp/i)).toBeInTheDocument();
  });

  it('shows the WhatsApp chat button when a number is configured, and hides Google when it isn’t', async () => {
    const { screen } = renderApp('/login');
    respond('get', '/api/v1/auth/options', { google: false, apple: false, phone: true, whatsappNumber: '+2348000000000' });
    const wa = await screen.findByRole('link', { name: /chat with smartdoc on whatsapp/i });
    expect(wa).toHaveAttribute('href', expect.stringContaining('https://wa.me/2348000000000'));
    expect(screen.queryByText(/continue with google/i)).not.toBeInTheDocument();
  });
});

describe('no language picker anywhere', () => {
  it('the sign-in page has no language selector', async () => {
    const { screen } = renderApp('/login');
    await screen.findByRole('heading', { name: /welcome back/i });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText(/yorùbá|hausa|igbo/i)).not.toBeInTheDocument();
  });
});
