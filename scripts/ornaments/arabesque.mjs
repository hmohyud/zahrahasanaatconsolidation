/**
 * Grows plants that fill a place: a stem swings through it and curls into its free room, leaves and tendrils turn into the
 * gaps between, and everything keeps clear of the words and gets finer towards them. The same seed always gives the same drawing.
 *
 * A vine for a new place is one call, in a file of its own in scripts/ornaments/plants/ and listed in plants.mjs:
 *
 *   grow({
 *     box: [0, 0, 360, 760],                                              // the sheet, in the pixels it is shown at
 *     field: [[150, -10], [370, -10], [370, 770], [60, 770], [80, 400]],  // what the vine may fill: past the sheet's edge where
 *                                                                         // it is to run out of the window
 *     words: [[[-10, 40], [120, 40], [120, 200], [-10, 200]]],            // what it keeps clear of
 *     from: [230, 790], way: -90,                                         // where its stem comes in, and the direction in degrees:
 *                                                                         // 0 to the right, 90 down, -90 up
 *     seed: 3,                                                            // another number is another vine
 *   })
 *
 * Where the field ends on the sheet, so does the stem, in a curl. `kinds` names the leaves (see LEAVES), `curls` and `leaves`
 * the largest and the smallest of each in pixels. Then `node scripts/ornaments.mjs` draws it to styles/art/.
 *
 * The plants in scripts/ornaments/plants/ have a plan of their own and use the same parts: a `Plant` fills a field, and a `Sheet`
 * is the paper, where whatever is laid down later covers what is under it.
 */

import { f, svg } from './tools.mjs';

/* ------------------------------------------------------------------ lines: rows of close points */

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
export const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const way = (a, d = 1) => [Math.cos(a) * d, Math.sin(a) * d];
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const RAD = Math.PI / 180;
export const last = (list) => list[list.length - 1];
const turnTo = (a, b) => {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};
/** Chance that always falls the same way for the same seed */
export function chance(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The smoothest line through some points: the one whose bend changes least on its way */
export function through(knots, step = 3, rounds = 3) {
  if (knots.length === 2) return resample(knots, step);
  let along = [0];
  for (let i = 1; i < knots.length; i++) along.push(along[i - 1] + gap(knots[i - 1], knots[i]));
  let line;
  for (let round = 0; round < rounds; round++) {
    const total = last(along);
    const n = clamp(Math.round(total / step), 12, 900) + 1;
    const spot = along.map((a) => Math.round((a / total) * (n - 1)));
    const A = Array.from({ length: n }, () => [0, 0, 0, 0]);
    const c = [-1, 3, -3, 1];
    for (let i = 0; i < n - 3; i++) for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) A[i + a][b - a] += c[a] * c[b];
    const [X, Y] = [new Float64Array(n), new Float64Array(n)];
    spot.forEach((i, j) => {
      A[i][0] += 1;
      X[i] += knots[j][0];
      Y[i] += knots[j][1];
    });
    // a band of seven: solved by elimination
    for (let i = 0; i < n; i++) {
      for (let m = 1; m < 4 && i + m < n; m++) {
        const q = A[i][m] / A[i][0];
        for (let j = m; j < 4; j++) A[i + m][j - m] -= q * A[i][j];
        X[i + m] -= q * X[i];
        Y[i + m] -= q * Y[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let m = 1; m < 4 && i + m < n; m++) {
        X[i] -= A[i][m] * X[i + m];
        Y[i] -= A[i][m] * Y[i + m];
      }
      X[i] /= A[i][0];
      Y[i] /= A[i][0];
    }
    line = Array.from(X, (x, i) => [x, Y[i]]);
    const run = lengths(line);
    along = spot.map((i) => run[i]);
  }
  return resample(line, step);
}

export function lengths(line) {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + gap(line[i - 1], line[i]));
  return out;
}

/** The same line, its points the same distance apart */
function resample(line, step) {
  const run = lengths(line);
  const total = last(run);
  const n = Math.max(2, Math.round(total / step));
  const out = [];
  for (let i = 0, j = 1; i <= n; i++) {
    const s = (total * i) / n;
    while (j < line.length - 1 && run[j] < s) j++;
    const t = clamp((s - run[j - 1]) / (run[j] - run[j - 1] || 1));
    out.push([mix(line[j - 1][0], line[j][0], t), mix(line[j - 1][1], line[j][1], t)]);
  }
  return out;
}

/** The place on a line where the part `u` of it lies behind, and the direction there */
export function along(line, u) {
  const run = lengths(line);
  const s = u * last(run);
  const i = clamp(run.findIndex((r) => r >= s), 1, line.length - 1);
  const t = (s - run[i - 1]) / (run[i] - run[i - 1] || 1);
  const [a, b] = [line[i - 1], line[i]];
  return { p: [mix(a[0], b[0], t), mix(a[1], b[1], t)], a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/** The direction of a line at each point, in radians, without jumps of a full turn */
export function headings(line) {
  const n = line.length;
  const out = line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n - 1, i + 1)]];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // the ends look ahead by half a step: turn them back
  if (n > 3) {
    out[0] -= turnTo(out[0], out[1]);
    out[n - 1] += turnTo(out[n - 2], out[n - 1]);
  }
  for (let i = 1; i < n; i++) out[i] = out[i - 1] + turnTo(out[i - 1], out[i]);
  return out;
}

/* ------------------------------------------------------------------ out: curves fitted to lines */

const bez = ([a, b, c, d], t) => {
  const u = 1 - t;
  const [e, f, g, h] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [a[0] * e + b[0] * f + c[0] * g + d[0] * h, a[1] * e + b[1] * f + c[1] * g + d[1] * h];
};

/** One curve for a row of points, leaving and arriving in the given directions (P. J. Schneider, 1990) */
function oneCurve(pts, t1, t2) {
  const run = lengths(pts);
  const total = last(run);
  const [p, q] = [pts[0], last(pts)];
  let u = run.map((r) => r / total);
  let best;
  for (let round = 0; round < 4; round++) {
    let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0];
    pts.forEach((pt, i) => {
      const t = u[i];
      const v = 1 - t;
      const [b1, b2] = [3 * v * v * t, 3 * v * t * t];
      const [b0, b3] = [v * v * v, t * t * t];
      const r = [pt[0] - p[0] * (b0 + b1) - q[0] * (b2 + b3), pt[1] - p[1] * (b0 + b1) - q[1] * (b2 + b3)];
      c00 += b1 * b1;
      c01 += b1 * b2 * (t1[0] * t2[0] + t1[1] * t2[1]);
      c11 += b2 * b2;
      x0 += b1 * (r[0] * t1[0] + r[1] * t1[1]);
      x1 += b2 * (r[0] * t2[0] + r[1] * t2[1]);
    });
    const det = c00 * c11 - c01 * c01;
    let [l, m] = [(x0 * c11 - x1 * c01) / det, (c00 * x1 - c01 * x0) / det];
    const chord = gap(p, q);
    if (!(l > chord * 0.05 && m > chord * 0.05) || l > chord * 3 || m > chord * 3) l = m = total / 3;
    const cubic = [p, add(p, t1, l), add(q, t2, m), q];
    const error = Math.max(...pts.map((pt, i) => gap(pt, bez(cubic, u[i]))));
    if (!best || error < best.error) best = { cubic, error };
    // slide every point to the nearest place on the curve
    u = u.map((t, i) => {
      if (i === 0 || i === pts.length - 1) return t;
      const b = bez(cubic, t);
      const e = 1e-3;
      const [f, g] = [bez(cubic, t + e), bez(cubic, t - e)];
      const d = [(f[0] - g[0]) / (2 * e), (f[1] - g[1]) / (2 * e)];
      const step = ((pts[i][0] - b[0]) * d[0] + (pts[i][1] - b[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1);
      return clamp(t + step);
    });
  }
  return best;
}

/** A line as few curves, nowhere further from it than `tol` */
function fit(line, tol = 0.15) {
  if (line.length < 3) {
    const third = [(last(line)[0] - line[0][0]) / 3, (last(line)[1] - line[0][1]) / 3];
    return [[line[0], add(line[0], third), add(last(line), third, -1), last(line)]];
  }
  const a = headings(line);
  const out = [];
  let i = 0;
  while (i < line.length - 1) {
    const attempt = (j) => (Math.abs(a[j] - a[i]) > 2.2 ? { error: Infinity } : oneCurve(line.slice(i, j + 1), way(a[i]), way(a[j] + Math.PI)));
    let [lo, hi] = [i + 1, line.length - 1];
    let good = attempt(hi);
    if (good.error > tol) {
      good = oneCurve(line.slice(i, lo + 1), way(a[i]), way(a[lo] + Math.PI));
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        const c = attempt(mid);
        if (c.error <= tol) [lo, good] = [mid, c];
        else hi = mid;
      }
      hi = lo;
    }
    out.push(good.cubic);
    i = hi;
  }
  return out;
}

const UNIT = 4; // the drawings count in quarters of a pixel, so that their numbers are whole
const whole = (x) => Math.round(x * UNIT);
/** Lines as one path. Lines that go on from each other are joined; `close` closes every run of them */
export function path(lines, close = false, tol = 0.15) {
  let d = '';
  let [px, py] = [0, 0];
  let home = null;
  const rel = (x, y) => `${x - px} ${y - py}`;
  const shut = () => {
    if (!home || !close) return;
    d += 'z';
    [px, py] = home;
  };
  for (const line of lines) {
    const curves = fit(line, tol);
    const [x, y] = curves[0][0].map(whole);
    if (!home || Math.abs(px - x) > 1 || Math.abs(py - y) > 1) {
      shut();
      d += `m${rel(x, y)}`;
      home = [px, py] = [x, y];
    }
    for (const [, b, c, e] of curves) {
      const [bx, by, cx, cy, ex, ey] = [...b, ...c, ...e].map(whole);
      d += `c${rel(bx, by)} ${rel(cx, cy)} ${rel(ex, ey)}`;
      [px, py] = [ex, ey];
    }
  }
  shut();
  return d.replace(/^m/, 'M').replace(/ -/g, '-');
}

/* ------------------------------------------------------------------ leaves */

/** Each leaf lies along a straight stem, 100 long, its back (positive) turned away from the stem. An edge
 *  is given as the lines between its crisp points, each through a few places */
const LEAVES = {
  // a half-palmette: three round lobes on its back, a long tip, a groove along its belly
  half: {
    edge: [
      [[0, 1.5], [3, 6], [2, 14], [6, 21], [15, 22], [21, 16]],
      [[21, 16], [24, 26], [34, 32], [45, 29], [49, 20]],
      [[49, 20], [58, 28], [80, 27], [100, 8]],
      [[100, 8], [84, 15], [66, 9], [44, -2], [20, -5], [0, -1.5]],
    ],
    veins: [[[6, 1], [26, 1], [46, 6], [66, 14.5], [82, 17.5]], [[10, 4], [11, 10], [13, 15]], [[28, 5], [33, 14], [37, 23]]],
    beads: [[23, 10.5, 1.3], [50.5, 14.5, 1.3]],
  },
  // the split palmette: one arm curls back, the other runs on
  split: {
    edge: [
      [[0, 1.5], [12, 7], [22, 18], [27, 32], [38, 42], [52, 38]],
      [[52, 38], [44, 36], [38, 27], [40, 15]],
      [[40, 15], [54, 21], [78, 18], [100, 2]],
      [[100, 2], [80, 7], [60, 0], [38, -8], [16, -6], [0, -1.5]],
    ],
    veins: [[[8, 0], [22, 6], [30, 17], [34, 32]], [[22, 2], [40, 3], [60, 9], [80, 12]]],
    beads: [[43, 11.5, 1.5]],
  },
  // the same with a third, smaller arm
  triple: {
    edge: [
      [[0, 1.5], [6, 8], [8, 18], [14, 26], [24, 25]],
      [[24, 25], [19, 20], [18, 11]],
      [[18, 11], [27, 27], [40, 36], [57, 35]],
      [[57, 35], [48, 30], [45, 24], [46, 16]],
      [[46, 16], [60, 23], [80, 20], [100, 4]],
      [[100, 4], [82, 9], [62, 3], [40, -6], [18, -6], [0, -1.5]],
    ],
    veins: [[[6, 0], [28, 1], [48, 6], [66, 12], [82, 14]], [[9, 3], [13, 12], [18, 20]], [[27, 4], [36, 17], [46, 29]]],
  },
  blade: {
    edge: [
      [[0, 1], [18, 8], [44, 10], [72, 6], [100, -3]],
      [[100, -3], [76, -3], [46, -7], [18, -5], [0, -1]],
    ],
    veins: [[[6, 0.5], [34, 1.5], [64, 0.5], [86, -1.5]]],
  },
  hook: {
    edge: [
      [[0, 1.5], [20, 9], [46, 22], [70, 24], [86, 12], [84, -4], [68, -10], [58, -1]],
      [[58, -1], [68, -2], [70, 7], [60, 12], [42, 8], [20, -2], [0, -1.5]],
    ],
  },
  trefoil: {
    edge: [
      [[0, 2], [9, 6], [14, 17], [24, 26.5], [37, 25], [42, 17], [38.5, 10.5]],
      [[38.5, 10.5], [54, 17], [76, 13], [100, 0]],
      [[100, 0], [76, -13], [54, -17], [38.5, -10.5]],
      [[38.5, -10.5], [42, -17], [37, -25], [24, -26.5], [14, -17], [9, -6], [0, -2]],
    ],
    veins: [[[10, 0], [44, 0], [78, 0]], [[14, 3], [22, 12], [31, 18]], [[14, -3], [22, -12], [31, -18]]],
  },
  // a bud in its sheath
  bud: {
    edge: [
      [[0, 2], [14, 10], [30, 16], [48, 17]],
      [[48, 17], [66, 15], [84, 8], [100, 0]],
      [[100, 0], [84, -8], [66, -15], [48, -17]],
      [[48, -17], [30, -16], [14, -10], [0, -2]],
    ],
    veins: [[[48, 17], [42, 9], [46, 0], [42, -9], [48, -17]], [[46, 0], [66, 0], [84, 0]]],
  },
};

/** A shape that is the same on both sides, from the half of its edge between foot and tip */
export const twin = ({ edge, veins = [], beads = [], spine }) => {
  const over = (line) => line.map(([x, y]) => [x, -y]);
  return { edge: [...edge, ...[...edge].reverse().map((line) => over([...line].reverse()))], veins: [...(spine ? [spine] : []), ...veins, ...veins.map(over)], beads: [...beads, ...beads.filter((b) => b[1]).map(([x, y, r]) => [x, -y, r])] };
};

const FLAT = new Map();
/** A leaf's lines, close points along a straight stem of length 1. Its kind is a name in LEAVES, or a shape */
const flat = (kind) => {
  if (!FLAT.has(kind)) {
    const { edge, veins = [], beads = [] } = LEAVES[kind] || kind;
    const close = (knots) => through(knots.map(([x, y]) => [x * 10, y * 10]), 12).map(([x, y]) => [x / 1000, y / 1000]);
    FLAT.set(kind, { edge: edge.map(close), veins: veins.map(close), beads: beads.map(([x, y, r]) => [x / 100, y / 100, r / 100]) });
  }
  return FLAT.get(kind);
};

/** The place at `u` along a leaf's middle and `v` to its side: the middle bends by `bend` radians in all.
 *  `wide`: how wide it is; two numbers, one for each half, turn it a little away */
export function winding({ at, a, size, bend = 0, side = 1, wide = 1 }) {
  const [near, far] = [wide].flat().concat(wide);
  // the middle is a piece of a circle
  const k = bend / size;
  const mid = (u) => {
    const s = u * size;
    if (Math.abs(bend) < 1e-3) return add(at, way(a, s));
    return [at[0] + (Math.sin(a + k * s) - Math.sin(a)) / k, at[1] - (Math.cos(a + k * s) - Math.cos(a)) / k];
  };
  return (u, v) => add(mid(u), way(a + bend * u - (side * Math.PI) / 2), v * size * (v > 0 ? near : far));
}

/** One leaf, wound onto its place: { edge, veins, beads } as lines */
export function leaf(kind, place) {
  const put = winding(place);
  const { edge, veins, beads } = flat(kind);
  const lay = (line) => line.map(([u, v]) => put(u, v));
  return { kind, place, edge: edge.map(lay), veins: veins.map(lay), beads: beads.map(([u, v, r]) => [...put(u, v), r * place.size]) };
}
const HULL = {};
/** A few points of a leaf's outline, enough to see whether it fits: [along, aside, how far from its foot] */
const hull = (kind) => (HULL[kind] ||= flat(kind).edge.flatMap((line) => line.filter((_, i) => i % 7 === 0 || i === line.length - 1)).map(([u, v]) => [u, v, Math.hypot(u, v)]).filter((p) => p[2] > 0.07));

/* ------------------------------------------------------------------ the room that is left */

const BEYOND = 60;
const inside = (poly, [x, y]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [[ax, ay], [bx, by]] = [poly[i], poly[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
const toSide = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1]];
  const t = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1));
  return gap(p, add(a, d, t));
};
const toEdge = (poly, p) => poly.reduce((m, a, i) => Math.min(m, toSide(p, a, poly[(i + 1) % poly.length])), Infinity);

/** How far every place of a field is from its edge, from the words, and from what has been drawn so far */
class Room {
  constructor(field, words = [], cell = 3) {
    const xs = field.map((p) => p[0]);
    const ys = field.map((p) => p[1]);
    const rim = BEYOND + cell;
    [this.x, this.y, this.cell] = [Math.min(...xs) - rim, Math.min(...ys) - rim, cell];
    this.w = Math.ceil((Math.max(...xs) + rim - this.x) / cell) + 1;
    this.h = Math.ceil((Math.max(...ys) + rim - this.y) / cell) + 1;
    this.far = new Float32Array(this.w * this.h);
    this.toField = new Float32Array(this.w * this.h);
    this.toWords = new Float32Array(this.w * this.h).fill(1e4);
    this.taken = new Float32Array(this.w * this.h).fill(1e4);
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const p = [this.x + i * cell, this.y + j * cell];
        const k = j * this.w + i;
        this.toField[k] = toEdge(field, p) * (inside(field, p) ? 1 : -1);
        for (const poly of words) this.toWords[k] = Math.min(this.toWords[k], toEdge(poly, p) * (inside(poly, p) ? -1 : 1));
      }
    this.reach(0);
  }
  /** From here on things may reach so far beyond the edge of the field, but never into the words */
  reach(beyond) {
    this.far.forEach((_, k) => (this.far[k] = Math.min(this.toField[k] + beyond, this.toWords[k], this.taken[k])));
  }
  read(map, x, y) {
    const [u, v] = [(x - this.x) / this.cell, (y - this.y) / this.cell];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    if (i < 0 || j < 0 || i >= this.w - 1 || j >= this.h - 1) return -50;
    const [s, t] = [u - i, v - j];
    const k = j * this.w + i;
    return (map[k] * (1 - s) + map[k + 1] * s) * (1 - t) + (map[k + this.w] * (1 - s) + map[k + this.w + 1] * s) * t;
  }
  at(p) {
    return this.read(this.far, p[0], p[1]);
  }
  words(p) {
    return this.read(this.toWords, p[0], p[1]);
  }
  /** Takes the room `r` around each of these places */
  take(points, r = 0, reach = 130) {
    const c = this.cell;
    for (const p of points) {
      const rr = p[2] ?? r;
      const [i0, i1] = [Math.max(0, Math.floor((p[0] - reach - this.x) / c)), Math.min(this.w - 1, Math.ceil((p[0] + reach - this.x) / c))];
      const [j0, j1] = [Math.max(0, Math.floor((p[1] - reach - this.y) / c)), Math.min(this.h - 1, Math.ceil((p[1] + reach - this.y) / c))];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [dx, dy] = [this.x + i * c - p[0], this.y + j * c - p[1]];
          const d = Math.sqrt(dx * dx + dy * dy) - rr;
          const k = j * this.w + i;
          if (d < this.taken[k]) this.taken[k] = d;
          if (d < this.far[k]) this.far[k] = d;
        }
    }
  }
  /** Takes the inside of a closed outline */
  takeInside(outline) {
    const c = this.cell;
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - this.y) / c)); j <= Math.min(this.h - 1, (Math.max(...ys) - this.y) / c); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - this.x) / c)); i <= Math.min(this.w - 1, (Math.max(...xs) - this.x) / c); i++) if (inside(outline, [this.x + i * c, this.y + j * c])) for (const map of [this.taken, this.far]) map[j * this.w + i] = Math.min(-1, map[j * this.w + i]);
  }
  /** The best free place, by `score(centre, radius)`: the widest circle, if nothing else is asked for */
  widest(score = (_, r) => r) {
    let best = null;
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const r = this.far[j * this.w + i];
        if (r <= 0) continue;
        const c = [this.x + i * this.cell, this.y + j * this.cell];
        const s = score(c, r);
        if (s > 0 && (!best || s > best.s)) best = { c, r, s };
      }
    return best;
  }
}

/* ------------------------------------------------------------------ stems and curls */

const STEP = 3;
/** A stem: its middle line, and how wide it is on either side of it, from its foot to its end: two numbers or more */
export function stem(line, wide, more = {}) {
  const p = resample(line, STEP);
  const a = headings(p);
  const s = lengths(p);
  const n = p.length;
  const k = a.map((_, i) => {
    const [l, h] = [Math.max(0, i - 2), Math.min(n - 1, i + 2)];
    return (a[h] - a[l]) / (s[h] - s[l] || 1);
  });
  const total = s[n - 1];
  const w = s.map((d) => {
    const u = (d / total) * (wide.length - 1);
    const i = Math.min(wide.length - 2, Math.floor(u));
    const t = u - i;
    return mix(wide[i], wide[i + 1], wide.length > 2 ? t * t * (3 - 2 * t) : t);
  });
  return { p, a, s, k, w, total, ...more };
}
export const beside = (st, i, d) => add(st.p[i], way(st.a[i] + Math.PI / 2), d);
const edges = (st) => [1, -1].map((d) => st.p.map((_, i) => beside(st, i, d * st.w[i])));

/** A smooth way from one place, direction and bend to another */
function bridge(p, a, k, q, b, m, stretch = 1) {
  const chord = gap(p, q);
  const half = Math.abs(turnTo(a, b)) / 2;
  const v = chord * (half > 0.05 ? half / Math.sin(Math.min(half, 2.6)) : 1) * stretch;
  const [d0, d1] = [way(a, v), way(b, v)];
  const [e0, e1] = [way(a + Math.PI / 2, v * v * k), way(b + Math.PI / 2, v * v * m)];
  return (t) => {
    const [t3, t4, t5] = [t ** 3, t ** 4, t ** 5];
    const h = [1 - 10 * t3 + 15 * t4 - 6 * t5, t - 6 * t3 + 8 * t4 - 3 * t5, (t * t - 3 * t3 + 3 * t4 - t5) / 2, 10 * t3 - 15 * t4 + 6 * t5, -4 * t3 + 7 * t4 - 3 * t5, (t3 - 2 * t4 + t5) / 2];
    return [0, 1].map((i) => p[i] * h[0] + d0[i] * h[1] + e0[i] * h[2] + q[i] * h[3] + d1[i] * h[4] + e1[i] * h[5]);
  };
}

const HOOK = 3.3;
/** How fast a curl draws in, so that after its turns it is `eye` of its first radius away from the middle */
const drawIn = (turns, eye) => {
  const all = 2 * Math.PI * turns;
  const hook = Math.min(1.9, all * 0.4);
  return { all, hook, b: Math.log(1 / eye) / (all + (hook * HOOK) / 3) };
};
/** A curl around `c`: it comes in on the rim at the angle `phi` and winds inwards, closer and closer at the end */
function winds(c, r, phi, turn, turns, eye) {
  const { all, hook, b } = drawIn(turns, eye);
  const out = [];
  const N = Math.max(30, Math.round((all * r * 0.65) / 2.5));
  let [rr, psi] = [r, 0];
  for (let i = 0; i <= N; i++) {
    out.push(add(c, way(phi + turn * psi, rr)));
    const d = all / N;
    const u = clamp((psi + d / 2 - (all - hook)) / hook);
    rr *= Math.exp(-b * (1 + HOOK * u * u) * d);
    psi += d;
  }
  return { line: out, a: phi + turn * (Math.PI / 2 + Math.atan(b)), k: turn / (r * Math.sqrt(1 + b * b)) };
}

/** The best way for a branch to leave a stem and curl into a free circle: it leaves along the stem and
 *  changes its bend as evenly as it can */
export function curlInto(st, c, R, { turn, turns = 1, eye = 0.42, width = 2, thin = 0.72, room, from = 0.04, to = 0.94, slack = 5 }) {
  const r = R - slack;
  const n = st.p.length;
  const { b } = drawIn(turns, eye);
  let best = null;
  const test = (i, phi, stretch) => {
    const q = add(c, way(phi, r));
    const d = gap(st.p[i], q);
    if (d < r * 0.25 || d > r * 3) return;
    const aq = phi + turn * (Math.PI / 2 + Math.atan(b));
    if (Math.abs(turnTo(st.a[i], aq)) > 2.4) return;
    const f = bridge(st.p[i], st.a[i], st.k[i], q, aq, turn / (r * Math.sqrt(1 + b * b)), stretch);
    const N = 22;
    const pts = Array.from({ length: N + 1 }, (_, j) => f(j / N));
    let [len, sway, bend] = [0, 0, 0];
    let [k0, a0] = [st.k[i], st.a[i]];
    for (let j = 1; j <= N; j++) {
      const ds = gap(pts[j - 1], pts[j]);
      if (ds < 1e-6) return;
      const h = Math.atan2(pts[j][1] - pts[j - 1][1], pts[j][0] - pts[j - 1][0]);
      const k = turnTo(a0, h) / (j === 1 ? ds / 2 : ds);
      if (Math.abs(k) * r > 2.2) return;
      sway += ((k - k0) * (k - k0)) / ds;
      bend += k * k * ds;
      len += ds;
      [k0, a0] = [k, h];
      // nothing in the way, once it is clear of its own stem
      if (room && gap(pts[j], st.p[i]) > st.w[i] * 3 + 12) {
        const own = Math.min(...[-24, -12, 0, 12, 24, 40].map((o) => gap(pts[j], st.p[clamp(i + o, 0, n - 1)])));
        const free = room.at(pts[j]);
        if ((free < width + 3 && own > st.w[i] + width + 10) || free < -2) return;
      }
    }
    const cost = Math.sqrt(sway * len ** 3) + 0.35 * bend * len ** 0.5 * r ** 0.5 + 0.5 * (len / r);
    if (!best || cost < best.cost) best = { cost, i, phi, stretch };
  };
  for (let i = Math.floor(n * from); i < Math.floor(n * to); i += 4) {
    if (gap(st.p[i], c) > r * 3.4) continue;
    for (let phi = 0; phi < 2 * Math.PI; phi += Math.PI / 14) for (const stretch of [0.9, 1.1]) test(i, phi, stretch);
  }
  if (!best) return null;
  for (let round = 0, [di, dp, ds] = [2, 0.1, 0.08]; round < 3; round++, di = 1, dp /= 2.5, ds /= 2) {
    const { i, phi, stretch } = best;
    for (const x of [-di, 0, di]) for (const y of [-dp, 0, dp]) for (const z of [-ds, 0, ds]) if (st.p[i + x]) test(i + x, phi + y, stretch + z);
  }
  const curl = winds(c, r, best.phi, turn, turns, eye);
  const { i } = best;
  const lead = (d) => {
    const f = bridge(beside(st, i, d), st.a[i], st.k[i], curl.line[0], curl.a, curl.k, best.stretch);
    return Array.from({ length: 40 }, (_, j) => f(j / 40));
  };
  // it starts beside the middle of its stem, so that their outer edges run into one
  const early = lead(0)[14];
  const off = Math.sign(-(early[0] - st.p[i][0]) * Math.sin(st.a[i]) + (early[1] - st.p[i][1]) * Math.cos(st.a[i]));
  const w = Math.max(width, st.w[i] * thin);
  return { line: [...lead(off * Math.max(0, st.w[i] - w)), ...curl.line], cost: best.cost, i, w, off };
}

/** The same stem, but it ends in a curl around `c`; null if there is no good way into it */
function curled(st, c, R, turn, { turns = 1, eye = 0.42, from = 0.8 } = {}) {
  const tip = last(st.w);
  const way = curlInto(st, c, R, { turn, turns, eye, width: tip, thin: 1, from, to: 1 });
  if (!way) return null;
  const whole = stem([...st.p.slice(0, way.i), ...way.line.slice(1)], [1, 1]);
  const w = whole.p.map((_, i) => (i < way.i ? st.w[i] : mix(st.w[way.i], tip, (i - way.i) / (whole.p.length - way.i))));
  return { ...st, ...whole, w, turn, R, cost: way.cost };
}

/** The middle of a field, from one place in it to the one furthest away: [x, y, half the field's width there] */
function middle(field, from, words = [], cell = 8) {
  const room = new Room(field, words, cell);
  const { w, h, far } = room;
  const spot = ([x, y]) => clamp(Math.round((y - room.y) / cell), 0, h - 1) * w + clamp(Math.round((x - room.x) / cell), 0, w - 1);
  // the shortest way to every place, where the middle of the field is short and its edge long
  const [cost, walk, back] = [new Float32Array(w * h).fill(Infinity), new Float32Array(w * h), new Int32Array(w * h).fill(-1)];
  let first = spot(from);
  if (far[first] <= 0) first = far.reduce((best, d, k) => (d > 0 && (best < 0 || gap([k % w, Math.floor(k / w)], [first % w, Math.floor(first / w)]) < gap([best % w, Math.floor(best / w)], [first % w, Math.floor(first / w)])) ? k : best), -1);
  cost[first] = 0;
  let ring = [first];
  while (ring.length) {
    ring.sort((a, b) => cost[a] - cost[b]);
    const next = new Set();
    for (const k of ring) {
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [i, j] = [(k % w) + di, Math.floor(k / w) + dj];
        const m = j * w + i;
        if (i < 0 || j < 0 || i >= w || j >= h || far[m] <= 0) continue;
        const d = Math.hypot(di, dj) * cell;
        const c = cost[k] + d * (1 + (60 / far[m]) ** 2);
        if (c < cost[m] - 1e-3) [cost[m], walk[m], back[m]] = [c, walk[k] + d, k], next.add(m);
      }
    }
    ring = [...next];
  }
  let end = first;
  for (let k = 0; k < w * h; k++) if (cost[k] < Infinity && far[k] > cell * 1.5 && walk[k] > walk[end]) end = k;
  const line = [];
  for (let k = end; k >= 0; k = back[k]) line.push([room.x + (k % w) * cell, room.y + Math.floor(k / w) * cell]);
  line.reverse();
  // every so often a knot, so that the steps of the grid are gone
  const run = lengths(line);
  const knots = [line[0]];
  for (let i = 1, s0 = 0; i < line.length; i++) if (run[i] - s0 > Math.max(40, room.at(line[i]) * 1.1) || i === line.length - 1) [knots[knots.length], s0] = [line[i], run[i]];
  return through(knots, 4).map((p) => [...p, Math.max(cell, room.at(p))]);
}

/** The way of a stem that swings from side to side along the middle of a field, wide where the field is wide, and
 *  leaves a round place for a curl in every bend. It comes in at `from` in the direction `a` (radians) */
function wander(axis, { from, a, wave = 0.7, stride = 2, first = 1, luck = () => 0.5 }) {
  const reach = axis[0][2];
  const run = lengths(axis);
  const rest = axis.filter((_, i) => run[i] > reach * 1.6);
  const mid = through([from, add(from, way(a, reach * 0.8)), ...rest.filter((_, i) => i % 6 === 0).map(([x, y]) => [x, y]), last(rest).slice(0, 2)], 4);
  const h = headings(mid);
  const long = lengths(mid);
  const half = (p) => axis.reduce((best, q) => (gap(p, q) < best.d ? { d: gap(p, q), h: q[2] } : best), { d: Infinity }).h;
  const knots = [];
  let [turn, sway, pace] = [0, 1, 1];
  for (let i = 0, next = 0; i < mid.length; i++) {
    const w = half(mid[i]);
    if (i) turn += (Math.PI * (long[i] - long[i - 1])) / (w * stride * pace);
    if (Math.floor(turn / Math.PI) > next) [next, sway, pace] = [next + 1, mix(0.88, 1.08, luck()), mix(0.92, 1.08, luck())];
    // it sets out along the middle, and swings fully from the first bend on
    if (i % 6 === 0 || i === mid.length - 1) knots.push(add(mid[i], way(h[i] + Math.PI / 2, first * w * wave * sway * Math.sin(turn) * clamp(long[i] / (reach * 1.2)))));
  }
  return through(knots, STEP);
}

/** A tendril: a fine line that curls up at its end */
export const tendril = (from, a, size, turn, turns = 1.7) => {
  const line = [from];
  let [p, h] = [from, a];
  for (let i = 0; i < 90; i++) {
    const t = i / 90;
    h += (turn * turns * 2 * Math.PI * 2 * t ** 1.4) / 90;
    p = add(p, way(h, (size * 3.2 * (1 - t * 0.86)) / 90));
    line.push(p);
  }
  return line;
};

/* ------------------------------------------------------------------ a plant: everything that grows in one field */

/** Leaves of a stem lean away from it by so many degrees, and bend by so much on their way (towards the stem: more than 0) */
const LEAN = [14, 22, 32, 44];
const BEND = [-1.1, -0.6, -0.2, 0.2, 0.6, 1.1, 1.6];

export class Plant {
  constructor({ field, words = [], seed = 1, fine = 0.5, within = 220, air = 0.09, scale }) {
    this.room = new Room(field, words);
    this.luck = chance(seed);
    [this.fine, this.within, this.air] = [fine, within, air];
    if (scale) this.scale = scale;
    [this.stems, this.leaves, this.beads, this.curls, this.wires] = [[], [], [], [], []];
  }
  /** Everything gets smaller towards the words: 1 far from them, `fine` beside them */
  scale(p) {
    return mix(this.fine, 1, clamp(this.room.words(p) / this.within));
  }
  stem(line, wide, more) {
    return this.add(stem(line, wide, more));
  }
  add(st) {
    this.stems.push(st);
    this.room.take(st.p.map((p, i) => [...p, st.w[i]]));
    return st;
  }
  /** Lets a stem end in a curl around `c` */
  close(st, c, R, turn, { end, ...more } = {}) {
    const closed = curled(st, c, R, turn, more);
    if (!closed) throw new Error(`no way for a stem into the curl at ${c}`);
    Object.assign(st, closed);
    this.room.take(st.p.map((p, i) => [...p, st.w[i]]));
    this.curls.push({ c, R, st });
    this.finish(st, end);
    return st;
  }
  fits(kind, place, margin) {
    const put = winding(place);
    for (const [u, v, d] of hull(kind)) if (this.room.at(put(u, v)) < margin * clamp((d - 0.05) / 0.4)) return false;
    return true;
  }
  leaf(kind, place) {
    const l = leaf(kind, place);
    this.leaves.push(l);
    const outline = l.edge.flat();
    this.room.take(outline.filter((_, i) => i % 3 === 0), 0, 70);
    this.room.takeInside(outline);
    return l;
  }
  /** Something made of several shapes, such as a flower: the last of them lies on top */
  put(shapes, place) {
    return shapes.map((kind) => this.leaf(kind, place));
  }
  /** Curls into the widest circles that are free, the widest first */
  curl({ most = 100, least = 30, many = 60, turns = 1, eye = 0.42, cost = 9, thin = 0.72, tip = 1.5, end = () => 'half' }) {
    const shut = [];
    for (let n = 0; n < many; n++) {
      const cap = (c) => most * this.scale(c);
      const free = this.room.widest((c, r) => (shut.some((q) => gap(q, c) < 14) ? 0 : Math.min(r, cap(c)) / this.scale(c)));
      if (!free) break;
      const R = Math.min(free.r, cap(free.c));
      if (R < least * this.scale(free.c)) break;
      let best = null;
      for (const st of this.stems)
        for (const turn of [1, -1]) {
          const width = tip * mix(0.6, 1, clamp(R / 60));
          const c = curlInto(st, free.c, R, { turn, width, thin, room: this.room, turns, eye, slack: Math.min(5, R * 0.08) });
          if (c && (!best || c.cost < best.cost)) best = { ...c, st, turn, tip: width };
        }
      if (!best || best.cost > cost) {
        shut.push(free.c);
        continue;
      }
      const st = this.stem(best.line, [best.w, best.tip], { parent: best.st, at: best.i, turn: best.turn, R });
      this.curls.push({ c: free.c, R, st });
      this.finish(st, end({ R, n, at: free.c, luck: this.luck }));
    }
  }
  /** What a curl ends in, a leaf or the shapes of a flower, as large as the eye of the curl allows */
  finish(st, end) {
    if (!end) return;
    const shapes = [end].flat();
    const [at, a] = [last(st.p), last(st.a)];
    // a leaf goes on with the curl, a flower or a bud looks into it
    const bends = shapes.length > 1 || end === 'trefoil' ? [0.3, 0.8, 1.3] : [1.7, 1.2, 2.2, 0.7];
    let best = null;
    for (const bend of bends)
      for (const side of [1, -1]) {
        const place = { at, a, bend: st.turn * bend, side };
        let size = st.R * 1.5;
        for (; size > 12; size *= 0.94) if (shapes.every((kind) => this.fits(kind, { ...place, size }, Math.max(3, st.R * this.air)))) break;
        if (size > 12 && (!best || size > best.size * 1.04)) best = { ...place, size };
      }
    if (best) this.put(shapes, best);
  }
  /** Leaves along the stems, turned into the gaps: the largest that fits anywhere comes first */
  dress({ most = 110, least = 34, kinds = () => ['half'], every = 9, lean = LEAN, bend = BEND, many = 400, stems = this.stems, reach = 1, where = () => true }) {
    const spots = [];
    for (const st of stems) for (let i = 3; i < st.p.length - 5; i += Math.max(1, Math.round(every / STEP))) for (const s of [1, -1]) if (where(st.p[i], st)) spots.push({ st, i, s });
    const measure = (spot) => {
      const { st, i, s } = spot;
      const at = beside(st, i, s * st.w[i]);
      const grade = this.scale(at);
      let best = null;
      const cap = Math.min(most * grade, (spot.size || Infinity) * 1.001);
      if (this.room.at(add(at, way(st.a[i] + (s * Math.PI) / 3), least * grade * 0.4)) < least * grade * 0.12) return null;
      for (const kind of kinds(spot, this)) {
        for (const l of lean)
          for (const b of bend) {
            const place = { at, a: st.a[i] + s * l * RAD, bend: -s * b, side: -s };
            const worth = 1 - Math.abs(b - 0.4) * 0.06 - l * 0.002;
            let size = cap;
            const floor = Math.max(least * grade, (best?.worth || 0) / worth);
            for (; size >= floor; size *= 0.92) if (this.fits(kind, { ...place, size }, Math.max(2.8 * reach, size * this.air))) break;
            if (size >= floor && (!best || size * worth > best.worth)) best = { kind, place: { ...place, size }, worth: size * worth, size };
          }
      }
      return best;
    };
    let queue = spots.map((spot) => ({ spot, best: measure(spot) })).filter((q) => q.best);
    for (let n = 0; n < many && queue.length; ) {
      queue.sort((a, b) => b.best.worth - a.best.worth);
      const q = queue.shift();
      const now = this.fits(q.best.kind, q.best.place, Math.max(2.8 * reach, q.best.size * this.air)) ? q.best : measure({ ...q.spot, size: q.best.size });
      if (!now) continue;
      if (now.worth >= q.best.worth * 0.97) {
        this.leaf(now.kind, now.place);
        n++;
      } else queue.push({ ...q, best: now });
    }
  }
  /** Fine tendrils that curl into the small places left over, each with a bead at its end */
  tendrils({ most = 24, least = 12, many = 12, turns = 1.35, cost = 12, where = () => true }) {
    const shut = [];
    for (let n = 0; n < many; ) {
      const free = this.room.widest((c, r) => (shut.some((q) => gap(q, c) < 10) || !where(c) ? 0 : r / this.scale(c)));
      if (!free || free.r < least * this.scale(free.c)) break;
      const R = Math.min(free.r, most * this.scale(free.c));
      let best = null;
      for (const st of this.stems)
        for (const turn of [1, -1]) {
          const c = curlInto(st, free.c, R, { turn, width: 1, thin: 0, room: this.room, turns, eye: 0.3, slack: R * 0.2 });
          if (c && (!best || c.cost < best.cost)) best = { ...c, st };
        }
      if (!best || best.cost > cost) {
        shut.push(free.c);
        continue;
      }
      const line = seen(best.line, (p) => near(best.st, p).d < best.st.w[best.i]);
      this.wires.push(last(line));
      this.beads.push([...last(best.line), 1.7]);
      this.room.take(best.line, 1, 60);
      n++;
    }
  }
  /** Lays everything on a sheet of paper: the stems first, the leaves over them */
  onto(sheet, { vein = 34 } = {}) {
    if (this.stems.length) sheet.lay({ outline: this.stems.map(ribbon), drawn: false, lines: outlines(this.stems) });
    for (const l of this.leaves) sheet.lay({ outline: [l.edge], fine: l.place.size > vein ? l.veins : l.veins.slice(0, l.place.size > vein * 0.6 ? 1 : 0), dots: l.beads.filter((b) => b[2] > 0.55) });
    sheet.lay({ lines: this.wires, dots: this.beads });
    return sheet;
  }
  /** A bead in each gap that is left, none where they would stand close together */
  dots({ least = 9, many = 30, apart = 26, size = 0.2, where = () => true }) {
    for (let n = 0; n < many; n++) {
      const free = this.room.widest((c, r) => (r >= least * this.scale(c) && where(c) ? r : 0));
      if (!free) break;
      const r = clamp(free.r * size, 1.3, 2.6);
      this.beads.push([...free.c, r]);
      this.room.take([[...free.c, Math.min(apart - least, free.r)]], 0, 60);
    }
  }
}

/** A vine that fills a place by itself: how to use it is at the top of this file. `ends`: the leaf in a large curl and in a small
 *  one. `wide`: the stem on either side of its middle, from its foot to its end. `air`: the room around a leaf, as a part of its
 *  size. `wave` and `stride`: how far and how slowly the stem swings, `first` to which side it swings first. `beyond`: how far
 *  the leaves may stand out of the field */
export function grow({ box, field, words = [], from, way: towards, seed = 1, curls = [120, 40], leaves = [120, 58], kinds = ['half', 'split'], ends = ['half', 'trefoil'], wide = [4.6, 3.4, 1.8], air = 0.13, wave = 0.66, stride = 2, first = seed % 2 ? 1 : -1, beyond = 26, scale }) {
  const p = new Plant({ field, words, seed, air, scale });
  const axis = middle(field, from, words);
  let line;
  // a swing that would leave the field is made smaller
  for (let k = wave; k > 0.1; k *= 0.86) {
    line = wander(axis, { from, a: towards * RAD, wave: k, stride, first, luck: chance(seed) });
    if (line.slice(20).every((q) => p.room.at(q) > 6)) break;
  }
  let main = stem(line, wide);
  // where the field ends on the sheet, so does the stem: in a curl, as large as the field allows and as near its end
  const [ex, ey] = last(axis);
  if (ex > box[0] + 20 && ex < box[0] + box[2] - 20 && ey > box[1] + 20 && ey < box[1] + box[3] - 20) {
    const ends = axis.slice(Math.round(axis.length * 0.6)).filter((_, i) => i % 4 === 0);
    const most = Math.max(...ends.map((q) => q[2]));
    const clear = (st) => !st.p.some((p, i) => i % 3 === 0 && st.p.some((q, j) => st.s[j] - st.s[i] > 70 && gap(p, q) < 14));
    const tries = ends.flatMap(([x, y, h]) => [1, -1].map((turn) => curled(main, [x, y], Math.min(h * 0.95, curls[0]), turn, { from: 0.4 }))).filter((st) => st && clear(st));
    const worth = (st) => st.R / Math.min(most, curls[0]) - st.cost * 0.06;
    main = tries.sort((a, b) => worth(b) - worth(a))[0] || main;
  }
  p.add(main);
  if (main.R) p.finish(main, ends[0]);
  p.curl({ most: curls[0], least: curls[1], end: ({ R }) => ends[R > 40 ? 0 : 1] });
  p.room.reach(beyond);
  // inside a curl only the first kind, on its back all of them
  p.dress({ most: leaves[0], least: leaves[1], kinds: ({ st, s }) => (st.turn === s ? kinds.slice(0, 1) : kinds) });
  p.tendrils({});
  p.dots({});
  return p.onto(new Sheet(box)).svg({ tol: 0.25 });
}

/** The edges of stems that branch from each other and cross: at a fork they are one, at a crossing one goes over */
export function outlines(stems, halo = 2.2) {
  const crossings = weave(stems);
  return stems.flatMap((st) => {
    const kin = stems.filter((o) => o.parent === st || st.parent === o);
    const mine = crossings.filter((x) => x.a === st || x.b === st).map((x) => ({ s: st.s[x.a === st ? x.i : x.j], other: x.a === st ? x.b : x.a, under: x.over !== st }));
    // it goes under whatever it meets at the crossing next to this place
    const hidden = (p, i) => {
      const x = mine.reduce((best, m) => (Math.abs(m.s - st.s[i]) < Math.abs((best?.s ?? 1e4) - st.s[i]) ? m : best), null);
      if (!x?.under || Math.abs(x.s - st.s[i]) > 46) return false;
      const { d, i: j } = near(x.other, p);
      return d < x.other.w[j] + halo;
    };
    return edges(st).flatMap((e) =>
      seen(
        e,
        (p, i) =>
          kin.some((o) => {
            const { d, i: j } = near(o, p);
            // only where the branch is still leaving its stem: further on they may cross
            return d < o.w[j] - 0.25 && (o.parent === st ? o.s[j] : st.s[i]) < 160;
          }) || hidden(p, i),
      ),
    );
  });
}
export const ribbon = (st) => {
  const [l, r] = edges(st);
  return [[...l, ...[...r].reverse()]];
};

/** The pieces of a line that can be seen */
function seen(line, hidden) {
  const out = [[]];
  line.forEach((p, i) => {
    if (!hidden(p, i)) last(out).push(p);
    else if (last(out).length) out.push([]);
  });
  return out.filter((run) => run.length > 2);
}
/** How far a place is from a stem's middle, and where along the stem */
function near(st, p) {
  let best = { d: Infinity, i: 0 };
  for (let i = 0; i < st.p.length; i++) {
    const d = gap(st.p[i], p);
    if (d < best.d) best = { d, i };
  }
  const { i } = best;
  for (const j of [i - 1, i]) if (st.p[j] && st.p[j + 1]) best.d = Math.min(best.d, toSide(p, st.p[j], st.p[j + 1]));
  return best;
}

/* ------------------------------------------------------------------ the sheet it is drawn on */

/** Where stems cross, one goes over and the other under, by turns along each stem */
function weave(stems) {
  const found = [];
  const box = (st) => [0, 1].flatMap((i) => [Math.min(...st.p.map((p) => p[i])), Math.max(...st.p.map((p) => p[i]))]);
  const boxes = stems.map(box);
  stems.forEach((a, x) =>
    stems.slice(x + 1).forEach((b, o) => {
      const [m, n] = [boxes[x], boxes[x + 1 + o]];
      if (m[1] < n[0] || n[1] < m[0] || m[3] < n[2] || n[3] < m[2]) return;
      for (let i = 1; i < a.p.length; i++)
        for (let j = 1; j < b.p.length; j++) {
          const [p, q, r, t] = [a.p[i - 1], a.p[i], b.p[j - 1], b.p[j]];
          if (Math.abs(p[0] - r[0]) > 8 || Math.abs(p[1] - r[1]) > 8) continue;
          const side = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
          if (side(p, q, r) * side(p, q, t) < 0 && side(r, t, p) * side(r, t, q) < 0) found.push({ a, b, i, j });
        }
    }),
  );
  // a branch does not cross its own stem where it leaves it
  const real = found.filter(({ a, b, i, j }) => !(b.parent === a && b.s[j] < 30) && !(a.parent === b && a.s[i] < 30));
  for (const st of stems) {
    let over = true;
    const mine = real.filter((x) => x.a === st || x.b === st).sort((x, y) => (x.a === st ? x.i : x.j) - (y.a === st ? y.i : y.j));
    for (const x of mine) {
      if (!x.over) x.over = over ? st : x.a === st ? x.b : x.a;
      over = x.over !== st;
    }
  }
  return real;
}

/** Paper for drawings: what is laid down later covers what lies under it */
export class Sheet {
  constructor(box) {
    [this.x, this.y, this.w, this.h] = box;
    this.k = 2; // squares to a pixel
    [this.W, this.H] = [Math.ceil(this.w * this.k), Math.ceil(this.h * this.k)];
    this.top = new Uint16Array(this.W * this.H);
    this.mute = new Set(); // what hides without being drawn
    this.laid = [];
  }
  /** `outline`: closed edges, each a list of lines. `lines` and `fine`: thick and thin lines on it. `halo`: how far
   *  around it nothing under it is drawn. `wash`: 1, or how much stronger its tone is */
  lay({ outline = [], lines = [], fine = [], dots = [], halo = 0, wash = 1, drawn = true }) {
    // all edges run the same way round, so that their tones become one where they overlap
    outline = outline.map((edge) => {
      const p = edge.flat();
      return p.reduce((sum, a, i) => sum + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0) > 0 ? edge : [...edge].reverse().map((line) => [...line].reverse());
    });
    const n = this.laid.push({ outline, lines, fine, dots, wash, drawn });
    for (const edge of outline) {
      const points = edge.flat();
      this.cover(points, n);
      if (halo) for (const p of resample([...points, points[0]], 0.7)) this.disc(p, halo, n);
    }
    return this;
  }
  /** A berry: its tone is one round dot, which takes no more than a few letters */
  berry([x, y], r, more = {}) {
    const ring = [0, 1, 2, 3].map((q) => Array.from({ length: 8 }, (_, i) => add([x, y], way((q * 90 + (i * 90) / 7) * RAD, r))));
    this.lay({ outline: [ring], ...more });
    last(this.laid).berry = [x, y, r];
    return this;
  }
  /** Hides what lies under an outline without drawing anything itself */
  hide(points) {
    this.mute.add(this.laid.length + 1);
    return this.lay({ outline: [[points]], wash: 0, drawn: false });
  }
  cover(points, n) {
    for (const c of this.cells(points)) this.top[c] = n;
  }
  /** The squares inside an outline */
  *cells(points) {
    const P = points.map(([x, y]) => [(x - this.x) * this.k, (y - this.y) * this.k]);
    const ys = P.map((p) => p[1]);
    for (let j = Math.max(0, Math.floor(Math.min(...ys))); j <= Math.min(this.H - 1, Math.max(...ys)); j++) {
      const hits = [];
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length];
        if (a[1] > j !== b[1] > j) hits.push(((b[0] - a[0]) * (j - a[1])) / (b[1] - a[1]) + a[0]);
      });
      hits.sort((a, b) => a - b);
      for (let h = 0; h + 1 < hits.length; h += 2) for (let i = Math.max(0, Math.ceil(hits[h])); i <= Math.min(this.W - 1, hits[h + 1]); i++) yield j * this.W + i;
    }
  }
  /** The part of an outline that is in the open, as outlines of its own; null if none of it lies under something hidden */
  bared(edge, n) {
    const mine = new Set();
    let cut = false;
    for (const c of this.cells(edge.flat())) {
      if (this.top[c] === n) mine.add(c);
      else if (this.mute.has(this.top[c])) cut = true;
    }
    if (!cut) return null;
    // the sides of the squares between inside and outside, one after the other, the inside always on the same hand
    const { W } = this;
    const next = new Map();
    const side = (from, to) => next.set(from, [...(next.get(from) || []), to]);
    const corner = (c, i, j) => Math.floor(c / W + j) * (W + 1) + (c % W) + i;
    for (const c of mine) {
      if (!mine.has(c - W)) side(corner(c, 0, 0), corner(c, 1, 0));
      if (!mine.has(c + 1)) side(corner(c, 1, 0), corner(c, 1, 1));
      if (!mine.has(c + W)) side(corner(c, 1, 1), corner(c, 0, 1));
      if (!mine.has(c - 1)) side(corner(c, 0, 1), corner(c, 0, 0));
    }
    const out = [];
    while (next.size) {
      const [first] = next.keys();
      const loop = [];
      for (let c = first; next.has(c); ) {
        loop.push([(c % (W + 1)) / this.k + this.x - 0.25, Math.floor(c / (W + 1)) / this.k + this.y - 0.25]);
        const to = next.get(c);
        const e = to.pop();
        if (!to.length) next.delete(c);
        c = e;
      }
      // the steps of the squares are smoothed away; crumbs are left out
      const N = loop.length;
      if (N < 24) continue;
      const smooth = loop.map((_, i) => [0, 1].map((x) => [-3, -2, -1, 0, 1, 2, 3].reduce((sum, o) => sum + loop[(i + o + N) % N][x], 0) / 7));
      out.push([...smooth.filter((_, i) => i % 2 === 0), smooth[0]]);
    }
    return out;
  }
  disc([x, y], r, n) {
    const [cx, cy, R] = [(x - this.x) * this.k, (y - this.y) * this.k, r * this.k];
    for (let j = Math.max(0, Math.ceil(cy - R)); j <= Math.min(this.H - 1, cy + R); j++)
      for (let i = Math.max(0, Math.ceil(cx - R)); i <= Math.min(this.W - 1, cx + R); i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= R * R) this.top[j * this.W + i] = n;
  }
  /** How much of these points nothing covers, from 0 to 1 */
  open(points, n) {
    const free = points.filter(([x, y]) => {
      const [i, j] = [Math.round((x - this.x) * this.k), Math.round((y - this.y) * this.k)];
      return i >= 0 && j >= 0 && i < this.W && j < this.H && this.top[j * this.W + i] <= n;
    });
    return free.length / points.length;
  }
  /** What can be seen of a line of the n-th thing laid down */
  see(line, n) {
    const hidden = ([x, y]) => {
      const [i, j] = [Math.round((x - this.x) * this.k), Math.round((y - this.y) * this.k)];
      return i >= 0 && j >= 0 && i < this.W && j < this.H && this.top[j * this.W + i] > n;
    };
    const close = resample(line, 0.7);
    return close.some(hidden) ? seen(close, hidden) : [line];
  }
  /** One SVG in alpha only: used as a mask, the section's own gold shines through it. `line` and `thin`: the widths of its lines
   *  in pixels. `wash`: how much of the gold the shapes show. `tol`: how far a curve may be off, larger is a smaller file */
  svg({ line = 1.2, thin = 0.8, wash = 0.16, tol = 0.2 } = {}) {
    const whole1 = [];
    const [edges, veins, beads, tones, round] = [[], [], [], {}, {}];
    const rings = [];
    this.laid.forEach((it, k) => {
      const n = k + 1;
      const clear = (l) => this.see(l, n).length === 1 && this.see(l, n)[0] === l;
      // of something small that peeps out only a little, nothing is drawn
      const edge = it.outline.flat(2);
      if (it.wash && it.drawn && !it.berry && edge.length && last(lengths(edge)) < 320 && this.open(edge, n) < 0.4) return;
      if (it.berry) {
        const [x, y, r] = it.berry;
        (round[r] ||= []).push([x, y]);
        if (it.outline.flat().every(clear)) rings.push(`M${whole(x - r)} ${whole(y)}${[1, -1].map((s) => `a${whole(r)} ${whole(r)} 0 1 0 ${whole(s * 2 * r)} 0`).join('')}`);
        else edges.push(...it.outline.flat().flatMap((l) => this.see(l, n)));
      } else if (it.drawn && it.wash === 1 && it.outline.length && it.outline.flat().every(clear)) whole1.push(...it.outline.map((edge) => path(edge, true, tol)));
      else {
        if (it.wash) (tones[it.wash] ||= []).push(...it.outline.flatMap((edge) => this.bared(edge, n)?.map((loop) => path([loop], true, 0.5)) || path([edge.flat()], true, tol * 1.6)));
        if (it.drawn) edges.push(...it.outline.flat().flatMap((l) => this.see(l, n)));
      }
      edges.push(...it.lines.flatMap((l) => this.see(l, n)));
      veins.push(...it.fine.flatMap((l) => this.see(l, n)));
      beads.push(...it.dots.filter((p) => this.see([p, add(p, [0.1, 0])], n).length));
    });
    const stroke = (w) => `stroke-width='${f(w * UNIT)}'`;
    const sizes = [...new Set(beads.map((b) => Math.round(b[2] * 2) / 2))].sort();
    const [x, y, w, h] = [this.x, this.y, this.w, this.h].map((v) => v * UNIT);
    const flat = Object.entries(tones);
    const body =
      `<g stroke='none'><g opacity='${wash}'><use href='#l'/>${flat.filter(([k]) => k === '1').map(([, d]) => `<path d='${d.join('')}'/>`).join('')}${Object.entries(round).map(([r, list]) => `<path d='${dots(list)}' stroke='#000' stroke-linecap='round' ${stroke(r * 2)}/>`).join('')}</g>` +
      flat.filter(([k]) => k !== '1').map(([k, d]) => `<path d='${d.join('')}' opacity='${f(wash * k * 100) / 100}'/>`).join('') +
      `</g><g fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round' ${stroke(line)}><use href='#l'/><path d='${path(edges, false, tol)}${rings.join('')}'/><path d='${path(veins, false, tol)}' ${stroke(thin)}/>` +
      sizes.map((r) => `<path d='${dots(beads.filter((b) => Math.round(b[2] * 2) / 2 === r))}' ${stroke(r * 2)}/>`).join('') +
      '</g>';
    return svg([x, y, w, h], `<defs><path id='l' d='${whole1.join('')}'/></defs>${body}`);
  }
}

/** Beads as one line of dots: a stroke with round ends and no length */
const dots = (beads) => {
  let [px, py] = [0, 0];
  return beads
    .map(([x, y]) => [whole(x), whole(y)])
    .sort((a, b) => a[0] - b[0])
    .map(([x, y]) => {
      const d = `m${x - px} ${y - py}h0`;
      [px, py] = [x, y];
      return d;
    })
    .join('')
    .replace(/^m/, 'M')
    .replace(/ -/g, '-');
};
