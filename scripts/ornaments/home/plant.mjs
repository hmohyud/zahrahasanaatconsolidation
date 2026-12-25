/**
 * Growing things: stems that taper, coil and pass over and under each other, and split leaves wound along
 * them, as on the carved doors and beams of Fatimid Cairo.
 *
 * A drawing is made like a painting, back to front: whatever is painted later hides what lies behind it.
 * It is painted in white on black, as a mask: white is gold, black nothing, a dark grey a faint wash.
 */
import { curves } from '../tools.mjs';
import { between, flow, range } from './tools.mjs';

const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];

/** Points close together as a line one can walk along */
export function measured(pts) {
  const way = [0];
  for (let i = 1; i < pts.length; i++) way.push(way[i - 1] + Math.hypot(...minus(pts[i], pts[i - 1])));
  const length = way[way.length - 1];
  const dir = (i) => {
    const d = minus(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]);
    const l = Math.hypot(...d) || 1;
    return [d[0] / l, d[1] / l];
  };
  const on = (s) => {
    let [a, b] = [0, way.length - 2];
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (way[m] <= s) a = m;
      else b = m - 1;
    }
    const t = Math.max(0, Math.min(1, (s - way[a]) / (way[a + 1] - way[a] || 1)));
    const [d, e] = [dir(a), dir(a + 1)];
    const v = [between(d[0], e[0], t), between(d[1], e[1], t)];
    const l = Math.hypot(...v) || 1;
    const u = [v[0] / l, v[1] / l];
    const past = s < 0 ? s : Math.max(0, s - length); // straight on beyond either end
    return { p: [between(pts[a][0], pts[a + 1][0], t) + u[0] * past, between(pts[a][1], pts[a + 1][1], t) + u[1] * past], u };
  };
  /** The point `out` beside the line after `s` of its length: above 0 is its left, seen the way it grows */
  const at = (s, out = 0) => {
    const { p, u } = on(s);
    return [p[0] + u[1] * out, p[1] - u[0] * out];
  };
  return { pts, way, length, on, at };
}

/** A smooth line through a few points (a natural cubic spline) */
export function through(knots) {
  const n = knots.length - 1;
  const t = [0];
  for (let i = 1; i <= n; i++) t.push(t[i - 1] + Math.hypot(...minus(knots[i], knots[i - 1])) ** 0.8);
  const bend = [0, 1].map((k) => {
    const [b, d, x] = [[1], [0], Array(n + 2).fill(0)];
    const h = (i) => t[i + 1] - t[i];
    for (let i = 1; i < n; i++) {
      const m = h(i - 1) / b[i - 1];
      b.push(2 * (h(i - 1) + h(i)) - (i > 1 ? m * h(i - 1) : 0));
      d.push(6 * ((knots[i + 1][k] - knots[i][k]) / h(i) - (knots[i][k] - knots[i - 1][k]) / h(i - 1)) - (i > 1 ? m * d[i - 1] : 0));
    }
    for (let i = n - 1; i > 0; i--) x[i] = (d[i] - h(i) * x[i + 1]) / b[i];
    return x;
  });
  const pts = [];
  for (let i = 0; i < n; i++) {
    const h = t[i + 1] - t[i];
    const steps = Math.max(6, Math.ceil(Math.hypot(...minus(knots[i + 1], knots[i])) / 3));
    for (const q of range(steps).slice(i ? 1 : 0)) {
      const p = 1 - q;
      pts.push([0, 1].map((k) => p * knots[i][k] + q * knots[i + 1][k] + (((p ** 3 - p) * bend[k][i] + (q ** 3 - q) * bend[k][i + 1]) * h * h) / 6));
    }
  }
  return measured(pts);
}

/** Points of a coil drawing in from the point `start`, where it runs in the direction `heading` (degrees, 0 to
 *  the right, 90 down): `radius` there, `end` at its heart, `turns` times round; `side` -1 turns left, 1 right */
export function coil(start, heading, { radius, end, turns, side = -1, n = 22 }) {
  const a0 = ((heading - 90 * side) * Math.PI) / 180; // from the coil's heart to its start
  const c = [start[0] - radius * Math.cos(a0), start[1] - radius * Math.sin(a0)];
  return range(Math.ceil(n * turns)).map((t) => {
    const r = radius * (end / radius) ** t;
    const a = a0 + side * t * turns * 2 * Math.PI;
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  });
}

/** A line that grows out of another at `s`, its bend changing evenly: each piece is [length, bend at its start, bend
 *  at its end], in degrees for every 100 it grows; above 0 bends to the right. It leaves the direction `line` runs
 *  in by `aside` degrees; `back` for a line that grows the other way, as roots do */
export function offshoot(line, s, aside, pieces, { back = false, out = 0 } = {}) {
  const { u } = line.on(s);
  let a = Math.atan2(u[1], u[0]) + (back ? Math.PI : 0) + (aside * Math.PI) / 180;
  let [x, y] = line.at(s, out);
  const pts = [[x, y]];
  for (const [length, from, to] of pieces) {
    const n = Math.ceil(length / 3);
    const step = length / n;
    for (let i = 0; i < n; i++) {
      const turn = (((between(from, to, (i + 0.5) / n) / 100) * step) * Math.PI) / 180;
      x += Math.cos(a + turn / 2) * step;
      y += Math.sin(a + turn / 2) * step;
      a += turn;
      pts.push([x, y]);
    }
  }
  return measured(pts);
}

/** A thickness that changes evenly along a line, from [[place, thickness], ...] */
export const taper = (marks) => (s) => {
  const i = Math.max(1, marks.findIndex(([at]) => at >= s));
  const [[a, v], [b, w]] = marks[marks.length - 1][0] < s ? marks.slice(-2) : [marks[i - 1], marks[i]];
  const t = Math.max(0, Math.min(1, (s - a) / (b - a || 1)));
  return between(v, w, t * t * (3 - 2 * t));
};

/** A piece of a stem: it hides what lies behind it, and shows its two edges, and between them its `body`, a grey.
 *  `gap` widens what it hides */
export function stem(line, width, { from = 0, to = line.length, gap = 1.6, body } = {}) {
  const n = Math.max(2, Math.ceil((to - from) / 4));
  const edge = (k, more = 0) => range(n, from, to).map((s) => line.at(s, k * (width(s) / 2 + more)));
  const shape = (more, fill) => `<path d='${flow([[...edge(1, more), ...edge(-1, more).reverse()]], 0.3)}z' fill='${fill}' stroke='none'/>`;
  return `${shape(gap, '#000')}${body ? shape(0, body) : ''}<path d='${flow([edge(1), edge(-1)], 0.12)}' fill='none'/>`;
}
/** A line of its own, for tendrils and the ends of roots */
export const thread = (pts, w = 1.2) => `<path d='${flow([pts], 0.12)}' fill='none' stroke-width='${w}'/>`;
/** Beads: [x, y, radius] */
export const beads = (list) => list.map(([x, y, r]) => `<circle cx='${x.toFixed(1)}' cy='${y.toFixed(1)}' r='${r}' fill='#fff' stroke='none'/>`).join('');

/* ------------------------------------------------------------------ leaves */

/* x runs along the stem from 0 to 100, y away from it: a start, then the two handles and the end of every
   piece. Each has a lobe that curls back where the leaf leaves its stem, and a point that leans away. */
const LEAVES = {
  // three lobes and a long point
  split: {
    edge: [[4, 1.5], [0, 9, -3, 20, 4, 28], [9, 33.5, 18.5, 33, 20.5, 26.5], [21.8, 22, 17.5, 18.8, 14.2, 21.4], [15.4, 15.6, 21.6, 13.4, 26, 16.6], [26.4, 26, 34.5, 34.6, 43, 33.4], [48.6, 32.6, 51.4, 28.6, 50.6, 24], [54.4, 32, 63.6, 36.6, 70.2, 34], [74.6, 32.2, 76, 28.8, 75, 25.4], [80.4, 33.6, 90, 39.4, 102, 38.4], [93.6, 34.4, 88, 28.4, 83.6, 20.6], [76, 7, 60, 1.6, 43, 2.6], [30, 3.4, 16, 5.4, 4, 1.5]],
    veins: [[[14.2, 21.4], [9.4, 17.6, 7.4, 11.4, 8.8, 5.6]], [[50.6, 24], [46, 15.6, 36, 9.6, 23.6, 8]], [[75, 25.4], [68.4, 14.8, 54.6, 7.6, 38.6, 6.4]], [[93.2, 36.2], [83, 28.6, 75.6, 11.4, 56.6, 6]]],
  },
  // two parts: a long one that leans on, a short one rolled in
  twin: {
    edge: [[3, 1], [-2, 10, -8, 18, -5, 29], [-2.4, 38, 9.6, 41.6, 16.6, 35.4], [21.6, 30.8, 19.8, 23.6, 13.8, 23.2], [10.4, 23, 8.4, 25.8, 9.8, 28.6], [5.6, 26.4, 5.8, 20.2, 10.4, 17.4], [18.4, 12.6, 27.6, 18.8, 34, 26.4], [44, 38.4, 60, 45.4, 78, 41.4], [68, 38.6, 62.6, 31.6, 58.4, 23.4], [50.8, 8.8, 36.4, 0.6, 20, 2.4], [14, 3, 8, 3.4, 3, 1]],
    veins: [[[4.2, 4.6], [0.6, 12.6, -1.4, 19.6, 0.6, 26.6], [2.4, 32.6, 8, 34.6, 12, 32]], [[12, 6.4], [28, 6, 38.6, 14.6, 46.4, 25.4], [51, 31.6, 57.6, 36.4, 65.4, 38.8]]],
  },
  bud: {
    edge: [[0, 0], [2, 6, 2.6, 11, 0.4, 15.6], [-3.4, 23.4, 3.4, 31.6, 11.4, 29.4], [16.4, 28, 18.4, 22.8, 16, 18.6], [21.4, 25.4, 32, 29.4, 42.4, 25], [35.4, 21.4, 33.4, 14.6, 27.6, 9.4], [20, 2.6, 9, 1.8, 0, 0]],
    veins: [[[4, 3], [9, 8, 11.4, 13, 16, 18.6]]],
  },
  // stands at the end of a stem: this half and its mirror image
  palmette: {
    half: [[0, 1.6], [6, 3.4, 9.6, 8, 9, 13.4], [8.2, 20.4, 0.4, 22, -2.4, 17.2], [-6, 25.4, 2.4, 33.6, 11.6, 31.4], [18, 29.8, 21, 24.4, 19.6, 18.8], [24.6, 27.4, 35.4, 30.6, 42.6, 25.2], [47, 21.8, 47.6, 17, 44.6, 13.2], [54, 17, 65, 14.4, 73, 8.4], [78.6, 4.2, 85, 1.2, 93, 0]],
    veins: [[[4, 0.8], [12, 6, 17, 12, 19.6, 18.8]], [[7, 0.6], [20, 3, 34, 7.6, 44.6, 13.2]]],
  },
};

/** A leaf wound along a line, `size` long, from the place `at`. `side` 1 is the line's left; `foot` is how
 *  far beside the line it begins; `tilt` turns it away from the line, in degrees */
export function leaf(line, { kind = 'split', at, size, side = 1, foot = 0, tilt = 0 }) {
  const { edge, half, veins } = LEAVES[kind];
  const [cos, sin] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
  const put = (k) => (x, y) => line.at(at + ((x * cos - y * sin) / 100) * size, k * side * (foot + ((x * sin + y * cos) / 100) * size));
  const lay = (pts, k) => ({ start: put(k)(...pts[0]), by: pts.slice(1).map((c) => [0, 2, 4].flatMap((i) => put(k)(c[i], c[i + 1]))) });
  let outline = [];
  if (half) {
    // up the one side to the point, and back down the other
    const [a, b] = [lay(half, 1), lay(half, -1)];
    const ends = [b.start, ...b.by.map((c) => c.slice(4))];
    outline = [{ start: a.start, by: [...a.by, ...b.by.map((c, i) => [c[2], c[3], c[0], c[1], ...ends[i]]).reverse()], close: true }];
  } else outline = [{ ...lay(edge, 1), close: true }];
  const lines = (half ? [1, -1] : [1]).flatMap((k) => veins.map((v) => lay(v, k)));
  return `<path d='${curves(outline)}'/><path d='${curves(lines)}' fill='none' stroke-width='.75'/>`;
}

/** The whole drawing: a sheet of one colour, seen through what was painted. Its colour comes from the page.
 *  With `fit` 'none' it fills whatever size it is given, to the pixel */
export const painted = (box, parts, { wash = '#262626', line = 1.3, fit } = {}) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box.join(' ')}'${fit ? ` preserveAspectRatio='${fit}'` : ''}><mask id='m' maskUnits='userSpaceOnUse' x='${box[0]}' y='${box[1]}' width='${box[2]}' height='${box[3]}'>` +
  `<g fill='${wash}' stroke='#fff' stroke-width='${line}' stroke-linecap='round' stroke-linejoin='round'>${parts.join('')}</g></mask><path d='M${box[0]} ${box[1]}h${box[2]}v${box[3]}h-${box[2]}z' mask='url(#m)'/></svg>`;
