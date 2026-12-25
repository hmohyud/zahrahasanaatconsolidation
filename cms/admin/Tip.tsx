/**
 * The one tip of the editor: what a button, a picture or a (?) has to say to whoever wants to know.
 *
 * It comes when the pointer has rested on something with `data-tip` for a moment, at once when the keyboard gets
 * there, after a long press of a finger, and at a tap on a (?). Whatever is done next takes it away again.
 * Nothing in the editor has a `title`: the browser would show that as well.
 */
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const REST = 800;
/** On a (?), which is there for nothing else, and right after another tip */
const SOON = 120;
const PRESS = 500;
const EDGE = 8;
const WHY = 'cms-why';

/** For a button with nothing but a picture on it: its name, and what more there is to say about it */
export const tip = (name: string, more = '') => ({ 'aria-label': name, 'data-tip': more ? `${name}\n${more}` : name });

/** A (?) beside what needs explaining. Two lines at most */
export const Why = ({ children }: { children: string }) => (
  <button type="button" className={WHY} aria-label="Explain" data-tip={children}>
    ?
  </button>
);

const tipped = (target: EventTarget | null) => (target as Element | null)?.closest?.<HTMLElement>('[data-tip]') || null;

/** Stands once in each window of the editor */
export default function Tips() {
  const [shown, setShown] = useState<{ el: HTMLElement; words: string } | null>(null);
  const now = useRef(shown);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    let timer = 0;
    let over: HTMLElement | null = null;
    let wentAt = 0;
    let finger: { x: number; y: number; held: boolean; was: HTMLElement | null } | null = null;
    let isGoing = false; // someone goes from button to button with the keyboard. (Closing a window also brings them to one)
    const set = (el: HTMLElement | null) => {
      now.current = el && el.isConnected ? { el, words: el.dataset.tip || '' } : null;
      setShown(now.current);
    };
    const hide = () => {
      window.clearTimeout(timer);
      if (!now.current) return;
      wentAt = Date.now();
      set(null);
    };
    const showIn = (ms: number, el: HTMLElement) => {
      timer = window.setTimeout(() => {
        if (finger) finger.held = true;
        set(el);
      }, ms);
    };

    const onOver = (e: PointerEvent) => {
      const el = tipped(e.target);
      if (e.pointerType === 'touch' || el === over) return;
      over = el;
      hide();
      if (el) showIn(el.classList.contains(WHY) || Date.now() - wentAt < 300 ? SOON : REST, el);
    };
    const onLeave = () => {
      over = null;
      hide();
    };
    const onDown = (e: PointerEvent) => {
      const was = now.current?.el || null;
      hide();
      isGoing = false;
      finger = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, held: false, was } : null;
      const el = tipped(e.target);
      if (finger && el) showIn(PRESS, el);
    };
    const onMove = (e: PointerEvent) => {
      if (finger && !finger.held && Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > 10) window.clearTimeout(timer);
    };
    const onUp = () => finger && !finger.held && window.clearTimeout(timer);
    // what a long press has explained is not pressed as well; a tap on a (?) shows it, or puts it away
    const onClick = (e: MouseEvent) => {
      const el = tipped(e.target);
      const { held, was } = finger || { held: false, was: null };
      finger = null;
      if (held) {
        e.preventDefault();
        e.stopPropagation();
      } else if (el?.classList.contains(WHY)) {
        if (was !== el) set(el);
      } else hide();
    };
    const onMenu = (e: Event) => finger && tipped(e.target) && e.preventDefault();
    const onFocus = (e: FocusEvent) => {
      const el = tipped(e.target);
      if (el && el === e.target && isGoing) {
        hide();
        set(el);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      isGoing = /^(Tab|Arrow|Home|End)/.test(e.key);
      if (e.key !== 'Escape' || !now.current) return;
      hide();
      e.stopPropagation();
    };
    // the wheel, or a finger, takes what it is about somewhere else; the keyboard brings what it goes to into view
    const onScroll = () => now.current && (now.current.el === document.activeElement ? setShown({ ...now.current }) : hide());

    const events: [string, (e: any) => void][] = [
      ['pointerover', onOver],
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onUp],
      ['click', onClick],
      ['contextmenu', onMenu],
      ['focusin', onFocus],
      ['focusout', hide],
      ['keydown', onKey],
      ['scroll', onScroll],
    ];
    events.forEach(([name, on]) => window.addEventListener(name, on, true));
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.clearTimeout(timer);
      events.forEach(([name, on]) => window.removeEventListener(name, on, true));
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  useLayoutEffect(() => {
    if (!shown) return;
    const { el, words } = shown;
    const tip = box.current!;
    const thing = el.getBoundingClientRect();
    const [width, height] = [document.documentElement.clientWidth, window.innerHeight];
    const above = thing.top - tip.offsetHeight - EDGE;
    const below = thing.bottom + EDGE;
    const isLow = thing.top > height / 2;
    tip.style.top = `${above >= EDGE && (isLow || below + tip.offsetHeight > height - EDGE) ? above : below}px`;
    tip.style.left = `${Math.max(EDGE, Math.min(thing.left + thing.width / 2 - tip.offsetWidth / 2, width - tip.offsetWidth - EDGE))}px`;
    const isNamed = words === el.getAttribute('aria-label');
    if (!isNamed) el.setAttribute('aria-describedby', id);
    // it goes with what it is about
    const eye = new MutationObserver(() => el.isConnected || setShown((now.current = null)));
    eye.observe(document.body, { childList: true, subtree: true });
    return () => {
      eye.disconnect();
      if (!isNamed) el.removeAttribute('aria-describedby');
    };
  }, [shown, id]);

  if (!shown) return null;
  const [name, ...more] = shown.words.split('\n');
  return (
    <div ref={box} id={id} role="tooltip" className="cms-tip" data-cms-ui="">
      {more.length ? <b>{name}</b> : name}
      {more.length > 0 && <span>{more.join(' ')}</span>}
    </div>
  );
}

export const tipCss = `
.cms-tip { position:fixed; top:0; left:0; z-index:2147483600; width:max-content; max-width:min(360px, calc(100vw - 16px)); padding:7px 11px; border-radius:8px; background:#1c2420; color:#fff; font:12.5px/1.4 Inter,system-ui,sans-serif; letter-spacing:normal; text-align:center; text-transform:none; text-wrap:balance; pointer-events:none; box-shadow:0 4px 16px rgba(0,0,0,.28); }
.cms-tip b { display:block; font-weight:600; }
.cms-tip span { display:block; opacity:.86; }
[data-tip] { -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }
.cms-why { position:relative; flex:none; display:inline-flex; align-items:center; justify-content:center; width:17px; height:17px; margin:0; padding:0; border:1px solid currentColor; border-radius:50%; background:none; color:var(--c-soft); font:600 11px/1 Inter,system-ui,sans-serif; cursor:help; }
.cms-why:hover, .cms-why:focus-visible { background:var(--c-ink); border-color:var(--c-ink); color:#fff; }
/* small to look at, large to touch */
.cms-why::after { content:""; position:absolute; inset:-12px; }
`;
