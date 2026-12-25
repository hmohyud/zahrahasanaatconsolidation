import { asset } from './url';

/** What scripts/photos.mjs noted about a photo: its size, the copies to choose from, lightest first, and whether it is a drawing of black lines */
export type Picture = { w: number; h: number; copies: [src: string, width: number][]; ink?: boolean };

/**
 * An <img>'s address and size, and the copies for the browser to choose from;
 * `drawn` says how wide it is drawn: sizes(), below. A photo without notes (in
 * the editor, or under `npm run dev`) is used as it is.
 */
export function pictureProps(src: string, picture: Picture | null | undefined, drawn: string) {
  if (!picture) return { src: asset(src) };
  const { w, h, copies } = picture;
  return {
    src: asset(copies[copies.length - 1][0]),
    ...(copies.length > 1 ? { srcSet: copies.map(([file, width]) => `${asset(file)} ${width}w`).join(', '), sizes: drawn } : {}),
    width: w,
    height: h,
  };
}

/** The same for a photo in the styles, where the browser can't choose: its lightest copy of at least this width, or its widest */
export const copyOf = (src: string, picture: Picture | null | undefined, width: number) =>
  (picture?.copies.find(([, w]) => w >= width) || picture?.copies.slice(-1)[0] || [src])[0];

/**
 * How wide the place of a photo is: in windows up to so many pixels so many hundredths of the window, and in all wider ones a
 * part of the page's width or, where it reaches the window's edge, hundredths of the window again.
 */
export type Place = [narrow: [upTo: number, vw: number][], wide: { page: number } | { window: number }];

/** The page has 90 hundredths of the window, and from here on so many rem (styles/globals.css: --gutter, --page-width). Its rem
 *  grows twice with the window; the one in `sizes` doesn't, so that is reckoned in */
const PAGE = [['137.5em', 105], ['106.25em', 90], ['89em', 80]] as const;

/**
 * An <img>'s `sizes`: how wide a photo is drawn, which may be `more` than its place is. (min() and max() would say it in fewer
 * steps, but Safari doesn't know them here.) A phone has such fine points that it need not have a copy for all of them.
 */
export function sizes([narrow, wide]: Place, more = 1): string {
  const n = (size: number) => +(size * more).toFixed(1);
  return [
    ...narrow.map(([upTo, vw]) => `(max-width: ${upTo}px) ${upTo < 720 ? Math.min(130, n(vw)) : n(vw)}vw`),
    ...('page' in wide ? [...PAGE.map(([from, rem]) => `(min-width: ${from}) ${n(rem * wide.page)}rem`), `${n(90 * wide.page)}vw`] : [`${n(wide.window)}vw`]),
  ].join(', ');
}

/** How wide a photo is drawn that fills a place: as wide as that or, where it is higher than the photo's own shape, as its
 *  height asks for; and brought closer it is wider still */
export const filling = (picture: Picture | null | undefined, wide: number, high: number, zoom?: string | number | null) =>
  Math.max(wide, picture ? (high * picture.w) / picture.h : 0) * (Number(zoom) || 1);
