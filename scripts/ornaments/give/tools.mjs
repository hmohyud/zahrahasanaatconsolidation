/**
 * What the single pieces in this folder draw with, besides ../tools.mjs.
 *
 * A piece is painted from back to front in greys: what stands in front covers what is behind it, so lines
 * go over and under each other. White becomes gold, grey a wash of it, black nothing.
 */
import { svg, bezier, curves } from '../tools.mjs';

export const WASH = '#292929';
export const between = (a, b, t) => a + (b - a) * t;
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
/** 0 up to a, 1 from b on, and a soft slope between them */
export const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Any curve, given as a function, in n cubic pieces that meet it and run its way at every joint. It is
 *  never asked for a point outside `from` and `to`, where it may turn another way */
export function trace(at, from, to, n, close = false) {
  const h = Math.abs(to - from) * 1e-4;
  const slope = (t) => {
    const s = clamp(t, Math.min(from, to) + 2 * h, Math.max(from, to) - 2 * h);
    const [a, b] = [at(s - h), at(s + h)];
    return [(b[0] - a[0]) / (2 * h), (b[1] - a[1]) / (2 * h)];
  };
  const third = (to - from) / n / 3;
  const by = [];
  for (let i = 0; i < n; i++) {
    const [t, u] = [between(from, to, i / n), between(from, to, (i + 1) / n)];
    const [p, q, v, w] = [at(t), at(u), slope(t), slope(u)];
    by.push([p[0] + v[0] * third, p[1] + v[1] * third, q[0] - w[0] * third, q[1] - w[1] * third, ...q]);
  }
  return { start: at(from), by, close };
}
/** Several traces, end to end, as one outline */
export const joined = (...lines) => {
  const [first, ...rest] = lines;
  const by = [...first.by];
  let end = by[by.length - 1].slice(4);
  for (const l of rest) {
    if (Math.hypot(end[0] - l.start[0], end[1] - l.start[1]) > 0.05) by.push([...end, ...l.start, ...l.start]);
    by.push(...l.by);
    end = by[by.length - 1].slice(4);
  }
  return { start: first.start, by, close: true };
};

/** A line that grows from a root, through one or more cubic pieces: where it is so many units along its
 *  way, and `d` units to the left of that */
export function shoot(...points) {
  const n = 80 * (points.length - 1);
  const piece = (t) => {
    const i = Math.min(Math.floor(clamp(t) * ((points.length - 1) / 3)), (points.length - 4) / 3);
    return [points.slice(i * 3, i * 3 + 4), clamp(t) * ((points.length - 1) / 3) - i];
  };
  const line = Array.from({ length: n + 1 }, (_, i) => bezier(...piece(i / n)));
  const way = [0];
  for (let i = 1; i <= n; i++) way.push(way[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = way[n];
  const spot = (s) => {
    let [lo, hi] = [0, n];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (way[mid] <= s) lo = mid;
      else hi = mid;
    }
    return (lo + clamp((s - way[lo]) / (way[hi] - way[lo]))) / n;
  };
  const run = (s) => {
    const [p, t] = piece(spot(s));
    const k = [0, 1, 2].map((i) => [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]]);
    const d = [0, 1].map((i) => (1 - t) ** 2 * k[0][i] + 2 * t * (1 - t) * k[1][i] + t * t * k[2][i]);
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l];
  };
  const beside = (s, d = 0) => {
    const [x, y] = bezier(...piece(spot(s)));
    const [dx, dy] = run(s);
    const past = s - clamp(s, 0, length); // before the root and after the tip it runs straight on
    return [x + dx * past + dy * d, y + dy * past - dx * d];
  };
  return { length, run, beside, joints: way.filter((_, i) => i % 240 === 0) };
}

/* ------------------------------------------------------------------ paint */

const stroke = (colour, width) => `fill='none' stroke='${colour}' stroke-width='${width}'`;
/** One outline, written once and used for several coats of paint; a coat may also be another drawing, laid between them */
let names = 0;
const coats = (list, ...looks) => {
  const id = `p${names++}`;
  return `<defs><path id='${id}' d='${curves(list)}'/></defs>${looks.map((look) => (look.startsWith('<') ? look : `<use href='#${id}' ${look}/>`)).join('')}`;
};

export const lines = (list, width = 1.3, colour = '#fff') => (list.length ? `<path d='${curves(list)}' ${stroke(colour, width)}/>` : '');
/** Shapes with a wash inside, and a little air around them where they cross what is behind */
export const shapes = (list, width = 1.3, wash = WASH, air = 5, line = '#fff') => {
  const look = `fill='${wash}' stroke='${line}' stroke-width='${width}'`;
  return air ? coats(list, stroke('#000', air), look) : `<path d='${curves(list)}' ${look}/>`;
};
/** A band between two lines, open at both ends, with a wash inside and air along its sides */
export const band = (sides, body, width, air) => coats(sides, `${stroke('#000', air)} stroke-linecap='butt'`, `<path d='${curves([body])}' fill='${WASH}'/>`, stroke('#fff', width));
export const dots = (list, r, width = 1.1, wash = WASH) => list.map(([x, y]) => `<circle cx='${x.toFixed(1)}' cy='${y.toFixed(1)}' r='${r}' fill='${wash}' stroke='#fff' stroke-width='${width}'/>`).join('');

/** The painting, as a drawing that is only more or less there. `parts` are drawn once, to be used in it */
export const cut = ([x, y, w, h], painting, parts = '') => {
  names = 0;
  const box = `x='${x}' y='${y}' width='${w}' height='${h}'`;
  return svg(
    [x, y, w, h],
    `${parts && `<defs>${parts}</defs>`}<mask id='m' maskUnits='userSpaceOnUse' ${box}><g stroke-linecap='round' stroke-linejoin='round'>${painting}</g></mask><rect ${box} mask='url(#m)'/>`,
    w,
    h,
  );
};
