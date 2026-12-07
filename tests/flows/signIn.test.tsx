import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { apiError, respond } from '../support/server';
import { me, testPassword } from '../support/factories';

describe('signing in with email and password', () => {
  it('a signed-out visitor to the app is sent to the sign-in page', async () => {
    const { screen } = renderApp('/app');
    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  it('signs in and lands in the app', async () => {
    const patient = me('PATIENT');
    const { user, screen } = renderApp('/login');
    const calls = respond('post', '/api/v1/auth/login', { mfaRequired: false, accessToken: 't', expiresIn: 900, mfaSetupRequired: false, user: patient });
    respond('get', '/api/v1/encounters', []);
    respond('get', '/api/v1/appointments', []);
    respond('get', '/api/v1/me/follow-ups', []);

    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^password/i), testPassword());
    await user.click(screen.getByRole('button', { name: /log in/i }));

    await waitFor(() => expect(window.location.pathname).toBe('/app'));
    expect(calls[0]!.body).toEqual({ email: 'ada@test.ng', password: testPassword() });
    expect(await screen.findByRole('heading', { level: 1, name: /ada/i })).toBeInTheDocument();
  });

  it('shows the server’s message when the password is wrong', async () => {
    const { user, screen } = renderApp('/login');
    respond('post', '/api/v1/auth/login', apiError('Incorrect email or password', 'UNAUTHORIZED'), 401);
    await user.type(await screen.findByLabelText(/email/i), 'ada@test.ng');
    await user.type(screen.getByLabelText(/^password/i), 'wrong');
    await user.click(screen.getByRole('button', { name: /log in/i }));
    expect(await screen.findByText('Incorrect email or password')).toBeInTheDocument();
  });
});
