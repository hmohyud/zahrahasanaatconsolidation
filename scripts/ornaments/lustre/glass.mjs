/**
 * Cut glass: the wall of a vessel, cut in diamonds, comes down from the upper corner and opens like falling
 * water. Every row of diamonds ends in a drop, and after it come smaller drops, each further from the last.
 */
import { f, svg, line as straight } from '../tools.mjs';
import { mix, steps, RAD, pointAt, flow } from './curves.mjs';
import { curved } from './leaf.mjs';

const SOURCE = [604, -92];
const STREAMS = 13;
const STEP = 0.084; // the time from one row of diamonds to the next
const FALL = 170;
/** How the streams set out, and one more at each end: from straight down round to the side, evenly spread along an oval */
const oval = steps(200, -6, 89).map((deg) => [-318 * Math.sin(deg * RAD), 158 * Math.cos(deg * RAD)]);
/** Where a stream is after a time: thrown out, and drawn down */
const at = (stream, t) => {
  const [vx, vy] = pointAt(oval, (stream + 1) / (STREAMS + 1)).p;
  return [SOURCE[0] + vx * t, SOURCE[1] + vy * t + (FALL / 2) * t * t];
};
const way = (i, t) => { const [a, b] = [at(i, t - 0.01), at(i, t + 0.01)]; return Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD - 90; };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A pear-shaped drop, 100 high, its point at 0 0: seven facets to each side of a flat table */
function drop() {
  const side = curved(40, [0, 0], [3, 24], [23, 42], [23, 68]).concat(curved(20, [23, 68], [23, 88], [12, 100], [0, 100]).slice(1));
  const [P, Q] = [[side[0], side[22], side[40], side[50], side[60]], [[0, 26], [8, 50], [11.5, 70], [7, 84], [0, 89]]];
  const flip = (l) => l.map(([x, y]) => [-x, y]);
  const facets = [
    [[P[0], P[1], Q[0]], 0.1, 0.46], [[P[1], Q[1], Q[0]], 0.34, 0.16], [[P[1], P[2], Q[1]], 0.05, 0.3], [[P[2], Q[2], Q[1]], 0.24, 0.05],
    [[P[2], P[3], Q[3], Q[2]], 0.42, 0.14], [[P[3], P[4], Q[4], Q[3]], 0.08, 0.36], [[Q[0], Q[1], Q[2], [0, 62]], 0.03, 0.12], [[[0, 62], Q[2], Q[3], Q[4]], 0.2, 0.03],
  ];
  const shades = new Map();
  for (const [points, right, left] of facets) for (const [p, o] of [[points, right], [flip(points), left]]) shades.set(o, (shades.get(o) || '') + straight(p, true));
  const cuts = [[P[0], Q[0]], [Q[0], P[1], Q[1]], [Q[1], P[2], Q[2]], [Q[2], P[3]], [Q[3], P[3]], [Q[4], P[4]], Q];
  return `<g id='d'><g stroke='none'>${[...shades].map(([o, d]) => `<path d='${d}' opacity='${o}'/>`).join('')}</g><path d='${flow([side, flip(side)])}' fill='none'/><path d='${cuts.flatMap((l) => [l, flip(l)]).map((l) => straight(l)).join('')}' fill='none' opacity='.6'/></g>`;
}

/** For every stream: how many rows of diamonds, and how many drops after the first */
const ROWS = [12, 13, 12, 13, 12, 11, 12, 11, 12, 11, 10, 11, 10];
const AFTER = [2, 0, 3, 1, 0, 3, 1, 0, 2, 4, 0, 1, 3];

export function glass() {
  const shades = [0.5, 0.25, 0.05, 0.14].map((o) => ({ o, d: '' }));
  const net = [];
  const drops = [];
  const put = (i, t, long) => { const [x, y] = at(i, t); drops.push(`<use href='#d' transform='translate(${f(x)} ${f(y)})rotate(${f(way(i, t))})scale(${(long / 100).toFixed(2)})' stroke-width='${f(100 / long)}'/>`); };
  for (let i = 0; i < STREAMS; i++) {
    for (let k = i % 2; k <= ROWS[i]; k += 2) {
      const t = 0.44 + k * STEP;
      const [T, R, B, L] = [at(i, t - STEP), at(i - 1, t), at(i, t + STEP), at(i + 1, t)];
      if (B[1] < 0) continue;
      const c = [0, 1].map((j) => mix((T[j] + B[j]) / 2, (T[j] + L[j]) / 2, 0.2)); // where the four facets meet
      const facets = (size, turn) => [[T, L], [L, B], [B, R], [R, T]].forEach((side, j) => { shades[(j + turn) % 4].d += straight([c, ...side.map((p) => [mix(c[0], p[0], size), mix(c[1], p[1], size)])], true); });
      const other = k % 7 === 3 ? 2 : 0; // here and there one stands the other way in the light
      facets(1, other);
      if (far(L, R) > 62) facets(0.42, other + 2);
      net.push([T, L, B, R, T]);
    }
    const end = 0.44 + (ROWS[i] + 1) * STEP;
    const width = far(at(i - 1, end), at(i + 1, end)) / 2;
    put(i, end, Math.min(80, width * 1.75));
    for (let n = 0, t = end + 0.4, gap = 0.27, long = width * 1.1; n < AFTER[i]; n++, t += gap, gap *= 1.15, long *= 0.66) put(i, t, long);
  }
  return svg([0, 0, 560, 640], `<defs>${drop()}</defs>${shades.map(({ o, d }) => `<path d='${d}' opacity='${o}'/>`).join('')}<g stroke='#000' stroke-linejoin='round'><path d='${net.map((l) => straight(l)).join('')}' fill='none' stroke-width='.9'/>${drops.join('')}</g>`);
}
