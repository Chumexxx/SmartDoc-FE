import { useEffect, useState } from 'react';
import { LuPaperclip } from 'react-icons/lu';
import { useSupportInfo } from '../../hooks/support';
import { filesService } from '../../services/files.service';
import { Pill, cx, fmtDateTime } from '../../ui';
import { Markdown } from '../../components/Markdown';

export function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/** Support handles accounts and payments, not medical emergencies: say so plainly wherever people write to us. */
export function EmergencyNotice({ className }: { className?: string }) {
  const info = useSupportInfo();
  return (
    <div className={cx('rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900', className)} role="note">
      <b>Medical emergency?</b> {info.data?.emergencyNotice ?? 'Call 112 or go to the nearest emergency department now. Support messages are not monitored for emergencies.'}
    </div>
  );
}

const STATUS: Record<string, { tone: 'green' | 'orange' | 'gray' | 'red'; label: string }> = {
  OPEN: { tone: 'orange', label: 'Open' },
  IN_PROGRESS: { tone: 'orange', label: 'In progress' },
  WAITING_ON_USER: { tone: 'red', label: 'Waiting for you' },
  RESOLVED: { tone: 'green', label: 'Resolved' },
  CLOSED: { tone: 'gray', label: 'Closed' },
};
export function TicketStatusPill({ status, staff }: { status: string; staff?: boolean }) {
  const s = STATUS[status] ?? { tone: 'gray' as const, label: status };
  return <Pill tone={s.tone}>{staff && status === 'WAITING_ON_USER' ? 'Waiting on requester' : s.label}</Pill>;
}

export function AttachmentLink({ a }: { a: { id: string; mimeType: string; sizeBytes: number } }) {
  const label = a.mimeType.startsWith('image/') ? 'Photo' : a.mimeType === 'application/pdf' ? 'PDF' : 'File';
  return (
    <button className="inline-flex items-center gap-1 rounded-md bg-white/60 px-2 py-1 text-xs underline" onClick={async () => window.open(await filesService.url(a.id), '_blank', 'noopener')}>
      <LuPaperclip aria-hidden />{label} · {Math.max(1, Math.round(a.sizeBytes / 1024))} KB
    </button>
  );
}

type CustomerMessage = { id: string; author: 'you' | 'support' | 'system'; authorName: string; body: string; createdAt: string; attachments: { id: string; mimeType: string; sizeBytes: number }[] };

/** The requester's view of a conversation. */
export function TicketConversation({ messages }: { messages: CustomerMessage[] }) {
  return (
    <ol className="space-y-3">
      {messages.map((m) => (
        m.author === 'system' ? (
          <li key={m.id} className="text-center text-xs text-muted">{m.body} · {fmtDateTime(m.createdAt)}</li>
        ) : (
          <li key={m.id} className={cx('max-w-[85%] rounded-2xl px-4 py-3 text-sm', m.author === 'you' ? 'ml-auto bg-black text-white' : 'bg-surface')}>
            <p className={cx('mb-1 text-xs', m.author === 'you' ? 'text-white/70' : 'text-muted')}>{m.author === 'you' ? 'You' : `${m.authorName} · SmartDoc support`} · {fmtDateTime(m.createdAt)}</p>
            {m.author === 'support' ? <Markdown text={m.body} className="[&_p]:my-1" /> : <p className="whitespace-pre-wrap">{m.body}</p>}
            {!!m.attachments.length && <div className="mt-2 flex flex-wrap gap-1">{m.attachments.map((a) => <AttachmentLink key={a.id} a={a} />)}</div>}
          </li>
        )
      ))}
    </ol>
  );
}
