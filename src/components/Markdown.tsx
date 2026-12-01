import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';

/**
 * A deliberately small Markdown renderer for help articles and support replies: paragraphs, headings (#–###),
 * ordered and bulleted lists, **bold**, *italic*, `code` and [links](url). It builds React elements, never HTML
 * strings, so content can't inject markup or scripts. Links to other help articles stay in the app.
 */
export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) { i++; continue; }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      const cls = level === 1 ? 'mt-6 mb-2 text-xl font-bold' : level === 2 ? 'mt-5 mb-2 text-lg font-semibold' : 'mt-4 mb-1 font-semibold';
      blocks.push(level === 1 ? <h2 key={i} className={cls}>{inline(heading[2]!)}</h2> : level === 2 ? <h3 key={i} className={cls}>{inline(heading[2]!)}</h3> : <h4 key={i} className={cls}>{inline(heading[2]!)}</h4>);
      i++;
      continue;
    }
    if (/^\s*(\d+\.|[-*])\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*(\d+\.|[-*])\s+/.test(lines[i]!)) {
        let item = lines[i]!.replace(/^\s*(\d+\.|[-*])\s+/, '');
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!) && !/^\s*(\d+\.|[-*])\s+/.test(lines[i]!)) item += ` ${lines[i++]!.trim()}`;
        items.push(item);
      }
      const children = items.map((it, k) => <li key={k}>{inline(it)}</li>);
      blocks.push(ordered ? <ol key={i} className="my-3 list-decimal space-y-1 pl-6">{children}</ol> : <ul key={i} className="my-3 list-disc space-y-1 pl-6">{children}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,3})\s+/.test(lines[i]!) && !/^\s*(\d+\.|[-*])\s+/.test(lines[i]!)) para.push(lines[i++]!.trim());
    blocks.push(<p key={i} className="my-3 leading-relaxed">{inline(para.join(' '))}</p>);
  }
  return <div className={className}>{blocks}</div>;
}

const TOKEN = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text: string): ReactNode[] {
  return text.split(TOKEN).filter(Boolean).map((part, k) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={k}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={k} className="rounded bg-surface px-1 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const [, label, href] = link as unknown as [string, string, string];
      if (href.startsWith('/')) return <Link key={k} to={href} className="underline">{label}</Link>;
      if (/^(https?:|mailto:|tel:)/.test(href)) return <a key={k} href={href} className="underline" target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{label}</a>;
      return <Fragment key={k}>{label}</Fragment>;
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={k}>{part.slice(1, -1)}</em>;
    return <Fragment key={k}>{part}</Fragment>;
  });
}
