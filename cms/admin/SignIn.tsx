/** Everything about signing in: the way into the editor, the code from the person's phone, and doing it again before something important */
import React, { useEffect, useState } from 'react';
import { Backend } from '../backend/types';
import { Dialog, Face, saying, Wrong, type Said } from './Dialog';
import { Why } from './Tip';
import { editorOrigin } from './util';

/** The person closed the sign-in window themselves: nothing went wrong, so there is nothing to say. */
const CLOSED_BY_THEM = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

/** What to tell someone whose sign-in failed. The reason is always there, so a failure can be traced. */
export function signInProblem(e: any): Said | null {
  const code: string = e?.code || '';
  if (CLOSED_BY_THEM.includes(code)) return null;
  if (code === 'auth/popup-blocked') return { words: 'Your browser blocked the sign-in window', why: 'Allow pop-ups for this page, and try again.' };
  if (code === 'auth/user-mismatch') return { words: 'That was a different account', why: 'Choose the one you are signed in with here.' };
  if (code === 'auth/unauthorized-domain') return { words: 'Signing in does not work at this address', why: `Use ${editorOrigin() || 'the usual address of the editor'}.` };
  if (code === 'auth/network-request-failed') return { words: 'No connection. Try again in a moment.' };
  return code || !e?.message ? { words: 'Signing in did not work. Try again.', why: `The reason given: ${code.replace('auth/', '') || 'none'}.` } : saying(e);
}

export const Gate = ({ title, why, children }: { title: string; why?: string; children?: React.ReactNode }) => (
  <div className="cms-gate">
    <Face>
      <h1>
        {title} {why && <Why>{why}</Why>}
      </h1>
      {children}
    </Face>
  </div>
);

const CODE = 'The six digits in the authenticator app on your phone. Lost the phone? Ask an owner of the website.';
function CodeForm({ busy, onSubmit }: { busy: boolean; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <form className="cms-row" onSubmit={(e) => (e.preventDefault(), code.length === 6 && onSubmit(code))}>
      <input
        className="cms-input cms-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        aria-label="Six-digit code"
        placeholder="000000"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
      />
      <button type="submit" className="cms-btn cms-btn--primary cms-btn--big" disabled={busy || code.length !== 6}>
        {busy ? 'Checking…' : 'Continue'}
      </button>
    </form>
  );
}

/** One step after another, each with what went wrong in it */
function useSteps() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Said | null>(null);
  const attempt = async (step: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await step();
    } catch (e) {
      setProblem(signInProblem(e));
    }
    setBusy(false);
  };
  return { busy, problem, attempt, clear: () => setProblem(null) };
}

export default function SignIn({ backend, notice }: { backend: Backend; notice: Said | null }) {
  const [needCode, setNeedCode] = useState(false);
  const { busy, problem, attempt, clear } = useSteps();
  const begin = (how: 'google' | 'domain') => attempt(async () => (await backend.signIn(how)) === 'code' && setNeedCode(true));
  const isDemo = backend.mode === 'demo';
  if (needCode) {
    return (
      <Gate title="Your code" why={CODE}>
        <CodeForm busy={busy} onSubmit={(code) => attempt(() => backend.finishSignIn(code))} />
        <Wrong said={problem} />
        <button type="button" className="cms-btn cms-btn--quiet" onClick={() => (setNeedCode(false), clear())}>
          Start again
        </button>
      </Gate>
    );
  }
  return (
    <Gate title="Site editor" why={isDemo ? 'A try-out on this computer: nothing is saved or published.' : 'For the Zahra Hasanaat and Humrahe Khair websites. After this it asks for a code from your phone.'}>
      {notice && (
        <p className="cms-hint" data-notice="">
          {notice.words} {notice.why && <Why>{notice.why}</Why>}
        </p>
      )}
      <button type="button" className="cms-btn cms-btn--primary cms-btn--big" disabled={busy} onClick={() => begin('google')}>
        {isDemo ? 'Open the demo' : 'Sign in with Google'}
      </button>
      {backend.domainLabel && (
        <button type="button" className="cms-btn cms-btn--big" disabled={busy} onClick={() => begin('domain')}>
          Sign in with {backend.domainLabel}
        </button>
      )}
      <Wrong said={problem} />
    </Gate>
  );
}

/**
 * Publishing, and changing the list of people, need a recent sign-in
 * (PUBLISH_HOURS). When theirs is older, the same person signs in again right
 * here, the way they signed in before and with their code, and what they were
 * doing then carries on. Closing this changes nothing.
 */
export type Confirming = { how: 'google' | 'domain'; what: 'publish' | 'people' };
const AGAIN = {
  publish: { title: 'Sign in again to publish', why: 'Publishing needs a sign-in from the last 12 hours. Your changes are kept.' },
  people: { title: 'Sign in again to change people', why: 'This needs a sign-in from the last 12 hours, so that nobody can let others in from a computer you left open.' },
};
export function ConfirmSignIn({ backend, how, what, email, onDone }: Confirming & { backend: Backend; email: string; onDone: (confirmed: boolean) => void }) {
  const [needCode, setNeedCode] = useState(false);
  const { busy, problem, attempt, clear } = useSteps();
  return (
    <Dialog kind="face" {...(needCode ? { title: 'Your code', why: CODE } : AGAIN[what])} onClose={() => onDone(false)}>
      {needCode ? (
        <CodeForm busy={busy} onSubmit={(code) => attempt(async () => (await backend.finishSignIn(code), onDone(true)))} />
      ) : (
        <div className="cms-row">
          <button type="button" className="cms-btn cms-btn--primary cms-btn--big" autoFocus disabled={busy} onClick={() => attempt(async () => (await backend.confirmSignIn(), setNeedCode(true)))}>
            {backend.mode === 'demo' ? 'Continue' : `Sign in with ${how === 'domain' ? backend.domainLabel || 'your work account' : 'Google'}`}
          </button>
          <span className="cms-hint">{email}</span>
        </div>
      )}
      <Wrong said={problem} />
      {needCode && (
        <div className="cms-row">
          <button type="button" className="cms-btn cms-btn--quiet" onClick={() => (setNeedCode(false), clear())}>
            Start again
          </button>
        </div>
      )}
    </Dialog>
  );
}

/** First visit: links an authenticator app to this account. */
export function Enrol({ backend, onDone }: { backend: Backend; onDone: () => void }) {
  const [setup, setSetup] = useState<{ key: string; qr: string } | null>(null);
  const { busy, problem, attempt } = useSteps();
  useEffect(() => {
    let cancelled = false;
    attempt(async () => {
      const { uri, key } = await backend.startEnrolment();
      const QRCode = (await import('qrcode')).default;
      const qr = await QRCode.toDataURL(uri, { margin: 1, width: 360 });
      if (!cancelled) setSetup({ key, qr });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend]);
  return (
    <Gate title="Set up two-step sign-in" why="A code from your phone is a second proof that it is you. This is set up once.">
      <ol className="cms-steps">
        <li>
          Open an authenticator app <Why>It is on your phone, or can be: Google Authenticator, Microsoft Authenticator and Authy all work.</Why>
        </li>
        <li>
          Scan this <Why>In the app, add an account and point the camera here. If it cannot be scanned, type the letters below into the app.</Why>
          {setup ? (
            <>
              <img src={setup.qr} alt="QR code for your authenticator app" />
              <code>{setup.key}</code>
            </>
          ) : (
            !problem && <p className="cms-hint">Loading…</p>
          )}
        </li>
        <li>
          Type its six digits
          {setup && <CodeForm busy={busy} onSubmit={(code) => attempt(async () => (await backend.finishEnrolment(code), onDone()))} />}
        </li>
      </ol>
      <Wrong said={problem} />
      <button type="button" className="cms-btn cms-btn--quiet" onClick={() => backend.signOut()}>
        Sign out
      </button>
    </Gate>
  );
}
