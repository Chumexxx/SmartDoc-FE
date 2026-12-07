import { describe, expect, it } from 'vitest';
import type { ErrorEvent } from '@sentry/react';
import { reportError, scrubBreadcrumb, scrubEvent, setMonitoringUser } from '../../src/monitoring/sentry';
import i18n from '../../src/i18n';

describe('error reports never carry health data or secrets', () => {
  it('drops request bodies, cookies and query strings, and keeps only id and role of the user', () => {
    const event = {
      request: { url: 'https://smartdoc.ng/m/secret-token?next=/app', data: '{"text":"my symptoms"}', cookies: { sd: 'x' }, query_string: 'a=1' },
      user: { id: 'u-1', role: 'PATIENT', email: 'ada@test.ng', ip_address: '1.2.3.4' },
    } as unknown as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.request).toEqual({ url: 'https://smartdoc.ng/m/secret-token' });
    expect(out.user).toEqual({ id: 'u-1', role: 'PATIENT' });
  });

  it('drops console breadcrumbs and strips tokens from navigation and request URLs', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'patient said…' })).toBeNull();
    expect(scrubBreadcrumb({ category: 'navigation', data: { from: '/reset-password?token=abc', to: '/app#x' } })?.data).toEqual({ from: '/reset-password', to: '/app' });
    expect(scrubBreadcrumb({ category: 'fetch', data: { url: 'https://api/files/1/content?sig=zzz', method: 'GET' } })?.data).toEqual({ url: 'https://api/files/1/content', method: 'GET' });
  });

  it('is a safe no-op when reporting is off (no DSN, as in development and tests)', () => {
    expect(() => reportError(new Error('x'))).not.toThrow();
    expect(() => setMonitoringUser({ id: 'u', role: 'PATIENT' })).not.toThrow();
  });
});

describe('the app’s screens are always English', () => {
  it('ignores a language remembered by the old picker', () => {
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem('sd_lang')).toBeNull();
  });
});
