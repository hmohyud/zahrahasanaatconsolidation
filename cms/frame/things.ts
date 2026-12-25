/**
 * The things on a page that have settings of their own, outside of its text: the sections of the homepage, the cards
 * and buttons in them, the entries of the menus, the footer. A thing is called by its place in the document, as
 * "programs.2" is the third card. Where it is on the page is known from the fields whose words and pictures are there.
 */
import { asset } from '../../lib/url';
import { hasMarker, markersIn } from '../shared/tagging.mjs';
import type { Path } from '../admin/text/ways';
import { letters } from '../admin/util';

/** One field of a document (markDocument in cms/shared/tagging.mjs) */
export type Field = { id: number; path: Path; type: string; label: string; owner: Path; marked: boolean };
const isNumber = (key: string) => /^\d+$/.test(key);
export const pathOf = (at: string): Path => at.split('.').filter(Boolean).map((key) => (isNumber(key) ? Number(key) : key));

/** The sections of the homepage, each called by the place of its looks, with everything else that it is made of */
export const BANDS: Record<string, string[]> = {
  hero: [],
  'look.welcome': ['why'],
  'look.film': ['film'],
  'look.programs': ['programs', 'sections.programsTitle', 'sections.programsSubtitle', 'sections.cardLinkLabel'],
  'look.figures': ['impact', 'sections.impactTitle'],
  'look.feature': ['feature'],
  'look.stories': ['featuredStories', 'sections.storiesTitle', 'sections.storiesSubtitle', 'sections.storiesButtonLabel'],
  'look.call': ['cta'],
};
/** Its element */
export const holderOf = (band: string) => (band === 'hero' ? '.hero' : `.home-${band.slice('look.'.length)}`);
const isIn = (at: string, thing: string) => at === thing || at.startsWith(`${thing}.`);

/** The thing that something belongs to: a word or a photo to its card, a card to its section, an entry of a list to the
 *  entry of the menu that opens it, an entry of the menu to the whole. '' is the whole */
export function around(at: string): string {
  const keys = at.split('.');
  for (let n = keys.length - 1; n > 1; n--) if (isNumber(keys[n - 1])) return keys.slice(0, n).join('.');
  if (at in BANDS) return '';
  const band = Object.keys(BANDS).find((name) => [name, ...BANDS[name]].some((part) => isIn(at, part)));
  return band || (keys.length > 1 && !isNumber(keys[1]) ? keys[0] : '');
}

/** The elements of each field, by its place in the document */
export type Places = Map<string, HTMLElement[]>;

/** The smallest element that holds a whole thing. What is drawn twice, as the menu is in the site index, counts in the first place */
export function elementOf(places: Places, thing: string): Element | null {
  if (thing in BANDS) return document.querySelector(holderOf(thing));
  const all = Array.from(places).flatMap(([at, elements]) => (isIn(at, thing) ? elements : []));
  const area = (el: Element) => el.closest('.site-header, main, .site-footer');
  const own = all.filter((el) => area(el) === area(all[0]));
  let el: Element | null = all[0] || null;
  while (el && !own.every((other) => el!.contains(other))) el = el.parentElement;
  return el;
}

/** The cards, buttons and links that are on the page, by the element that holds each of them */
export function itemsOn(places: Places): Map<Element, string> {
  if (!known.has(places)) {
    const items = new Set<string>();
    for (const at of places.keys()) at.split('.').forEach((key, i, keys) => isNumber(key) && items.add(keys.slice(0, i + 1).join('.')));
    known.set(places, new Map(Array.from(items, (item) => [elementOf(places, item)!, item])));
  }
  return known.get(places)!;
}
const known = new WeakMap<Places, Map<Element, string>>();

/** Where some words of the footer stand in the settings of the site */
export function placeOfWords(site: any, words: string): string {
  const find = (value: any, at: string): string => {
    if (typeof value === 'string') return letters(value) === letters(words) ? at : '';
    if (!value || typeof value !== 'object') return '';
    for (const [key, inner] of Object.entries(value)) {
      const found = find(inner, at ? `${at}.${key}` : key);
      if (found) return found;
    }
    return '';
  };
  return letters(words) && find({ footer: site.footer, labels: site.labels, siteTitle: site.siteTitle }, '');
}

const absolute = (url: string) => {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
};
const OURS = '.cms-text, [data-cms-ui]';

/**
 * Finds, in what was just drawn, where every field ended up, and notes it on the elements: data-cms-f has the places
 * in the document of the words that are in it, data-cms-img that of its photo or film. `addressOf` gives the address
 * of the photo or film that a field is about.
 */
export function locate(root: Element, fields: Field[], addressOf: (field: Field) => unknown): Places {
  const found: Places = new Map();
  root.querySelectorAll('[data-cms-f], [data-cms-img]').forEach((el) => {
    el.removeAttribute('data-cms-f');
    el.removeAttribute('data-cms-img');
  });
  const note = (el: Element, name: string, ids: number[]) => {
    if (el.closest(OURS)) return;
    for (const at of ids.flatMap((id) => fields[id]?.path.join('.') || [])) {
      el.setAttribute(name, `${el.getAttribute(name) || ''} ${at}`.trim());
      found.set(at, [...(found.get(at) || []), el as HTMLElement]);
    }
  };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.parentElement && hasMarker(n.nodeValue || '')) note(n.parentElement, 'data-cms-f', markersIn(n.nodeValue));
  root.querySelectorAll('input[placeholder]').forEach((el) => note(el, 'data-cms-f', markersIn(el.getAttribute('placeholder'))));

  // photos and films, by the address they were drawn from. (The photo at the top of a page belongs to its drawer, cms/admin/text)
  const byUrl = new Map<string, number>();
  for (const field of fields) {
    const url = addressOf(field);
    if (typeof url === 'string' && url) byUrl.set(absolute(asset(url) || ''), field.id);
  }
  const noteMedia = (el: Element | null, url: string | null) => {
    const id = url ? byUrl.get(absolute(url)) : undefined;
    if (el && id !== undefined && !el.closest('.page-hero')) note(el, 'data-cms-img', [id]);
  };
  root.querySelectorAll('img, video').forEach((el) => noteMedia(el, el.getAttribute('src') || el.getAttribute('poster')));
  root.querySelectorAll('source').forEach((el) => noteMedia(el.parentElement, el.getAttribute('src')));
  root.querySelectorAll('[style*="url("]').forEach((el) => noteMedia(el, /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(el.getAttribute('style')!)?.[1] || null));
  return found;
}
