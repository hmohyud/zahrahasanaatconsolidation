/**
 * Shapes for the drawings of scripts/ornaments/vessels.mjs: curves that can be bent, laid onto a round
 * wall or grown along a stem, and written as short paths.
 *
 * A shape is a list of parts { start: [x, y], by: [step, …], close }. A step is a point [x, y] to go
 * straight to, a curve [x1, y1, x2, y2, x, y], or an ellipse's { arc: [rx, ry, large, sweep, x, y] }.
 *
 * Each drawing is painted in a mask, white on black, and one sheet of gold shows through it. So a single
 * sheen runs over the whole, and what stands in front covers what is behind it.
 */
import { bezier, f, gold, svg } from '../tools.mjs';

export const rad = (deg) => (deg * Math.PI) / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

/* ------------------------------------------------------------------ paths, written short */

const near = (v) => Math.round(v * 10) / 10;
const number = (v) => (Object.is(near(v), -0) ? '0' : String(near(v))).replace(/^(-?)0\./, '$1.');
/** Numbers side by side with as little between them as a path allows */
function join(values) {
  let out = '';
  let last = '';
  for (const s of values.map(number)) {
    if (out && !s.startsWith('-') && !(s.startsWith('.') && last.includes('.'))) out += ' ';
    out += s;
    last = s;
  }
  return out;
}

/** A shape as path data: relative, to one decimal, each letter said once */
export function d(shape) {
  let [x, y] = [0, 0];
  let out = '';
  let letter = '';
  let tail = '';
  const put = (l, values) => {
    const s = join(values);
    if (l !== letter || l === 'm') out += l + s;
    else out += (s.startsWith('-') || (s.startsWith('.') && tail.includes('.')) ? '' : ' ') + s;
    letter = l;
    tail = /-?\d*\.?\d+$/.exec(s)[0];
  };
  for (const { start, by, close } of shape) {
    const home = start.map(near);
    put(out ? 'm' : 'M', out ? [home[0] - x, home[1] - y] : home);
    [x, y] = home;
    let handle = null; // the last curve's second control point: a smooth join need not repeat it
    for (const step of by) {
      const p = (step.arc ?? step).slice(-2).map(near);
      const [dx, dy] = [near(p[0] - x), near(p[1] - y)];
      if (step.arc) {
        const [rx, ry, large, sweep] = step.arc;
        out += `a${join([rx, ry])} 0 ${large}${sweep}${join([dx, dy])}`;
        letter = '';
        handle = null;
      } else if (step.length === 2) {
        if (dx && dy) put('l', [dx, dy]);
        else if (dx) put('h', [dx]);
        else if (dy) put('v', [dy]);
        handle = null;
      } else {
        const [x1, y1, x2, y2] = step;
        const smooth = handle && Math.abs(2 * x - handle[0] - x1) < 0.12 && Math.abs(2 * y - handle[1] - y1) < 0.12;
        put(smooth ? 's' : 'c', [...(smooth ? [] : [x1 - x, y1 - y]), x2 - x, y2 - y, dx, dy]);
        handle = [near(x2 - x) + x, near(y2 - y) + y];
      }
      [x, y] = p;
    }
    if (close) {
      out += 'z';
      letter = 'z';
      [x, y] = home;
    }
  }
  return out;
}
/** Beads: each a line of no length with a round end */
export function dots(points) {
  let [x, y] = [0, 0];
  return points
    .map((p, i) => {
      const [px, py] = p.map(near);
      const s = `${i ? 'm' : 'M'}${join([px - x, py - y])}h0`;
      [x, y] = [px, py];
      return s;
    })
    .join('');
}

/* ------------------------------------------------------------------ shapes */

export const part = (steps, close = false) => ({ start: steps[0], by: steps.slice(1), close });
export const move = (shape, to) =>
  shape.map(({ start, by, close }) => ({ start: to(...start), by: by.map((q) => (q.length === 2 ? to(...q) : [0, 2, 4].flatMap((i) => to(q[i], q[i + 1])))), close }));
export const mirror = (shape) => move(shape, (x, y) => [-x, y]);
export const place = ({ x = 0, y = 0, turn = 0, kx = 1, ky = kx }) => {
  const [c, s] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
  return (u, v) => [x + c * u * kx - s * v * ky, y + s * u * kx + c * v * ky];
};
/** A curve walked the other way */
export const back = ({ start, by }) => {
  const ends = [start, ...by.map((q) => q.slice(-2))];
  return { start: ends.at(-1), by: by.map((q, i) => [...(q.length === 2 ? [] : [q[2], q[3], q[0], q[1]]), ...ends[i]]).reverse() };
};
export const ellipse = (cx, cy, rx, ry) => ({ start: [cx - rx, cy], by: [{ arc: [rx, ry, 1, 1, cx + rx, cy] }, { arc: [rx, ry, 1, 1, cx - rx, cy] }], close: true });

/** Any step as a curve: where it starts, its two control points, where it ends */
export const curveOf = (from, step) => (step.length === 2 ? [from, mix(from, step, 1 / 3), mix(from, step, 2 / 3), step] : [from, step.slice(0, 2), step.slice(2, 4), step.slice(4)]);
/** A curve given by a function of t, from a to b in n pieces */
export function fit(fn, a, b, n) {
  const h = (b - a) / n;
  const e = Math.abs(h) * 1e-3;
  const [low, high] = [Math.min(a, b), Math.max(a, b)];
  const slope = (t) => {
    const [t0, t1] = [Math.max(low, t - e), Math.min(high, t + e)];
    const [p, q] = [fn(t0), fn(t1)];
    return [(q[0] - p[0]) / (t1 - t0), (q[1] - p[1]) / (t1 - t0)];
  };
  return {
    start: fn(a),
    by: range(n, (i) => {
      const [t0, t1] = [a + h * i, a + h * (i + 1)];
      const [p, q, u, v] = [fn(t0), fn(t1), slope(t0), slope(t1)];
      return [p[0] + (u[0] * h) / 3, p[1] + (u[1] * h) / 3, q[0] - (v[0] * h) / 3, q[1] - (v[1] * h) / 3, ...q];
    }),
  };
}
/** A shape through a map that bends, each step fitted anew in as many pieces as stay within `off` */
export const warp = (shape, map, off = 0.1) =>
  shape.map(({ start, by, close }) => {
    let from = start;
    const out = by.flatMap((step) => {
      const c = curveOf(from, step);
      const fn = (t) => map(...bezier(c, t));
      from = c[3];
      for (let n = 1; ; n++) {
        const one = fit(fn, 0, 1, n);
        let p = one.start;
        const error = one.by.map((q, i) => {
          const piece = curveOf(p, q);
          p = piece[3];
          return Math.max(...[0.2, 0.4, 0.6, 0.8].map((u) => Math.hypot(bezier(piece, u)[0] - fn((i + u) / n)[0], bezier(piece, u)[1] - fn((i + u) / n)[1])));
        });
        if (n === 6 || Math.max(...error) < off) return one.by;
      }
    });
    return { start: map(...start), by: out, close };
  });

/** The length of a function's curve from a to b, and the way back from a length to its t */
export function measure(fn, a, b, n = 400) {
  const ts = range(n + 1, (i) => lerp(a, b, i / n));
  const lengths = [0];
  for (let i = 1; i <= n; i++) {
    const [p, q] = [fn(ts[i - 1]), fn(ts[i])];
    lengths.push(lengths[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const to = (length) => {
    let i = 1;
    while (i < n && lengths[i] < length) i++;
    return lerp(ts[i - 1], ts[i], (length - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1));
  };
  return { length: lengths[n], to };
}
/** A smooth curve in n pieces along a dense row of points */
export function smooth(points, n) {
  const along = (t) => mix(points[Math.floor(t)], points[Math.min(points.length - 1, Math.floor(t) + 1)], t % 1);
  const { length, to } = measure(along, 0, points.length - 1, points.length - 1);
  return fit((l) => along(Math.min(points.length - 1, to(l))), 0, length, n);
}
/** Curves joined end to end as one function: t counts them */
export function chain(steps) {
  const curves = steps.slice(1).map((q, i) => curveOf(steps[i].slice(-2), q));
  const which = (t) => Math.max(0, Math.min(curves.length - 1, Math.floor(t)));
  const fn = (t) => bezier(curves[which(t)], t - which(t));
  fn.end = curves.length;
  fn.slope = (t) => {
    const i = which(t);
    const u = Math.max(0, Math.min(1, t - i));
    const [p, q] = [bezier(curves[i], Math.max(0, u - 1e-4)), bezier(curves[i], Math.min(1, u + 1e-4))];
    return [q[0] - p[0], q[1] - p[1]];
  };
  fn.heading = (t) => {
    const [x, y] = fn.slope(Math.min(t, fn.end - 1e-3));
    return (Math.atan2(y, x) * 180) / Math.PI;
  };
  return fn;
}
/** Bends what lies along the x axis, 0 to 1, onto a bow: `size` long, setting out from `at` towards `dir`
 *  and turning by `bend` degrees on its way. `side` -1 turns the shape over, `fat` makes it broader. */
export function bow({ at = [0, 0], dir = 0, size, bend = 0, side = 1, fat = 1 }) {
  const b = rad(bend);
  const [c, s] = [Math.cos(rad(dir)), Math.sin(rad(dir))];
  return (u, v) => {
    const w = v * side * fat;
    const [cx, cy] = Math.abs(b) < 1e-6 ? [u, 0] : [Math.sin(b * u) / b, (1 - Math.cos(b * u)) / b];
    const [x, y] = [(cx - Math.sin(b * u) * w) * size, (cy + Math.cos(b * u) * w) * size];
    return [at[0] + c * x - s * y, at[1] + s * x + c * y];
  };
}

/* ------------------------------------------------------------------ paint */

/** Three weights of line, as fine as in the site's other drawings; and the faint wash */
export const EDGE = 1.4;
export const LINE = 1.1;
export const FINE = 0.8;
export const WASH = '#242424';

const short = (v) => String(Math.round(v * 100) / 100).replace(/^(-?)0\./, '$1.');
const attrs = (o) => Object.entries(o).map(([k, v]) => ` ${k}='${typeof v === 'number' ? short(v) : v}'`).join('');
/** A path. `w` its line, `fill` its ground: WASH, or '#000' to cover what is behind it */
export const path = (shape, { w, fill, stroke, ...more } = {}) =>
  `<path d='${typeof shape === 'string' ? shape : d(shape)}'${attrs({ ...(fill && { fill }), ...(w && { 'stroke-width': w }), ...(stroke && { stroke }), ...more })}/>`;
export const group = (o, ...body) => `<g${attrs(o)}>${body.join('')}</g>`;
export const use = (id, transform, more = {}) => `<use href='#${id}'${attrs({ ...(transform && { transform }), ...more })}/>`;
/** Its mirror image, the axis at x */
export const mirrored = (id, x = 0) => use(id, x ? `matrix(-1 0 0 1 ${2 * x} 0)` : 'scale(-1 1)');
/** A line down each edge of a strap `w` wide. With an `id`, a long path is written only once. */
export const strap = (shape, w, { id, line = LINE } = {}) =>
  id
    ? group({ 'stroke-width': w }, path(shape, { id })) + use(id, '', { stroke: '#000', 'stroke-width': w - 2 * line })
    : path(shape, { w }) + path(shape, { w: w - 2 * line, stroke: '#000' });

/** How strongly a gradient is seen on its way: [place, strength]. It lies over what is there ('light'), takes
 *  away from it ('dark'), or covers it ('solid'). */
export const stops = (list, kind = 'light') => {
  const grey = (a) => `#${Math.round(a * 255).toString(16).padStart(2, '0').repeat(3)}`;
  const colour = (a) => (kind === 'solid' ? `'${grey(a)}'` : `'${kind === 'dark' ? '#000' : '#fff'}'${a === 1 ? '' : ` stop-opacity='${short(a)}'`}`);
  return list.map(([o, a]) => `<stop${o ? ` offset='${short(o)}'` : ''} stop-color=${colour(a)}/>`).join('');
};
/** Such a gradient from one place to another */
export const fade = (id, [x1, y1], [x2, y2], list, kind) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${f(x1)}' y1='${f(y1)}' x2='${f(x2)}' y2='${f(y2)}'>${stops(list, kind)}</linearGradient>`;
/** The same outwards from a centre */
export const glow = (id, [cx, cy], r, list, kind) => `<radialGradient id='${id}' gradientUnits='userSpaceOnUse' cx='${f(cx)}' cy='${f(cy)}' r='${f(r)}'>${stops(list, kind)}</radialGradient>`;
export const mask = (id, [x, y, w, h], body) => `<mask id='${id}' maskUnits='userSpaceOnUse' x='${f(x)}' y='${f(y)}' width='${f(w)}' height='${f(h)}'>${body}</mask>`;
export const sheet = ([x, y, w, h], more) => path(`M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`, { stroke: 'none', ...more });

/** The edge of what a thing stands on: two lines that melt away at both ends */
export const ground = (y, x0, x1) => ({
  defs: fade('ground', [x0, 0], [x1, 0], [[0, 0], [0.4, 0.8], [0.8, 1], [1, 0]]),
  art: group({ stroke: 'url(#ground)' }, path(`M${f(x0)} ${f(y)}H${f(x1)}`, { w: EDGE }), path(`M${f(x0)} ${f(y + 4.5)}H${f(x1)}`, { w: FINE })),
});

/** The finished drawing. `thin` lets it grow fainter towards the left: [how far in from there, how much] */
export function drawing(box, body, { defs = '', thin } = {}) {
  const [x, y, w, h] = box;
  const far = thin ? fade('thin', [x, 0], [x + thin[0], 0], [[0, thin[1]], [1, 0]], 'dark') : '';
  const lines = group({ fill: 'none', stroke: '#fff', 'stroke-width': EDGE, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, body, thin ? sheet([x, y, thin[0], h], { fill: 'url(#thin)' }) : '');
  const all = svg(box, `<defs>${gold('gold', 'ivory')}${defs}${far}${mask('all', box, lines)}</defs>${sheet(box, { fill: 'url(#gold)', mask: 'url(#all)' })}`);
  return all.replace(/([ ('-])0(?=\.\d)/g, '$1'); // .5 for 0.5
}
