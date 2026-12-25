/**
 * For drawings that follow no pattern: smooth lines through given points, strokes that swell and thin,
 * leaves that bend, and a sheet that knows which places are still free. Everything is drawn in black;
 * the page uses it as a mask over its gold (styles/looks/roots.css), so one file serves every ground.
 */
import { curves } from '../tools.mjs';

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const len = (a) => Math.hypot(a[0], a[1]);
export const unit = (a) => (len(a) ? [a[0] / len(a), a[1] / len(a)] : [1, 0]);
export const normal = ([x, y]) => [-y, x];
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** A direction in degrees, and the step of one unit in it */
export const degrees = ([x, y]) => (Math.atan2(y, x) * 180) / Math.PI;
export const toward = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
export const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Numbers that look like chance and are the same every time */
export function dice(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (lo = 0, hi = 1) => lo + (hi - lo) * next();
}

/** The smoothest curve through some points (a natural cubic spline), as a list of close points. Each point may
 *  carry a third number, a width. Gives { p, d, w, s }: where, which way, how wide, how far from the start. */
export function through(points, step = 2) {
  const n = points.length;
  const at = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.sqrt(len(sub(points[i], points[i - 1])))); // by the root of the distance: no loops
  const solve = (v) => {
    const [a, b, c, r] = [[], [], [], []];
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) [a[i], b[i], c[i], r[i]] = [0, 1, 0, 0];
      else {
        const [h, g] = [at[i] - at[i - 1], at[i + 1] - at[i]];
        [a[i], b[i], c[i], r[i]] = [h, 2 * (h + g), g, 6 * ((v[i + 1] - v[i]) / g - (v[i] - v[i - 1]) / h)];
      }
    }
    for (let i = 1; i < n; i++) {
      const k = a[i] / b[i - 1];
      b[i] -= k * c[i - 1];
      r[i] -= k * r[i - 1];
    }
    const m = [];
    for (let i = n - 1; i >= 0; i--) m[i] = (r[i] - c[i] * (m[i + 1] || 0)) / b[i];
    return (t) => {
      let i = 0;
      while (i < n - 2 && t > at[i + 1]) i++;
      const h = at[i + 1] - at[i];
      const [A, B] = [(at[i + 1] - t) / h, (t - at[i]) / h];
      return A * v[i] + B * v[i + 1] + (((A ** 3 - A) * m[i] + (B ** 3 - B) * m[i + 1]) * h * h) / 6;
    };
  };
  const [x, y] = [solve(points.map((p) => p[0])), solve(points.map((p) => p[1]))];
  const width = (t) => {
    let i = 0;
    while (i < n - 2 && t > at[i + 1]) i++;
    const u = clamp((t - at[i]) / (at[i + 1] - at[i]));
    return mix(points[i][2] ?? 0, points[i + 1][2] ?? 0, u * u * (3 - 2 * u) * 0.5 + u * 0.5);
  };
  const end = at[n - 1];
  const fine = range(n * 60 + 1).map((i) => {
    const t = (end * i) / (n * 60);
    return [x(t), y(t), t];
  });
  const out = [];
  let s = 0;
  let due = 0;
  for (let i = 0; i < fine.length; i++) {
    if (i) s += len(sub(fine[i], fine[i - 1]));
    if (s >= due || i === fine.length - 1) {
      const [a, b] = [fine[Math.max(0, i - 1)], fine[Math.min(fine.length - 1, i + 1)]];
      out.push({ p: [fine[i][0], fine[i][1]], d: unit(sub(b, a)), w: width(fine[i][2]), s });
      due = s + step;
    }
  }
  return out;
}
/** The place a share `t` (0 to 1) of the way along */
export const along = (line, t) => {
  const s = t * line[line.length - 1].s;
  return line.find((q) => q.s >= s - 1e-6) || line[line.length - 1];
};
/** The same line, so far to one side of it (a share of its width, or a distance) */
export const beside = (line, share, plus = 0) => line.map(({ p, d, w }) => add(p, normal(d), share * w + plus));

/* ---- close points as few Bézier curves: P. J. Schneider, "An algorithm for automatically fitting digitized curves", 1990 ---- */
const bez = ([a, b, c, d], t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
function best(pts, u, t1, t2) {
  const [first, last] = [pts[0], pts[pts.length - 1]];
  let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  pts.forEach((p, i) => {
    const t = u[i];
    const [b0, b1, b2, b3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    const [a1, a2] = [[t1[0] * b1, t1[1] * b1], [t2[0] * b2, t2[1] * b2]];
    const r = [p[0] - first[0] * (b0 + b1) - last[0] * (b2 + b3), p[1] - first[1] * (b0 + b1) - last[1] * (b2 + b3)];
    c00 += dot(a1, a1);
    c01 += dot(a1, a2);
    c11 += dot(a2, a2);
    x0 += dot(a1, r);
    x1 += dot(a2, r);
  });
  const det = c00 * c11 - c01 * c01;
  const span = len(sub(last, first));
  let [l, r] = Math.abs(det) > 1e-12 ? [(x0 * c11 - x1 * c01) / det, (c00 * x1 - c01 * x0) / det] : [0, 0];
  if (l < span * 1e-3 || r < span * 1e-3) l = r = span / 3;
  return [first, add(first, t1, l), add(last, t2, r), last];
}
function fitted(pts, t1, t2, off) {
  if (pts.length < 3) {
    const d = len(sub(pts[1], pts[0])) / 3;
    return [[pts[0], add(pts[0], t1, d), add(pts[1], t2, d), pts[1]]];
  }
  let u = [0];
  for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + len(sub(pts[i], pts[i - 1])));
  u = u.map((v) => v / u[u.length - 1]);
  let c;
  let worst;
  let where;
  for (let round = 0; round < 6; round++) {
    c = best(pts, u, t1, t2);
    [worst, where] = [0, pts.length >> 1];
    for (let i = 1; i < pts.length - 1; i++) {
      const e = len(sub(bez(c, u[i]), pts[i]));
      if (e > worst) [worst, where] = [e, i];
    }
    if (worst < off) return [c];
    if (worst > off * 6) break;
    u = u.map((t, i) => {
      const p = bez(c, t);
      const d1 = bez(c.slice(1).map((q, k) => sub(q, c[k])).concat([[0, 0]]), 0) && [0, 1].map((k) => 3 * ((1 - t) ** 2 * (c[1][k] - c[0][k]) + 2 * (1 - t) * t * (c[2][k] - c[1][k]) + t * t * (c[3][k] - c[2][k])));
      const d2 = [0, 1].map((k) => 6 * ((1 - t) * (c[2][k] - 2 * c[1][k] + c[0][k]) + t * (c[3][k] - 2 * c[2][k] + c[1][k])));
      const [ex, ey] = sub(p, pts[i]);
      const under = d1[0] ** 2 + d1[1] ** 2 + ex * d2[0] + ey * d2[1];
      return under ? clamp(t - (ex * d1[0] + ey * d1[1]) / under) : t;
    });
  }
  const mid = unit(sub(pts[where - 1], pts[where + 1]));
  return [...fitted(pts.slice(0, where + 1), t1, mid, off), ...fitted(pts.slice(where), [-mid[0], -mid[1]], t2, off)];
}
/** Close points as one smooth stroke; `off` is how far it may leave them */
export function smooth(pts, off = 0.12, close = false) {
  const n = pts.length;
  const k = Math.min(2, n - 1);
  const c = fitted(pts, unit(sub(pts[k], pts[0])), unit(sub(pts[n - 1 - k], pts[n - 1])), off);
  return { start: c[0][0], by: c.map((q) => q.slice(1).flat()), close };
}
/** The points on a stroke, for asking whether it is in the way of another */
export function points({ start, by }, each = 6) {
  const out = [start];
  let a = start;
  for (const b of by) {
    const c = [a, b.slice(0, 2), b.slice(2, 4), b.slice(4)];
    for (let i = 1; i <= each; i++) out.push(bez(c, i / each));
    a = b.slice(4);
  }
  return out;
}

/** A piece drawn in a small frame of its own, lying along x from 0 to 1, laid on the sheet: at a point, so long, in a
 *  direction (degrees), and bent by so many degrees over its length. `flip` mirrors it. */
export function lay(strokes, { at, size, turn = 0, bend = 0, flip = false }) {
  const [a, b] = [(turn * Math.PI) / 180, (bend * Math.PI) / 180];
  const put = (x, y) => {
    const t = a + b * x;
    const axis = Math.abs(b) < 1e-4 ? [x * Math.cos(a), x * Math.sin(a)] : [(Math.sin(t) - Math.sin(a)) / b, (Math.cos(a) - Math.cos(t)) / b];
    const v = flip ? -y : y;
    return [at[0] + size * (axis[0] - v * Math.sin(t)), at[1] + size * (axis[1] + v * Math.cos(t))];
  };
  return strokes.map(({ start, by, close }) => ({ start: put(...start), by: by.map((q) => [0, 2, 4].flatMap((i) => put(q[i], q[i + 1]))), close }));
}
/** "M0 0C…" with absolute numbers, in hundredths, as strokes */
export const frame = (d, k = 100) =>
  d
    .split(/(?=M)/)
    .filter(Boolean)
    .map((part) => {
      const n = (part.match(/-?[\d.]+/g) || []).map((v) => +v / k);
      const by = [];
      for (let i = 2; i + 5 < n.length + 0.5; i += 6) by.push(n.slice(i, i + 6));
      return { start: n.slice(0, 2), by, close: /Z/.test(part) };
    });
/** The same stroke on the other side of the axis */
export const other = (strokes) => strokes.map(({ start, by, close }) => ({ start: [start[0], -start[1]], by: by.map((q) => q.map((v, i) => (i % 2 ? -v : v))), close }));
/** Half an outline, from foot to tip, and its mirror image, as one closed shape */
export function whole([{ start, by }]) {
  const pts = [start, ...by.map((q) => q.slice(4))];
  const back = by.map((q, i) => [q[2], -q[3], q[0], -q[1], pts[i][0], -pts[i][1]]).reverse();
  return [{ start, by: [...by, ...back], close: true }];
}

/** Is a point inside a closed shape, given by its points? */
export const inside = (poly, [x, y]) => poly.reduce((odd, a, i) => { const b = poly[(i + 1) % poly.length]; return a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !odd : odd; }, false);
/** The parts of a line of points that are not hidden */
export function cut(pts, hidden, least = 2) {
  const runs = [[]];
  for (const p of pts) hidden(p) ? runs.push([]) : runs[runs.length - 1].push(p);
  return runs.filter((r) => r.length >= least);
}

/** Which places on the sheet are taken: squares of `cell` */
export function sheet([x0, y0, w, h], cell = 1.5) {
  const [cols, rows] = [Math.ceil(w / cell), Math.ceil(h / cell)];
  const taken = new Uint8Array(cols * rows);
  const over = (poly, each) => {
    const ys = poly.map((p) => p[1]);
    for (let r = Math.max(0, Math.floor((Math.min(...ys) - y0) / cell)); r <= Math.min(rows - 1, Math.floor((Math.max(...ys) - y0) / cell)); r++) {
      const y = y0 + (r + 0.5) * cell;
      const xs = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length];
        if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      });
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let c = Math.max(0, Math.round((xs[i] - x0) / cell)); c < Math.min(cols, Math.round((xs[i + 1] - x0) / cell)); c++) if (each(r * cols + c)) return true;
      }
    }
    // thin things: their edge as well
    return poly.some(([x, y]) => {
      const [c, r] = [Math.floor((x - x0) / cell), Math.floor((y - y0) / cell)];
      return c >= 0 && r >= 0 && c < cols && r < rows && each(r * cols + c);
    });
  };
  return {
    free: (poly) => !over(poly, (i) => taken[i]),
    take: (poly) => over(poly, (i) => ((taken[i] = 1), false)),
  };
}
/** A shape a little larger or smaller, away from its middle */
export function grown(poly, by) {
  const c = poly.reduce((s, p) => add(s, p, 1 / poly.length), [0, 0]);
  return poly.map((p) => add(p, unit(sub(p, c)), by));
}

export const path = (strokes, more = '') => `<path d='${curves(strokes)}'${more ? ` ${more}` : ''}/>`;
export { curves };
