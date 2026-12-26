/**
 * Of the choices for a look only those are offered that change something in this place and at this width: all of them are
 * drawn once, out of sight, and what is to be seen of each is compared.
 */
import { draw } from './nodes';
import type { Picture } from './pictures';
import type { Option } from './Tiles';

type Seen = [left: number, top: number, width: number, height: number, letters: number, looks: string][];
/** (what comes further down in a section is not seen in its picture) */
const MOST = 60;
let sheets: HTMLElement | undefined;

/** Where words, photos and grounds stand in it, in which size and colours, and what its styles draw around them */
function seenIn(sheet: HTMLElement): Seen {
  const from = sheet.getBoundingClientRect();
  return Array.from(sheet.querySelectorAll('*')).slice(0, MOST).flatMap((el): Seen => {
    const { left, top, width, height } = el.getBoundingClientRect();
    if (!width || !height) return [];
    const own = getComputedStyle(el);
    const around = ['::before', '::after'].map((part) => {
      const style = getComputedStyle(el, part);
      return /^(none|normal)$/.test(style.content) ? '' : [style.content, style.left, style.top, style.width, style.height, style.backgroundImage, style.webkitMaskImage].join();
    });
    const isOfWords = Array.from(el.childNodes).some((child) => child.nodeType === 3 && child.textContent!.trim());
    const words = isOfWords ? [own.textAlign.replace('start', 'left'), own.color].join() : '';
    const photo = /^(img|svg)$/i.test(el.tagName) ? own.objectFit : '';
    const ground = [own.backgroundImage, own.borderWidth, own.boxShadow].join().replace(/none|0px|,/g, '') || own.backgroundColor.replace('rgba(0, 0, 0, 0)', '');
    const looks = [words, photo, ground && ground + own.borderRadius, ...around];
    return looks.some(Boolean) ? [[left - from.left, top - from.top, width, height, isOfWords ? parseFloat(own.fontSize) : 0, looks.join(' ')]] : [];
  });
}
function seenOf(name: string, pictures: Picture[]): Seen[] {
  const byLooks = (made: Picture): Seen => [[0, 0, 0, 0, 0, made.differs ?? JSON.stringify(made.whole || made.drawn)]];
  // (without a layout, as in the tests, only how they are made can be compared)
  if (pictures.every((made) => made.differs !== undefined) || !document.body.clientWidth) return pictures.map(byLooks);
  if (!sheets) {
    sheets = document.createElement('div');
    sheets.setAttribute('data-cms-ui', '');
    document.body.appendChild(sheets);
  }
  sheets.className = `cms-alike cms-tiles--${name}`;
  sheets.replaceChildren(
    ...pictures.map(({ drawn, whole = drawn, looks }) => {
      const box = document.createElement('span');
      box.className = `cms-mini ${looks || ''}`;
      const sheet = box.appendChild(document.createElement('span'));
      sheet.className = 'cms-mini-sheet page-main';
      sheet.append(draw(whole));
      return box;
    })
  );
  const seen = Array.from(sheets.children, (box) => seenIn(box.firstElementChild as HTMLElement));
  sheets.replaceChildren();
  return seen;
}
/** A few pixels are not seen. And of words that stand a little further in, nobody could say what the difference is */
const nearly = (name: string) => (name === 'text' ? Math.max(24, document.body.clientWidth * 0.07) : 4);
const isLike = (a: Seen, b: Seen, near: number) =>
  a.length === b.length && a.every((one, i) => one.every((x, k) => (typeof x === 'number' ? Math.abs(x - (b[i][k] as number)) < (k === 4 ? 3 : near) : x === b[i][k])));

/** The choices of a row that look different here. What looks like the automatic one is left out, such as words on one side with
 *  nothing to stand on the other; and of several that are alike the present choice stays, or else the first */
export function telling(options: Option[], picture: (value?: string) => Picture, value?: string, name = ''): Option[] {
  const [auto, ...looks] = seenOf(name, [undefined, ...options.map((o) => o.value)].map(picture));
  const seen = [auto];
  const near = nearly(name);
  const isNew = (option: Option) => {
    const own = looks[options.indexOf(option)];
    return !seen.some((one) => isLike(one, own, near)) && !!seen.push(own);
  };
  const kept = new Set([...options.filter((o) => o.value === value), ...options].filter(isNew));
  return options.filter((option) => kept.has(option));
}
