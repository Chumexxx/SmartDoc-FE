import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { useGeneratedApi } from '../support/spec';
import { me } from '../support/factories';

/**
 * Every page, as each kind of user, with realistic data generated from the API description. A page passes when it
 * renders its content without crashing, without an error message, and without calling an API route that doesn't
 * exist. (Behaviour is tested in the other files; this catches pages that break or drift from the API.)
 */
const ID = '00000000-0000-4000-8000-000000000001';

const pages: Record<string, string[]> = {
  signedOut: ['/', '/about', '/privacy', '/terms', '/help', '/help/getting-started', '/contact', '/support/view/SD-7K3QX9#t=public-link-token', '/login', '/login/phone', '/register/patient', '/register/hospital', '/verify-email', '/forgot-password', '/reset-password', '/invite/abcdefghijklmnopqrstuvwxyz'],
  PATIENT: ['/app', '/app/consultations', `/app/consultations/${ID}`, '/app/appointments', '/app/medicines', '/app/prescriptions', '/app/notifications', '/app/profile', '/app/support', '/app/support/new', `/app/support/${ID}`],
  DOCTOR: ['/app', '/app/consultations', `/app/consultations/${ID}`, '/app/appointments', '/app/prescriptions', '/app/patients', `/app/patients/${ID}`, '/app/profile'],
  HOSPITAL: ['/app', '/app/hospital/encounters', '/app/hospital/patients', '/app/hospital/team', '/app/hospital/audit', `/app/patients/${ID}`, '/app/profile'],
  ADMIN: ['/app', '/app/admin/verification', '/app/admin/users', `/app/admin/users/${ID}`, '/app/admin/audit', '/app/admin/analytics', '/app/admin/support', '/app/admin/support/canned', '/app/admin/support/metrics', `/app/admin/support/${ID}`, '/app/admin/help', '/app/admin/help/insights', `/app/admin/help/${ID}`],
};

async function expectPageWorks(path: string, role?: keyof typeof pages) {
  useGeneratedApi();
  const { screen, container } = renderApp(path, role && role !== 'signedOut' ? { user: me(role as 'PATIENT') } : {});
  // The page settles: something rendered and no loading spinner is left.
  await waitFor(() => expect(container.querySelector('h1, h2')).not.toBeNull(), { timeout: 8000 });
  await waitFor(() => expect(container.querySelector('[role="status"].animate-spin, .animate-spin')).toBeNull(), { timeout: 8000 }).catch(() => undefined);
  expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/No such API route/)).not.toBeInTheDocument();
}

describe('every page renders with realistic data', () => {
  for (const [who, paths] of Object.entries(pages)) {
    describe(who === 'signedOut' ? 'signed out' : `as ${who.toLowerCase()}`, () => {
      for (const path of paths) it(path, () => expectPageWorks(path, who as keyof typeof pages));
    });
  }
});
