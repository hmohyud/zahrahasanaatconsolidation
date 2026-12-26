/** A window over the page, a question in one, and a line above the page. What explains any of them is behind its (?) */
import React, { useEffect, useRef, useState } from 'react';
import { useClosesWithBack } from './address';
import { CloseIcon } from './icons';
import { tip, Why } from './Tip';

const REACHED = 'button:not([disabled]), input:not([disabled]):not([hidden]), select, textarea, a[href]';

/** Around whatever is alone in the window, as signing in is: the website's name, and its open door (styles/looks/headers-drawn.css) */
export const Face = ({ children }: { children: React.ReactNode }) => (
  <div className="cms-face">
    <span className="cms-face-door tile--door" />
    <div className="cms-face-words">
      <p className="cms-face-name">Zahra Hasanaat</p>
      {children}
    </div>
  </div>
);

/** `kind`: a wide one, or one that takes the whole window and has the website's face */
export function Dialog({ title, why, onClose, children, kind }: { title: string; why?: string; onClose: () => void; children: React.ReactNode; kind?: 'wide' | 'face' }) {
  const box = useRef<HTMLDivElement>(null);
  useClosesWithBack(onClose);
  // the keyboard comes in here, stays in here, and goes back to where it was
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!box.current!.contains(before)) box.current!.focus();
    return () => before?.focus?.();
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      return onClose();
    }
    if (e.key !== 'Tab') return;
    const all = Array.from(box.current!.querySelectorAll<HTMLElement>(REACHED));
    const [from, to] = e.shiftKey ? [all[0], all[all.length - 1]] : [all[all.length - 1], all[0]];
    if (document.activeElement !== from && document.activeElement !== box.current) return;
    e.preventDefault();
    to?.focus();
  };
  const inside = (
    <>
      <div className="cms-dialog-head">
        <strong>{title}</strong>
        {why && <Why>{why}</Why>}
        <button type="button" className="cms-icon cms-dialog-close" {...tip('Close')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="cms-dialog-body">{children}</div>
    </>
  );
  return (
    <div className={`cms-overlay${kind === 'face' ? ' cms-overlay--face' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={`cms-dialog${kind ? ` cms-dialog--${kind}` : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={onKeyDown}>
        {kind === 'face' ? <Face>{inside}</Face> : inside}
      </div>
    </div>
  );
}

/** Something to be said yes to first. `look`: another way out, which is to look at what it is about */
export type Question = { title: string; why?: string; yes: string; look?: [label: string, show: () => void] };
export type Ask = (question: Question) => Promise<boolean>;

export function Asking({ title, why, yes, look, onAnswer }: Question & { onAnswer: (is: boolean) => void }) {
  // It can come up while someone is typing on the page, or clicks twice where once is enough. So the keyboard is not on
  // "yes", and whatever comes in the first moment is no answer yet
  const since = useRef(Date.now());
  const answer = (is: boolean, then?: () => void) => {
    if (Date.now() - since.current < 600) return;
    onAnswer(is);
    then?.();
  };
  return (
    <Dialog title={title} why={why} onClose={() => answer(false)}>
      <div className="cms-row cms-ask">
        <button type="button" className="cms-btn cms-btn--primary" onClick={() => answer(true)}>
          {yes}
        </button>
        {look && (
          <button type="button" className="cms-btn" onClick={() => answer(false, look[1])}>
            {look[0]}
          </button>
        )}
        <button type="button" className="cms-btn cms-btn--quiet" onClick={() => answer(false)}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}

/** What is said, in a few words, and what is behind the (?) beside it */
export type Said = { words: string; why?: string };
/** What an error has to say to the person at the screen */
export const saying = (e: any): Said => ({ words: e?.message || 'That did not work. Try again.', why: e?.more });
/** What went wrong, where it did */
export const Wrong = ({ said }: { said: Said | null }) =>
  said && (
    <p className="cms-error" role="alert">
      {said.words} {said.why && <Why>{said.why}</Why>}
    </p>
  );
export const NOT_KEPT: Said = { words: 'Your changes could not be kept on this computer', why: 'Its storage is full or switched off. Publish before you leave this page.' };

/** What stood in the way, over the page until it is put right or closed. `go`: leads to where it is */
export type Trouble = { title?: string; list: (Said & { go?: () => void })[] };
export function Troubles({ title, list, onClose }: Trouble & { onClose: () => void }) {
  return (
    <div className="cms-problems" role="alert">
      <div>
        {title && <strong>{title}</strong>}
        {list.map(({ words, why, go }, i) => (
          <p key={i}>
            {go ? (
              <button type="button" className="cms-link" onClick={go}>
                {words}
              </button>
            ) : (
              words
            )}{' '}
            {why && <Why>{why}</Why>}
          </p>
        ))}
      </div>
      <button type="button" className="cms-icon" {...tip('Close')} onClick={onClose}>
        <CloseIcon />
      </button>
    </div>
  );
}

/** What has been done, and perhaps the way back from it, or `hint`, to something that is missing. It goes by itself, unless the pointer or the keyboard is on it */
export type Note = Said & { undo?: () => void; hint?: { words: string; go: () => void } };
export function Notice({ words, why, undo, hint, onGone }: Note & { onGone: () => void }) {
  const [held, hold] = useState(false);
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (held) return;
    const timer = window.setTimeout(() => gone.current(), undo ? 20_000 : 8000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, words]);
  return (
    <div className="cms-notice" role="status" onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
      {words}{' '}
      {undo && (
        <button type="button" className="cms-link" onClick={undo}>
          Undo
        </button>
      )}{' '}
      {hint && (
        <button type="button" className="cms-link" onClick={() => (onGone(), hint.go())}>
          {hint.words}
        </button>
      )}{' '}
      {why && <Why>{why}</Why>}
    </div>
  );
}

/** Said above a page that was changed since its changes here were begun: by someone else, by the same person elsewhere, or in its file (`by` is empty) */
export function Newer({ by, me, onShow, onKeep }: { by: string; me: string; onShow: () => void; onKeep: () => void }) {
  const isTheirs = !!by && by !== me;
  return (
    <Line name="newer" why={`Undo brings yours back. ${isTheirs ? 'Theirs' : 'The other one'} is replaced only when you publish.`}>
      {isTheirs ? `${by} changed this page` : by ? 'You changed this page in another window' : 'The website has a newer version of this page'}{' '}
      <button type="button" className="cms-link" onClick={onShow}>
        {isTheirs ? 'Show theirs' : 'Show it'}
      </button>{' '}
      <button type="button" className="cms-link" onClick={onKeep}>
        {isTheirs ? 'Keep mine' : 'Keep this'}
      </button>
    </Line>
  );
}

/** A line above the page, for as long as it is so. `name` says which one it is */
export function Line({ name, why, children }: { name: string; why?: string; children: React.ReactNode }) {
  return (
    <div className="cms-line" data-line={name} role="status">
      <span>{children}</span>
      {why && <Why>{why}</Why>}
    </div>
  );
}
