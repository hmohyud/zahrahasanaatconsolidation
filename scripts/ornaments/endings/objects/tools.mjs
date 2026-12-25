/**
 * What the endings in this folder draw with, besides ../../tools.mjs and ../../relics/tools.mjs: the sheet of
 * gold under its mask, ways through a few points, and shapes bent into place.
 */
import { curves, f, GOLD, svg } from '../../tools.mjs';
import { flow, rad } from '../../relics/tools.mjs';

export { PALE, SHADE } from '../lib.mjs';
export const BARE = '#0e0e0e'; // hides what is behind it and leaves the page as it is
export const WIDE = [652, 420]; // the box of an ending on a wide window, its right side the edge of the window,
export const SMALL = [308, 200]; // and on a phone

/** `art` in whites and greys as a mask over one sheet of gold: a grey is a faint wash, and what is painted
 *  later hides what is behind it, while the page still shows through. `sheen`: how the gold runs from the left
 *  to the right, [share of the width, 0 light … 2 deep] each. `fade`: [from, to, how much of it is left at from]. */
export function sheet([w, h], art, { weight = 1.25, sheen = [[0, 1], [0.24, 2], [0.5, 0], [0.74, 2], [1, 1]], fade } = {}) {
  const stops = sheen.map(([k, c]) => `<stop offset='${k}' stop-color='${GOLD.ivory[c]}'/>`).join('');
  const [veil, over] = fade ? [`<linearGradient id='f' gradientUnits='userSpaceOnUse' x1='${fade[0]}' x2='${fade[1]}'><stop stop-opacity='${f(1 - fade[2])}'/><stop offset='1' stop-opacity='0'/></linearGradient>`, `<path d='M0 0h${fade[1]}v${h}H0Z' fill='url(#f)'/>`] : ['', ''];
  return svg(
    [0, 0, w, h],
    `<defs>${veil}<linearGradient id='g' x1='.06' y1='.27' x2='.94' y2='.73'>${stops}</linearGradient><mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='${w}' height='${h}'>` +
      `<g fill='none' stroke='#fff' stroke-width='${weight}' stroke-linejoin='round' stroke-linecap='round'>${art}</g>${over}</mask></defs>` +
      `<path d='M0 0h${w}v${h}h${-w}Z' fill='url(#g)' mask='url(#m)'/>`,
  );
}

export const polar = ([x, y], r, deg) => [x + r * Math.cos(rad(deg)), y + r * Math.sin(rad(deg))];
export const path = (d, look = '') => (d ? `<path d='${d}'${look && ` ${look}`}/>` : '');
const paint = (fill, line) => `${fill ? `fill='${fill}'` : ''}${line === 0 ? " stroke='none'" : line ? ` stroke-width='${line}'` : ''}`.trim();
/** Curves given as [start, [six numbers], …] in a shape's own measure, laid onto the page by `put` */
export const laid = (put, [start, ...by], close) => ({ start: put(...start), by: by.map((q) => [0, 2, 4].flatMap((i) => put(q[i], q[i + 1]))), close });
export const shape = (list, fill, line) => path(curves(list.filter(Boolean)), paint(fill, line));
export const lines = (list, line, near, corner) => path(flow(list, near, corner), paint('', line));
/** Points, close together, as a closed shape */
export const patch = (points, fill, line, near, corner) => path(`${flow([[...points, points[0]]], near, corner)}z`, paint(fill, line));

/** Where a flat thing lies: [u, v] of its own measure to a place on the page. Its own axis points `turn` degrees
 *  round from the right; seen aslant it is only `wide` as broad and leans; its end droops, its sides bend down. */
export function pose({ at: [x, y], turn = 0, size = 1, wide = 1, lean = 0, droop = 0, fold = 0 }) {
  const t = (turn * Math.PI) / 180;
  const s = ((turn + 90 + lean) * Math.PI) / 180;
  return (u, v) => [
    x + size * (u * Math.cos(t) + v * wide * Math.cos(s)),
    y + size * (u * Math.sin(t) + v * wide * Math.sin(s) + droop * u * u + fold * v * v),
  ];
}

/** A thing in space, seen from in front, a little from one side and from above, its parallels kept as the painters did:
 *  `put` lays a place, [x to the right, y up, z to the front], on the page; `near`: how close it is to the eye. `at`: where
 *  0 0 0 is on the page; `size`: how large one unit is there. */
export function view({ at, size, yaw, pitch, roll = 0 }) {
  const [s, c, p, q, m, n] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)];
  const put = (x, y, z) => {
    const [a, b] = [x * c + z * s, y * q - (z * c - x * s) * p];
    return [at[0] + size * (a * n - b * m), at[1] - size * (a * m + b * n)];
  };
  return { put, near: (x, y, z) => (z * c - x * s) * q + y * p };
}

/** A smooth way through a few points. `run`: how long it is; `on(d, off)`: the place d along it, off to one side;
 *  `side(a, b, off)`: the points of a line that keeps `off` (a number, or a function of d) beside it, and `all` of it. */
export function way(...through) {
  const p = [[0, 1].map((i) => 2 * through[0][i] - through[1][i]), ...through, [0, 1].map((i) => 2 * through[through.length - 1][i] - through[through.length - 2][i])];
  const pts = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const gap = (m, n) => Math.sqrt(Math.hypot(n[0] - m[0], n[1] - m[1])) || 1e-6;
    const [t1, t2, t3] = [gap(a, b), gap(a, b) + gap(b, c), gap(a, b) + gap(b, c) + gap(c, d)];
    for (let k = i === 1 ? 0 : 1; k <= 40; k++) {
      const t = t1 + ((t2 - t1) * k) / 40;
      const mix = (m, n, from, to) => [0, 1].map((j) => ((to - t) * m[j] + (t - from) * n[j]) / (to - from));
      const [A, B, C] = [mix(a, b, 0, t1), mix(b, c, t1, t2), mix(c, d, t2, t3)];
      pts.push(mix(mix(A, B, 0, t2), mix(B, C, t1, t3), t1, t2));
    }
  }
  const runs = [0];
  for (let i = 1; i < pts.length; i++) runs.push(runs[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const run = runs[runs.length - 1];
  const on = (d, off = 0) => {
    const i = Math.max(1, Math.min(pts.length - 1, runs.findIndex((r) => r >= Math.min(d, run - 1e-6))));
    const [a, b] = [pts[i - 1], pts[i]];
    const k = (d - runs[i - 1]) / (runs[i] - runs[i - 1] || 1);
    const [from, to] = [pts[Math.max(0, i - 2)], pts[Math.min(pts.length - 1, i + 1)]];
    const turn = Math.atan2(to[1] - from[1], to[0] - from[0]);
    return { p: [a[0] + (b[0] - a[0]) * k - Math.sin(turn) * off, a[1] + (b[1] - a[1]) * k + Math.cos(turn) * off], turn: (turn * 180) / Math.PI };
  };
  const side = (a, b, off = 0, step = 3) => {
    const n = Math.max(2, Math.ceil(Math.abs(b - a) / step));
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n).map((d) => on(d, typeof off === 'function' ? off(d) : off).p);
  };
  return { on, run, side, all: side(0, run) };
}

/** A round thing along a way, thick(d) through: its outline, closed */
export const limb = (w, a, b, thick) => [...w.side(a, b, (d) => thick(d) / 2), ...w.side(b, a, (d) => -thick(d) / 2)];

/** Many short strokes as one path: [from, to] a straight one, [from, by, to] a bent one */
export function ticks(list, line, look = '') {
  let [x, y] = [0, 0];
  const go = (points) => {
    const by = points.map((p) => [f(p[0] - x), f(p[1] - y)]);
    [x, y] = [x + +by[by.length - 1][0], y + +by[by.length - 1][1]];
    return by.flat().join(' ');
  };
  const d = list.map(([p, ...by]) => `m${go([p])}${by.length > 1 ? 'q' : 'l'}${go(by)}`).join('');
  return path(d.replace(/^m/, 'M').replace(/ -/g, '-').replace(/(^|[ mlqM-])0\./g, '$1.'), `${look ? `${look} ` : ''}stroke-width='${line}'`);
}
