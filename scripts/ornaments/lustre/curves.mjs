/**
 * What the drawings in this folder are made with, besides ../tools.mjs. A line is a row of close points
 * until it is written: then the fewest smooth curves that keep to it.
 */
import { curves, f } from '../tools.mjs';

export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
/** 0 below a, 1 above b, and a soft slope between them */
export const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const steps = (n, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n));
export const RAD = Math.PI / 180;
export const go = ([x, y], deg, d) => [x + d * Math.cos(deg * RAD), y + d * Math.sin(deg * RAD)];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const unit = (d) => {
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l];
};
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];

/** The smooth function through some [x, y] (a natural cubic spline) */
export function through(knots) {
  const n = knots.length - 1;
  const h = knots.slice(1).map((k, i) => k[0] - knots[i][0]);
  const [c, l, z] = [new Array(n + 1).fill(0), [1], [0]];
  const mu = [0];
  for (let i = 1; i < n; i++) {
    const a = 3 * ((knots[i + 1][1] - knots[i][1]) / h[i] - (knots[i][1] - knots[i - 1][1]) / h[i - 1]);
    l[i] = 2 * (knots[i + 1][0] - knots[i - 1][0]) - h[i - 1] * mu[i - 1];
    mu[i] = h[i] / l[i];
    z[i] = (a - h[i - 1] * z[i - 1]) / l[i];
  }
  for (let i = n - 1; i > 0; i--) c[i] = z[i] - mu[i] * c[i + 1];
  return (x) => {
    let i = knots.findIndex((k) => k[0] > x) - 1;
    if (i < 0) i = x < knots[0][0] ? 0 : n - 1;
    const d = x - knots[i][0];
    const b = (knots[i + 1][1] - knots[i][1]) / h[i] - (h[i] * (c[i + 1] + 2 * c[i])) / 3;
    return knots[i][1] + d * (b + d * (c[i] + (d * (c[i + 1] - c[i])) / (3 * h[i])));
  };
}
/** A line through some points, as smooth as they allow, with a point about every `step` */
export function trace(knots, step = 4) {
  const way = [0];
  for (let i = 1; i < knots.length; i++) way.push(way[i - 1] + Math.hypot(...minus(knots[i], knots[i - 1])));
  const [x, y] = [0, 1].map((k) => through(way.map((w, i) => [w, knots[i][k]])));
  const total = way[way.length - 1];
  return steps(Math.ceil(total / step), 0, total).map((w) => [x(w), y(w)]);
}
/** Which way a line runs at each of its points: x, y, its direction as a unit vector, and how far along, 0 to 1 */
export function run(points) {
  const way = [0];
  for (let i = 1; i < points.length; i++) way.push(way[i - 1] + Math.hypot(...minus(points[i], points[i - 1])));
  const total = way[way.length - 1];
  return points.map((p, i) => ({ p, d: unit(minus(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)])), s: way[i] / total, total }));
}
/** The point at s, 0 to 1, along a line, and `off` to its left */
export function pointAt(points, s, off = 0) {
  const r = run(points);
  let i = r.findIndex((q) => q.s >= s);
  if (i < 1) i = 1;
  const [a, b] = [r[i - 1], r[i]];
  const t = clamp((s - a.s) / (b.s - a.s || 1));
  const d = unit([mix(a.d[0], b.d[0], t), mix(a.d[1], b.d[1], t)]);
  return { p: [mix(a.p[0], b.p[0], t) + d[1] * off, mix(a.p[1], b.p[1], t) - d[0] * off], d, deg: Math.atan2(d[1], d[0]) / RAD };
}
/** The line beside a line, `off(s)` to its left */
export const beside = (points, off) => run(points).map(({ p, d, s }) => { const o = typeof off === 'number' ? off : off(s); return [p[0] + d[1] * o, p[1] - d[0] * o]; });
/** A line of changing width, as the shape of its two edges */
export const ribbon = (points, width) => {
  const half = (s, p, d) => (typeof width === 'number' ? width : width(s, p, d)) / 2;
  const r = run(points);
  const edge = (side) => r.map(({ p, d, s }) => { const o = side * half(s, p, d); return [p[0] + d[1] * o, p[1] - d[0] * o]; });
  return [edge(1), edge(-1).reverse()];
};

/** A spiral line that winds into `c`, each turn smaller by the same measure. It starts at the angle `a`, `r` out;
 *  hand 1 turns clockwise, -1 the other way. `turn` is in degrees, `k` draws the same line further in */
export const volute = ({ c, a, r, b, hand }) => {
  const at = (turn, k = 1) => go(c, a + hand * turn, k * r * Math.exp(-b * turn * RAD));
  return { c, r, b, at, line: (from, to, k = 1) => steps(Math.ceil((to - from) / 4), from, to).map((t) => at(t, k)) };
};
/** The same, given the point and the direction in which it sets out */
export const voluteFrom = ({ p, deg }, { r, b, hand }) => {
  const a = deg - hand * (90 + Math.atan(b) / RAD);
  return volute({ c: go(p, a, -r), a, r, b, hand });
};

/** The light falls from the upper left. How much of it an edge catches whose outer side is to its left */
const LIGHT = [-0.8, -0.6];
const lit = (d) => clamp((d[1] * LIGHT[0] - d[0] * LIGHT[1]) * 0.5 + 0.5);
/** An edge in relief: a line that swells where it faces the light and thins to nothing at its ends */
export const edge = (points, [thin, thick], fade = 0.06) =>
  ribbon(points, (s, p, d) => mix(thin, thick, lit(d) ** 2) * ease(0, fade, s) * ease(1, 1 - fade, s));
/** A line that changes evenly from one width to another */
export const taper = (points, [from, to]) => ribbon(points, (s) => mix(from, to, s));

/** The fewest cubic curves that stay within `near` of every point (P. J. Schneider, 1990) */
function fit(pts, t1, t2, near) {
  const [first, last] = [pts[0], pts[pts.length - 1]];
  const whole = Math.hypot(...minus(last, first));
  if (pts.length === 2) return [[...along(first, t1, whole / 3), ...along(last, t2, whole / 3), ...last]];
  const way = [0];
  for (let i = 1; i < pts.length; i++) way.push(way[i - 1] + Math.hypot(...minus(pts[i], pts[i - 1])));
  let u = way.map((w) => w / way[way.length - 1]);
  let worst = Math.floor(pts.length / 2);
  for (let round = 0; round < 6; round++) {
    let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0];
    u.forEach((t, i) => {
      const [b0, b1, b2, b3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      const [a1, a2] = [[t1[0] * b1, t1[1] * b1], [t2[0] * b2, t2[1] * b2]];
      const rest = [0, 1].map((k) => pts[i][k] - first[k] * (b0 + b1) - last[k] * (b2 + b3));
      c00 += dot(a1, a1);
      c01 += dot(a1, a2);
      c11 += dot(a2, a2);
      x0 += dot(a1, rest);
      x1 += dot(a2, rest);
    });
    const det = c00 * c11 - c01 * c01;
    let [h1, h2] = [(x0 * c11 - x1 * c01) / det, (c00 * x1 - c01 * x0) / det];
    if (!(h1 > whole * 0.01 && h2 > whole * 0.01 && h1 < whole * 4 && h2 < whole * 4)) h1 = h2 = whole / 3;
    const b = [first, along(first, t1, h1), along(last, t2, h2), last];
    const point = (t) => [0, 1].map((k) => (1 - t) ** 3 * b[0][k] + 3 * t * (1 - t) ** 2 * b[1][k] + 3 * t * t * (1 - t) * b[2][k] + t ** 3 * b[3][k]);
    let most = 0;
    u.forEach((t, i) => {
      const off = Math.hypot(...minus(point(t), pts[i]));
      if (off > most && i > 0 && i < pts.length - 1) [most, worst] = [off, i];
    });
    if (most < near) return [[...b[1], ...b[2], ...b[3]]];
    if (most > near * 8) break;
    u = u.map((t, i) => {
      const d = minus(point(t), pts[i]);
      const s1 = [0, 1].map((k) => 3 * ((1 - t) ** 2 * (b[1][k] - b[0][k]) + 2 * t * (1 - t) * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k])));
      const s2 = [0, 1].map((k) => 6 * ((1 - t) * (b[2][k] - 2 * b[1][k] + b[0][k]) + t * (b[3][k] - 2 * b[2][k] + b[1][k])));
      const den = dot(s1, s1) + dot(d, s2);
      return Math.abs(den) < 1e-9 ? t : clamp(t - dot(d, s1) / den);
    });
  }
  const t = unit(minus(pts[worst - 1], pts[worst + 1]));
  return [...fit(pts.slice(0, worst + 1), t1, t, near), ...fit(pts.slice(worst), [-t[0], -t[1]], t2, near)];
}
/** One line of points as { start, by, close } for curves(); it keeps a corner where it turns by more than `corner` degrees */
export function smooth(points, { near = 0.15, corner = 35, close = false } = {}) {
  const pts = points.filter((p, i) => !i || Math.hypot(...minus(p, points[i - 1])) > 1e-3);
  const by = [];
  for (let i = 1, from = 0; i < pts.length; i++) {
    const end = i === pts.length - 1;
    if (!end && Math.acos(clamp(dot(unit(minus(pts[i], pts[i - 1])), unit(minus(pts[i + 1], pts[i]))), -1)) / RAD < corner) continue;
    const part = pts.slice(from, i + 1);
    by.push(...fit(part, unit(minus(part[1], part[0])), unit(minus(part[part.length - 2], part[part.length - 1])), near));
    from = i;
  }
  return { start: pts[0], by, close };
}
/** Lines of points as one path */
export const flow = (lines, options) => curves(lines.map((l) => smooth(l, options)));
/** Outlines, each given as one or more lines that follow each other, as one path of closed shapes */
export const shapes = (list, options) => flow(list.map((parts) => (Array.isArray(parts[0][0]) ? parts.flat() : parts)), { ...options, close: true });

/** Dots at points with their own sizes: { p, r }. Written as strokes of no length, a path for each size */
export function dots(list, attributes = '', step = 0.25) {
  const sizes = new Map();
  for (const { p, r } of list) {
    const k = Math.max(step, Math.round(r / step) * step);
    sizes.set(k, `${sizes.get(k) || ''}M${f(p[0])} ${f(p[1])}h0`);
  }
  return [...sizes].map(([r, d]) => `<path d='${d}' stroke-width='${f(r * 2)}' stroke-linecap='round'${attributes}/>`).join('');
}
