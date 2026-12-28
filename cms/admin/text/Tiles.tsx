/** Looks as pictures: one is chosen, with a finger, the mouse or the arrow keys, and the page shows it at once. Or things to add, each a button */
import React, { useEffect, useRef, useState } from 'react';
import { tip } from '../Tip';
import type { Field } from './Drawer';
import { draw } from './nodes';
import type { Picture } from './pictures';

export type Option = { value: string; label: string };
/** What a choice is called when there is to be nothing, not even what the site takes by itself (lib/looks.mjs) */
export const NOTHING = 'none';

const addressIn = (value = '') => /url\("([^"]+)"\)/.exec(value)?.[1];
/** The gold of a section's ground or of a header by itself: the file that the site's styles draw before it, after it or at its
 *  heading (styles/looks), in the same colours and turned the same way, as large as the picture allows. Lines as fine as these
 *  would be too pale if they were drawn only once */
function goldOf(piece: Element): HTMLElement[] {
  for (const [el, part] of [[piece, '::before'], [piece, '::after'], [piece.firstElementChild, '::after']] as const) {
    const style = el && getComputedStyle(el, part);
    const mask = addressIn(style?.webkitMaskImage);
    const file = mask || addressIn(style?.backgroundImage);
    if (!style || !file || style.content === 'none') continue;
    const gold = document.createElement('span');
    gold.className = 'cms-gold';
    gold.style.background = mask ? `${style.backgroundImage} ${style.backgroundColor}` : `url("${file}") center / contain no-repeat`;
    if (mask) gold.style.webkitMask = gold.style.mask = `url("${file}") center / contain no-repeat`;
    // what is much taller or wider than the picture goes beyond it, and is large enough to be known again
    const drawing = new Image();
    drawing.onload = () => {
      const [own, box] = [drawing.naturalWidth / drawing.naturalHeight, gold.clientWidth / gold.clientHeight];
      const size = 100 * Math.min(1.5, Math.max(own / box, box / own));
      if (size > 105) for (const one of all) one.style.setProperty(mask ? 'mask-size' : 'background-size', own < box ? `auto ${size}%` : `${size}% auto`);
    };
    gold.style.rotate = style.rotate;
    if (new DOMMatrix(style.transform).a < 0 || /^-/.test(style.scale)) gold.style.scale = '-1 1';
    const all = [gold, ...Array.from({ length: mask ? 2 : 5 }, () => gold.cloneNode() as HTMLElement)];
    drawing.src = file;
    return all;
  }
  return [];
}

/** Fits a drawing as wide as the window into its box: all of its width, or the piece that the choice is about.
 *  (what is lower than `LOW` is not drawn larger for it, so the headings of a row are all of one size) */
const LOW = 190;
function fit(box: HTMLElement, sheet: HTMLElement, show: Picture['show']) {
  sheet.style.transform = '';
  const [w, h] = [box.clientWidth, box.clientHeight];
  const page = sheet.getBoundingClientRect();
  const thing = show && sheet.querySelector(show[0]);
  let piece = thing?.getBoundingClientRect();
  // (what has something beside it is seen with that)
  if (show?.[1] === 'top' && piece && piece.width < 0.7 * page.width) piece = new DOMRect(page.left, piece.top, page.width, piece.height);
  let [scale, x, y] = [w / page.width, 0, 0];
  if (show?.[1] === 'gold') box.append(...(thing ? goldOf(thing) : []));
  else if (piece?.height) {
    const by: Record<string, number> = {
      height: (h * 0.86) / Math.max(piece.height, LOW),
      whole: Math.min((h * 0.86) / Math.max(piece.height, LOW), (w * 0.94) / piece.width),
      width: Math.min((w * 0.94) / piece.width, (h * 0.88) / piece.height),
      top: (w * 0.92) / piece.width,
      drawing: (h * 0.92) / Math.min(piece.width, piece.height),
      // (the stem above and below a mark goes beyond the picture; the line is 154px wide: styles/page.css)
      mark: piece.height > 40 ? (h * 1.4) / piece.height : (w * 0.86) / 154,
      letter: w / 250,
    };
    scale = by[show![1]];
    x = piece.left - page.left + piece.width / 2 - w / 2 / scale;
    y = piece.top - page.top + (show![1] === 'top' && piece.height * scale > h ? -0.04 * h : piece.height / 2 - h / 2 / scale);
    // (above a page there is no ground)
    if (show![1] !== 'mark') y = Math.max(0, y);
    // (its ground begins above it, at the edge of the page)
    if (show![1] === 'letter') [x, y] = [0, piece.top - page.top - 46];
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
          box.current!.replaceChildren(sheet);
          sheet.replaceChildren(draw(drawn));
          sheet.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
          sheet.querySelectorAll('details').forEach((el) => (el.open = false)); // (as they are on the website)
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
        {(option ? option.value === NOTHING : !choice.automatic) && <span className="cms-tile-name">{option ? 'None' : 'Auto'}</span>}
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
