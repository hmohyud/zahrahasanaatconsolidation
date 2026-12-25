/** Looks as pictures: one is chosen, with a finger, the mouse or the arrow keys, and the page shows it at once. Or things to add, each a button */
import React, { useEffect, useRef, useState } from 'react';
import { tip } from '../Tip';
import type { Field } from './Drawer';
import { draw } from './nodes';
import type { Picture } from './pictures';

export type Option = { value: string; label: string };
/** What a choice is called when there is to be nothing, not even what the site takes by itself (lib/looks.mjs) */
export const NOTHING = 'none';

/** Fits a drawing as wide as the window into its box: all of its width, or the piece that the choice is about.
 *  (what is lower than `LOW` is not drawn larger for it, so the headings of a row are all of one size) */
const LOW = 190;
function fit(box: HTMLElement, sheet: HTMLElement, show: Picture['show']) {
  sheet.style.transform = '';
  const [w, h] = [box.clientWidth, box.clientHeight];
  const page = sheet.getBoundingClientRect();
  const piece = show && sheet.querySelector(show[0])?.getBoundingClientRect();
  let [scale, x, y] = [w / page.width, 0, 0];
  if (piece?.height) {
    const by: Record<NonNullable<Picture['show']>[1], number> = {
      height: (h * 0.86) / Math.max(piece.height, LOW),
      whole: Math.min((h * 0.86) / Math.max(piece.height, LOW), (w * 0.94) / piece.width),
      width: Math.min((w * 0.94) / piece.width, (h * 0.88) / piece.height),
      drawing: (h * 0.92) / Math.min(piece.width, piece.height),
      mark: piece.height > 40 ? (h * 0.8) / piece.height : (w * 0.86) / 154, // the line is 154px wide (styles/page.css)
    };
    scale = by[show![1]];
    x = piece.left - page.left + piece.width / 2 - w / 2 / scale;
    y = piece.top - page.top + piece.height / 2 - h / 2 / scale;
    // (above a page there is no ground)
    if (show![1] !== 'mark') y = Math.max(0, y);
  }
  sheet.style.transform = `scale(${scale}) translate(${-x}px, ${-y}px)`;
}

/** The pictures are drawn one after another, a few in each moment, so that nothing else has to wait for them */
const waiting = new Set<() => void>();
function work() {
  const until = performance.now() + 8;
  for (const drawIt of waiting) {
    waiting.delete(drawIt);
    drawIt();
    if (performance.now() > until) break;
  }
  if (waiting.size) requestAnimationFrame(work);
}
function soon(drawIt: () => void): () => void {
  if (!waiting.size) requestAnimationFrame(work);
  waiting.add(drawIt);
  return () => void waiting.delete(drawIt);
}

/** Drawn when it comes into sight, and again when `of` changes */
export const Miniature = React.memo(
  function Miniature({ make }: { of: string; make: () => Picture }) {
    const box = useRef<HTMLSpanElement>(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
      const eye = new IntersectionObserver((all) => all.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '150px' });
      eye.observe(box.current!);
      return () => eye.disconnect();
    }, []);
    useEffect(() => {
      if (!seen) return;
      return soon(() => {
        const sheet = box.current!.firstElementChild as HTMLElement;
        try {
          const { drawn, show, looks } = make();
          box.current!.className = `cms-mini ${looks || ''}`;
          sheet.replaceChildren(draw(drawn));
          sheet.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
          fit(box.current!, sheet, show);
        } catch (e) {
          console.error(e); // a choice without its picture is still a choice
        }
      });
    });
    // (inert, for React 18: nothing in it is reached with the keyboard)
    return (
      <span ref={box} className="cms-mini" {...({ inert: '' } as object)}>
        <span className="cms-mini-sheet page-main" />
      </span>
    );
  },
  (a, b) => a.of === b.of,
);

/** Without the choices that would look here like the automatic one or one before them, such as words on one side with nothing to stand on the other */
export function telling(options: Option[], picture: (value?: string) => Picture, value?: string): Option[] {
  const seen = new Set([JSON.stringify(picture())]);
  return options.filter((option) => {
    const made = JSON.stringify(picture(option.value));
    const isNew = !seen.has(made);
    seen.add(made);
    return isNew || option.value === value;
  });
}

type Props = {
  /** `automatic`: what it is when nothing is chosen, if there is a word for it */
  choice: Field;
  /** What is offered, in one row of pictures or in several with a title. null is what the site takes by itself */
  parts: [title: string, options: (Option | null)[]][];
  /** They are things to add, and not a choice */
  things?: boolean;
  value?: string;
  picture: (value?: string) => Picture;
  /** What the pictures depend on, besides their own value */
  of: string;
  onPick: (value?: string) => void;
  /** Something else that can be done, at the end of the row */
  children?: React.ReactNode;
};
export default function Tiles({ choice, parts, things, value, picture, of, onPick, children }: Props) {
  const list = useRef<HTMLDivElement>(null);
  // in one row, the present choice is in sight
  useEffect(() => {
    const at = list.current!.querySelector<HTMLElement>('[aria-checked="true"]');
    if (at) list.current!.scrollLeft = at.offsetLeft - (list.current!.clientWidth - at.offsetWidth) / 2;
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tiles = Array.from(list.current!.querySelectorAll<HTMLElement>('.cms-tile'));
    const now = tiles.indexOf(document.activeElement as HTMLElement);
    if (now < 0) return;
    const { left, top } = tiles[now].getBoundingClientRect();
    const rows = (way: number) => tiles.filter((el) => (el.getBoundingClientRect().top - top) * way > 8);
    const nearest = (row: HTMLElement[]) => row.sort((a, b) => far(a) - far(b))[0];
    const far = (el: HTMLElement) => Math.abs(el.getBoundingClientRect().top - top) * 100 + Math.abs(el.getBoundingClientRect().left - left);
    const to = { ArrowRight: tiles[now + 1], ArrowLeft: tiles[now - 1], ArrowDown: nearest(rows(1)), ArrowUp: nearest(rows(-1)), Home: tiles[0], End: tiles[tiles.length - 1] }[e.key];
    if (!to) return;
    e.preventDefault();
    to.focus();
    if (to.getAttribute('role') === 'radio') to.click();
  };
  const [[, [first]]] = parts;
  // the one that the keyboard comes to: the present choice, or the first where that is not among them
  const isHere = parts.some(([, options]) => options.some((o) => (o?.value || undefined) === (value || undefined)));
  const tile = (option: Option | null) => {
    const own = option?.value;
    const chosen = (value || undefined) === own;
    const reached = (things || !isHere ? option === first : chosen) ? 0 : -1;
    return (
      <button key={own || ''} type="button" {...(things ? {} : { role: 'radio', 'aria-checked': chosen })} tabIndex={reached} className="cms-tile" {...tip(option ? option.label : choice.automatic || 'Automatic')} onClick={() => onPick(own)}>
        <Miniature of={`${of} ${own}`} make={() => picture(own)} />
        {things && <span className="cms-tile-name">{option!.label}</span>}
        {(option ? option.value === NOTHING : !choice.automatic) && <span className="cms-auto">{option ? 'None' : 'Auto'}</span>}
      </button>
    );
  };
  return (
    <div ref={list} className={`cms-tiles cms-tiles--${choice.name}`} role={things ? 'group' : 'radiogroup'} aria-label={choice.label} onKeyDown={onKeyDown}>
      {parts.map(([title, options]) => (
        <React.Fragment key={title}>
          {title && <h3>{title}</h3>}
          {options.map(tile)}
        </React.Fragment>
      ))}
      {children}
    </div>
  );
}
