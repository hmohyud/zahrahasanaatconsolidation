/**
 * What the homepage's drawings use besides ../tools.mjs: smooth curves through points, points along a
 * line, and an arch made of circles, whose mouldings are true parallels.
 */
import { curves } from '../tools.mjs';

const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const unit = (d) => {
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l];
};
export const between = (a, b, t) => a + (b - a) * t;
/** 0 below a, 1 above b, and an even slope with soft ends between them */
export const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const range = (n, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => between(from, to, i / n));

/** The fewest cubic curves that stay within `near` of every point (P. J. Schneider, 1990) */
function fit(pts, t1, t2, near) {
  const [first, last] = [pts[0], pts[pts.length - 1]];
  const whole = Math.hypot(...minus(last, first));
  if (pts.length === 2) return [[...along(first, t1, whole / 3), ...along(last, t2, whole / 3), ...last]];
  const way = [0];
  for (let i = 1; i < pts.length; i++) way.push(way[i - 1] + Math.hypot(...minus(pts[i], pts[i - 1])));
  let u = way.map((w) => w / way[way.length - 1]);
  let worst = Math.floor(pts.length / 2);
  for (let turn = 0; turn < 6; turn++) {
    // the best lengths for the two handles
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
    // move each point's place on the curve closer to the point (Newton)
    u = u.map((t, i) => {
      const d = minus(point(t), pts[i]);
      const s1 = [0, 1].map((k) => 3 * ((1 - t) ** 2 * (b[1][k] - b[0][k]) + 2 * t * (1 - t) * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k])));
      const s2 = [0, 1].map((k) => 6 * ((1 - t) * (b[2][k] - 2 * b[1][k] + b[0][k]) + t * (b[3][k] - 2 * b[2][k] + b[1][k])));
      const den = dot(s1, s1) + dot(d, s2);
      return Math.abs(den) < 1e-9 ? t : Math.min(1, Math.max(0, t - dot(d, s1) / den));
    });
  }
  const t = unit(minus(pts[worst - 1], pts[worst + 1]));
  return [...fit(pts.slice(0, worst + 1), t1, t, near), ...fit(pts.slice(worst), [-t[0], -t[1]], t2, near)];
}
/** Points, close together, as one smooth line; where it turns by more than `corner` degrees it keeps the corner */
export function smooth(points, near = 0.18, corner = 40) {
  const pts = points.filter((p, i) => !i || Math.hypot(...minus(p, points[i - 1])) > 1e-3);
  if (pts.length < 2) return null;
  const by = [];
  let from = 0;
  for (let i = 1; i < pts.length; i++) {
    const end = i === pts.length - 1;
    const turn = end ? 0 : (Math.acos(Math.min(1, dot(unit(minus(pts[i], pts[i - 1])), unit(minus(pts[i + 1], pts[i]))))) * 180) / Math.PI;
    if (!end && turn < corner) continue;
    const run = pts.slice(from, i + 1);
    by.push(...fit(run, unit(minus(run[1], run[0])), unit(minus(run[run.length - 2], run[run.length - 1])), near));
    from = i;
  }
  return { start: pts[0], by };
}
/** Several lines of points as one path */
export const flow = (lines, near, corner) => curves(lines.map((l) => smooth(l, near, corner)).filter(Boolean));

const rad = (deg) => (deg * Math.PI) / 180;
/** A keel arch: a round shoulder, then a barely hollow line up to the point. x is 0 at its middle, y is 0
 *  where it springs and runs down; `d` is a distance outwards from its edge, for the mouldings around it. */
export function keelArch({ half, round, turn, hollow }) {
  const u = [Math.cos(rad(turn)), Math.sin(rad(turn))];
  const cx = half - round;
  const [bx, by] = [cx + (round + hollow) * u[0], (round + hollow) * u[1]];
  /** The height of the point */
  const top = (d) => by - Math.sqrt((hollow - d) ** 2 - bx ** 2);
  const dist = (x, y) => {
    if (y > 0) return Math.abs(x) - half;
    const a = Math.atan2(-y, Math.abs(x) - cx);
    return a <= rad(turn) ? Math.hypot(Math.abs(x) - cx, y) - round : hollow - Math.hypot(Math.abs(x) - bx, y + by);
  };
  /** Its line from the left foot over the point to the right one */
  const head = (d) => {
    const [a, b, x, y, w] = [round + d, hollow - d, cx + (round + d) * u[0], (round + d) * u[1], half + d].map((v) => Math.round(v * 10) / 10);
    return `M-${w} 0A${a} ${a} 0 0 1-${x}-${y}A${b} ${b} 0 0 0 0-${Math.round(top(d) * 10) / 10}A${b} ${b} 0 0 0 ${x}-${y}A${a} ${a} 0 0 1 ${w} 0`;
  };
  /** The point at distance d in the direction `deg` as seen from (0, eye): 180 is left, 90 up */
  const at = (deg, d, eye = 0) => {
    const [dx, dy] = [Math.cos(rad(deg)), -Math.sin(rad(deg))];
    let [near, far] = [0, 6 * half];
    for (let i = 0; i < 40; i++) {
      const m = (near + far) / 2;
      if (dist(dx * m, eye + dy * m) < d) near = m;
      else far = m;
    }
    return [dx * near, eye + dy * near];
  };
  /** The left half of its line as points close together, foot to point: [x, y, direction] */
  const side = (d, n = 160) => {
    const from = rad(turn);
    const to = Math.atan2(by - top(d), bx); // the point's place on the second circle
    const [first, second] = [(round + d) * from, (hollow - d) * (from - to)];
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const s = ((first + second) * i) / n;
      const a = s <= first ? s / (round + d) : from - (s - first) / (hollow - d);
      const [x, y] = s <= first ? [cx + (round + d) * Math.cos(a), (round + d) * Math.sin(a)] : [bx - (hollow - d) * Math.cos(a), by - (hollow - d) * Math.sin(a)];
      return [-x, -y, [Math.sin(a), -Math.cos(a)]];
    });
    return { pts, length: first + second };
  };
  return { half, top, dist, head, at, side };
}
