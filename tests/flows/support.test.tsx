import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { renderApp } from '../support/render';
import { respond } from '../support/server';
import { useGeneratedApi } from '../support/spec';
import { me } from '../support/factories';

const patient = me('PATIENT', { id: 'p-1' });
const info = {
  contact: { email: 'help@smartdoc.ng', phone: '+234', whatsapp: '+234', hours: '24/7', address: 'Lagos', dataProtectionEmail: 'dpo@smartdoc.ng' },
  emergencyNotice: 'Call 112',
  categories: [{ key: 'ACCOUNT', label: 'My account', hint: 'Signing in, email, phone', context: [] }],
  responseHours: { URGENT: 1, HIGH: 4, NORMAL: 24, LOW: 48 },
};

describe('asking for help (signed in)', () => {
  it('says what is missing instead of silently disabling Send (a 3-letter subject)', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/support/info', info);
    const opened = respond('post', '/api/v1/support/tickets', { id: 't-1', reference: 'SD-1', emergency: false }, 201);
    const { user, screen } = renderApp('/app/support/new', { user: patient });
    await screen.findByRole('option', { name: 'My account' });
    await user.selectOptions(screen.getByLabelText(/what is it about/i), 'ACCOUNT');
    await user.type(screen.getByLabelText('Subject'), 'Yes');
    await user.type(screen.getByLabelText('Details'), 'I cannot change my phone number');
    const send = screen.getByRole('button', { name: /send request/i });
    expect(send).toBeEnabled();
    await user.click(send);
    expect(await screen.findByText(/at least 4 characters \(3\/4\)/i)).toBeInTheDocument();
    expect(screen.getByText(/screenshots are optional/i)).toBeInTheDocument();
    expect(opened).toHaveLength(0);

    await user.type(screen.getByLabelText('Subject'), '!');
    await user.click(send);
    await waitFor(() => expect(opened[0]!.body).toMatchObject({ category: 'ACCOUNT', subject: 'Yes!', message: 'I cannot change my phone number' }));
  });

  it('replies in a request and marks it solved', async () => {
    useGeneratedApi();
    const replied = respond('post', '/api/v1/support/tickets/:id/messages', { ok: true }, 201);
    const resolved = respond('post', '/api/v1/support/tickets/:id/resolve', { ok: true });
    respond('get', '/api/v1/support/tickets/:id', {
      id: 't-1', reference: 'SD-1', subject: 'Refund', status: 'WAITING_ON_USER', priority: 'NORMAL', category: 'REFUND', categoryLabel: 'Refund', createdAt: '2026-11-30T09:00:00Z',
      sla: { state: 'waiting_on_you', dueAt: null, message: 'Waiting for your reply' }, messages: [], canReply: true, canRate: false, canReopen: false, reopenUntil: null, mergedInto: null, rating: null,
    });
    const { user, screen } = renderApp('/app/support/t-1', { user: patient });
    await user.type(await screen.findByLabelText('Reply'), 'Here is my receipt');
    await user.click(screen.getByRole('button', { name: /^send$/i }));
    await waitFor(() => expect(replied[0]!.body).toMatchObject({ body: 'Here is my receipt' }));
    await user.click(screen.getByRole('button', { name: /my problem is solved/i }));
    await waitFor(() => expect(resolved).toHaveLength(1));
  });
});

describe('contacting SmartDoc without an account', () => {
  it('sends the message and shows the reference', async () => {
    useGeneratedApi();
    respond('get', '/api/v1/support/info', info);
    const sent = respond('post', '/api/v1/support/contact', { reference: 'SD-7K3QX9', emergency: false, message: 'Thanks, we got your message' }, 201);
    const { user, screen } = renderApp('/contact');
    await user.type(await screen.findByLabelText('Your name'), 'Kemi Ade');
    await user.type(screen.getByLabelText(/email \(we reply here\)/i), 'kemi@test.ng');
    await user.selectOptions(screen.getByLabelText(/what is it about/i), 'ACCOUNT');
    await user.type(screen.getByLabelText('Subject'), 'Cannot sign in');
    await user.type(screen.getByLabelText('Message'), 'The code never arrives');
    await user.click(screen.getByRole('button', { name: /send message/i }));
    await waitFor(() => expect(sent[0]!.body).toMatchObject({ name: 'Kemi Ade', email: 'kemi@test.ng', category: 'ACCOUNT', subject: 'Cannot sign in' }));
    expect(await screen.findByText(/SD-7K3QX9/)).toBeInTheDocument();
  });
});

describe('the help centre', () => {
  it('records whether an article helped', async () => {
    useGeneratedApi();
    const feedback = respond('post', '/api/v1/help/articles/:slug/feedback', { ok: true });
    const { user, screen } = renderApp('/help/getting-started');
    await user.click(await screen.findByRole('button', { name: /yes/i }));
    await waitFor(() => expect(feedback[0]!.body).toMatchObject({ helpful: true }));
  });
});
