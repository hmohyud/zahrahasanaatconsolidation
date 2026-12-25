/**
 * The drawing tools of scripts/ornaments.mjs: geometry, gold, beads, curled wire, leaves on a coiling
 * stem. Each drawing is one SVG as a string. `ground` is 'ivory' or 'dark', for the gold that shows there.
 */
/* ------------------------------------------------------------------ geometry */

export const f = (n) => {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};
export const at = (r, deg, cx = 0, cy = 0) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
export const line = (pts, close = false) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + (close ? 'Z' : '');
export const ngon = (n, R, turn = 0, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => at(R, turn + (360 * i) / n, cx, cy));
/** Every k-th point of n around a circle, joined */
export const chords = (n, k, R, turn = 0) => ngon(n, R, turn).map((a, i, p) => line([a, p[(i + k) % n]])).join('');

export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const spin = ([x, y], deg) => {
  const t = (deg * Math.PI) / 180;
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
};

/** "Polygons in contact" (E. H. Hankin, 1925): two lines enter a polygon from the middle of each side,
 *  at the contact angle, and stop where each meets the line from the next side. On the right tiling
 *  this draws the star patterns of Islamic geometric art. */
export function starsIn(pts, angle) {
  const n = pts.length;
  const area = pts.reduce((s, p, i) => s + cross(p, pts[(i + 1) % n]), 0);
  const v = area < 0 ? [...pts].reverse() : pts;
  const next = (i) => v[(i + 1) % n];
  const mid = v.map((p, i) => [(p[0] + next(i)[0]) / 2, (p[1] + next(i)[1]) / 2]);
  const along = v.map((p, i) => {
    const d = [next(i)[0] - p[0], next(i)[1] - p[1]];
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l];
  });
  const out = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const u = spin(along[i], angle);
    const w = spin([-along[j][0], -along[j][1]], -angle);
    const den = cross(u, w);
    if (Math.abs(den) < 1e-9) continue;
    const t = cross([mid[j][0] - mid[i][0], mid[j][1] - mid[i][1]], w) / den;
    out.push([mid[i], [mid[i][0] + u[0] * t, mid[i][1] + u[1] * t], mid[j]]);
  }
  return out;
}

/* ------------------------------------------------------------------ gold */

export const GOLD = {
  dark: ['#f6e2b0', '#cfae58', '#9d7c33'], // light, middle and deep gold on green and near-black
  ivory: ['#d3b264', '#b08a34', '#8a6a16'], // and on ivory, where the light gold would vanish
};
/** A slanting sheen, light to deep and back */
export function gold(id, ground, angle = 135) {
  const [light, middle, deep] = GOLD[ground];
  const t = ((angle - 90) * Math.PI) / 180;
  const [x, y] = [Math.cos(t) / 2, Math.sin(t) / 2];
  const stops = [
    [0, light],
    [0.28, middle],
    [0.5, light],
    [0.72, deep],
    [1, middle],
  ];
  return (
    `<linearGradient id='${id}' x1='${f(0.5 - x)}' y1='${f(0.5 - y)}' x2='${f(0.5 + x)}' y2='${f(0.5 + y)}'>` +
    stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('') +
    '</linearGradient>'
  );
}
export const svg = (box, body, w, h) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box.map(f).join(' ')}'${w ? ` width='${f(w)}' height='${f(h)}'` : ''}>${body}</svg>`;

/** Granulation: a ring of n beads (a dotted circle, so the ring costs one line) */
export const beads = (r, n, size) => `<circle r='${f(r)}' stroke-width='${size}' stroke-linecap='round' stroke-dasharray='0 ${((2 * Math.PI * r) / n).toFixed(3)}'/>`;

/* ------------------------------------------------------------------ curves */

export const bezier = ([a, b, c, d], t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
export const curve = ([a, b, c, d]) => `M${f(a[0])} ${f(a[1])}C${[b, c, d].map(([x, y]) => `${f(x)} ${f(y)}`).join(' ')}`;

/* ------------------------------------------------------------------ curled wire, leaves */

/** Curled wire: two scrolls meeting in a heart, about 28 wide and 26 tall, standing on y = 0 */
export const HEART = 'M0 0C9 3 14 10 12.5 17C11 23 3.5 23 3.5 17.5C3.5 13.5 8.5 13 9 16.5';
export const heart = (id) => `<g id='${id}'><path d='${HEART}'/><path d='${HEART}' transform='scale(-1 1)'/></g>`;
/** `wedges` × `each` hearts around a circle. With `lift`, every other one is turned to face the first. */
export function wires(wedges, each, r, k, lift = 0) {
  const id = `w${wedges}`;
  const one = Array.from({ length: each }, (_, i) => {
    const turned = lift && i % 2;
    return `<use href='#w' transform='rotate(${f((360 * i) / (wedges * each))})translate(0 ${f(turned ? r + lift : r)})scale(${k} ${turned ? -k : k})'/>`;
  }).join('');
  return `<g id='${id}'>${one}</g>` + Array.from({ length: wedges - 1 }, (_, i) => `<use href='#${id}' transform='rotate(${f((360 * (i + 1)) / wedges)})'/>`).join('');
}

/** A vine with split leaves, coiling in on itself: the arabesque of Fatimid carved wood. Each leaf is
 *  drawn once, lying along a straight stem, and wound onto the coil, which keeps its shape while bending
 *  it to follow; every turn is smaller than the last, and its leaves with it. */
export const LEAF = {
  // a half-palmette, from the stem at 0 to its tip at 1: three lobes on its back, one long curve in front
  edge: [[0.1, 0.035], [0.04, 0.11, 0.09, 0.22, 0.19, 0.22], [0.26, 0.22, 0.3, 0.2, 0.31, 0.16], [0.31, 0.26, 0.38, 0.35, 0.47, 0.335], [0.54, 0.32, 0.57, 0.28, 0.56, 0.23], [0.63, 0.37, 0.88, 0.37, 1, 0.15], [0.88, 0.245, 0.74, 0.2, 0.65, 0.12], [0.56, 0.045, 0.42, 0.015, 0.31, 0.05], [0.24, 0.072, 0.16, 0.065, 0.1, 0.035]],
  veins: [
    [[0.16, 0.065], [0.13, 0.11, 0.14, 0.16, 0.19, 0.175]],
    [[0.24, 0.08], [0.33, 0.1, 0.4, 0.18, 0.45, 0.275]],
    [[0.34, 0.065], [0.5, 0.06, 0.6, 0.27, 0.85, 0.235]],
  ],
  // the small leaf that fills the other side
  bud: [[0, 0.02], [0.05, 0.09, 0.13, 0.13, 0.22, 0.115], [0.3, 0.1, 0.36, 0.13, 0.4, 0.19], [0.43, 0.12, 0.39, 0.05, 0.3, 0.035], [0.2, 0.02, 0.1, 0.045, 0, 0.02]],
};
/** Curves given as absolute points, written as short relative ones */
export function curves(list) {
  let [px, py] = [0, 0];
  const n = (v) => f(v).replace(/^(-?)0\./, '$1.');
  const step = (x, y) => `${n(x - px)} ${n(y - py)}`;
  const near = (v) => Math.round(v * 10) / 10;
  return list
    .map(({ start, by, close }) => {
      let d = `m${step(near(start[0]), near(start[1]))}`;
      [px, py] = start.map(near);
      const home = [px, py];
      for (const [x1, y1, x2, y2, x, y] of by) {
        d += `c${step(x1, y1)} ${step(x2, y2)} ${step(near(x), near(y))}`;
        [px, py] = [near(x), near(y)];
      }
      if (close) [px, py] = home;
      return d + (close ? 'z' : '');
    })
    .join('')
    .replace(/^m/, 'M')
    .replace(/ -/g, '-');
}
/** The coil: a stem that comes in along a straight line, winds inwards `turns` times, and its leaves */
export function coil({ c, r0, a0, dir, tighten, turns, leaves, lead = 0, from = 0.12, width = 0.02, first = 1 }) {
  const start = [r0 * Math.cos(a0), r0 * Math.sin(a0)];
  const pull = [-tighten * start[0] - dir * start[1], -tighten * start[1] + dir * start[0]];
  const put = (theta, w) => {
    if (theta < 0) return [0, 1].map((i) => c[i] + start[i] * Math.exp(w) + pull[i] * theta);
    const r = r0 * Math.exp(-tighten * theta + w);
    const a = a0 + dir * theta;
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  };
  const trace = (part, theta, size, side, close) => {
    const p = (x, y) => put(theta + x * size, side * y * size);
    return { start: p(...part[0]), by: part.slice(1).map((q) => [0, 2, 4].flatMap((i) => p(q[i], q[i + 1]))), close };
  };
  const end = turns * 2 * Math.PI;
  const step = (2 * Math.PI) / leaves;
  const size = step * 1.12;
  const edges = [];
  const veins = [];
  for (let i = 0, t = from - lead; t + size * 0.8 < end; i++, t += step) {
    const side = i % 2 ? -first : first;
    edges.push(trace(LEAF.edge, t, size, side, true), trace(LEAF.bud, t + step * 0.32, size, -side, true));
    for (const v of LEAF.veins) veins.push(trace(v, t, size, side));
  }
  // the stem: two edges drawing together
  const parts = Math.ceil((end + lead) / 0.4);
  const along = Array.from({ length: parts + 1 }, (_, i) => -lead + ((end + lead) * i) / parts);
  const taper = (t) => width * (1 - 0.4 * Math.max(0, t / end));
  const stem = [1, -1].map((side) => {
    const at0 = (t) => put(t, side * taper(t));
    const slope = (t) => [0, 1].map((i) => (at0(t + 1e-3)[i] - at0(t - 1e-3)[i]) / 2e-3);
    return {
      start: at0(along[0]),
      by: along.slice(1).map((t, i) => {
        const a = along[i];
        const third = (t - a) / 3;
        const [p, q, u, v] = [at0(a), at0(t), slope(a), slope(t)];
        return [p[0] + u[0] * third, p[1] + u[1] * third, q[0] - v[0] * third, q[1] - v[1] * third, ...q];
      }),
    };
  });
  return { edges: curves(edges), veins: curves(veins), stem: curves(stem), put, end };
}

export const turned = (n, d, from = 0) => Array.from({ length: n }, (_, i) => `<use href='#${d}' transform='rotate(${f(from + (360 * i) / n)})'/>`).join('');
export const tint = (ground, o = 0.14) => `fill='${GOLD[ground][1]}' fill-opacity='${o}'`;
