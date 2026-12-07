import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { useGeneratedApi } from '../support/spec';
import { me } from '../support/factories';

describe('the public website', () => {
  it('the phone menu opens, offers sign-up for patients and hospitals, and navigates', async () => {
    useGeneratedApi();
    const { user, screen } = renderApp('/');
    const toggle = await screen.findByRole('button', { name: 'Open menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    const menu = document.getElementById('mobile-menu')!;
    expect(menu).toHaveTextContent(/get started as a patient/i);
    expect(menu.querySelector('a[href="/register/hospital"]')).not.toBeNull();
    await user.click(menu.querySelector('a[href="/contact"]')!);
    await waitFor(() => expect(window.location.pathname).toBe('/contact'));
  });

  it('a signed-in visitor is offered the app instead of sign-up', async () => {
    useGeneratedApi();
    const { user, screen } = renderApp('/about', { user: me('PATIENT') });
    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    const menu = document.getElementById('mobile-menu')!;
    await waitFor(() => expect(menu).toHaveTextContent(/open smartdoc/i));
    expect(menu).not.toHaveTextContent(/get started as a patient/i);
  });

  it('there is no language picker anywhere on the site', async () => {
    useGeneratedApi();
    const { screen } = renderApp('/');
    await screen.findByRole('button', { name: 'Open menu' });
    expect(screen.queryByRole('combobox', { name: /language/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/yorùbá|hausa|igbo/i, { selector: 'option,button' })).not.toBeInTheDocument();
  });
});
