/**
 * What the drawings of buildings share, on top of ../tools.mjs: the sheet each is drawn on, curves that can
 * be measured and followed, keel arches and ribbed shells, straps woven into stars.
 *
 * A curve here is a list of cubic segments [start, handle, handle, end], end to end, every point an [x, y].
 */
import { f, ngon, cross, starsIn, gold, svg, bezier } from '../tools.mjs';

/* ------------------------------------------------------------------ the sheet */

/** A drawing is one mask over one sheet of gold: white draws a line, grey a faint wash, black is paper. So
 *  what is drawn later covers what is behind it, and a single sheen runs across everything. These are the
 *  fills: paper, and a wash of `strength`. A shape without either is only its outline. */
export const PAPER = "fill='#000'";
export const tone = (strength = 0.16) => {
  const grey = Math.round(strength * 255).toString(16).padStart(2, '0');
  return `fill='#${grey[0] === grey[1] ? grey[0].repeat(3) : grey.repeat(3)}'`;
};

export const rect = ([x, y, w, h], attrs) => `<rect x='${f(x)}' y='${f(y)}' width='${f(w)}' height='${f(h)}' ${attrs}/>`;
const covering = (stops) => stops.map(([at, how]) => `<stop offset='${at}' stop-opacity='${how}'/>`).join('');
/** Fades what the body has drawn so far, and nothing after it: a gradient for the defs and a rect for the
 *  body. `stops` are [offset, how much is covered there], from left to right unless `attrs` say otherwise. */
export const cover = (id, box, stops, attrs = '') => [`<linearGradient id='${id}'${attrs}>${covering(stops)}</linearGradient>`, rect(box, `fill='url(#${id})' stroke='none'`)];

/** The finished drawing, in the gold for its `ground`. What can be asked for besides: `x` and `y`, which
 *  dissolve its edges, each a list of [offset, how much is left there]; `light`, how far across the box the
 *  sheen is brightest; `weight`, how wide a line is where nothing else is said. The ids g, m and z are the
 *  sheet's own. */
export function sheet(box, defs, body, { ground = 'ivory', light = 0.5, weight = 1.4, ...fades } = {}) {
  const [x, y, w, h] = box;
  const [cx, cy, reach] = [x + w * light, y + h / 2, (w + h) / 4];
  const sheen = gold('g', ground).replace(/x1=[^>]*/, `gradientUnits='userSpaceOnUse' x1='${f(cx - reach)}' y1='${f(cy - reach)}' x2='${f(cx + reach)}' y2='${f(cy + reach)}'`);
  const edges = Object.entries(fades).map(([way, stops], i) => [
    `<linearGradient id='z${i}'${way === 'y' ? " x2='0' y2='1'" : ''}>${covering(stops.map(([at, left]) => [at, Math.round((1 - left) * 100) / 100]))}</linearGradient>`,
    rect(box, `fill='url(#z${i})'`),
  ]);
  const all = svg(
    box,
    `<defs>${sheen}${defs}${edges.map(([gradient]) => gradient).join('')}<mask id='m' maskUnits='userSpaceOnUse' x='${f(x)}' y='${f(y)}' width='${f(w)}' height='${f(h)}'>` +
      `<g fill='none' stroke='#fff' stroke-width='${weight}' stroke-linejoin='round'>${body}</g>${edges.map(([, veil]) => veil).join('')}</mask></defs>` +
      rect(box, "fill='url(#g)' mask='url(#m)'"),
  );
  return all.replace(/ d='([^']*)'/g, (_, d) => ` d='${relative(d)}'`).replace(/='0\.(\d)/g, "='.$1");
}

const tenth = (n) => Math.round(n * 10) / 10 || 0;
const NUMBERS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }; // that follow each letter
/** The same path in relative steps and to a tenth, about half as long. Each step starts from where the pen
 *  really is after rounding, so the rounding does not add up. */
function relative(d) {
  const tokens = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi);
  let pen = [0, 0];
  let home = pen; // where this line began
  let out = '';
  let last = ''; // the letter written last
  let before = ''; // and the number
  const write = (letter, numbers) => {
    const understood = letter === last ? letter !== 'm' : last === 'm' && letter === 'l';
    if (!understood) out += letter;
    for (const n of numbers) {
      const s = String(tenth(n)).replace(/^(-?)0\./, '$1.');
      const apart = /\d$/.test(out) && s[0] !== '-' && !(s[0] === '.' && before.includes('.'));
      out += (apart ? ' ' : '') + s;
      before = s;
    }
    last = letter;
  };
  let letter = '';
  for (let i = 0; i < tokens.length; ) {
    if (/[a-z]/i.test(tokens[i])) letter = tokens[i++];
    const kind = letter.toUpperCase();
    const from = letter === kind ? [0, 0] : pen;
    const numbers = tokens.slice(i, (i += NUMBERS[kind])).map(Number);
    if (kind === 'Z') {
      write('z', []);
      pen = home;
      continue;
    }
    const lead = kind === 'A' ? numbers.splice(0, 5) : [];
    if (kind === 'H') numbers.push(pen[1] - from[1]);
    if (kind === 'V') numbers.unshift(pen[0] - from[0]);
    const points = numbers.map((n, k) => tenth(from[k % 2] + n));
    const to = points.slice(-2);
    const [dx, dy] = [tenth(to[0] - pen[0]), tenth(to[1] - pen[1])];
    if (kind === 'M') {
      if (out) write('m', [dx, dy]);
      else write('M', to);
      home = to;
      letter = letter === kind ? 'L' : 'l';
    } else if ('LHV'.includes(kind)) {
      const dot = kind !== 'L' && /m/i.test(last); // a line of no length, right after a move, is a dot
      if (dx && dy) write('l', [dx, dy]);
      else if (dx || (dot && kind === 'H')) write('h', [dx]);
      else if (dy || dot) write('v', [dy]);
    } else write(kind.toLowerCase(), [...lead, ...points.map((n, k) => n - pen[k % 2])]);
    pen = to;
  }
  return out;
}

/** White light around (cx, cy), measured on the drawing itself; `stops` are [how far out to r, how strong it is there] */
export const glow = (id, cx, cy, r, stops) =>
  `<radialGradient id='${id}' gradientUnits='userSpaceOnUse' cx='${cx}' cy='${cy}' r='${r}'>${stops.map(([at, how]) => `<stop offset='${at}' stop-color='#fff' stop-opacity='${how}'/>`).join('')}</radialGradient>`;

/** A drawing's lines `k` times as thick, for a small picture of it. Not a stroke that has a colour of its own:
 *  such a one is a body, or clears the ground. */
export const thicker = (d, k) => d.replace(/(stroke='[^']*' )?stroke-width='([\d.]+)'/g, (all, own, n) => (own ? all : `stroke-width='${f(n * k)}'`));

/** A path in absolute coordinates (M L H V C Z), `k` times as large and moved by (dx, dy) */
export function placed(d, dx, dy, k = 1) {
  let letter = '';
  let i = 0;
  return d.replace(/[A-Z]|-?(?:\d+\.?\d*|\.\d+)/g, (s) => {
    if (/[A-Z]/.test(s)) {
      letter = s;
      i = 0;
      return s;
    }
    const down = letter === 'V' || (letter !== 'H' && i++ % 2 === 1);
    return ` ${(s * k + (down ? dy : dx)).toFixed(3)}`;
  });
}

/* ------------------------------------------------------------------ points and curves */

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mid = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
const slope = ([a, b, c, d], t) => [0, 1].map((i) => 3 * (1 - t) ** 2 * (b[i] - a[i]) + 6 * (1 - t) * t * (c[i] - b[i]) + 3 * t * t * (d[i] - c[i]));

/** A point, for a path. To a thousandth, so that the last bits of the arithmetic never decide how the sheet
 *  rounds it. */
export const xy = ([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`;
const straight = ([a, b, c, d]) => {
  const way = unit(sub(d, a));
  return [b, c].every((p) => Math.abs(cross(way, sub(p, a))) < 0.02);
};
/** A curve as a path; without `start` it goes on from where the pen is */
export const path = (curve, start = true) => (start ? `M${xy(curve[0][0])}` : '') + curve.map((s) => (straight(s) ? `L${xy(s[3])}` : `C${s.slice(1).map(xy).join(' ')}`)).join('');
export const moved = (curve, fn) => curve.map((s) => s.map(fn));
export const mirror = ([x, y]) => [-x, y];
export const backwards = (curve) => [...curve].reverse().map((s) => [...s].reverse());

/** A smooth curve of n segments through fn(t), t from a to b */
export function fit(fn, a, b, n = 4) {
  const e = (b - a) * 1e-5;
  const slopeAt = (t) => {
    const [s, u] = [Math.max(t - e, a), Math.min(t + e, b)];
    const [p, q] = [fn(s), fn(u)];
    return [(q[0] - p[0]) / (u - s), (q[1] - p[1]) / (u - s)];
  };
  return Array.from({ length: n }, (_, i) => {
    const [s, u] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
    const [p, q] = [fn(s), fn(u)];
    const third = (u - s) / 3;
    return [p, add(p, slopeAt(s), third), add(q, slopeAt(u), -third), q];
  });
}

/** Measures a curve: `total` is its length, find(s) gives the point p and the direction d at length s, and
 *  put(s, off) the point `off` to the left of it, for things that follow the curve */
export function ruler(curve, steps = 60) {
  const marks = [];
  let total = 0;
  for (const segment of curve) {
    for (let i = marks.length ? 1 : 0; i <= steps; i++) {
      const p = bezier(segment, i / steps);
      if (marks.length) total += len(sub(p, marks[marks.length - 1].p));
      marks.push({ p, s: total, d: unit(slope(segment, Math.min(Math.max(i / steps, 0.0005), 0.9995))) });
    }
  }
  const [first, end] = [marks[0], marks[marks.length - 1]];
  const find = (s) => {
    // before its beginning and after its end it runs on straight
    if (s <= 0) return { p: add(first.p, first.d, s), d: first.d };
    if (s >= total) return { p: add(end.p, end.d, s - total), d: end.d };
    let [lo, hi] = [0, marks.length - 1];
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (marks[m].s <= s) lo = m;
      else hi = m;
    }
    const t = (s - marks[lo].s) / (marks[hi].s - marks[lo].s || 1);
    return { p: mid(marks[lo].p, marks[hi].p, t), d: unit(mid(marks[lo].d, marks[hi].d, t)) };
  };
  const put = (s, off = 0) => {
    const { p, d } = find(s);
    return [p[0] + d[1] * off, p[1] - d[0] * off];
  };
  return { total, find, put };
}

/** n beads evenly along a path, half a step from either end */
export const beadsOn = (d, n, size) => `<path d='${d}' pathLength='${n}' stroke-dasharray='0 1' stroke-dashoffset='-.5' stroke-linecap='round' stroke-width='${size}'/>`;

/* ------------------------------------------------------------------ the keel arch */

/** How high a keel arch stands for half its width: where the two tangents meet that leave its circle at 60
 *  degrees */
export const KEEL = 1 / Math.sin(Math.PI / 3);

/** The right half of a keel arch, from the springing (w, 0) up to the point (0, -h): the curve of keelHalf
 *  in ../../ornaments.mjs, moved `out` outwards everywhere, so that mouldings stay parallel */
export function keelHalf(w, h, out = 0) {
  const base = [
    [[w, 0], [w, -h * 0.42], [w * 0.72, -h * 0.66], [w * 0.36, -h * 0.84]],
    [[w * 0.36, -h * 0.84], [w * 0.2, -h * 0.92], [w * 0.06, -h * 0.97], [0, -h]],
  ];
  if (!out) return base;
  const [shoulder, crown] = base.map((segment) => (t) => {
    const u = unit(slope(segment, t));
    return add(bezier(segment, t), [-u[1], u[0]], out);
  });
  if (out > 0) {
    // the two halves run on straight until they meet
    const p = crown(1);
    const u = unit(slope(base[1], 1));
    const top = [0, p[1] - (p[0] / u[0]) * u[1]];
    return [...fit(shoulder, 0, 1, 2), ...fit(crown, 0, 1, 1), [p, mid(p, top, 1 / 3), mid(p, top, 2 / 3), top]];
  }
  // or stop where they cross
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (crown(m)[0] > 0) lo = m;
    else hi = m;
  }
  const inner = [...fit(shoulder, 0, 1, 2), ...fit(crown, 0, lo, 1)];
  inner[2][3] = [0, inner[2][3][1]];
  return inner;
}
/** The whole arch, from its left foot to its right one */
export function keel(w, h, out = 0) {
  const half = keelHalf(w, h, out);
  return [...moved(half, mirror), ...backwards(half)];
}
/** The same as a path, its springing at (cx, cy), on legs down to `leg` */
export function arch(w, h, out = 0, { cx = 0, cy = 0, leg = null, close = false } = {}) {
  const curve = moved(keel(w, h, out), ([x, y]) => [x + cx, y + cy]);
  const [a, b] = [curve[0][0], curve[curve.length - 1][3]];
  const d = leg === null ? path(curve) : `M${xy([a[0], leg])}L${xy(a)}${path(curve, false)}L${xy([b[0], leg])}`;
  return d + (close ? 'Z' : '');
}

/** The ribbed shell in a keel arch: an odd number of flutes, from a hub to a scalloped rim */
export function shell(w, h, hub, flutes) {
  const half = ruler(keelHalf(w, h), 200);
  const rim = Array.from({ length: flutes + 1 }, (_, i) => {
    const s = (i * 2 * half.total) / flutes;
    return s <= half.total ? half.put(s) : mirror(half.put(2 * half.total - s));
  });
  const ribs = rim.map((p) => {
    const u = unit(p);
    return `M${xy([u[0] * hub, u[1] * hub])}L${xy(p)}`;
  });
  const caps = rim.slice(1).map((b, i) => {
    const a = rim[i];
    const middle = mid(a, b);
    const l = len(sub(b, a));
    if (i === (flutes - 1) / 2) {
      // the one in the middle is a small keel arch itself
      const top = [0, middle[1] - l * 0.496];
      return `C${xy([a[0], a[1] - l * 0.24])} ${xy([a[0] * 0.35, top[1] + l * 0.12])} ${xy(top)}C${xy([b[0] * 0.35, top[1] + l * 0.12])} ${xy([b[0], b[1] - l * 0.24])} ${xy(b)}`;
    }
    const out = (t) => xy(add(mid(a, b, t), unit(middle), l * 0.4256));
    return `C${out(0.08)} ${out(0.92)} ${xy(b)}`;
  });
  return { ribs: ribs.join(''), caps: `M${xy(rim[0])}${caps.join('')}` };
}

/* ------------------------------------------------------------------ straps woven into stars */

/** Octagons with squares between them, `a` from one to the next: the tiles of eight-pointed stars */
export function octagons(a, cols, rows) {
  const side = a / (1 + Math.SQRT2);
  const tiles = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      tiles.push(ngon(8, side / (2 * Math.sin(Math.PI / 8)), 22.5, i * a, j * a));
      const corners = [[1, 1], ...(i ? [] : [[-1, 1]]), ...(j ? [] : [[1, -1]]), ...(i || j ? [] : [[-1, -1]])]; // each square once
      for (const [dx, dy] of corners) tiles.push(ngon(4, side / Math.SQRT2, 0, i * a + (dx * a) / 2, j * a + (dy * a) / 2));
    }
  return tiles;
}

/** Straps `w` wide along the stars of these tiles (starsIn in ../tools.mjs). Every strap goes over the next
 *  at its start and under it at its end, and that weaves the whole pattern. Gives closed outlines, each from
 *  one gap to the next; `keep(p)` picks those that pass over at p. */
export function weave(tiles, angle, w, keep = () => true) {
  const h = w / 2;
  const key = (p) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`;
  const runs = [];
  const starting = new Map(); // the runs that start at a point
  for (const tile of tiles) {
    const stars = starsIn(tile, angle);
    stars.forEach(([a, corner, b], i) => {
      const next = stars[(i + 1) % stars.length];
      const run = { a, corner, b, over: unit(sub(next[1], next[0])) }; // and the strap that crosses over its end
      runs.push(run);
      starting.set(key(a), [...(starting.get(key(a)) || []), run]);
    });
  }
  const meet = (p, u, q, v) => add(p, u, cross(sub(q, p), v) / cross(u, v));
  /** both edges of a run, left and right: at its start, at its corner, and at the gap where it ends */
  const edges = ({ a, corner, b, over }) => {
    const [u, v] = [unit(sub(corner, a)), unit(sub(b, corner))];
    return [h, -h].map((off) => {
      const start = [a[0] + u[1] * off, a[1] - u[0] * off];
      const end = [b[0] + v[1] * off, b[1] - v[0] * off];
      const across = [over[1] * h, -over[0] * h];
      const near = cross(over, sub(corner, b)) * cross(over, across) > 0 ? 1 : -1;
      return [start, Math.abs(cross(u, v)) < 1e-6 ? [corner[0] + u[1] * off, corner[1] - u[0] * off] : meet(start, u, end, v), meet(end, v, add(b, across, near), over)];
    });
  };
  const done = new Set();
  const straps = [];
  for (const run of runs) {
    if (done.has(run)) continue;
    done.add(run);
    const [l, r] = edges(run);
    // it goes on, the other way, as the run in the next tile that starts here on the same line
    const twin = starting.get(key(run.a)).find((o) => !done.has(o) && Math.abs(cross(unit(sub(o.corner, o.a)), unit(sub(run.corner, run.a)))) < 1e-3);
    done.add(twin);
    if (!keep(run.a)) continue;
    if (!twin) straps.push([l[2], l[1], l[0], r[0], r[1], r[2]]);
    else {
      const [tl, tr] = edges(twin);
      straps.push([l[2], l[1], tr[1], tr[2], tl[2], tl[1], r[1], r[2]]);
    }
  }
  return straps;
}
/** A polygon cut to the square that reaches `r` from 0,0 to every side */
export function clip(polygon, r) {
  let list = polygon;
  for (const [axis, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
    const inside = (p) => p[axis] * side <= r;
    list = list.flatMap((q, i) => {
      const p = list[(i || list.length) - 1];
      const edge = mid(p, q, (side * r - p[axis]) / (q[axis] - p[axis]));
      return [...(inside(p) === inside(q) ? [] : [edge]), ...(inside(q) ? [q] : [])];
    });
  }
  return list;
}
