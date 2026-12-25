/** Everything about signing in: the way into the editor, the code from the person's phone, and doing it again before something important */
import React, { useEffect, useRef, useState } from 'react';
import { Backend } from '../backend/types';
import { Dialog, Face, saying, Wrong, type Said } from './Dialog';
import { CopyIcon } from './icons';
import { FINGER, is } from './text/beside';
import { tip, Why } from './Tip';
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
  const box = useRef<HTMLInputElement>(null);
  // the sixth digit sends it; one that was not right is marked, and the next takes its place
  const take = (typed: string) => {
    const digits = typed.replace(/[^0-9]/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6 && digits !== code && !busy) onSubmit(digits);
  };
  useEffect(() => {
    if (!busy && code.length === 6) box.current?.select?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  return (
    <form className="cms-row" onSubmit={(e) => (e.preventDefault(), code.length === 6 && !busy && onSubmit(code))}>
      <input
        ref={box}
        className="cms-input cms-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        aria-label="Six-digit code"
        placeholder="000000"
        value={code}
        onChange={(e) => take(e.target.value)}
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

/** The letters that stand for the picture, to be typed or put into the app by hand */
function Key({ letters }: { letters: string }) {
  const [isCopied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(letters).then(() => setCopied(true), () => undefined);
  return (
    <p className="cms-key">
      <code>{letters}</code>
      <button type="button" className="cms-icon" {...tip(isCopied ? 'Copied' : 'Copy')} onClick={copy}>
        <CopyIcon />
      </button>
    </p>
  );
}

/**
 * First visit: links an authenticator app to this account. The app that is on this very device cannot scan its own
 * screen: there a link opens it with the account filled in. (It says what the picture says, and goes nowhere but to the app.)
 */
export function Enrol({ backend, onDone }: { backend: Backend; onDone: () => void }) {
  const [setup, setSetup] = useState<{ key: string; qr: string; uri: string } | null>(null);
  const [isTouch] = useState(() => is(FINGER));
  const { busy, problem, attempt } = useSteps();
  useEffect(() => {
    let cancelled = false;
    attempt(async () => {
      const { uri, key } = await backend.startEnrolment();
      const QRCode = (await import('qrcode')).default;
      const qr = await QRCode.toDataURL(uri, { margin: 1, width: 360 });
      if (!cancelled) setSetup({ key, qr, uri });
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
          {isTouch ? 'Have an authenticator app' : 'Open an authenticator app'}{' '}
          <Why>{`${isTouch ? 'An iPhone or iPad has one already: Passwords.' : 'It is on your phone, or can be.'} Google Authenticator, Microsoft Authenticator and Authy all work.`}</Why>
        </li>
        <li>
          {isTouch ? (
            <>
              {setup && (
                <a className="cms-btn cms-btn--primary cms-btn--big" href={setup.uri}>
                  Add it on this device
                </a>
              )}{' '}
              <Why>The app opens with everything filled in. If none does, copy the letters below into it. If it is on another phone, scan the picture with that one.</Why>
            </>
          ) : (
            <>
              Scan this <Why>In the app, add an account and point the camera here. If it cannot be scanned, type the letters below into the app.</Why>
            </>
          )}
          {setup ? (
            <>
              <a className="cms-scan" href={setup.uri}>
                <img src={setup.qr} alt="QR code for your authenticator app" />
              </a>
              <Key letters={setup.key} />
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
