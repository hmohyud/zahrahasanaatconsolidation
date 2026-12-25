/** The small round buttons that lie over the page, each at what it is about: a cog that opens its settings, or a "+". They take no room in it */
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { GearIcon } from '../icons';
import { tip } from '../Tip';
import { FINGER, is } from './beside';

export type Cog = {
  key: string;
  /** What it is about, for the styles and for whoever looks for it */
  kind: string;
  title: string;
  icon?: React.ReactNode;
  /** Looked for again whenever something has moved */
  thing: () => Element | null | undefined;
  /** In its upper corner at the right or at the left (`start`: the large ones for fingers on its edge, for the words begin there), on
   *  that corner (for something small), after the first line of its words, or in the middle of its lower edge */
  where: 'corner' | 'start' | 'badge' | 'end' | 'gap';
  on: () => void;
};

/** Where a cog of this size stands in a page with these edges */
function spotOf(thing: Element, where: Cog['where'], size: number, page: DOMRect): { x: number; y: number } {
  const box = thing.getBoundingClientRect();
  if (where === 'gap') return { x: page.left + (page.width - size) / 2, y: box.bottom - size / 2 };
  if (where === 'badge') return { x: box.right - size / 2, y: box.top - size / 2 };
  if (where === 'corner') return { x: box.right - size - 10, y: box.top + 10 };
  if (where === 'start') return { x: box.left + 10, y: size > 30 ? box.top - size / 2 : box.top + 10 };
  const range = document.createRange();
  range.selectNodeContents(thing);
  const line = range.getClientRects()[0] || box;
  // a line that fills the page has no room after it: then above its end
  const isFull = line.right + 12 + size + 8 > page.right;
  return { x: line.right + 12, y: isFull ? line.top - size : line.top + (line.height - size) / 2 };
}

/** `keep`: whoever is writing goes on writing */
export default function Layer({ cogs, keep = false }: { cogs: Cog[]; keep?: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const now = useRef(cogs);
  now.current = cogs;
  const place = () => {
    const page = document.querySelector('.cms-page');
    if (!page || !layer.current?.childElementCount) return;
    const edges = page.getBoundingClientRect();
    const size = is(FINGER) ? 40 : 30;
    Array.from(layer.current.children as HTMLCollectionOf<HTMLElement>).forEach((el, i) => {
      const cog = now.current[i];
      const thing = cog?.thing();
      el.style.visibility = thing ? '' : 'hidden';
      if (!thing) return;
      const { x, y } = spotOf(thing, cog.where, size, edges);
      el.style.left = `${Math.max(edges.left + 4, Math.min(x, edges.right - size - 8)) + window.scrollX}px`;
      el.style.top = `${Math.max(edges.top + 4, y) + window.scrollY}px`;
    });
  };
  useLayoutEffect(place);
  // photos that load, the switch to the phone, and the drawer beside the page move everything
  useEffect(() => {
    const eye = new ResizeObserver(place);
    eye.observe(document.querySelector('.cms-page')!);
    window.addEventListener('resize', place);
    return () => {
      eye.disconnect();
      window.removeEventListener('resize', place);
    };
  }, []);
  return (
    <div ref={layer} data-cms-ui="">
      {cogs.map(({ key, kind, title, icon, on }) => (
        <button key={key} type="button" data-cog={kind} className="cms-gear cms-gear--page" {...tip(title)} onMouseDown={(e) => keep && e.preventDefault()} onClick={on}>
          {icon || <GearIcon />}
        </button>
      ))}
    </div>
  );
}
