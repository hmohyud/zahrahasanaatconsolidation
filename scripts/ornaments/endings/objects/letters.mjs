/**
 * Stories that a newspaper told. The news once went from court to court in long letters, folded and sealed. Two stand sealed at
 * the edge, and one opens fold by fold towards the words; on its last page the lines grow shorter until they end in a
 * point, as the end of a manuscript does.
 */
import { f } from '../../tools.mjs';
import { rad, range } from '../../relics/tools.mjs';
import { BARE, laid, lines, PALE, patch, SHADE, shape, sheet, SMALL, ticks, view, WIDE } from './tools.mjs';

/** Rows of writing as strokes of uneven length. Three patterns take turns, or the gaps would stand in columns; a row stops where
 *  a stroke stops. `rows`: [the place at a share of the row, …] */
const WORDS = [[7, 12, 5, 9], [11, 6, 14, 4], [5, 9, 8, 13]];
function writing(rows, weight) {
  const GAP = 2;
  return WORDS.map((words, n) => {
    const own = rows.filter((_, i) => i % 3 === n).map((on) => {
      const [a, b] = [on(0), on(1)];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let end = 0;
      for (let i = 0, at = 0; at + words[i % 4] <= long + 0.5; i++) { at += words[i % 4]; end = at; at += GAP; }
      if (long - end > GAP + 4) end = long;
      const [p, m, q] = [0, 0.5, 1].map((k) => on(k * Math.min(1, end / long)));
      return [p, [0, 1].map((j) => 2 * m[j] - (p[j] + q[j]) / 2), q];
    });
    return ticks(own, weight, `stroke-linecap='butt' stroke-dasharray='${words.flatMap((w) => [w, GAP]).join(' ')}'`);
  }).join('');
}

/** The long letter, standing on its edge from [x, z] on to the left. A page is `broad` and `high`; each number of `folds` tells how
 *  many degrees it turns, one page towards us and the next one away. `rows` of writing, none where it is still closed. */
function opening(eye, [x, z], broad, high, folds, rows, weight) {
  const pages = folds.map((deg, i) => {
    const k = i % 2 ? -1 : 1;
    const [x0, z0, dx, dz] = [x, z, -Math.cos(rad(deg)) * broad, k * Math.sin(rad(deg)) * broad];
    [x, z] = [x + dx, z + dz];
    // s along the page from the right to the left, t upwards; paper is never quite flat
    const put = (s, t) => { const b = 0.045 * k * Math.sin(Math.PI * s); return eye.put(x0 + dx * s - dz * b, t * high, z0 + dz * s + dx * b); };
    return { put, dark: k < 0, last: i === folds.length - 1, near: eye.near(x0 + dx / 2, high / 2, z0 + dz / 2) };
  });
  const along = (put, s0, s1, t) => range(8, s0, s1).map((s) => put(s, t));
  const block = (put, s, t) => [...along(put, s, 1 - s, 1 - t), ...along(put, 1 - s, s, t)];
  const text = ({ put, last }) => range(rows - 1, 0.86, last ? 0.2 : 0.14).map((t, n) => { const s = 0.19 + (last ? Math.max(0, (n - 1) / (rows - 1)) * 0.31 : 0); return (q) => put(s + (1 - 2 * s) * q, t); });
  return (
    pages.sort((a, b) => a.near - b.near).map(({ put, dark }) => patch(block(put, 0, 0), dark ? SHADE : PALE, 1.1, 0.15, 24) + lines([block(put, 0.09, 0.045)].map((b) => [...b, b[0]]), 0.6, 0.15, 24)).join('') +
    writing(pages.filter(({ put }) => put(0, 0.5)[0] - put(1, 0.5)[0] > broad / 7).flatMap((p) => text(p).slice(0, p.last ? -1 : rows)), weight) + pages.filter((p) => p.last).map(({ put }) => corners(put)).join('')
  );
}

/** The two corners beside lines that grow shorter, as the illuminators filled them: a shaded field, and a twig that climbs in it */
function corners(put) {
  return [1, -1].map((k) => {
    const at = (u, v) => put(0.5 + k * u, v);
    // a leaf at a place, `turn` degrees up from the outward direction; the page is 0.46 times as broad as high
    const leaf = (u, v, turn, long) => {
      const [c, n] = [Math.cos(rad(turn)) * long, Math.sin(rad(turn)) * long];
      const q = (a, b) => [u + a * c - b * n, v + (a * n + b * c) * 0.46];
      return laid(at, [q(0, 0), [...q(0.2, 0.34), ...q(0.65, 0.34), ...q(1, 0)], [...q(0.7, -0.2), ...q(0.3, -0.24), ...q(0, 0)]], true);
    };
    const stem = laid(at, [[0.17, 0.062], [0.27, 0.075, 0.35, 0.14, 0.335, 0.26], [0.325, 0.36, 0.375, 0.45, 0.385, 0.6]]);
    return patch([[0.41, 0.045], [0.41, 0.72], [0.045, 0.045]].map((p) => at(...p)), SHADE, 0.6, 0.1, 5) + shape([stem], 'none', 0.8) + shape([leaf(0.25, 0.084, 118, 0.1), leaf(0.3, 0.12, 14, 0.09), leaf(0.334, 0.2, 128, 0.12), leaf(0.333, 0.3, 44, 0.08), leaf(0.352, 0.39, 116, 0.085)], '#fff', 0);
  }).join('');
}

/** A sealed letter that stands, its near right corner on the ground at [x, z]: `w` wide, `h` high, `d` thick, its cover turned `deg`
 *  degrees. On its upper side and its left one we see the edges of its folds; a strip of paper goes round its middle, and on it is the seal */
function sealed(eye, [x, z], deg, [w, h, d], size) {
  const [c, n] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  const put = (s, t, r = 0) => eye.put(x - c * w * s - n * d * r, h * t, z + n * w * s - c * d * r);
  const face = (corners, fill) => patch(corners.map((p) => put(...p)), fill, 1.1, 0.12, 5);
  const on = (r, g) => put(0.5 + (r * size * Math.cos(rad(g))) / w, 0.5 + (r * size * Math.sin(rad(g))) / h);
  const round = (r, lobe = 0) => range(120, 0, 360).slice(1).map((g) => on(r + lobe * Math.abs(Math.sin(rad(g * 5))), g));
  const bare = (art) => art.replace('/>', ` stroke='${BARE}'/>`);
  return (
    face([[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], PALE) + face([[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], SHADE) + face([[0, 0], [1, 0], [1, 1], [0, 1]], PALE) +
    ticks([0.25, 0.5, 0.75].flatMap((r) => [[put(0, 1, r), put(1, 1, r)], [put(1, 0, r), put(1, 1, r)]]), 0.6) + lines([[[0.07, 0.04], [0.93, 0.04], [0.93, 0.96], [0.07, 0.96], [0.07, 0.04]].map((p) => put(...p))], 0.6, 0.12, 5) +
    writing([0.82, 0.76, 0.7].map((t) => (q) => put(0.2 + 0.6 * q, t)), f(1.15 * Math.sqrt(size))) +
    face([[0, 0.47], [1, 0.47], [1, 0.47, 1], [1, 0.53, 1], [1, 0.53], [0, 0.53]], BARE) +
    patch(round(15, 2.6), '#fff', 0.8, 0.1, 30) + bare(patch(round(11.5), '', 0.8, 0.1)) + bare(ticks(range(10, 0, 360).slice(1).map((g) => [on(7.6, g), on(7.7, g)]), f(3 * size))) + bare(ticks([[on(0, 0), on(0.1, 0)]], f(6 * size)))
  );
}

function onWide() {
  const eye = view({ at: [664, 246], size: 1, yaw: -0.3, pitch: 0.4 });
  return (
    opening(eye, [30, 0], 84, 182, [82, 80, 77, 73, 68, 62, 56, 50, 44, 37, 30, 24, 16], 11, 1.15) +
    sealed(eye, [78, 130], 30, [70, 168, 15], 1) + sealed(eye, [34, 206], 44, [70, 150, 15], 1)
  );
}

function onSmall() {
  const eye = view({ at: [312, 113], size: 1, yaw: -0.3, pitch: 0.36 });
  return opening(eye, [14, 0], 48, 86, [82, 78, 72, 64, 55, 45, 34, 22, 12], 9, 0.95) + sealed(eye, [15, 72], 42, [38, 80, 8], 0.6);
}

export const wide = sheet(WIDE, onWide(), { fade: [150, 420, 0.7] });
export const small = sheet(SMALL, onSmall(), { weight: 1, fade: [60, 200, 0.75] });
