/**
 * Where the drawer stands. On a wide window it is at the right with the page beside it: all of the page, as wide as
 * it was, only drawn smaller, so that nothing on it is covered and nothing is set out anew. Elsewhere it comes from below.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export const WIDE = '(min-width: 1000px), (min-width: 640px) and (max-height: 500px)';
export const NARROW = '(max-width: 639px)';
export const FINGER = '(pointer: coarse)';
/** Nothing is seen by pointing at it */
export const NO_HOVER = '(hover: none)';
export const is = (query: string): boolean => window.matchMedia(query).matches;
export const isCalm = () => is('(prefers-reduced-motion: reduce)');
/** The same for what is drawn: drawn again when it changes */
export function useMedia(query: string): boolean {
  const [now, setNow] = useState(() => is(query));
  useEffect(() => {
    const list = window.matchMedia(query);
    const on = () => setNow(list.matches);
    list.addEventListener('change', on);
    return () => list.removeEventListener('change', on);
  }, [query]);
  return now;
}

/** The height on the screen at which a thing is seen, or else the middle of the window */
function heightOf(thing: DOMRect | void): number {
  const box = thing || { top: 0, bottom: window.innerHeight };
  const [top, bottom] = [Math.max(box.top, 0), Math.min(box.bottom, window.innerHeight)];
  return top <= bottom ? (top + bottom) / 2 : window.innerHeight / 2;
}
/** Where the pointer or the finger presses at this moment */
const pressed = (): number | undefined => (window.event instanceof MouseEvent && window.event.detail ? window.event.clientY : undefined);

/** Shows the page in another size. What is at the height `y` on the screen stays there, and a page that is seen from its top is so still */
function resize(page: HTMLElement, y: number, change: () => void) {
  const before = page.getBoundingClientRect();
  if (!before.height) return change();
  const part = (y - before.top) / before.height;
  const isAtTop = window.scrollY < 1;
  change();
  const now = page.getBoundingClientRect();
  if (!isAtTop) window.scrollBy(0, now.top + part * now.height - y);
  // what lies over the page finds its place again
  const settled = () => window.dispatchEvent(new Event('resize'));
  if (isCalm()) return settled();
  const after = page.getBoundingClientRect();
  const from = `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / page.offsetWidth})`;
  const root = document.documentElement.classList;
  root.add('cms-moving');
  page.animate([{ transform: from }, { transform: `scale(${after.width / page.offsetWidth})` }], { duration: 240, easing: 'cubic-bezier(.3, .7, .2, 1)' }).onfinish = () => {
    root.remove('cms-moving');
    settled();
  };
}

/** Moves the page, if it must, so that something is seen: between the site's bar and a drawer from below, or anywhere in
 *  the window beside it. All of it, if there is room, or a good part */
export function reveal(box: DOMRect | void, drawer: Element | null, atOnce = isCalm()) {
  if (!box || !box.height) return;
  const isBeside = !!drawer && is(WIDE);
  const from = isBeside ? 0 : document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
  // (a drawer from below may still be on its way up)
  const to = window.innerHeight - (drawer && !isBeside ? (drawer as HTMLElement).offsetHeight : 0);
  const seen = Math.min(box.bottom, to) - Math.max(box.top, from);
  const room = to - from;
  if (seen >= Math.min(box.height, isBeside ? room * 0.4 : box.height > room ? room * 0.75 : room) - 1) return;
  window.scrollBy({ top: box.top - from - Math.max(0, room - box.height) / 2, behavior: atOnce ? 'instant' : 'smooth' });
}

/** While a drawer is open. `thing`: what it is about, on the page */
export function useBeside(drawer: RefObject<HTMLElement>, thing: () => DOMRect | void) {
  const isBeside = useMedia(WIDE);
  const now = useRef(thing);
  now.current = thing;
  useLayoutEffect(() => {
    const page = document.querySelector<HTMLElement>('.cms-page');
    if (!isBeside || !page) return;
    const root = document.documentElement;
    const [bar, side] = [window.innerWidth - root.clientWidth, drawer.current!.offsetWidth]; // the page's scrollbar goes meanwhile
    const lay = () => {
      const width = window.innerWidth - bar;
      const scale = (window.innerWidth - side) / width;
      Object.assign(page.style, { width: `${width}px`, transform: `scale(${scale})`, marginBottom: `${page.offsetHeight * (scale - 1)}px` });
    };
    // what was pressed stays where it is under the pointer, now and when the drawer closes
    const start = pressed() ?? heightOf(now.current());
    const { top, height } = page.getBoundingClientRect();
    const part = (start - top) / height;
    resize(page, start, () => {
      root.classList.add('cms-beside');
      lay();
    });
    const eye = new ResizeObserver(lay);
    eye.observe(page);
    window.addEventListener('resize', lay);
    return () => {
      eye.disconnect();
      window.removeEventListener('resize', lay);
      const { top, height } = page.getBoundingClientRect();
      const y = top + part * height;
      resize(page, y > 0 && y < window.innerHeight ? y : heightOf(now.current()), () => {
        root.classList.remove('cms-beside');
        Object.assign(page.style, { width: '', transform: '', marginBottom: '' });
      });
    };
  }, [isBeside, drawer]);
  return isBeside;
}
