/**
 * Words that are typed where they stand on the page, outside of its text: a title, a button, a line of the footer.
 * Meanwhile a box of their own stands in their place, with nothing in it but the words, and the page must not be
 * drawn anew (SiteFrame.tsx sees to that). At the end it gets back what the site had drawn there.
 */

import { letters } from '../admin/util';

/** The element that shows these words and nothing else: this one, or one close around it */
export function elementWith(el: Element | null, words: string): HTMLElement | null {
  const wanted = letters(words);
  for (let i = 0; wanted && el && i < 3; i++, el = el.parentElement) {
    const shown = letters(el.textContent);
    if (shown === wanted) return el as HTMLElement;
    if (!wanted.includes(shown)) return null;
  }
  return null;
}

/** Where the cursor is at first: where someone clicked, at the end of the words, or around all of them */
export type Start = { x: number; y: number } | 'end' | 'all';
function select(box: HTMLElement, at: Start) {
  const range = document.createRange();
  range.selectNodeContents(box);
  if (at !== 'all') range.collapse();
  // (the second is Safari's name for it)
  const doc = document as any;
  const point = typeof at === 'object' && (doc.caretPositionFromPoint?.(at.x, at.y) || doc.caretRangeFromPoint?.(at.x, at.y));
  const node = point && (point.offsetNode || point.startContainer);
  if (node && box.contains(node)) range.setStart(node, point.offset ?? point.startOffset);
  if (at !== 'all') range.collapse(true);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

type Options = {
  at: Start;
  /** Enter begins another line. Otherwise it is the end, as Escape and a click elsewhere are */
  lines: boolean;
  /** Stands there while nothing is written */
  name: string;
  /** Something has to be written: if it is left empty, the words that were there come back */
  isNeeded: boolean;
  onType: (words: string) => void;
  onEnd: () => void;
};
/** Returns what ends it from outside. `isReplaced`: the page has got other words meanwhile */
export function typeIn(el: HTMLElement, words: string, { at, lines, name, isNeeded, onType, onEnd }: Options): (isReplaced?: boolean) => void {
  // from its first letter to its last: a small arrow beside them stays where it is
  const nodes = Array.from(el.childNodes);
  const written = nodes.filter((node) => letters(node.textContent));
  const drawn = nodes.slice(nodes.indexOf(written[0]), nodes.indexOf(written[written.length - 1]) + 1);
  const box = document.createElement('span');
  box.textContent = words;
  box.className = 'cms-typing';
  box.setAttribute('data-name', name);
  try {
    box.contentEditable = 'plaintext-only';
  } catch {
    box.contentEditable = 'true'; // an older browser
  }
  // (what follows on the page stays where it is, though the site may have set the words in more lines)
  el.style.minHeight = `${el.offsetHeight}px`;
  drawn[0].before(box);
  drawn.forEach((node) => node.remove());

  let isOver = false;
  const said = () => (box.textContent || '').replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  const end = (isReplaced = false) => {
    if (isOver) return;
    isOver = true;
    if (isNeeded && !isReplaced && !said().trim()) onType(words);
    box.replaceWith(...drawn);
    el.style.minHeight = '';
    onEnd();
  };
  const isWriting = (e: KeyboardEvent) => e.isComposing; // the keys belong to an input method
  box.addEventListener('input', () => {
    if (said().trim() || !isNeeded) onType(said());
    box.classList.toggle('is-empty', !box.textContent);
  });
  box.addEventListener('blur', () => end());
  box.addEventListener('keydown', (e) => {
    if (isWriting(e) || (e.key !== 'Escape' && (e.key !== 'Enter' || lines || e.shiftKey))) return;
    e.preventDefault();
    e.stopPropagation();
    end();
  });
  // (in a button, the space bar would press it)
  box.addEventListener('keyup', (e) => e.key === ' ' && e.preventDefault());
  box.addEventListener('paste', (e) => {
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData?.getData('text/plain') || '').replace(/\s+/g, ' '));
  });
  box.focus({ preventScroll: true });
  select(box, at);
  return end;
}
