/**
 * How a page was illuminated, as drawing tools: gold petals held in a fine contour, straps that pass over
 * and under each other with a chain of beads inside, grounds of points. Everything is worked out as dense
 * points first and then written as few smooth curves, so that a rich drawing stays a small file.
 */
import { curves, f } from '../tools.mjs';

/* ------------------------------------------------------------------ points and curves */

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const size = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => {
  const l = size(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const RAD = Math.PI / 180;
export const polar = (r, deg, c = [0, 0]) => [c[0] + r * Math.cos(deg * RAD), c[1] + r * Math.sin(deg * RAD)];
export const range = (n) => Array.from({ length: n }, (_, i) => i);

/** One cubic curve through dense points, or as many as it takes to stay within `off` of them (P. J. Schneider, 1990) */
function fit(pts, off, t1, t2, depth = 0) {
  const n = pts.length;
  const reach = size(minus(pts[n - 1], pts[0])) / 3;
  if (n < 3) return [[pts[0], add(pts[0], t1, reach), add(pts[n - 1], t2, reach), pts[n - 1]]];
  const u = [0];
  for (let i = 1; i < n; i++) u.push(u[i - 1] + size(minus(pts[i], pts[i - 1])));
  for (let i = 1; i < n; i++) u[i] /= u[n - 1];
  let best;
  for (let round = 0; round < 6; round++) {
    let [a, b, c, x, y] = [0, 0, 0, 0, 0];
    u.forEach((t, i) => {
      const s = 1 - t;
      const [p, q] = [t1.map((v) => v * 3 * s * s * t), t2.map((v) => v * 3 * s * t * t)];
      const rest = minus(pts[i], [0, 1].map((k) => pts[0][k] * (s ** 3 + 3 * s * s * t) + pts[n - 1][k] * (t ** 3 + 3 * s * t * t)));
      a += dot(p, p);
      b += dot(p, q);
      c += dot(q, q);
      x += dot(p, rest);
      y += dot(q, rest);
    });
    const det = a * c - b * b;
    let [l, r] = Math.abs(det) > 1e-9 ? [(x * c - y * b) / det, (a * y - b * x) / det] : [reach, reach];
    if (l < reach * 0.02 || r < reach * 0.02) [l, r] = [reach, reach];
    const z = [pts[0], add(pts[0], t1, l), add(pts[n - 1], t2, r), pts[n - 1]];
    const point = (t) => [0, 1].map((k) => (1 - t) ** 3 * z[0][k] + 3 * (1 - t) ** 2 * t * z[1][k] + 3 * (1 - t) * t * t * z[2][k] + t ** 3 * z[3][k]);
    let [worst, where] = [0, n >> 1];
    pts.forEach((p, i) => {
      const e = size(minus(point(u[i]), p));
      if (e > worst) [worst, where] = [e, i];
    });
    best = { z, worst, where };
    if (worst < off) return [z];
    if (worst > off * 6) break;
    pts.forEach((p, i) => {
      const t = u[i];
      const d = minus(point(t), p);
      const v = [0, 1].map((k) => 3 * ((1 - t) ** 2 * (z[1][k] - z[0][k]) + 2 * (1 - t) * t * (z[2][k] - z[1][k]) + t * t * (z[3][k] - z[2][k])));
      const w = [0, 1].map((k) => 6 * ((1 - t) * (z[2][k] - 2 * z[1][k] + z[0][k]) + t * (z[3][k] - 2 * z[2][k] + z[1][k])));
      const g = dot(v, v) + dot(d, w);
      if (Math.abs(g) > 1e-9) u[i] = Math.min(1, Math.max(0, t - dot(d, v) / g));
    });
  }
  if (depth > 9) return [best.z];
  const m = Math.min(n - 2, Math.max(1, best.where));
  const k = Math.min(3, m, n - 1 - m);
  const mid = unit(minus(pts[m + k], pts[m - k]));
  return [...fit(pts.slice(0, m + 1), off, t1, mid.map((v) => -v), depth + 1), ...fit(pts.slice(m), off, mid, t2, depth + 1)];
}
/** Drawings are written in quarters of a pixel, as whole numbers: a third shorter than tenths, and as good to the eye */
export const FINE = 4;
const q = (v) => Math.round(v * FINE);
/** Dense points as one smooth run, for tools.mjs `curves` */
const run = (pts, off, close) => {
  const n = pts.length;
  const k = Math.min(2, n - 1);
  const parts = fit(pts, off, unit(minus(pts[k], pts[0])), unit(minus(pts[n - 1 - k], pts[n - 1])));
  return { start: pts[0].map(q), by: parts.map(([, a, b, c]) => [...a, ...b, ...c].map(q)), close };
};
/** Closed outlines and open lines of dense points, as one path. Corners stay corners. */
export function path(shapes, { off = 0.24, open = false, corner = 42 } = {}) {
  const runs = [];
  for (const raw of shapes) {
    const pts = raw.filter((p, i) => !i || size(minus(p, raw[i - 1])) > 1e-6);
    const n = pts.length;
    if (n < 2) continue;
    if (open) {
      runs.push(run(pts, off, false));
      continue;
    }
    const sharp = range(n).filter((i) => {
      const [a, b, c] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]];
      const turn = Math.acos(Math.min(1, Math.max(-1, dot(unit(minus(b, a)), unit(minus(c, b))))));
      return turn > corner * RAD;
    });
    // of several neighbours the middle one is the corner
    const cuts = sharp.filter((i, k) => !k || i - sharp[k - 1] > 3).map((i) => {
      let last = i;
      while (sharp.includes(last + 1)) last++;
      return (i + last) >> 1;
    });
    const stops = cuts.length > 1 ? cuts : [cuts[0] || 0, ((cuts[0] || 0) + (n >> 1)) % n].sort((a, b) => a - b);
    const smooth = !cuts.length;
    const by = [];
    stops.forEach((from, k) => {
      const to = stops[(k + 1) % stops.length];
      const part = [];
      for (let i = from; ; i = (i + 1) % n) {
        part.push(pts[i]);
        if (i === to && part.length > 1) break;
      }
      const along = (i) => unit(minus(pts[(i + 2) % n], pts[(i + n - 2) % n]));
      const [t1, t2] = smooth ? [along(from), along(to).map((v) => -v)] : [unit(minus(part[Math.min(2, part.length - 1)], part[0])), unit(minus(part[Math.max(0, part.length - 3)], part[part.length - 1]))];
      by.push(...fit(part, off, t1, t2).map(([, a, b, c]) => [...a, ...b, ...c].map(q)));
    });
    runs.push({ start: pts[stops[0]].map(q), by, close: true });
  }
  return curves(runs);
}

/* ------------------------------------------------------------------ petals and their contour */

/** A line that starts at `from`, heading `to` degrees, and turns by `bend` degrees over its length; `curl` above 1 keeps the
 *  turning for its end, and `flick` turns its last quarter by so many degrees more */
export function bough({ from = [0, 0], to = 0, long, bend = 0, curl = 1, flick = 0, steps = 40 }) {
  const pts = [from];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const a = (to + bend * t ** curl + flick * Math.max(0, (t - 0.72) / 0.28) ** 1.4) * RAD;
    pts.push(add(pts[i], [Math.cos(a), Math.sin(a)], long / steps));
  }
  return pts;
}
/** A line that rolls up: it turns by `turn` degrees while the radius of its bend goes from r0 to r1 */
export const coil = ({ from, to, turn, r0, r1 = r0 }) => {
  const pts = [from];
  const n = Math.ceil(Math.abs(turn) / 4);
  range(n).forEach((i) => {
    const t = (i + 0.5) / n;
    pts.push(polar((r0 * (r1 / r0) ** t * Math.abs(turn) * RAD) / n, to + turn * t, pts[i]));
  });
  return pts;
};
/** Bends a drawing: gives, for a point [s, v] of it, the point s along a line of points and v to the right of it */
export const along = (pts) => {
  const p = even(pts, 1);
  const n = p.length - 1;
  return ([s, v]) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(s)));
    const d = unit(minus(p[Math.min(n, i + 6)], p[Math.max(0, i - 5)]));
    return add(add(p[i], d, s - i), [-d[1], d[0]], v);
  };
};
/** The direction a line of points has at its end (or at point i), in degrees */
export const heading = (pts, i = pts.length - 1) => {
  const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.max(1, i)]];
  return Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
};
/** A palmette of `n` petals (an odd number) on a foot at `from`, looking `to` degrees: a keeled petal in the middle, the
 *  others leaning out up to `open` degrees, shorter and curling back the lower they stand */
export function palmette({ from = [0, 0], to = -90, n = 7, long, wide, open = 104, drop = 0.52, curl = 80, foot = 0.07 }) {
  const m = (n - 1) / 2;
  const [out, across] = [polar(1, to), polar(1, to + 90)];
  const place = (x, y) => add(add(from, out, x * long), across, y * long);
  const petals = [petal({ from: place(foot * 0.5, 0), to, long: long * (1 - foot * 0.5), wide: wide * 1.1, foot: 1.2, tip: 1 })];
  for (const s of [1, -1]) {
    for (let i = 1; i <= m; i++) {
      const u = i / m;
      petals.push(petal({ from: place(foot * 0.5 * (1 - u), s * foot * u), to: to + s * open * u ** 0.9, long: long * (1 - drop * u ** 1.2), wide: wide * (1 - 0.2 * u), bend: s * curl * (0.3 + 0.7 * u), foot: 1.15, tip: 0.66 - 0.12 * u }));
    }
  }
  return petals;
}
/** Cubic curves one after another, as points: the first point, then the three that lead to each next one */
export const bent = (first, ...rest) => rest.flatMap(([b, c, d], k) => {
  const a = k ? rest[k - 1][2] : first;
  return range(17).slice(k ? 1 : 0).map((i) => {
    const t = i / 16;
    return [0, 1].map((n) => (1 - t) ** 3 * a[n] + 3 * (1 - t) ** 2 * t * b[n] + 3 * (1 - t) * t * t * c[n] + t ** 3 * d[n]);
  });
});
/** A petal of gold along such a line, `wide` at its broadest. The foot narrows with `foot`, the tip with `tip`: 0.5 round, 1 pointed, 1.6 drawn out */
export function petal({ wide, foot = 1, tip = 0.5, ...line }) {
  const steps = 48;
  const mid = bough({ steps, curl: 1.3, ...line });
  const most = foot / (foot + tip);
  const peak = most ** foot * (1 - most) ** tip;
  const sides = [[], []];
  // closer points towards both ends, where the outline turns quickest
  range(29).forEach((k) => {
    const t = (1 - Math.cos((Math.PI * k) / 28)) / 2;
    const i = Math.min(steps - 1, Math.floor(t * steps));
    const p = add(mid[i], minus(mid[i + 1], mid[i]), t * steps - i);
    const h = ((wide / 2) * t ** foot * (1 - t) ** tip) / peak;
    const a = unit(minus(mid[i + 1], mid[i]));
    sides[0].push([p[0] - a[1] * h, p[1] + a[0] * h]);
    if (k && k < 28) sides[1].unshift([p[0] + a[1] * h, p[1] - a[0] * h]);
  });
  return [...sides[0], ...sides[1]];
}
/** Petals around the middle: `n` of them, the first looking to `turn`, each `out` from the middle */
export const wreath = (n, turn, out, look) => range(n).map((i) => (i * 360) / n + turn).map((to) => petal({ from: polar(out, to), to, ...look }));
/**
 * A half-palmette lying along a line of points: a thin blade on its front, and on its back `lobes` springing from the
 * blade like feathers, the last of them drawn out into the tip. `deep` is its breadth and `tip` the length of the last
 * lobe, as shares of its length; `side` 1 or -1, the side the lobes are on. The blade comes first, then the lobes.
 */
export function wing({ spine, lobes = 4, deep = 0.28, side = 1, tip = 0.42, blade = 0.03 }) {
  const n = spine.length - 1;
  const long = spine.slice(1).reduce((l, p, i) => l + size(minus(p, spine[i])), 0);
  const put = ([u, v]) => {
    const x = Math.min(0.9999, Math.max(0, u)) * n;
    const i = Math.min(n - 1, Math.floor(x));
    const a = unit(minus(spine[Math.min(n, i + 1)], spine[Math.max(0, i - 1)]));
    const b = unit(minus(spine[Math.min(n, i + 2)], spine[i]));
    const c = unit(add(a.map((q) => q * (1 - x + i)), b, x - i));
    return add(add(spine[i], minus(spine[i + 1], spine[i]), x - i), [c[1] * side, -c[0] * side], v * long);
  };
  const along = (from, to, steps, y) => range(steps + 1).map((k) => from + ((to - from) * k) / steps).map((u) => [u, y(u)]);
  const back = (u) => blade * (1 - u) ** 0.5;
  const petals = [[...along(0, 1, 32, back), ...along(1, 0, 32, (u) => -blade * 1.1 * Math.sin(Math.PI * u ** 0.8)).slice(1)]];
  // the cusps between the lobes, wider apart towards the tip, and the veins that run down from them to the blade
  const end = 1 - tip;
  const cusp = range(lobes).map((i) => 0.03 + (end - 0.03) * (i / (lobes - 1 || 1)) ** 1.12);
  const rise = (i) => deep * (0.6 + 0.4 * Math.sin(Math.PI * 0.6 * ((i + 1) / lobes)));
  const low = (i) => (i ? back(cusp[i]) + (rise(i - 1) - back(cusp[i])) * 0.5 : back(0.03));
  const root = (i) => 0.03 + (cusp[i] - 0.03) * 0.5;
  const vein = (i) => range(9).map((k) => {
    const t = k / 8;
    return [root(i) + (cusp[i] - root(i)) * (0.5 * t + 0.5 * t * t), back(root(i)) + (low(i) - back(root(i))) * (1.4 * t - 0.4 * t * t)];
  });
  range(lobes - 1).forEach((i) => {
    const [a, b] = [cusp[i], cusp[i + 1]];
    const crown = range(21).slice(1, -1).map((k) => {
      const t = (1 - Math.cos((Math.PI * k) / 20)) / 2;
      return [a + (b - a) * (t + 0.26 * Math.sin(Math.PI * t) * (0.4 + t)), low(i) + (low(i + 1) - low(i)) * t + (rise(i) - (low(i) + low(i + 1)) / 2) * Math.sin(Math.PI * t) ** 0.62];
    });
    petals.push([...along(root(i + 1), root(i), 6, back), ...vein(i).slice(1), ...crown, ...vein(i + 1).reverse()]);
  });
  const h = low(lobes - 1);
  const crown = range(25).slice(1).map((k) => {
    const t = (k / 24) ** 1.15;
    return [end + tip * t, back(end + tip * t) + (h - back(end)) * (1 - t) ** 1.7 + rise(lobes - 1) * 0.42 * Math.sin(Math.PI * t ** 0.56) ** 1.1 * (1 - t) ** 0.35];
  });
  petals.push([...vein(lobes - 1), ...crown, ...along(1, root(lobes - 1), 24, back).slice(1)]);
  return petals.map((p) => p.map(put));
}
/** The line that runs around shapes at a distance: outside them all together, or, with a distance below 0, inside */
export function contour(shapes, away, cell = 0.5) {
  const all = shapes.flat();
  const edge = Math.max(0, away) + 3 * cell;
  const from = [0, 1].map((k) => Math.min(...all.map((p) => p[k])) - edge);
  const [w, h] = [0, 1].map((k) => Math.ceil((Math.max(...all.map((p) => p[k])) + edge - from[k]) / cell) + 1);
  const near = Math.abs(away) + cell * 3;
  const far = new Float32Array(w * h).fill(near); // how far each point is from the nearest outline, less than 0 inside
  const inside = new Uint8Array(w * h);
  for (const s of shapes) {
    s.forEach((a, i) => {
      const b = s[(i + 1) % s.length];
      const d = minus(b, a);
      const l = dot(d, d) || 1e-9;
      const [lo, hi] = [Math.min, Math.max].map((pick, up) => [0, 1].map((k) => Math.min([w, h][k] - 1, Math.max(0, Math[up ? 'ceil' : 'floor']((pick(a[k], b[k]) + (up ? near : -near) - from[k]) / cell)))));
      for (let y = lo[1]; y <= hi[1]; y++) {
        for (let x = lo[0]; x <= hi[0]; x++) {
          const p = [from[0] + x * cell, from[1] + y * cell];
          const t = Math.min(1, Math.max(0, dot(minus(p, a), d) / l));
          far[y * w + x] = Math.min(far[y * w + x], size(minus(p, add(a, d, t))));
        }
      }
    });
    for (let y = 0; y < h; y++) {
      const v = from[1] + y * cell;
      const hits = s.flatMap((a, i) => {
        const b = s[(i + 1) % s.length];
        return a[1] > v !== b[1] > v ? [a[0] + ((v - a[1]) * (b[0] - a[0])) / (b[1] - a[1])] : [];
      });
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        for (let x = Math.ceil((hits[i] - from[0]) / cell); x <= (hits[i + 1] - from[0]) / cell; x++) inside[y * w + x] = 1;
      }
    }
  }
  // outside, the outlines within a neighbour count for nothing; inside, each shape is taken by itself
  return level(far.map((d, i) => (inside[i] ? -d : d)), w, h, away)
    .map((loop) => loop.map(([x, y]) => [from[0] + x * cell, from[1] + y * cell]))
    .filter((loop) => loop.length > 9);
}
/** Closed outlines drawn in by a little, each by itself, so that neighbours leave a line of the page between them */
const inset = (shapes, by) => shapes.flatMap((s) => contour([s], -by, 0.4));
/** Where a field of numbers has the value v: closed lines, by marching squares */
function level(field, w, h, v) {
  const next = new Map();
  const cut = (i, j) => (v - field[i]) / (field[j] - field[i]);
  const at = (x, y) => y * w + x;
  const seg = (a, b) => next.set(a.id, { ...a, to: b.id });
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const [a, b, c, d] = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)];
      const code = (field[a] < v) | ((field[b] < v) << 1) | ((field[c] < v) << 2) | ((field[d] < v) << 3);
      if (!code || code === 15) continue;
      const top = () => ({ id: a * 2, p: [x + cut(a, b), y] });
      const right = () => ({ id: b * 2 + 1, p: [x + 1, y + cut(b, c)] });
      const under = () => ({ id: d * 2, p: [x + cut(d, c), y + 1] });
      const left = () => ({ id: a * 2 + 1, p: [x, y + cut(a, d)] });
      const lines = {
        1: [[left, top]], 2: [[top, right]], 3: [[left, right]], 4: [[right, under]], 5: [[left, top], [right, under]], 6: [[top, under]], 7: [[left, under]],
        8: [[under, left]], 9: [[under, top]], 10: [[top, right], [under, left]], 11: [[under, right]], 12: [[right, left]], 13: [[right, top]], 14: [[top, left]],
      }[code];
      for (const [p, q] of lines) seg(p(), q());
    }
  }
  const loops = [];
  while (next.size) {
    const [first] = next.keys();
    const loop = [];
    for (let id = first; next.has(id); ) {
      const node = next.get(id);
      next.delete(id);
      loop.push(node.p);
      id = node.to;
    }
    if (loop.length > 3) loops.push(even(loop, 2, true));
  }
  return loops;
}
/** The same line with its points at even distances, lightly smoothed */
export function even(pts, step, close = false) {
  const p = close ? [...pts, pts[0]] : pts;
  const out = [p[0]];
  let rest = step;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    let l = size(minus(p[i], a));
    while (l >= rest) {
      a = add(a, unit(minus(p[i], a)), rest);
      out.push(a);
      l -= rest;
      rest = step;
    }
    rest -= l;
  }
  if (!close) {
    if (size(minus(out[out.length - 1], p[p.length - 1])) > step * 0.4) out.push(p[p.length - 1]);
    else out[out.length - 1] = p[p.length - 1];
  } else if (size(minus(out[out.length - 1], out[0])) < step * 0.4) out.pop();
  return out;
}

/* ------------------------------------------------------------------ straps */

/** A strand of points at even distances, with its normals */
const strand = ({ pts, close = false, half }) => {
  const p = even(pts, 1, close);
  const n = p.length;
  const turn = (i) => (close ? (i + n) % n : Math.min(n - 1, Math.max(0, i)));
  const normal = p.map((_, i) => {
    const a = unit(minus(p[turn(i + 1)], p[turn(i - 1)]));
    return [-a[1], a[0]];
  });
  const width = typeof half === 'function' ? half : () => half;
  return { p, n, close, turn, normal, half: (i) => width(turn(i) / (n - 1), turn(i)) };
};
/**
 * Straps woven over and under. Each is { pts, close, half }: the line down its middle and half its width,
 * a number or a function of the way along it from 0 to 1. Gives, for each strap, the lines of its edges, and
 * of its middle for a chain of beads or a wash, all broken off where another strap lies over them. `threads` are
 * further lines between them, each at a share of the half width.
 */
export function weave(list, { gap = 2, beads = 0, first = true, threads = [] } = {}) {
  const lanes = [-1, 0, 1, ...threads];
  const all = list.map(strand);
  // where they cross: points in squares of 6, so that only near ones are compared
  const grid = new Map();
  all.forEach((s, k) =>
    s.p.forEach((p, i) => {
      if (i === s.n - 1 && !s.close) return;
      const key = `${Math.floor(p[0] / 6)},${Math.floor(p[1] / 6)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push([k, i]);
    }),
  );
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const found = [];
  for (const [key, here] of grid) {
    const [gx, gy] = key.split(',').map(Number);
    const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => grid.get(`${gx + x},${gy + y}`) || []));
    for (const [k, i] of here) {
      for (const [m, j] of around) {
        if (m < k || (m === k && j <= i + 3) || (m === k && all[k].close && i + all[k].n - j <= 3)) continue;
        const [s, t] = [all[k], all[m]];
        const [a, b, c, d] = [s.p[i], s.p[s.turn(i + 1)], t.p[j], t.p[t.turn(j + 1)]];
        const [r, q] = [minus(b, a), minus(d, c)];
        const den = cross(r, q);
        if (Math.abs(den) < 1e-9) continue;
        const [x, y] = [cross(minus(c, a), q) / den, cross(minus(c, a), r) / den];
        if (x >= 0 && x < 1 && y >= 0 && y < 1) found.push({ on: [[k, i + x], [m, j + y]] });
      }
    }
  }
  // over and under take turns along every strap
  const visits = all.map((_, k) => found.flatMap((c, id) => c.on.flatMap(([m, at], side) => (m === k ? [{ id, side, at }] : []))).sort((a, b) => a.at - b.at));
  const todo = new Set(found.keys());
  while (todo.size) {
    const [seed] = todo;
    todo.delete(seed);
    found[seed].top = first ? 0 : 1;
    const queue = [seed];
    while (queue.length) {
      const c = found[queue.shift()];
      visits.forEach((v, k) =>
        v.forEach((visit, i) => {
          if (found[visit.id] !== c) return;
          const up = c.top === visit.side;
          for (const j of [i - 1, i + 1]) {
            const o = v[all[k].close ? (j + v.length) % v.length : j];
            if (!o || !todo.has(o.id)) continue;
            todo.delete(o.id);
            found[o.id].top = up ? 1 - o.side : o.side;
            queue.push(o.id);
          }
        }),
      );
    }
  }
  const hidden = all.map((s) => lanes.map(() => new Uint8Array(s.n)));
  for (const { on, top } of found) {
    const [o, oAt] = on[top];
    const [k, at] = on[1 - top];
    const [s, t] = [all[k], all[o]];
    const roof = range(161).map((i) => Math.round(oAt) + i - 80).filter((i) => t.close || (i >= 0 && i < t.n)).map(t.turn);
    lanes.forEach((side, lane) => {
      const clear = (i) => {
        const p = add(s.p[i], s.normal[i], side * s.half(i));
        const need = t.half(Math.round(oAt)) + gap + (side ? 0 : beads);
        return roof.every((j) => size(minus(t.p[j], p)) > need);
      };
      for (const dir of [-1, 1]) {
        for (let i = Math.round(at), steps = 0; steps < 70; i += dir, steps++) {
          if (!s.close && (i < 0 || i >= s.n)) break;
          if (clear(s.turn(i))) break;
          hidden[k][lane][s.turn(i)] = 1;
        }
      }
    });
  }
  const visible = (s, off, side) => {
    const line = s.p.map((p, i) => add(p, s.normal[i], side * s.half(i)));
    const from = s.close ? off.indexOf(1) : 0;
    if (from < 0) return [[...line, line[0], line[1]]];
    const runs = [[]];
    for (let i = 0; i < s.n; i++) {
      const j = s.turn(from + i);
      if (off[j]) {
        if (runs[runs.length - 1].length) runs.push([]);
      } else runs[runs.length - 1].push(line[j]);
    }
    return runs.filter((r) => r.length > 3);
  };
  return {
    edges: all.map((s, k) => [...visible(s, hidden[k][0], -1), ...visible(s, hidden[k][2], 1)]),
    middles: all.map((s, k) => visible(s, hidden[k][1], 0)),
    threads: all.map((s, k) => threads.flatMap((side, i) => visible(s, hidden[k][i + 3], side))),
  };
}
/** Lines cut to a whole number of steps, equally at both ends, so that a chain of beads ends with a bead */
const whole = (lines, step) =>
  lines.flatMap((l) => {
    const long = l.length - 1; // points one apart
    const n = Math.floor(long / step);
    const cut = (long - n * step) / 2;
    return n < 1 ? [] : [l.slice(Math.round(cut), Math.round(cut + n * step) + 1)];
  });
/** Is a point inside a closed outline? */
export const within = ([x, y], s) => s.reduce((odd, a, i) => {
  const b = s[(i + 1) % s.length];
  return a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd;
}, false);
/** Of many points, those inside an outline and clear of the shapes that stand on it */
export const clear = (points, region, shapes, away = 4.5) => {
  const taken = contour(shapes, away);
  return points.filter((p) => within(p, region) && !taken.some((t) => within(p, t)));
};

/** An arc or a full circle of points */
export const arc = (c, r, from = 0, to = 360) => {
  const n = Math.max(8, Math.ceil((Math.abs(to - from) * RAD * r) / 1.2));
  return range(n + (Math.abs(to - from) === 360 ? 0 : 1)).map((i) => polar(r, from + ((to - from) * i) / n, c));
};

/* ------------------------------------------------------------------ inks */

/** Each part of an illumination has its own gold, as each had its own brush */
const INKS = {
  ivory: { line: '#98771f', deep: '#aa8632', leaf: '#cfa53d', wash: '#ceb060', thick: 0.94 },
  dark: { line: '#f0dca6', deep: '#dcb966', leaf: '#b98f3a', wash: '#cf9f45', thick: 1.45 }, // older gold laid on thicker: a thin bright one turns olive on green
};
/**
 * A page to illuminate. Shapes are gathered ink by ink, and each ink becomes one path, so that it can fade out by
 * itself: the leaves first, the lines last, as gold wears off a page.
 */
export function page(ground) {
  const ink = INKS[ground];
  const parts = [];
  const put = (kind, d, look) => {
    const last = parts.find((p) => p.look === look && p.kind === kind);
    if (last) last.d += d;
    else parts.push({ kind, d, look });
  };
  const it = {
    ink,
    fill: (shapes, tone = 'leaf', strength = 0.5, more = '') => put('fill', path(shapes, { off: 0.36 }), `fill='${ink[tone]}' fill-opacity='${Math.min(1, Math.round(strength * ink.thick * 100) / 100)}'${more}`),
    /** A panel: a ground of gold and the fine line around it */
    panel: (shapes, strength = 0.14, wide = 0.8, more = '') => it.fill(shapes, 'wash', strength, ` stroke='${ink.line}' stroke-width='${f(wide * FINE)}'${more}`),
    stroke: (lines, tone = 'line', wide = 1.1, more = '', open = true) => put('line', path(lines, { open }), `fill='none' stroke='${ink[tone]}' stroke-width='${f(wide * FINE)}'${more}`),
    /** Petals, each drawn in a little from the next, in their contour */
    leaf: (petals, { away = 2, tone = 'leaf', strength = 0.5, gap = 0.55, wide = 1.1 } = {}) => {
      it.fill(inset(petals, gap), tone, strength);
      if (away) it.stroke(contour(petals, away), 'line', wide, '', false);
    },
    /** The same for a half-palmette, whose blade is of a deeper gold */
    wing: ([blade, ...lobes], look = {}) => {
      it.fill(inset([blade], 0.35), 'deep', (look.strength ?? 0.5) + 0.2);
      it.fill(inset(lobes, look.gap ?? 0.55), 'leaf', look.strength ?? 0.5);
      if (look.away !== 0) it.stroke(contour([blade, ...lobes], look.away ?? 2), 'line', look.wide ?? 1.1, '', false);
    },
    /** Beads at points of their own */
    beads: (points, wide = 2.4, tone = 'line') => put('line', points.map(([x, y]) => `M${q(x)} ${q(y)}h0`).join(''), `fill='none' stroke='${ink[tone]}' stroke-width='${f(wide * FINE)}' stroke-linecap='round'`),
    /** A chain of beads along lines */
    chain: (lines, step, bead, tone = 'line') =>
      put('line', path(whole(lines.map((l) => even(l, 1)), step), { open: true, off: 0.5 }), `fill='none' stroke='${ink[tone]}' stroke-width='${f(bead * FINE)}' stroke-linecap='round' stroke-dasharray='0 ${step * FINE}'`),
    /** All of it as one group, which `<use>` can repeat by its id */
    draw: (id) => `<g${id ? ` id='${id}'` : ''} transform='scale(${1 / FINE})'>${parts.map((p) => `<path d='${p.d}' ${p.look}/>`).join('')}</g>`,
  };
  return it;
}

/** Gold that wears off on the way from a to b: `stops` are [share of the way, strength]. A mask for `<defs>`, laid on with `worn` */
export const wear = (id, [w, h], a, b, ...stops) =>
  `<linearGradient id='${id}g' gradientUnits='userSpaceOnUse' x1='${f(a[0])}' y1='${f(a[1])}' x2='${f(b[0])}' y2='${f(b[1])}'>${stops.map(([way, strength]) => `<stop offset='${Math.round(way * 1000) / 1000}' stop-color='#fff' stop-opacity='${strength}'/>`).join('')}</linearGradient>` +
  `<mask id='${id}' maskUnits='userSpaceOnUse' x='0' y='0' width='${w}' height='${h}'><rect width='${w}' height='${h}' fill='url(#${id}g)'/></mask>`;
export const worn = (id, drawing) => `<g mask='url(#${id})'>${drawing}</g>`;
