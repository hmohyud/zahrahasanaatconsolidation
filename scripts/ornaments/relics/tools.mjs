/**
 * What the single pieces in this folder draw with, besides ../tools.mjs: smooth curves through points,
 * lines that stop where something stands in front of them, and bodies turned on a lathe.
 */
import { bezier, curves, f } from '../tools.mjs';

const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const unit = (d) => {
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l];
};
export const between = (a, b, t) => a + (b - a) * t;
export const rad = (deg) => (deg * Math.PI) / 180;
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

/** The pieces of a line that `seen(point)` lets through */
export function shown(points, seen) {
  const out = [[]];
  for (const p of points) {
    if (seen(p)) out[out.length - 1].push(p);
    else if (out[out.length - 1].length) out.push([]);
  }
  return out.filter((l) => l.length > 1);
}

/** What is round and stands upright on an axis at x, seen from above: its circles are k times as high as wide.
 *  `steps`: into how many pieces each curve of a profile is cut. */
export function axis(x, k, steps = 12) {
  /** A point r from the axis, deg round it (0 in front), where the axis is at height y on the page */
  const on = (r, deg, y) => [x + r * Math.sin(rad(deg)), y + k * r * Math.cos(rad(deg))];
  /** Part of a circle on such a level, less than all of it, and the whole circle */
  const arc = (r, y, from, to) => `M${on(r, from, y).map(f).join(' ')}A${f(r)} ${f(r * k)} 0 ${to - from > 180 ? 1 : 0} 0 ${on(r, to, y).map(f).join(' ')}`;
  const round = (r, y) => arc(r, y, -90, 90) + arc(r, y, 90, 270).replace(/^M\S+ \S+?(?=A)/, '') + 'z';
  /** A body turned on a lathe. Its profile, from foot to top, is one curve after another, each of four points [radius, height].
   *  Gives the two sides of its outline, the whole outline as one closed line, the seen part of a line up its side, and
   *  a point of its side, deg round it at a height on the page, or null where that is turned away. */
  const lathe = (...parts) => {
    const profile = parts.flatMap((p, i) => range(steps).slice(i ? 1 : 0).map((t) => bezier(p, t)));
    // a side is an outline where it turns away from the eye: cos(angle) = turn
    const turn = profile.map((p, i) => {
      const [a, b] = [profile[Math.max(0, i - 1)], profile[Math.min(profile.length - 1, i + 1)]];
      return Math.abs(b[1] - a[1]) < 1e-6 ? 1e6 * Math.sign(b[0] - a[0]) : (-k * (b[0] - a[0])) / (b[1] - a[1]);
    });
    const edge = (side) => profile.map(([r, y], i) => (Math.abs(turn[i]) < 1 ? [x + side * r * Math.sqrt(1 - turn[i] ** 2), y + k * r * turn[i]] : null)).filter(Boolean);
    const sides = [edge(-1), edge(1)];
    const [r, y] = profile[profile.length - 1];
    return {
      sides,
      shape: [...sides[0], ...range(16, -90, 90).map((d) => on(r, d, y)), ...[...sides[1]].reverse()],
      up: (deg) => profile.map(([q, h], i) => (Math.cos(rad(deg(h))) > turn[i] ? on(q, deg(h), h) : null)).filter(Boolean),
      skin: (deg, h) => {
        const i = profile.findIndex((p, n) => n && p[1] <= h);
        const at = (h - profile[i - 1][1]) / (profile[i][1] - profile[i - 1][1]);
        return Math.cos(rad(deg)) > between(turn[i - 1], turn[i], at) ? on(between(profile[i - 1][0], profile[i][0], at), deg, h) : null;
      },
    };
  };
  return { on, arc, round, lathe };
}
