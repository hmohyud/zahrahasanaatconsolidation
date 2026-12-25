import { asset } from './url';

/** What scripts/photos.mjs noted about a photo: its size, and the copies to choose from, lightest first */
export type Picture = { w: number; h: number; copies: [src: string, width: number][] };

/**
 * An <img>'s address and size, and the lighter copies for the browser to choose
 * from. `sizes` says how wide the picture is drawn. A photo without notes (in
 * the editor, or under `npm run dev`) is used as it is.
 */
export function pictureProps(src: string, picture: Picture | null | undefined, sizes: string) {
  if (!picture) return { src: asset(src) };
  const { w, h, copies } = picture;
  return {
    src: asset(copies[copies.length - 1][0]),
    ...(copies.length > 1 ? { srcSet: copies.map(([file, width]) => `${asset(file)} ${width}w`).join(', '), sizes } : {}),
    width: w,
    height: h,
  };
}
