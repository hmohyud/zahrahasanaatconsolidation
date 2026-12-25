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

/** Shows the page in another size. `thing`, or else what is in the middle of the window, keeps its place on the screen */
function resize(page: HTMLElement, thing: DOMRect | void, change: () => void) {
  const before = page.getBoundingClientRect();
  if (!before.height) return change();
  const middle = thing ? Math.min(Math.max(thing.top + thing.height / 2, 0), window.innerHeight) : window.innerHeight / 2;
  const part = (middle - before.top) / before.height;
  change();
  const { top, height } = page.getBoundingClientRect();
  window.scrollBy(0, top + part * height - middle);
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

/** While a drawer is open. `thing`: what it is about, on the page */
export function useBeside(drawer: RefObject<HTMLElement>, thing: () => DOMRect | void): boolean {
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
    resize(page, now.current(), () => {
      root.classList.add('cms-beside');
      lay();
    });
    const eye = new ResizeObserver(lay);
    eye.observe(page);
    window.addEventListener('resize', lay);
    return () => {
      eye.disconnect();
      window.removeEventListener('resize', lay);
      resize(page, undefined, () => {
        root.classList.remove('cms-beside');
        Object.assign(page.style, { width: '', transform: '', marginBottom: '' });
      });
    };
  }, [isBeside, drawer]);
  return isBeside;
}
