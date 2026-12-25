/**
 * For drawings in which things lie over and under each other. A line is a function from 0 to 1 to a point; what
 * another shape hides of it is left out, and the rest is written as a few smooth curves (../tools.mjs).
 */
import { bezier, curves } from '../tools.mjs';

const RAD = Math.PI / 180;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const go = ([x, y], deg, d) => [x + d * Math.cos(deg * RAD), y + d * Math.sin(deg * RAD)];
export const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Numbers that look like chance and are the same every time, from -1 to 1 */
export const dice = (seed) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1;

/** The line through close points, evenly along them */
export const through = (points) => (t) => {
  const at = clamp(t) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(at));
  return [0, 1].map((k) => mix(points[i][k], points[i + 1][k], at - i));
};
/** A line that sets out in one direction and turns by `bend` degrees on its way, more of it towards its end */
export function bough({ from, to, long, bend = 0, late = 1.6 }) {
  const points = [from];
  for (const i of range(40)) points.push(go(points[i], to + bend * ((i + 0.5) / 40) ** late, long / 40));
  return through(points);
}
export const cubic = (...p) => (t) => bezier(p, t);
/** The line through close points, its parts as long as they are: at 0.5 it is half way */
export const evenly = (points) => {
  const far = points.reduce((sum, p, i) => [...sum, i ? sum[i - 1] + away(p, points[i - 1]) : 0], []);
  let i = 0;
  return through(
    range(points.length).map((k) => {
      const d = (far.at(-1) * k) / (points.length - 1);
      while (i < points.length - 2 && far[i + 1] < d) i++;
      return through([points[i], points[i + 1]])((d - far[i]) / (far[i + 1] - far[i] || 1));
    }),
  );
};
/** The fairest line along some knots: it passes near them, and through the first and the last (a uniform B-spline) */
export function along(knots) {
  const all = [knots[0], knots[0], ...knots, knots.at(-1), knots.at(-1)];
  const points = range((all.length - 3) * 24 + 1).map((k) => {
    const i = Math.min(all.length - 4, Math.floor(k / 24));
    const t = k / 24 - i;
    const share = [(1 - t) ** 3, 3 * t ** 3 - 6 * t ** 2 + 4, -3 * t ** 3 + 3 * t ** 2 + 3 * t + 1, t ** 3];
    return [0, 1].map((n) => share.reduce((sum, s, j) => sum + (s * all[i + j][n]) / 6, 0));
  });
  return evenly(points);
}
export const longOf = (line) => range(60).reduce((sum, i) => sum + away(line(i / 60), line((i + 1) / 60)), 0);

/** The way a line runs at t, in degrees */
export const way = (line, t) => {
  const [a, b] = [line(clamp(t - 0.004)), line(clamp(t + 0.004))];
  return Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
};
/** The line beside it, `off(t)` to its right */
export const beside = (line, off) => (t) => go(line(t), way(line, t) + 90, off(t));

/** Is a point inside a closed outline? */
export const inside = ([x, y], shape) =>
  shape.reduce((odd, a, i) => {
    const b = shape[(i + 1) % shape.length];
    return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd;
  }, false);

/** The stretches of a line that nothing hides, those too short to be seen left out */
export function seen(line, hidden, { from = 0, to = 1, steps = 160, least = 0.02 } = {}) {
  const out = [];
  let start = null;
  for (const i of range(steps + 1)) {
    const t = mix(from, to, i / steps);
    const free = !hidden(line(t), t);
    if (free && start === null) start = t;
    if (start !== null && (!free || i === steps)) {
      const end = free ? t : mix(from, to, (i - 1) / steps);
      if (end - start > least) out.push([start, end]);
      start = null;
    }
  }
  return out;
}
/** A stretch of a line as smooth curves: one for about every `each` units of its length, and more where it turns */
export function written(line, [a, b], each = 60) {
  const points = range(17).map((i) => line(mix(a, b, i / 16)));
  const ways = points.slice(1).map((p, i) => Math.atan2(p[1] - points[i][1], p[0] - points[i][0]) / RAD);
  const turn = ways.slice(1).reduce((sum, d, i) => sum + Math.abs(((d - ways[i] + 540) % 360) - 180), 0);
  const long = points.slice(1).reduce((sum, p, i) => sum + away(p, points[i]), 0);
  const n = Math.max(1, Math.round(long / each), Math.ceil(turn / 60));
  const slope = (t) => {
    const near = (0.03 * (b - a)) / n;
    const [t0, t1] = [Math.max(a, t - near), Math.min(b, t + near)];
    const [p, q] = [line(t0), line(t1)];
    return [0, 1].map((k) => ((q[k] - p[k]) / (t1 - t0)) * ((b - a) / n / 3));
  };
  return {
    start: line(a),
    by: range(n).map((i) => {
      const [t0, t1] = [mix(a, b, i / n), mix(a, b, (i + 1) / n)];
      const [p, q, u, v] = [line(t0), line(t1), slope(t0), slope(t1)];
      return [p[0] + u[0], p[1] + u[1], q[0] - v[0], q[1] - v[1], ...q];
    }),
  };
}
/** One path of all the lines given: [line, hidden, options] */
export const path = (list, attributes = '') => {
  const all = list.flatMap(([line, hidden = () => false, options = {}]) => seen(line, hidden, options).map((s) => written(line, s, options.each)));
  return all.length ? `<path ${attributes} d='${curves(all)}'/>` : '';
};
