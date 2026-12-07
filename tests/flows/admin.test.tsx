import { describe, expect, it } from 'vitest';
import { waitFor, within } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { useGeneratedApi } from '../support/spec';
import { me } from '../support/factories';

const admin = me('ADMIN', { id: 'a-1' });
const superAdmin = me('SUPER_ADMIN', { id: 's-1' });
const row = (over: object) => ({ id: 'u-1', email: 'ada@test.ng', firstName: 'Ada', lastName: 'Eze', role: 'PATIENT', status: 'ACTIVE', mfaEnabled: false, lastLoginAt: null, createdAt: '2026-11-01T09:00:00Z', ...over });
const users = (items: object[]) => ({ total: items.length, items });

describe('managing users', () => {
  it('suspending needs a reason, which is recorded', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/admin/users', users([row({})]));
    const act = respond('post', '/api/v1/admin/users/:id/status', { ok: true });
    const { user, screen } = renderApp('/app/admin/users', { user: admin });
    await user.click(await screen.findByRole('button', { name: 'Suspend' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getAllByRole('button').at(-1)!;
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/reason/i), 'Abusive messages to doctors');
    await user.click(confirm);
    await waitFor(() => expect(act[0]!.body).toEqual({ status: 'SUSPENDED', reason: 'Abusive messages to doctors' }));
  });

  it('only the super admin sees "Make admin"', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/admin/users', users([row({})]));
    const first = renderApp('/app/admin/users', { user: admin });
    await first.screen.findByRole('button', { name: 'Suspend' });
    expect(first.screen.queryByRole('button', { name: 'Make admin' })).not.toBeInTheDocument();
    first.unmount();

    useGeneratedApi();
    respond('get', '/api/v1/admin/users', users([row({})]));
    const second = renderApp('/app/admin/users', { user: superAdmin });
    expect(await second.screen.findByRole('button', { name: 'Make admin' })).toBeInTheDocument();
  });

  it('accounts without an email (WhatsApp patients) show their name instead', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/admin/users', users([row({ email: null, firstName: 'Chika', lastName: 'Obi' })]));
    const { screen } = renderApp('/app/admin/users', { user: admin });
    expect(await screen.findByText(/chika obi/i)).toBeInTheDocument();
  });
});

describe('User 360', () => {
  const overview = {
    signIn: { password: false, google: true, apple: false, phoneVerified: true, emailVerified: true, twoStep: false, failedAttempts: 1, lockedUntil: null, whatsapp: { optedInAt: '2026-11-20T09:00:00Z', optedOutAt: null, lastMessageAt: '2026-11-30T09:00:00Z' } },
    patient: { consultationsByStatus: { CLOSED: 3, AI_INTAKE: 1 }, consultationsByChannel: { WHATSAPP: 3, WEB: 1 }, prescriptions: 2, consents: [{ hospital: 'Lagos General', scope: 'FULL_RECORD', grantedAt: '2026-11-01T09:00:00Z', revokedAt: null }] },
    doctor: { casesByStatus: {}, prescriptionsIssued: 0 },
    followUps: { BETTER: 1 },
    payments: { byStatus: { SUCCESS: 2 }, paidKobo: 1000000 },
    lastConsultationAt: '2026-11-30T09:00:00Z',
    support: { open: 1, recent: [{ id: 't-1', reference: 'SD-AAAA11', subject: 'Refund please', status: 'OPEN', priority: 'HIGH', createdAt: '2026-11-29T09:00:00Z' }] },
    audit: {
      by: [{ id: '1', action: 'auth.login', resourceType: 'user', resourceId: null, ip: '1.2.3.4', at: '2026-11-30T09:00:00Z', actor: null }],
      about: [{ id: '2', action: 'admin.user.overview', resourceType: 'user', resourceId: 'p-9', ip: null, at: '2026-11-30T10:00:00Z', actor: { id: 'a-7', name: 'Bola Admin', role: 'ADMIN' } }],
    },
  };

  it('brings sign-in, activity, consents, support and the audit trail together, with people linked', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/admin/users/:id', { ...row({ id: 'p-9', firstName: 'Chika', lastName: 'Obi', email: null }), phone: '+2348012345678', emailVerified: false, doctor: null, memberships: [], counts: { consultationsAsPatient: 4, consultationsAsDoctor: 0, prescriptionsIssued: 0, payments: 2 }, sessions: [], recentActivity: [], notes: [] });
    respond('get', '/api/v1/admin/users/:id/overview', overview);
    const { user, screen } = renderApp('/app/admin/users/p-9', { user: admin });
    expect(await screen.findByRole('heading', { name: 'Chika Obi' })).toBeInTheDocument();
    expect(screen.getByText(/whatsapp/i, { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp \(3\)/)).toBeInTheDocument();
    expect(screen.getByText('₦10,000')).toBeInTheDocument();
    expect(screen.getByText(/Lagos General · full record/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'SD-AAAA11' })).toHaveAttribute('href', '/app/admin/support/t-1');
    expect(screen.getByRole('link', { name: 'Bola Admin' })).toHaveAttribute('href', '/app/admin/users/a-7');
    await user.click(screen.getByRole('tab', { name: /by them/i }));
    expect(screen.getByText('auth.login')).toBeInTheDocument();
  });
});

describe('the audit trail', () => {
  it("names link to that person's User 360", async () => {
    useGeneratedApi();
    respond('get', '/api/v1/admin/audit', { total: 1, items: [{ id: '9', at: '2026-11-30T09:00:00Z', action: 'patient.read', description: 'Opened a patient record', clinical: true, actor: { id: 'd-1', name: 'Dr Bello', email: 'b@test.ng', role: 'DOCTOR' }, patient: { id: 'p-1', name: 'Ada Eze', email: null }, ip: '1.2.3.4', resourceType: 'patient', resourceId: 'p-1', metadata: null }] });
    const { screen } = renderApp('/app/admin/audit', { user: admin });
    expect(await screen.findByRole('link', { name: 'Dr Bello' })).toHaveAttribute('href', '/app/admin/users/d-1');
    expect(screen.getByRole('link', { name: 'Ada Eze' })).toHaveAttribute('href', '/app/admin/users/p-1');
  });
});

describe('verifying hospitals', () => {
  it('approves a pending hospital', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/admin/hospitals', [{ id: 'h-9', name: 'Ikeja Clinic', registrationNumber: '24/01/1/1/1/0001', email: 'ikeja@test.ng', state: 'Lagos', verificationStatus: 'PENDING', createdAt: '2026-11-01T09:00:00Z', documentIds: [], registry: null }]);
    const decided = respond('post', '/api/v1/admin/hospitals/:id/verification', { ok: true });
    const { user, screen } = renderApp('/app/admin/verification', { user: admin });
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(decided[0]!.body).toEqual({ decision: 'VERIFIED' }));
    expect(decided[0]!.params.id).toBe('h-9');
  });
});
