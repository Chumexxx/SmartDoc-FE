import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '../../src/i18n';
import { ApiError } from '../../src/api/errors';
import { Button, ErrorNote, Modal, Pill, StatusPill, Tabs, TriagePill, cx, fmtDateTime, naira, timeAgo } from '../../src/ui';
import { Markdown } from '../../src/components/Markdown';
import { CrashScreen } from '../../src/components/CrashScreen';

describe('formatting helpers', () => {
  it('naira: kobo to naira with Nigerian grouping', () => {
    expect(naira(500000)).toBe('₦5,000');
    expect(naira(150)).toBe('₦1.5');
  });

  it('timeAgo: short relative times, then a date', () => {
    const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString();
    expect(timeAgo(ago(10))).toBe('just now');
    expect(timeAgo(ago(5 * 60))).toBe('5 min ago');
    expect(timeAgo(ago(3 * 3600))).toBe('3 h ago');
    expect(timeAgo('2026-01-15T10:00:00Z')).toMatch(/15 Jan 2026/);
  });

  it('fmtDateTime and cx', () => {
    expect(fmtDateTime('2026-03-01T09:30:00Z')).toMatch(/2026/);
    expect(cx('a', false, null, undefined, 'b')).toBe('a b');
  });
});

describe('UI building blocks', () => {
  it('Button is disabled and shows progress while loading', () => {
    render(<Button loading>Save</Button>);
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled();
  });

  it('ErrorNote shows the message, a retry, and the reference of a server error', async () => {
    const retry = vi.fn();
    render(<ErrorNote error={new ApiError(500, 'INTERNAL', 'Something went wrong', undefined, 'req-123')} onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByText('Reference: req-123')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });

  it('ErrorNote hides the reference for ordinary (4xx) errors', () => {
    render(<ErrorNote error={new ApiError(400, 'BAD_REQUEST', 'Bad input', undefined, 'req-9')} />);
    expect(screen.queryByText(/Reference/)).not.toBeInTheDocument();
  });

  it('triage and status pills say what they mean in words, not only colour', () => {
    render(
      <>
        <TriagePill level="RED" />
        <StatusPill status="WITH_DOCTOR" />
        <Pill tone="green">Paid</Pill>
      </>,
    );
    expect(screen.getByText('Emergency')).toBeInTheDocument();
    expect(screen.getByText('With doctor')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });

  it('Tabs switch and Modal closes', async () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(
      <>
        <Tabs value="a" onChange={onChange} items={[{ value: 'a', label: 'First' }, { value: 'b', label: 'Second' }]} />
        <Modal open onClose={onClose} title="Dialog">Body</Modal>
      </>,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Second' }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('dialog', { name: 'Dialog' })).toHaveTextContent('Body');
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Markdown in help articles and support replies', () => {
  it('renders headings, lists, emphasis, code and links', () => {
    render(<MemoryRouter><Markdown text={'# Title\n\nSome **bold**, *italic* and `code`.\n\n- one\n- two\n\n1. first\n2. second\n\n[Help](/help/refunds) and [site](https://smartdoc.ng)'} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Title' })).toBeInTheDocument();
    expect(screen.getByText('bold').tagName).toBe('STRONG');
    expect(screen.getByText('italic').tagName).toBe('EM');
    expect(screen.getByText('code').tagName).toBe('CODE');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/help/refunds');
    expect(screen.getByRole('link', { name: 'site' })).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('never renders HTML or unsafe links', () => {
    const { container } = render(<MemoryRouter><Markdown text={'<img src=x onerror=alert(1)> [click](javascript:alert(1))'} /></MemoryRouter>);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(container).toHaveTextContent('click');
  });
});

describe('crash screen', () => {
  it('offers to reload and shows the 112 emergency number and a reference', async () => {
    const reset = vi.fn();
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, reload }, writable: true });
    render(<CrashScreen eventId="evt-1" resetError={reset} />);
    expect(screen.getByText(/112/)).toBeInTheDocument();
    expect(screen.getByText('Reference: evt-1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /reload/i }));
    expect(reset).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });
});
