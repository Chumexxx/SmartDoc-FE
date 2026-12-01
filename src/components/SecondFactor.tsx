import { useState } from 'react';
import { Field, Input } from '../ui';

export interface Reauth { password: string; code?: string; recoveryCode?: string }

/**
 * Password plus (when two-step verification is on) an authenticator code or a recovery code. Used to
 * confirm anything sensitive: changing the authenticator, new recovery codes, deleting an account,
 * closing a hospital.
 */
export function useReauth() {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const value: Reauth = {
    password,
    code: !useRecovery && code ? code.trim() : undefined,
    recoveryCode: useRecovery && code ? code.trim() : undefined,
  };
  const reset = () => { setPassword(''); setCode(''); setUseRecovery(false); };
  return { value, password, setPassword, code, setCode, useRecovery, setUseRecovery, reset };
}

export function ReauthFields({ state, needsSecondFactor }: { state: ReturnType<typeof useReauth>; needsSecondFactor: boolean }) {
  return (
    <>
      <Field label="Your password"><Input type="password" autoComplete="current-password" value={state.password} onChange={(e) => state.setPassword(e.target.value)} /></Field>
      {needsSecondFactor && (
        <Field
          label={state.useRecovery ? 'Recovery code' : 'Code from your authenticator app'}
          hint={state.useRecovery ? 'One of the codes you saved when you turned on two-step verification. Each works once.' : undefined}
        >
          <Input
            inputMode={state.useRecovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            placeholder={state.useRecovery ? 'XXXXX-XXXXX' : '123456'}
            value={state.code}
            onChange={(e) => state.setCode(e.target.value)}
          />
          <button type="button" className="mt-1 text-xs underline" onClick={() => { state.setUseRecovery(!state.useRecovery); state.setCode(''); }}>
            {state.useRecovery ? 'Use my authenticator app instead' : 'Lost your phone? Use a recovery code'}
          </button>
        </Field>
      )}
    </>
  );
}

/** True once the password (and code, if needed) look complete enough to submit. */
export const reauthReady = (r: Reauth, needsSecondFactor: boolean) => !!r.password && (!needsSecondFactor || !!r.code || !!r.recoveryCode);
