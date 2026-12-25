/**
 * What the drawings in this folder share, beyond ../tools.mjs: paths written as short as they can be, curves
 * fitted through computed points, the eye that sees things in space, and the sheet all are engraved on.
 * Straps that go over and under are in straps.mjs, leaves in leaves.mjs.
 *
 * All of them are made in one way. The whole drawing is painted into one mask, from back to front, in white;
 * one sheet of gold shows through it, so one sheen runs across everything. In the mask black hides what lies
 * behind, and a grey leaves a tone of the gold.
 */
import { f, GOLD, bezier, cross } from '../tools.mjs';

export const W = 560; // the room beside a page's opening words
export const H = 400;

/* ------------------------------------------------------------------ numbers and points */

export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const range = (n, fn = (i) => i) => Array.from({ length: n }, (_, i) => fn(i));
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mix = (p, q, t) => p.map((v, i) => lerp(v, q[i], t));
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

/* ------------------------------------------------------------------ paths */

const near = (v) => Math.round(v * 10) / 10;
/** a number as short as it can be, with one decimal, or with two */
export const num = (v) => f(v).replace(/^(-?)0\./, '$1.');
export const num2 = (v) => String(Math.round(v * 100) / 100).replace(/^(-?)0\./, '$1.');
/** Numbers in a row, with a space only where they would run together */
const nums = (list) => {
  let last = '';
  return list.map(num).reduce((out, s) => {
    const joined = out + (!out || s[0] === '-' || (s[0] === '.' && last.includes('.')) ? '' : ' ') + s;
    last = s;
    return joined;
  }, '');
};

/** Writes a path in short relative steps, measured from where the rounded pen stands, so nothing adds up */
export class Pen {
  d = '';
  at = [0, 0];
  home = [0, 0];
  last = '';
  put(cmd, points) {
    const s = nums(points.flatMap((p) => p.map((v, i) => near(v) - this.at[i])));
    this.d += cmd === this.last && cmd !== 'm' ? (s[0] === '-' ? s : ` ${s}`) : cmd + s;
    this.last = cmd;
    this.at = points[points.length - 1].map(near);
    return this;
  }
  M(p) {
    if (this.d) this.put('m', [p]);
    else this.put('M', [p]);
    this.home = this.at;
    return this;
  }
  L(p) {
    const [x, y] = p.map((v, i) => near(near(v) - this.at[i]));
    if (!x && !y) return this;
    if (x && y) return this.put('l', [p]);
    const cmd = y ? 'v' : 'h';
    const s = num(x || y);
    this.d += cmd === this.last ? (s[0] === '-' ? s : ` ${s}`) : cmd + s;
    this.last = cmd;
    this.at = p.map(near);
    return this;
  }
  C(a, b, c) {
    return this.put('c', [a, b, c]);
  }
  Q(a, b) {
    return this.put('q', [a, b]);
  }
  /** an arc of an ellipse (rx, ry, tilted by some degrees), the short way round */
  A([rx, ry, tilt], p, clockwise = 1) {
    const to = nums(p.map((v, i) => near(v) - this.at[i]));
    this.d += `a${num(rx)} ${num(ry)} ${num(tilt)} 0 ${clockwise}${to[0] === '-' ? '' : ' '}${to}`;
    this.last = 'a';
    this.at = p.map(near);
    return this;
  }
  Z() {
    this.d += 'z';
    this.last = 'z';
    this.at = this.home;
    return this;
  }
  line(points, close = false) {
    this.M(points[0]);
    for (const p of points.slice(1)) this.L(p);
    return close ? this.Z() : this;
  }
  /** through points, smoothly, but with every sharp corner kept */
  through(points, { tol = 0.12, close = false, on = false } = {}) {
    if (!on) this.M(points[0]);
    for (const run of corners(points)) {
      if (run.length === 2) this.L(run[1]);
      else for (const [, b, c, d] of fit(run, tol)) this.C(b, c, d);
    }
    return close ? this.Z() : this;
  }
}
export const lineOf = (points, close) => new Pen().line(points, close).d;
/** one path through several rows of points, each of its own */
export const pathOf = (rows, tol) => rows.reduce((pen, r) => (r.length > 1 ? pen.through(r, { tol }) : pen), new Pen()).d;
/** one closed outline made of several rows of points, each going on where the last one ends */
export const outline = (rows, tol) => {
  const pen = new Pen().M(rows[0][0]);
  for (const r of rows) pen.through(r, { tol, on: true });
  return pen.Z().d;
};
/** round grains, to be drawn with a round pen as wide as they are */
export const dots = (points) => {
  const pen = new Pen();
  for (const p of points) {
    pen.M(p).d += 'h0';
    pen.last = 'h';
  }
  return pen.d;
};

/** Cubic curves through a smooth row of points, none further from it than `tol` (P. J. Schneider, 1990) */
export function fit(points, tol = 0.12) {
  const p = points.filter((q, i) => !i || dist(q, points[i - 1]) > 1e-6);
  const n = p.length;
  if (n < 2) return [];
  // the direction at an end, from the parabola through its first three points
  const way = (a, b, c) => {
    if (!c) return unit(sub(b, a));
    const [d1, d2] = [dist(a, b), dist(b, c)];
    const [s1, s2] = [mul(sub(b, a), 1 / d1), mul(sub(c, b), 1 / d2)];
    return unit(sub(s1, mul(sub(s2, s1), d1 / (d1 + d2))));
  };
  const round = n > 3 && dist(p[0], p[n - 1]) < 1e-3;
  const t1 = round ? unit(sub(p[1], p[n - 2])) : way(p[0], p[1], p[2]);
  const t2 = round ? mul(t1, -1) : way(p[n - 1], p[n - 2], p[n - 3]);
  return fitted(p, t1, t2, tol);
}
function fitted(p, t1, t2, tol) {
  const n = p.length;
  const [a, z] = [p[0], p[n - 1]];
  const third = dist(a, z) / 3;
  if (n === 2) return [[a, add(a, mul(t1, third)), add(z, mul(t2, third)), z]];
  let u = [0];
  for (let i = 1; i < n; i++) u.push(u[i - 1] + dist(p[i], p[i - 1]));
  u = u.map((v) => v / u[n - 1]);
  // the curve with these two directions that lies nearest to all the points
  const best = () => {
    let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0];
    u.forEach((t, i) => {
      const s = 1 - t;
      const [b1, b2] = [3 * s * s * t, 3 * s * t * t];
      const [e1, e2] = [mul(t1, b1), mul(t2, b2)];
      const rest = sub(p[i], add(mul(a, s * s * s + b1), mul(z, b2 + t * t * t)));
      c00 += dot(e1, e1);
      c01 += dot(e1, e2);
      c11 += dot(e2, e2);
      x0 += dot(e1, rest);
      x1 += dot(e2, rest);
    });
    const den = c00 * c11 - c01 * c01;
    let [l, r] = den ? [(x0 * c11 - x1 * c01) / den, (c00 * x1 - c01 * x0) / den] : [0, 0];
    if (l < 1e-5 * third || r < 1e-5 * third) l = r = third;
    return [a, add(a, mul(t1, l)), add(z, mul(t2, r)), z];
  };
  let c = best();
  const worst = () => u.reduce(([m, k], t, i) => { const e = dist(bezier(c, t), p[i]); return i && i < n - 1 && e > m ? [e, i] : [m, k]; }, [0, n >> 1]);
  let [e, k] = worst();
  for (let i = 0; i < 24 && e > tol; i++) {
    const d1 = [0, 1, 2].map((j) => mul(sub(c[j + 1], c[j]), 3));
    const d2 = [0, 1].map((j) => mul(sub(d1[j + 1], d1[j]), 2));
    u = u.map((t, j) => {
      const s = 1 - t;
      const d = sub(bezier(c, t), p[j]);
      const q1 = add(add(mul(d1[0], s * s), mul(d1[1], 2 * s * t)), mul(d1[2], t * t));
      const q2 = add(mul(d2[0], s), mul(d2[1], t));
      const den = dot(q1, q1) + dot(d, q2);
      return Math.abs(den) < 1e-12 ? t : clamp(t - dot(d, q1) / den, 0, 1);
    });
    c = best();
    [e, k] = worst();
  }
  if (e <= tol) return [c];
  const mid = unit(sub(p[k - 1], p[k + 1]));
  return [...fitted(p.slice(0, k + 1), t1, mid, tol), ...fitted(p.slice(k), mul(mid, -1), t2, tol)];
}
/** a row of points, cut where it turns by more than 28 degrees */
function corners(p) {
  const runs = [[p[0]]];
  for (let i = 1; i < p.length; i++) {
    runs[runs.length - 1].push(p[i]);
    if (i < p.length - 1 && dot(unit(sub(p[i], p[i - 1])), unit(sub(p[i + 1], p[i]))) < Math.cos(rad(28))) runs.push([p[i]]);
  }
  return runs;
}

/* ------------------------------------------------------------------ rows of points */

/** points along a path written as [start, [x1, y1, x2, y2, x, y] or [x, y], …], n to each curve */
export function sample(path, n = 24) {
  let p = path[0];
  const out = [p];
  for (const s of path.slice(1)) {
    if (s.length === 2) out.push(s);
    else for (let i = 1; i <= n; i++) out.push(bezier([p, [s[0], s[1]], [s[2], s[3]], [s[4], s[5]]], i / n));
    p = s.slice(-2);
  }
  return out;
}
export const lengthOf = (p) => p.slice(1).reduce((s, q, i) => s + dist(q, p[i]), 0);
/** the same row with n points, evenly spaced */
export function resample(p, n) {
  const way = [0]; // from the start to each point
  for (let i = 1; i < p.length; i++) way.push(way[i - 1] + dist(p[i], p[i - 1]));
  let j = 0;
  return range(n, (i) => {
    const s = (way[way.length - 1] * i) / (n - 1);
    while (j < way.length - 2 && way[j + 1] < s) j++;
    return mix(p[j], p[j + 1], (s - way[j]) / (way[j + 1] - way[j] || 1));
  });
}
/** Lays a flat strip along a row of points: s from its start, y to the left of the way it runs */
export function strip(points) {
  const L = lengthOf(points);
  const n = Math.max(200, Math.round(L * 2));
  const p = resample(points, n);
  const way = (k) => unit(sub(p[Math.min(n - 1, k + 1)], p[Math.max(0, k - 1)]));
  const place = (s, y = 0) => {
    const u = clamp((s / L) * (n - 1), 0, n - 1);
    const i = Math.min(n - 2, Math.floor(u));
    const [q, t] = [mix(p[i], p[i + 1], u - i), unit(mix(way(i), way(i + 1), u - i))];
    return [q[0] + t[1] * y, q[1] - t[0] * y];
  };
  return Object.assign(place, { L });
}
/** the same row without the points that lie straight on the way */
export const bends = (p) => p.filter((q, i) => !i || i === p.length - 1 || Math.abs(cross(sub(q, p[i - 1]), sub(p[i + 1], p[i - 1]))) > 0.02);

/* ------------------------------------------------------------------ repeated parts */

/** `body`, and the same turned over beside it: right and left of 0 */
export const mirrored = (id, body) => `<g id='${id}'>${body}</g><use href='#${id}' transform='scale(-1 1)'/>`;

/** Of rows of points round the middle, those of one part of `n`: the parts are cut a little beside the axes of
 *  the pattern, where the middle of no row lies */
export const firstOf = (rows, n) =>
  rows.filter((r) => {
    const [x, y] = r[r.length >> 1];
    const part = (((deg(Math.atan2(y, x)) + 450) % 360) * n) / 360;
    return part >= 0.13 && part < 1.13;
  });
/** `body`, n times round the middle: a group of `each` of them, and that group repeated */
export const around = (id, n, body, { each = range(n, (i) => i + 1).find((k) => n % k === 0 && k * k >= n), from = 0 } = {}) => {
  const turned = (href, d) => `<use href='#${href}' transform='rotate(${num(d)})'/>`;
  const group = `<g id='${id}'>${from ? `<g transform='rotate(${num(from)})'>${body}</g>` : body}</g>` + range(each - 1, (i) => turned(id, ((i + 1) * 360) / n)).join('');
  return n === each ? group : `<g id='${id}s'>${group}</g>` + range(n / each - 1, (i) => turned(`${id}s`, ((i + 1) * each * 360) / n)).join('');
};
/** n grains round a circle, the first of them `from` degrees after the top */
export const grains = (r, n, size, from = 0) => {
  const step = 360 / n;
  const first = (((from - 90) % step) + step) % step;
  return `<circle r='${num(r)}' stroke-width='${num(size)}' stroke-dasharray='0 ${((2 * Math.PI * r) / n).toFixed(3)}'${first > 0.01 ? ` stroke-dashoffset='-${(r * rad(first)).toFixed(2)}'` : ''}/>`;
};
export const ring = (r, w, fill = '') => `<circle r='${num(r)}'${w ? ` stroke-width='${num(w)}'` : ''}${fill}/>`;
/** grains along the four sides of a frame, one of them in every corner: sides as rows, `gap` from grain to grain */
export const pearled = (sides, gap, size) =>
  [[0, 2], [1, 3]].map((pair) => {
    const L = lengthOf(sides[pair[0]]);
    return `<path d='${pathOf(pair.map((i) => sides[i]), 0.1)}' stroke-width='${num(size)}' stroke-dasharray='0 ${(L / Math.round(L / gap)).toFixed(3)}'/>`;
  }).join('');

/* ------------------------------------------------------------------ the eye */

/** Where the eye stands: gives the place on paper of a point in space, x to the right, y up, z towards the
 *  reader. `up`: how far above it looks from, `turn`: how far round, in degrees. Without `far` the lines of
 *  sight are parallel, as in the paintings of the time, and equal things stay equal. */
export function camera({ up, turn = 0, zoom = 1, far = Infinity, to }) {
  const [cu, su, ct, st] = [Math.cos(rad(up)), Math.sin(rad(up)), Math.cos(rad(turn)), Math.sin(rad(turn))];
  const place = ([x, y, z]) => {
    const [side, back] = [x * ct - z * st, x * st + z * ct];
    const k = far === Infinity ? zoom : (zoom * far) / (far - (y * su + back * cu));
    return [to[0] + k * side, to[1] - k * (y * cu - back * su)];
  };
  const toEye = [st * cu, su, ct * cu];
  /** a circle in space, seen as an ellipse: [rx, ry, tilt] from the way it faces and its radius */
  const circle = (n, r) => {
    const [side, high] = [n[0] * ct - n[2] * st, n[1] * cu - (n[0] * st + n[2] * ct) * su];
    return [zoom * r, zoom * r * Math.abs(n.reduce((s, v, i) => s + v * toEye[i], 0)), n[1] === 1 ? 0 : 90 + deg(Math.atan2(-high, side))];
  };
  return Object.assign(place, { toEye, circle });
}
export const ellipse = ([x, y], [rx, ry, tilt], more = '') =>
  tilt ? `<ellipse rx='${num(rx)}' ry='${num(ry)}' transform='translate(${num(x)} ${num(y)})rotate(${num(tilt)})'${more}/>` : `<ellipse cx='${num(x)}' cy='${num(y)}' rx='${num(rx)}' ry='${num(ry)}'${more}/>`;

/* ------------------------------------------------------------------ the sheet */

/* In the mask: black hides what lies behind; a grey hides it too and leaves that much of the gold, as a tone. */
export const HIDE = " fill='#000'";
export const TONE = " fill='#2b2b2b'";
const grey = (v) => (v ? ` stop-color='#${Math.round(v * 255).toString(16).padStart(2, '0').repeat(3)}'` : '');
const clear = (v) => (v === 1 ? '' : ` stop-opacity='${num2(v)}'`);
const stops = (list, paint) => list.map(([where, much]) => `<stop${where ? ` offset='${num2(where)}'` : ''}${paint(much)}/>`).join('');
/** A tone that grows or fades along a line [x1, y1, x2, y2], or outwards from a point [x, y, r]; the list says
 *  [where, how much], both from 0 to 1. It hides what lies behind, or with `over` lies on it like a veil. */
export const shade = (id, place, list, { over = false } = {}) => {
  const kind = place.length === 3 ? 'radialGradient' : 'linearGradient';
  const names = place.length === 3 ? ['cx', 'cy', 'r'] : ['x1', 'y1', 'x2', 'y2'];
  return `<${kind} id='${id}' gradientUnits='userSpaceOnUse' ${names.map((k, i) => `${k}='${num(place[i])}'`).join(' ')}>${stops(list, over ? (v) => ` stop-color='#fff'${clear(v)}` : grey)}</${kind}>`;
};
/** The finished drawing. `sheen`: the line [x1, y1, x2, y2] the shine of the gold runs along; `fades`: how it
 *  dissolves, each [axis, [where, how much is gone], …], where from 0 to 1 across the room, or for the axis 'r'
 *  from its middle to its sides. `room`: its viewBox. */
export function engraving({ sheen, defs = '', body, fades = [], room = [0, 0, W, H] }) {
  const [light, middle, deep] = GOLD.ivory;
  const gold = [[0, light], [0.28, middle], [0.5, light], [0.72, deep], [1, middle]].map(([o, c]) => `<stop offset='${num2(o)}' stop-color='${c}'/>`).join('');
  const veils = fades.map(([axis, ...list], i) => (axis === 'r' ? `<radialGradient id='f${i}'>${stops(list, clear)}</radialGradient>` : `<linearGradient id='f${i}'${axis === 'y' ? " x2='0' y2='1'" : ''}>${stops(list, clear)}</linearGradient>`)).join('');
  const [x, y, w, h] = room;
  const all = `${x ? `x='${x}' ` : ''}${y ? `y='${y}' ` : ''}width='${w}' height='${h}'`;
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${room.join(' ')}'><defs><linearGradient id='g' gradientUnits='userSpaceOnUse' ${['x1', 'y1', 'x2', 'y2'].map((k, i) => `${k}='${sheen[i]}'`).join(' ')}>${gold}</linearGradient>${veils}${defs}` +
    `<mask id='m' maskUnits='userSpaceOnUse' x='${x}' y='${y}' width='${w}' height='${h}'><g fill='none' stroke='#fff' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'>${body}</g>${fades.map((_, i) => `<rect ${all} fill='url(#f${i})'/>`).join('')}</mask></defs>` +
    `<rect ${all} fill='url(#g)' mask='url(#m)'/></svg>`
  );
}
