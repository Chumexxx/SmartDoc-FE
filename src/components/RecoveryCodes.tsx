import { useState } from 'react';
import { toast } from 'react-toastify';
import { LuCopy, LuDownload } from 'react-icons/lu';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../ui';

/**
 * Shows freshly issued recovery codes once. They are never shown again (the server keeps only keyed hashes),
 * so the person must copy or download them before continuing.
 */
export function RecoveryCodes({ codes, onDone, doneLabel = 'I have saved my codes' }: { codes: string[]; onDone: () => void; doneLabel?: string }) {
  const [saved, setSaved] = useState(false);
  const text = `SmartDoc recovery codes\nGenerated ${new Date().toLocaleString('en-NG')}\nEach code works once. Keep them somewhere safe.\n\n${codes.join('\n')}\n`;
  const copy = async () => {
    await navigator.clipboard.writeText(codes.join('\n'));
    setSaved(true);
    toast.success('Copied');
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'smartdoc-recovery-codes.txt' });
    a.click();
    URL.revokeObjectURL(url);
    setSaved(true);
  };
  return (
    <div>
      <p className="mb-3 text-sm">If you lose your phone, sign in with one of these codes instead of an authenticator code. <b>Each code works once, and you will not see them again.</b></p>
      <ol className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-surface p-4 font-mono text-sm" aria-label="Recovery codes">
        {codes.map((c) => <li key={c} className="tracking-wider">{c}</li>)}
      </ol>
      <div className="mb-4 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => void copy()}><LuCopy aria-hidden /> Copy</Button>
        <Button variant="secondary" className="flex-1" onClick={download}><LuDownload aria-hidden /> Download</Button>
      </div>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-black" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I have stored these codes somewhere safe
      </label>
      <Button className="w-full" disabled={!saved} onClick={onDone}>{doneLabel}</Button>
    </div>
  );
}

/** QR code plus the typed-in key, for adding SmartDoc to an authenticator app. */
export function AuthenticatorEnrol({ otpauthUrl, secret }: { otpauthUrl: string; secret: string }) {
  return (
    <>
      <p className="mb-3 text-sm">Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy…).</p>
      <div className="mb-3 flex justify-center rounded-lg bg-surface p-4"><QRCodeSVG value={otpauthUrl} size={176} /></div>
      <p className="mb-4 text-center text-xs text-muted">Can't scan? Enter this key: <span className="font-mono break-all select-all">{secret}</span></p>
    </>
  );
}
