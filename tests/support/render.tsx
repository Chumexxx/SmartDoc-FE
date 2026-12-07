import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Root, createQueryClient } from '../../src/Root';
import { setAccessToken } from '../../src/api/http';
import type { Me } from '../../src/types/api';
import { respond } from './server';
import '../../src/i18n';

/**
 * Render the whole app at `path`, as the browser would. Pass `user` to be signed in (through the real silent
 * refresh on page load) or leave it out to be signed out. Common background requests get empty answers.
 */
export function renderApp(path: string, opts: { user?: Me; mfaSetupRequired?: boolean } = {}) {
  setAccessToken(null);
  window.history.pushState({}, '', path);
  if (opts.user) {
    respond('post', '/api/v1/auth/refresh', { accessToken: 'test-access-token', expiresIn: 900, mfaSetupRequired: !!opts.mfaSetupRequired, user: opts.user });
    respond('get', '/api/v1/me', opts.user);
  } else {
    respond('post', '/api/v1/auth/refresh', { error: { code: 'UNAUTHORIZED', message: 'Signed out' } }, 401);
  }
  // Background requests most signed-in screens make.
  respond('get', '/api/v1/me/notifications', { unreadCount: 0, items: [] });
  respond('get', '/api/v1/auth/options', { google: false, apple: false, phone: true, whatsappNumber: null });
  const user = userEvent.setup();
  const view = render(<Root queryClient={createQueryClient({ retry: false })} />);
  return { user, ...view, screen };
}
