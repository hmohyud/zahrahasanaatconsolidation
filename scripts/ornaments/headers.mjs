/**
 * The gold behind a page's title (lib/looks.mjs: HEADERS; placed in styles/looks/headers.css).
 */
import { f, at, svg, beads, bezier, curves } from './tools.mjs';

/* ------------------------------------------------------------------ curves */

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const len = ([x, y]) => Math.hypot(x, y);
const unit = (a) => add([0, 0], a, 1 / (len(a) || 1));
const left = ([x, y]) => [y, -x]; // on the left hand of someone walking that way (y runs down)
const deg = Math.PI / 180;
const mix = (a, b, u) => a + (b - a) * u;

/** A moving point, p(t) for t from a to b, as n joined curves */
function through(p, a, b, n) {
  const slope = (t) => { const e = (b - a) * 1e-4; const [u, v] = [p(t - e), p(t + e)]; return [(v[0] - u[0]) / (2 * e), (v[1] - u[1]) / (2 * e)]; };
  const step = (b - a) / n;
  return Array.from({ length: n }, (_, i) => {
    const [s, t] = [a + i * step, a + (i + 1) * step];
    return [p(s), add(p(s), slope(s), step / 3), add(p(t), slope(t), -step / 3), p(t)];
  });
}
const piece = (segments, close) => ({ start: segments[0][0], by: segments.map(([, b, c, d]) => [...b, ...c, ...d]), close });
const back = (segments) => [...segments].reverse().map((c) => [...c].reverse());
const draw = (list) => curves(list.map((s) => (Array.isArray(s) ? piece(s) : s)));

/** A smooth path through points (Catmull-Rom): p(t), t from 0 to 1 */
function spline(points) {
  const n = points.length - 1;
  const get = (i) => points[Math.max(0, Math.min(n, i))];
  return (t) => {
    const x = Math.max(-0.02, Math.min(1.02, t)) * n;
    const i = Math.max(0, Math.min(n - 1, Math.floor(x)));
    const u = x - i;
    const [a, b, c, d] = [i ? get(i - 1) : add(get(0), add(get(0), get(1), -1)), get(i), get(i + 1), i + 2 > n ? add(get(n), add(get(n), get(n - 1), -1)) : get(i + 2)];
    return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3));
  };
}
const heading = (p, t) => { const [a, b] = [p(t - 1e-3), p(t + 1e-3)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };

/** A stem: a path with some thickness, w(t) on either side, closed at its far end */
function stem(p, a, b, w, n = 8) {
  const side = (s) => (t) => add(p(t), left(unit(add(p(t + 1e-3), p(t - 1e-3), -1))), s * w(t));
  return piece([...through(side(1), a, b, n), ...back(through(side(-1), a, b, n))], true);
}

/* ------------------------------------------------------------------ leaves, engraved */

/** One lobe of a leaf. It leaves `from` in direction `dir` (degrees), `size` long, and turns by `bend` degrees,
 *  most of it near the tip (`curl`). `wide` is how far it swells on its left and right, as a share of its length,
 *  most at `belly` of the way. Gives the line at u of its width: -1 the right edge, 0 the middle, 1 the left. */
function lobe({ from = [0, 0], dir = 0, size = 100, bend = 40, curl = 1.6, wide = [0.16, 0.16], belly = 0.4 }) {
  const N = 80;
  const spine = [from];
  for (let i = 0; i < N; i++) {
    const a = (dir + bend * ((i + 0.5) / N) ** curl) * deg;
    spine.push(add(spine[i], [Math.cos(a), Math.sin(a)], size / N));
  }
  const p = (t) => {
    const x = Math.max(0, Math.min(N - 1e-6, t * N));
    const i = Math.floor(x);
    return add(spine[i], add(spine[i + 1], spine[i], -1), x - i);
  };
  const [m, n] = belly < 0.5 ? [1.15, (1.15 * (1 - belly)) / belly] : [(1.15 * belly) / (1 - belly), 1.15];
  const swell = (t) => (t <= 0 || t >= 1 ? 0 : (t ** m * (1 - t) ** n) / (belly ** m * (1 - belly) ** n));
  return (u) => (t) => {
    const a = (dir + bend * Math.max(0, Math.min(1, t)) ** curl) * deg;
    return add(p(t), left([Math.cos(a), Math.sin(a)]), u * size * (u > 0 ? wide[0] : wide[1]) * swell(t));
  };
}
const outline = (l, n = 6) => piece([...through(l(1), 0, 1, n), ...back(through(l(-1), 0, 1, n))], true);
const grooves = (l, us, a = 0.1, b = 0.84) => us.map((u) => through(l(u), a, b, 3));

/* ------------------------------------------------------------------ gold */

/** One sheen across a whole drawing, light to deep and back */
const GOLDS = { pale: '#fbeecb', light: '#f6e2b0', middle: '#cfae58', deep: '#a5853b' };
const sheen = (id, x1, y1, x2, y2, stops = ['light', 'middle', 'light', 'deep', 'middle']) =>
  `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${f(x1)}' y1='${f(y1)}' x2='${f(x2)}' y2='${f(y2)}'>${stops.map((c, i) => `<stop offset='${f(i / (stops.length - 1)).replace('0.', '.')}' stop-color='${GOLDS[c]}'/>`).join('')}</linearGradient>`;
const LEAFGREEN = '#1a5546';

/* ------------------------------------------------------------------ a wheel of filigree */

/** Bent wire, as a smith bends it: its curvature grows evenly from the middle to the ends. `turns` is how
 *  far each end coils; an S where the ends coil opposite ways, a C where they coil the same way. */
function wire(size, turns, kind = 'S') {
  const N = 240;
  const pts = [[0, 0]];
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) / N;
    const a = turns * 2 * Math.PI * s * s;
    pts.push(add(pts[i], [Math.cos(a), Math.sin(a)], size / N));
  }
  const arm = (t) => { const x = Math.min(N - 1e-6, t * N); const i = Math.floor(x); return add(pts[i], add(pts[i + 1], pts[i], -1), x - i); };
  const other = kind === 'S' ? -1 : 1;
  return (t) => (t >= 0 ? arm(t) : [-arm(-t)[0], other * arm(-t)[1]]);
}

/** Bends a flat strip into a ring: x runs along it at radius r, y points outwards */
const bent = (r, p) => (t) => { const [x, y] = p(t); return at(r + y, (x / r) / deg - 90); };
const moved = (p, x, y, k = 1, turn = 0, flip = 1) => (t) => { const [a, b] = p(t); const c = turn * deg; return [x + k * flip * (a * Math.cos(c) - b * Math.sin(c)), y + k * (a * Math.sin(c) + b * Math.cos(c))]; };

/** Copies of a drawing around the centre */
const around = (id, n, body, from = 0) => `<g id='${id}'>${body}</g>` + Array.from({ length: n - 1 }, (_, i) => `<use href='#${id}' transform='rotate(${f(from + (360 * (i + 1)) / n)})'/>`).join('');

/** A running scroll, the oldest of all borders: the stem passes over one circle and under the next, and inside
 *  each a branch coils to its middle. Circles of width d stand along a line, number i around x = i * d.
 *  Gives the stem's half circle and the coil for circle i, both as p(t) from 0 to 1. */
const scroll = (d, turns = 1.6, end = 0.16) => (i) => {
  const up = i % 2 ? 1 : -1; // y runs down, so -1 is over the circle
  const c = i * d;
  const k = Math.log(end);
  return {
    up,
    stem: (t) => { const q = Math.PI * (1 - t); return [c + (d / 2) * Math.cos(q), up * (d / 2) * Math.sin(q)]; },
    coil: (t) => { const q = 2 * Math.PI * turns * t; const r = (d / 2) * Math.exp(k * t); return [c + r * Math.cos(q), -up * r * Math.sin(q)]; },
  };
};

const grain = ([x, y], r) => `<circle cx='${f(x)}' cy='${f(y)}' r='${r}'/>`;
const grains = (list, r) => `<g fill='#fff' stroke='none'>${list.map((p) => grain(p, r)).join('')}</g>`;
/** A drawing in white, seen as one sheet of gold: the sheen runs across all of it, also across turned copies */
const sheet = ([x, y, w, h], gradient, body, under = '') =>
  `<defs>${gradient}<mask id='m' maskUnits='userSpaceOnUse' x='${x}' y='${y}' width='${w}' height='${h}'>${body}</mask></defs>${under}<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='url(#g)' mask='url(#m)'/>`;

/** Rings of bent wire and granulation. Beyond the rim only beads, fewer and finer the farther out */
function wheel() {
  const ring = (r, w) => `<circle r='${r}'${w ? ` class='f'` : ''}/>`;
  // the wide ring: a running scroll of wire, with a forked curl wherever the circles leave room
  const R = 206, n = 10, d = (2 * Math.PI * R) / n;
  const make = scroll(d, 1.95, 0.1);
  const on = (p) => bent(R, p);
  const unit = [0, 1].map((i) => {
    const { up, stem: over, coil } = make(i);
    const fork = (y, dir, size) => [1, -1].map((e) => through(on(moved(wire(size, 0.98), (i + 0.5) * d, y, 1, dir * 90, e)), 0, 1, 7));
    return { over: through(on(over), 0, 1, 5), wires: [through(on(coil), 0, 1, 16), ...fork(d * 0.2, 1, 42), ...fork(-d * 0.24, -1, 34)], up, i };
  });
  const seeds = unit.flatMap(({ i }) => [[i * d, 0], ...[0, 60, 120, 180, 240, 300].map((q) => [i * d + 6.2 * Math.cos(q * deg), 6.2 * Math.sin(q * deg)])].map((p) => on(() => p)(0)));
  const drops = unit.flatMap(({ i }) => [[(i + 0.5) * d, d * 0.44], [(i + 0.5) * d, -d * 0.45]].map((p) => on(() => p)(0)));
  const wide = `<path d='${draw(unit.flatMap((u) => u.wires))}'/><path d='${draw(unit.map((u) => u.over))}' class='h'/>${grains(seeds, 2.4)}${grains(drops, 2.6)}`;
  // a plait of two wires, one bead in each eye
  const r = 104, eyes = 26, l = (2 * Math.PI * r) / eyes;
  const strand = (e, x0, x1) => through(bent(r, (t) => [t, e * 8.5 * Math.sin((Math.PI * t) / l)]), x0, x1, 3);
  const plait = `<path d='${draw([strand(1, 0.12 * l, 1.88 * l), strand(-1, -0.88 * l, 0.88 * l)])}'/>${grains([at(r, 180 / eyes - 90), at(r, 540 / eyes - 90)], 2.3)}`;
  const ray = lobe({ from: [0, -25], dir: -90, size: 49, bend: 0, wide: [0.17, 0.17], belly: 0.36 });
  const pyramid = [[0, 0], [-3.6, 0], [3.6, 0], [-1.8, -3.2], [1.8, -3.2], [0, -6.4]].map(([x, y]) => [x, y - 308]);
  const body = `<g class='m' fill='none' stroke='#fff' stroke-linecap='round' stroke-linejoin='round'><circle r='7' fill='#fff'/>${beads(15.5, 12, 3.8)}` +
    around('a', 12, `<path d='${draw([outline(ray, 3)])}' fill='#333'/>${grains([at(68, -75)], 2)}`) +
    `${ring(78, 1)}${ring(82)}${around('b', eyes / 2, plait)}${ring(126)}${ring(130, 1)}${beads(136, 88, 3.6)}${around('c', n / 2, wide)}${ring(279)}${ring(283, 1)}${beads(290.5, 152, 4.2)}${ring(298)}${ring(302, 1)}` +
    `${around('d', 40, `<circle cy='-309.5' r='6.5'/>${grains([[0, -309.5]], 1.8)}<g transform='rotate(4.5)'>${grains(pyramid, 1.8)}</g>`)}${beads(334, 80, 2.8)}<g transform='rotate(2.25)'>${beads(356, 80, 2.5)}</g>${beads(386, 80, 2.3)}<g transform='rotate(2.25)'>${beads(428, 40, 2.3)}</g>${beads(484, 40, 2.1)}</g>`;
  const box = [-500, -500, 1000, 1000];
  return svg(box, `<style>.m{stroke-width:1.35}.h{stroke-width:2}.f{stroke-width:.8}@media(max-width:560px){.m{stroke-width:2.1}.h{stroke-width:3}.f{stroke-width:1.2}}@media(max-width:260px){.m{stroke-width:3.4}.h{stroke-width:4.6}.f{display:none}}</style>` +
    sheet(box, sheen('g', -330, -330, 330, 330, ['middle', 'light', 'middle', 'pale', 'middle', 'deep', 'light']), body, `<circle r='281' fill='${LEAFGREEN}'/><circle r='128' fill='#123f33'/><circle r='80' fill='${LEAFGREEN}'/>`));
}

/* ------------------------------------------------------------------ a bough of bitter oranges */

const LIGHT = [-0.55, -0.83]; // it falls from the upper left
/** A long leaf: its middle rib, and on the side away from the light the lines an engraver would cut */
function leaf(o) {
  const l = lobe({ belly: 0.42, curl: 1.3, wide: [0.16, 0.16], ...o });
  const [p, q] = [l(-1)(0.45), l(1)(0.45)];
  const dark = (q[0] - p[0]) * LIGHT[0] + (q[1] - p[1]) * LIGHT[1] > 0 ? -1 : 1;
  const n = o.size > 70 ? [0.24, 0.46, 0.68, 0.86] : o.size > 44 ? [0.3, 0.58, 0.82] : o.size > 26 ? [0.5] : [];
  return `<path d='${draw([outline(l, 4)])}'${o.fill ? ` fill='${o.fill}'` : ''}/><path class='f' d='${draw([through(l(0), 0, 0.92, 3), ...grooves(l, n.map((u) => u * dark), 0.12, 0.82)])}'/>`;
}
/** An orange, hanging from x, y: its peel is granulation, set on a globe and thickest away from the light */
function orange(x, y, r, tilt = 0) {
  const [cx, cy] = [0, r * 0.97];
  const dots = [];
  const rows = r > 34 ? 9 : r > 20 ? 6 : 4;
  for (let i = 1; i < rows; i++) for (let j = 0; j < rows * 2; j++) {
    const [a, b] = [(Math.PI * i) / rows, (Math.PI * (j + (i % 2) / 2)) / rows];
    const [u, v, w] = [Math.sin(a) * Math.cos(b), -Math.cos(a), Math.sin(a) * Math.sin(b)];
    if (w > 0.24 && u * LIGHT[0] + v * LIGHT[1] < -0.02) dots.push(`<circle cx='${f(cx + r * u)}' cy='${f(cy + r * v)}' r='${f(r * (0.021 + 0.02 * w))}'/>`);
  }
  const star = Array.from({ length: 10 }, (_, i) => { const [p, q] = at(i % 2 ? r * 0.1 : r * 0.25, i * 36 - 90); return [p, r * 0.1 + q * 0.62]; });
  return `<g transform='translate(${f(x)} ${f(y)})${tilt ? `rotate(${tilt})` : ''}'><ellipse cx='0' cy='${f(cy)}' rx='${f(r)}' ry='${f(r * 0.97)}'/><g class='s'>${dots.join('')}</g><path d='${poly(star, true)}' stroke-width='1'/></g>`;
}
/** Orange blossom: five narrow petals round a ring of beads; or a bud, still closed */
function blossom(x, y, r, turn = 0) {
  const petals = [0, 1, 2, 3, 4].map((i) => leaf({ from: at(r * 0.16, turn + 72 * i, x, y), dir: turn + 72 * i, size: r * 0.86, bend: 16, wide: [0.2, 0.2], belly: 0.56 }));
  return petals.join('') + `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r * 0.2)}'/><g class='s'>${[0, 1, 2, 3, 4].map((i) => at(r * 0.36, turn + 36 + 72 * i, x, y)).map(([p, q]) => `<circle cx='${f(p)}' cy='${f(q)}' r='1.4'/>`).join('')}<circle cx='${f(x)}' cy='${f(y)}' r='1.6'/></g>`;
}
/** A tendril: a wire that coils at its end, with a bead there */
function tendril(x, y, dir, size, turns, hand = 1) {
  const p = moved(wire(size, turns), x, y, 1, hand > 0 ? dir : 180 - dir, hand);
  const [cx, cy] = p(1);
  return `<path d='${draw([through(p, 0, 1, Math.ceil(5 * turns) + 2)])}' fill='none'/><circle class='s' cx='${f(cx)}' cy='${f(cy)}' r='1.9'/>`;
}
/** It hangs in from the upper right: heaviest in the corner, each spray shorter than the last, and its tip runs out over the title */
function bough() {
  const main = spline([[668, -40], [610, 26], [530, 60], [440, 50], [350, 26], [260, 24], [180, 38], [110, 38], [52, 22]]);
  const [far, near] = ['#164b3c', '#205f4d'];
  const parts = [];
  const twig = (p, w, end = 0.35) => parts.push(`<path d='${draw([stem(p, 0, 1, (t) => w * (1 - (1 - end) * t), 6)])}'/>`);
  /** Leaves on alternate sides of a stem, from t = a to b, growing smaller */
  const dress = (p, { a, b, n, size, spread = 48, first = 1, bend = 34, fill = near }) => {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0;
      const side = i % 2 ? -first : first;
      const t = mix(a, b, u);
      parts.push(leaf({ from: p(t), dir: heading(p, t) / deg + side * mix(spread + 12, spread - 10, u), size: mix(size[0], size[1], u), bend: -side * bend, fill }));
    }
  };
  const long = spline([[574, 46], [544, 96], [556, 148], [530, 192]]);
  const middle = spline([[432, 48], [404, 82], [414, 116], [396, 142]]);
  const short = spline([[300, 23], [286, 42], [292, 58], [284, 70]]);
  // behind: the leaves farthest in the corner, partly cut by the edge
  for (const [x, y, dir, size, bend] of [[616, 60, 66, 128, 26], [604, 130, 48, 96, 34], [556, 150, 40, 104, 36], [548, 150, 152, 92, -36], [500, 64, 102, 92, -30], [466, 56, 80, 84, 30], [352, 28, 96, 56, -26], [372, 34, 58, 56, 24]]) parts.push(leaf({ from: [x, y], dir, size, bend, fill: far }));
  parts.push(tendril(608, 186, 64, 66, 1.05), tendril(402, 100, 168, 52, 1.1, -1), tendril(268, 26, 104, 36, 1.05), tendril(140, 40, 62, 28, 1));
  dress(long, { a: 0.14, b: 0.8, n: 5, size: [104, 80], first: -1 });
  twig(long, 2.6);
  parts.push(orange(529, 188, 45, 5));
  dress(middle, { a: 0.2, b: 0.84, n: 4, size: [70, 50] });
  twig(middle, 1.9);
  parts.push(orange(395, 139, 26, 6));
  dress(short, { a: 0.3, b: 0.85, n: 3, size: [42, 30], first: -1 });
  twig(short, 1.4);
  parts.push(orange(283.5, 69, 13, 5));
  dress(main, { a: 0.1, b: 0.96, n: 14, size: [108, 24], spread: 40, first: -1 });
  twig(main, 4);
  parts.push(blossom(478, 92, 27, 12), blossom(346, 58, 17, 40), blossom(604, 92, 24, -20));
  return svg([0, 0, 640, 365], `<style>.s{fill:url(#g);stroke:none}.f{fill:none;stroke-width:.7}@media(max-width:400px){.m{stroke-width:2.2}.f{stroke-width:1}}</style><defs>${sheen('g', 640, 0, 120, 330)}</defs><g class='m' fill='${LEAFGREEN}' stroke='url(#g)' stroke-width='1.3' stroke-linejoin='round' stroke-linecap='round'>${parts.join('')}</g>`);
}

/* ------------------------------------------------------------------ a vine in coils */

/** The arabesque's own leaf: split in two, a large lobe that follows the stem's turn and a small one that turns back */
function split(from, dir, size, hand, fill, bend = 74) {
  const big = lobe({ from, dir, size, bend: hand * bend, curl: 1.35, wide: hand > 0 ? [0.27, 0.07] : [0.07, 0.27], belly: 0.44 });
  const little = lobe({ from, dir: dir - hand * 46, size: size * 0.62, bend: -hand * 78, curl: 1.4, wide: hand > 0 ? [0.08, 0.24] : [0.24, 0.08], belly: 0.42 });
  const cuts = (l, e, us) => grooves(l, us.map((u) => u * e), 0.1, 0.82);
  return `<path d='${draw([outline(little, 4)])}'${fill ? ` fill='${fill}'` : ''}/><path class='f' d='${draw(cuts(little, -hand, size > 46 ? [0.3, 0.66] : [0.5]))}'/><path d='${draw([outline(big, 5)])}'${fill ? ` fill='${fill}'` : ''}/><path class='f' d='${draw(cuts(big, hand, size > 46 ? [0.12, 0.38, 0.62, 0.84] : [0.3, 0.7]))}'/>`;
}
/** A stem that winds round one circle after another, first on one side, then on the other, and sends a coil into
 *  each. `circles`: [x, y, r], each touching the next. Gives the stem as one line, and the coils. */
function winding(root, circles, first, start) {
  const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const turns = circles.map(([x, y, r], i) => {
    const hand = i % 2 ? -first : first;
    const into = i ? angle([x, y], circles[i - 1]) : start * deg;
    let out = circles[i + 1] ? angle([x, y], circles[i + 1]) : into + hand * 2.4;
    while ((out - into) * hand < 0) out += hand * 2 * Math.PI;
    while ((out - into) * hand > 2 * Math.PI) out -= hand * 2 * Math.PI;
    const rounds = 0.86;
    return {
      r, hand, size: r * Math.abs(out - into),
      arc: (t) => { const q = mix(into, out, t); return [x + r * Math.cos(q), y + r * Math.sin(q)]; },
      coil: (t) => { const q = out + hand * 2 * Math.PI * rounds * t; const s = r * Math.exp(Math.log(0.42) * t); return [x + s * Math.cos(q), y + s * Math.sin(q)]; },
    };
  });
  const parts = [{ size: 130, arc: spline([...root, turns[0].arc(0)]) }, ...turns];
  const total = parts.reduce((n, p) => n + p.size, 0);
  const line = (t) => { // t runs along the whole length
    let way = Math.max(0, Math.min(0.99999, t)) * total;
    for (const p of parts) { if (way < p.size) return p.arc(way / p.size); way -= p.size; }
    return parts[parts.length - 1].arc(1);
  };
  const ends = parts.map((_, i) => parts.slice(0, i + 1).reduce((n, p) => n + p.size, 0) / total);
  return { line, turns, ends };
}
/** It grows out of the lower corner, its largest coil beside the words, and runs along the foot in smaller and smaller ones */
function vine() {
  const { line, turns, ends } = winding([[78, 380], [70, 340], [56, 300]], [[122, 216, 98], [257, 283.5, 53], [337.5, 313, 32.7], [386.5, 327, 18.3], [415, 334, 11]], 1, 152);
  const [far, near] = ['#164b3c', '#205f4d'];
  const width = (t) => mix(3.1, 0.8, t);
  const behind = [], front = [];
  const on = (p, t, side, spread, size, fill) => split(p(t), heading(p, t) / deg + side * spread, size, side, fill);
  const between = (i, u) => mix(ends[i], ends[i + 1], u);
  // on the outside of the turns
  for (const [i, u, side, spread, size] of [[-1, 0.5, -1, 44, 62], [0, 0.17, -1, 34, 74], [0, 0.4, -1, 34, 74], [0, 0.63, -1, 32, 66], [0, 0.83, -1, 34, 48], [1, 0.34, 1, 34, 44], [1, 0.72, 1, 34, 38], [2, 0.4, -1, 34, 30], [3, 0.45, 1, 34, 20]]) {
    behind.push(on(line, i < 0 ? ends[0] * u : between(i, u), side, spread, size, far));
  }
  turns.forEach(({ r, hand, coil }, i) => {
    const s = r / 98;
    const w = width(ends[i + 1]);
    if (i < 4) {
      if (r > 30) front.push(on(coil, 0.2, hand, 34, 66 * s, near), on(coil, 0.56, -hand, 30, 60 * s, far));
      front.push(on(coil, 0.6, hand, 30, 58 * s, near));
      front.push(`<path d='${draw([stem(coil, 0, 1, (t) => w * mix(0.85, 0.4, t), r > 30 ? 9 : 6)])}'/>`, split(coil(0.985), heading(coil, 0.985) / deg - hand * 10, 112 * s, hand, near, 138));
    } else front.push(on(line, 0.995, hand, 8, 22, near));
  });
  const stalk = `<path d='${draw([stem(line, 0, 0.9999, width, 34)])}'/>`;
  // a ring round the stem hides where each coil leaves it
  const rings = turns.slice(0, 3).map(({ hand }, i) => { const t = ends[i + 1]; const [x, y] = line(t); const w = width(t); return `<rect x='-3' y='${f(-w - 2.2)}' width='6' height='${f(2 * w + 4.4)}' rx='1.6' transform='translate(${f(x)} ${f(y)})rotate(${f(heading(line, t) / deg)})'/>`; }).join('');
  return svg([0, 0, 440, 365], `<style>.f{fill:none;stroke-width:.7}@media(max-width:300px){.m{stroke-width:2.2}.f{stroke-width:1}}</style><defs>${sheen('g', 0, 80, 400, 365)}</defs><g class='m' fill='${LEAFGREEN}' stroke='url(#g)' stroke-width='1.3' stroke-linejoin='round' stroke-linecap='round'>${behind.join('')}${front.join('')}${stalk}${rings}</g>`);
}

/* ------------------------------------------------------------------ star lattices */

const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const less = (a, b) => [a[0] - b[0], a[1] - b[1]];
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const spin = ([x, y], d) => [x * Math.cos(d * deg) - y * Math.sin(d * deg), x * Math.sin(d * deg) + y * Math.cos(d * deg)];
const poly = (pts, close) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + (close ? 'Z' : '');
const key = (p) => `${f(p[0])},${f(p[1])}`;

/** Two lines enter a tile from the middle of each side, at the contact angle, and each stops at the nearest
 *  line it meets (polygons in contact: E. H. Hankin 1925, C. S. Kaplan 2005). For tiles of any shape. */
function inside(tile, angle) {
  const rays = tile.flatMap((p, i) => {
    const q = tile[(i + 1) % tile.length];
    const e = unit(less(q, p));
    return [{ i, m: middle(p, q), d: spin(e, angle) }, { i, m: middle(p, q), d: spin([-e[0], -e[1]], -angle) }];
  });
  const meetings = [];
  rays.forEach((r, a) => rays.slice(a + 1).forEach((s) => {
    const den = cross(r.d, s.d);
    if (r.i === s.i || Math.abs(den) < 1e-6) return;
    const [t, u] = [cross(less(s.m, r.m), s.d) / den, cross(less(s.m, r.m), r.d) / den];
    if (t > 1e-6 && u > 1e-6) meetings.push({ r, s, far: t + u, at: add(r.m, r.d, t) });
  }));
  const done = new Set();
  return meetings.sort((x, y) => x.far - y.far).filter(({ r, s }) => (done.has(r) || done.has(s) ? false : done.add(r).add(s))).map(({ r, s, at }) => [r.m, at, s.m]);
}
/** The lattice on these tiles: its lines, the stretches where one strap passes over another, and its panels,
 *  each round the middle of a tile or round a corner where tiles meet */
function lattice(tiles, angle, reach) {
  const [lines, over, corners] = [new Map(), new Map(), new Map()];
  const stars = tiles.map((t) => {
    const runs = inside(t, angle);
    runs.forEach((r) => lines.set([key(r[0]), key(r[2])].sort().join() + key(r[1]), r));
    t.forEach((p, i) => {
      const q = t[(i + 1) % t.length];
      const m = middle(p, q);
      const d = spin(unit(less(q, p)), angle);
      over.set(key(m), [add(m, d, -reach), add(m, d, reach)]);
      for (const v of [p, q]) corners.set(key(v), { v, pts: [...(corners.get(key(v))?.pts || []), m] });
    });
    runs.forEach(([a, p, b]) => t.forEach((v, i) => { // the bend between two neighbouring sides belongs to their corner
      const [x, y] = [middle(t[(i + t.length - 1) % t.length], v), middle(v, t[(i + 1) % t.length])].map(key);
      if ((x === key(a) && y === key(b)) || (x === key(b) && y === key(a))) corners.get(key(v)).pts.push(p);
    }));
    return { sides: t.length, middle: add([0, 0], t.reduce((a, b) => add(a, b), [0, 0]), 1 / t.length), runs };
  });
  const kites = [...corners.values()].map(({ v, pts }) => ({ v, pts: [...new Map(pts.map((p) => [key(p), p])).values()].sort((a, b) => Math.atan2(...less(a, v).reverse()) - Math.atan2(...less(b, v).reverse())) }));
  return { d: [...lines.values()].map((r) => poly(r)).join(''), over: [...over.values()].map((r) => poly(r)).join(''), stars, kites };
}
/** Straps: an edge on both sides, a faint body, and the upper one unbroken where two cross */
const straps = (id, { d, over }) => `<path id='${id}' d='${d}'/><path id='${id}o' d='${over}'/>`;
const weave = (id, wide, { edge = 1.3, gap = 3, body = '#444' } = {}) =>
  [[id, '#fff', wide], [id, body, wide - 2 * edge], [`${id}o`, '#000', wide + gap], [`${id}o`, '#fff', wide], [`${id}o`, body, wide - 2 * edge]].map(([i, c, w]) => `<use href='#${i}' stroke='${c}' stroke-width='${f(w)}'/>`).join('');
/** A panel's edge moved inwards by d on every side: the space a strap and its shadow need */
function inset(pts, d) {
  const turn = Math.sign(pts.reduce((n, p, i) => n + cross(p, pts[(i + 1) % pts.length]), 0));
  const sides = pts.map((p, i) => { const u = unit(less(pts[(i + 1) % pts.length], p)); return { p: add(p, [-u[1], u[0]], d * turn), u }; });
  return sides.map((b, i) => { const a = sides[(i + sides.length - 1) % sides.length]; const den = cross(a.u, b.u); return Math.abs(den) < 1e-6 ? b.p : add(a.p, a.u, cross(less(b.p, a.p), b.u) / den); });
}
/** A star's outline drawn smaller: the moulding of its panel */
const shrunk = (pts, c, k) => poly(pts.map((p) => add(c, less(p, c), k)), true);
const starOf = ({ runs, middle: c }, k) => { const pts = [...new Map(runs.flat().map((p) => [key(p), p])).values()].sort((a, b) => Math.atan2(...less(a, c).reverse()) - Math.atan2(...less(b, c).reverse())); return shrunk(pts, c, k); };

/** Eight-sided tiles and squares, side s */
function octagons(s, w, h) {
  const a = s * (1 + Math.SQRT2);
  const tiles = [];
  for (let y = -1; y * a < h + a; y++) for (let x = -1; x * a < w + a; x++) tiles.push(ring(8, s, 22.5, [x * a, y * a]), ring(4, s, 0, [(x + 0.5) * a, (y + 0.5) * a]));
  return { tiles, a };
}
/** Ten-sided tiles in slanting rows, a bow tie between them */
function decagons(s, w, h) {
  const a = s / Math.tan(18 * deg);
  const [vx, vy] = [a * Math.cos(72 * deg), a * Math.sin(72 * deg)];
  const tiles = [];
  for (let r = -1; r * vy < h + a; r++) for (let c = -2; c * a < w + a; c++) {
    const o = [c * a + ((r * vx) % a), r * vy];
    const v = (k, x, y) => at(s / 2 / Math.sin(18 * deg), 18 + 36 * k, o[0] + x, o[1] + y);
    tiles.push(ring(10, s, 18, o), [v(0, 0, 0), v(3, a, 0), v(2, a, 0), v(5, a + vx, vy), v(8, vx, vy), v(1, 0, 0)]);
  }
  return { tiles, a };
}
/** A regular tile of n sides, each s long */
const ring = (n, s, turn, [x, y]) => Array.from({ length: n }, (_, i) => at(s / 2 / Math.sin(Math.PI / n), turn + (360 * i) / n, x, y));

/** Woodwork: straps over and under, and between them carved panels, as on a pulpit's side. A repeating tile. */
function screen() {
  const s = 74;
  const { a } = octagons(s, 1, 1);
  const { tiles } = octagons(s, a, a);
  const l = lattice(tiles, 67.5, 8.5);
  const near = (c, r) => c[0] > -r && c[0] < a + r && c[1] > -r && c[1] < a + r;
  const stars = l.stars.filter((t) => near(t.middle, 80));
  const petal = (n, r0, r1, w) => Array.from({ length: n }, (_, i) => `M${at(r0, (360 * i) / n).map(f).join(' ')}Q${at((r0 + r1) / 2, (360 * i) / n - w).map(f).join(' ')} ${at(r1, (360 * i) / n).map(f).join(' ')}Q${at((r0 + r1) / 2, (360 * i) / n + w).map(f).join(' ')} ${at(r0, (360 * i) / n).map(f).join(' ')}Z`).join('');
  const panels = stars.map((t) => starOf(t, t.sides === 8 ? 0.8 : 0.66)).join('') + l.kites.filter((k) => near(k.v, 60)).map(({ v, pts }) => shrunk(pts, v, 0.7)).join('');
  const flowers = stars.map(({ sides, middle: c }) => `<use href='#${sides === 8 ? 'e' : 'q'}' x='${f(c[0])}' y='${f(c[1])}'/>`).join('');
  const buds = l.kites.filter((k) => near(k.v, 60)).map(({ v }) => `<circle cx='${f(v[0])}' cy='${f(v[1])}' r='4.5'/>`).join('');
  const box = [0, 0, a, a];
  return svg(box, `<defs>${straps('p', l)}<g id='e'><circle r='9'/><circle r='3' fill='#fff'/><path d='${petal(8, 13, 37, 17)}' fill='#555'/></g><path id='q' d='${petal(4, 0, 13, 24)}'/>` +
    `<mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='${f(a)}' height='${f(a)}'><g fill='none' stroke='#fff' stroke-width='.9'><path d='${panels}' fill='#1c1c1c'/>${flowers}${buds}</g><g fill='none' stroke-linejoin='miter'>${weave('p', 8)}</g></mask></defs>` +
    `<rect width='${f(a)}' height='${f(a)}' mask='url(#m)'/>`, a, a);
}

/* ------------------------------------------------------------------ arches and columns */

/** A keel arch: w to either side of its middle, h high above its springing line. Its right half, going up. */
const keel = (w, h) => [
  [[w, 0], [w, -0.46 * h], [0.8 * w, -0.66 * h], [0.52 * w, -0.79 * h]],
  [[0.52 * w, -0.79 * h], [0.32 * w, -0.88 * h], [0.1 * w, -0.955 * h], [0, -h]],
];
const shift = (segments, x, y, kx = 1) => segments.map((c) => c.map(([a, b]) => [x + kx * a, y + b]));
/** The whole arch from left to right, standing on legs that long */
const archway = (x, y, w, h, legs = 0) => `M${f(x - w)} ${f(y + legs)}V${f(y)}${draw([piece([...shift(back(back(keel(w, h)).map((c) => c)), x, y, -1)])]).replace(/^M[^c]*/, '')}${draw([piece(back(shift(keel(w, h), x, y)))]).replace(/^M[^c]*/, '')}${legs ? `v${f(legs)}` : ''}`;
const box = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;

/** One bay of the arcade round al-Azhar's court, seen from the court: a slender column between two arches, a fluted
 *  niche above it, and through the opening the next row of the hall in shadow. A repeating tile, its foot on the ground. */
function arcade() {
  const [half, spring] = [112, -152];
  const [w, h] = [94, 94];
  const both = (d, more = '') => `<path d='${d}' ${more}/><path d='${d}' transform='scale(-1 1)' ${more}/>`;
  const arch = (o) => shift(keel(w + o, h + o * 1.2), half, spring, -1);
  const down = (x, y, u, v) => [[x, y], [x, y], [u, v], [u, v]];
  // from the top of the opening down one side of it, and back along the ground
  const opening = draw([piece([...back(arch(0)), down(half - w, spring, 7, spring), down(7, spring, 7, 0), down(7, 0, half, 0)], true)]);
  const [top, over] = [arch(0), arch(15)].map((c) => c[c.length - 1][3]);
  const band = draw([piece([...arch(0), down(...top, ...over), ...back(arch(15))], true)]);
  // the row behind: the same arch, smaller, round the middle of the opening
  const far = (k) => arch(0).map((c) => c.map(([x, y]) => [half + (x - half) * k, -74 + (y + 74) * k]));
  const behind = [0.7, 0.48].map((k, i) => {
    const c = far(k);
    const [[x, y]] = c[0];
    const foot = -74 + 74 * k;
    return `<path stroke-opacity='${i ? 0.34 : 0.6}' d='${draw([c])}M${f(x)} ${f(y)}V${f(foot)}M${f(x - 6 * k)} ${f(y)}V${f(foot)}M${f(x - 9 * k)} ${f(y)}H${f(x + 3 * k)}M${f(x - 9 * k)} ${f(y + 5 * k)}H${f(x + 3 * k)}M${f(x - 9 * k)} ${f(foot)}H${f(x + 3 * k)}'/>`;
  }).join('');
  const [nw, nh, ny] = [15, 27, -234];
  const hood = [...keel(nw, nh)].flatMap((c) => [0, 0.34, 0.67].map((t) => [0, 1].map((i) => (1 - t) ** 3 * c[0][i] + 3 * (1 - t) ** 2 * t * c[1][i] + 3 * (1 - t) * t * t * c[2][i] + t ** 3 * c[3][i]))).slice(1);
  const flutes = [...hood.map(([x, y]) => [x, y]), ...hood.map(([x, y]) => [-x, y]), [0, -nh]].map(([x, y]) => poly([[x * 0.2, ny + y * 0.2], [x, ny + y]])).join('');
  const body =
    `${both(opening, "fill='url(#d)' stroke='none'")}<g class='f'>${behind}<g transform='scale(-1 1)'>${behind}</g></g>` +
    // plinth, base, shaft, capital with its leaves, block: as wide as the feet of both arches
    `<g class='w'><path d='${box(-19, -5, 38, 5)}${box(-15.5, -10, 31, 5)}'/><path d='M-12-10C-15-13-15-16-11-18H11C15-16 15-13 12-10Z'/><path d='M-8-18C-7.6-60-6.4-90-6.2-120H6.2C6.4-90 7.6-60 8-18Z'/><path d='M-6.5-123.5C-7-131-12.4-136.6-18.8-139H18.8C12.4-136.6 7-131 6.5-123.5Z'/><path d='${box(-21, -144, 42, 5)}${box(-18.6, -152, 37.2, 8)}'/></g><path d='M-8.5-120H8.5M-8.5-123.5H8.5'/>` +
    `<path class='f' d='M0-124V-138M-4-124C-4.5-131-8-136.2-12.6-138.5M4-124C4.5-131 8-136.2 12.6-138.5M-3.4-20C-3.1-60-2.6-90-2.5-118'/>` +
    `<g class='w' stroke='none'>${both(band)}</g>${both(draw([arch(0), arch(15)]))}<g class='f'>${both(draw([arch(4.5)]))}${both(draw([arch(11.5)]))}</g><g class='b'>${both(draw([arch(8)]), "pathLength='28.5'")}</g>` +
    `<path d='${archway(0, ny, nw, nh, 24)}' fill='#0c3025' fill-opacity='.7'/><path d='M-19-210H19M-17-206.5H17'/><path class='f' d='${flutes}M-10.5-210V-228M10.5-210V-228'/>`;
  return svg([-half, -276, 2 * half, 276], `<style>.w{fill:#1c5a49}.f,.f path{stroke-width:.7}.b path{stroke-width:2.2;stroke-linecap:round;stroke-dasharray:0 1;stroke-dashoffset:.5}@media(max-width:170px){g{stroke-width:2.9}.f,.b{display:none}}</style><defs>${sheen('g', -half, 0, half, 0, ['light', 'middle', 'pale', 'middle', 'light'])}<linearGradient id='d' x2='0' y2='1'><stop stop-color='#0a2a20' stop-opacity='.92'/><stop offset='1' stop-color='#0d3327' stop-opacity='.5'/></linearGradient></defs><g fill='none' stroke='url(#g)' stroke-width='1.15' stroke-linejoin='round'>${body}</g>`, 2 * half, 276);
}

/** The same arcade, seen along its length from inside the gallery: it runs in from the right edge */
function colonnade() {
  const [vx, vy] = [180, 196]; // where everything runs to: behind the title
  const [wide, eye, spring, rise, bay] = [770, 176, 292, 150, 0.4];
  const P = (z, y, x = wide) => [vx + x / z, vy - (y - eye) / z];
  const near = 1, n = 18;
  const path = (p, a = 0, b = 1, k = 4) => through(p, a, b, k);
  /** across a bay: the arch `o` further out, on the wall `x` to the side */
  const arch = (i, o = 0, x = wide) => {
    const c = near + (i + 0.5) * bay;
    const w = bay * 0.44 + o / 900;
    const [p, q] = keel(w, rise + o);
    const pt = (seg, t) => [0, 1].map((k) => (1 - t) ** 3 * seg[0][k] + 3 * (1 - t) ** 2 * t * seg[1][k] + 3 * (1 - t) * t * t * seg[2][k] + t ** 3 * seg[3][k]);
    return (t) => { // from the near side over the point to the far one
      const u = t < 0.5 ? t * 2 : (1 - t) * 2;
      const [a, b] = u < 0.7 ? pt(p, u / 0.7) : pt(q, (u - 0.7) / 0.3);
      return P(c + (t < 0.5 ? -a : a), spring - b, x);
    };
  };
  const halves = (p) => [...path(p, 0.0005, 0.4999, 5), ...path(p, 0.5001, 0.9995, 5)];
  const parts = [];
  const line2 = (h, x = wide, to = near + 3 * n * bay) => poly([P(0.8, h, x), P(to, h, x)]);
  for (let i = n - 1; i >= 0; i--) {
    const [a, b] = [near + (i + 0.06) * bay, near + (i + 0.94) * bay];
    const open = [...halves(arch(i))];
    const hole = piece([[P(a, 0), P(a, 0), P(a, spring), P(a, spring)], ...open, [P(b, spring), P(b, spring), P(b, 0), P(b, 0)]], true);
    const k = near + (i + 0.5) * bay;
    const fine = i > 6;
    parts.push(`<clipPath id='c${i}'><path d='${draw([hole])}'/></clipPath><path d='${draw([hole])}' fill='url(#s)' stroke='none'/>` +
      `<g clip-path='url(#c${i})'><path d='${draw([piece([...halves(arch(i, 0, wide + 74)), [P(b, spring, wide + 74), P(b, spring, wide + 74), P(b, 0, wide + 74), P(b, 0, wide + 74)]])])}' stroke-width='${f(0.6 + 0.7 / k)}'/></g>` +
      `<path d='${draw([piece(open), piece(halves(arch(i, 20)))])}' stroke-width='${f(0.5 + 0.8 / k)}'/>${fine ? '' : `<path class='f' d='${draw([piece(halves(arch(i, 7)))])}'/>`}`);
  }
  for (let i = n; i >= 0; i--) { // the columns, each a little drawing that grows as it comes nearer
    const z = near + i * bay;
    const [x, y] = P(z, 0);
    const k = 1 / z;
    const r = 15;
    const top = spring;
    parts.push(`<g fill='${LEAFGREEN}' transform='translate(${f(x)} ${f(y)})scale(${f(k * 100) / 100})' stroke-width='${f((0.7 + 0.6 * k) * z)}'><path d='${box(-26, -12, 52, 12)}${box(-22, -20, 44, 8)}'/><path d='M-17-20C-22-25-22-30-16-33H16C22-30 22-25 17-20'/><path d='M${-r}-33C${-r + 0.6}-120 ${-r + 2}-190 ${-r + 2.4} ${-top + 54}H${r - 2.4}C${r - 2}-190 ${r - 0.6}-120 ${r}-33'/><path d='M${-r - 1} ${-top + 54}h${2 * r + 2}M${-r + 1} ${-top + 50}C${-r} ${-top + 34} ${-r - 7} ${-top + 24} ${-r - 12} ${-top + 18}H${r + 12}C${r + 7} ${-top + 24} ${r} ${-top + 34} ${r - 1} ${-top + 50}Z'/><path d='${box(-r - 15, -top + 8, 2 * r + 30, 10)}${box(-r - 10, -top - 4, 2 * r + 20, 12)}'/>` +
      (i < 5 ? `<path class='f' d='M-6-36C-5.4-120-4.6-190-4.4 ${-top + 56}M4-36C3.6-120 3-190 2.8 ${-top + 56}M9-36C8.4-120 7.6-190 7.4 ${-top + 56}M0 ${-top + 49}V${-top + 20}M-6 ${-top + 49}C-7 ${-top + 36}-11 ${-top + 26}-15 ${-top + 20}M6 ${-top + 49}C7 ${-top + 36} 11 ${-top + 26} 15 ${-top + 20}'/>` : '') + '</g>');
  }
  const floor = Array.from({ length: 11 }, (_, i) => poly([P(near + (i - 0.5) * bay, 0, wide - 52), P(near + (i - 0.5) * bay, 0, -2400)])).join('') + [520, 300, 80, -140, -360, -640, -1000, -1500].map((x) => poly([P(0.7, 0, x), P(6.4, 0, x)])).join('');
  return svg([0, 0, 900, 365], `<style>.f{stroke-width:.7}</style><defs>${sheen('g', 900, 0, 260, 365, ['light', 'pale', 'middle', 'light', 'deep'])}<linearGradient id='s' gradientUnits='userSpaceOnUse' x1='900' y1='0' x2='320' y2='0'><stop stop-color='#0f382c'/><stop offset='1' stop-color='#0f382c' stop-opacity='.3'/></linearGradient><linearGradient id='h' gradientUnits='userSpaceOnUse' x1='0' y1='0' x2='420' y2='0'><stop offset='.1' stop-color='#cfae58' stop-opacity='0'/><stop offset='1' stop-color='#cfae58' stop-opacity='.6'/></linearGradient></defs>` +
    `<g fill='none' stroke='url(#g)' stroke-width='1.25' stroke-linejoin='round'><path class='f' d='${floor}' stroke='url(#h)'/><path d='${line2(0, wide - 52)}${line2(12, wide - 52)}${line2(560)}${line2(588)}${line2(600)}' stroke-width='1'/>${parts.join('')}</g>`);
}

/* ------------------------------------------------------------------ the hood of a niche */

/** As over the door of al-Aqmar: flutes spread from one point behind the title to the scallops under a keel arch.
 *  They only show near the arch; its point and its feet are cut by the edges. */
function hood() {
  const [w, h, n] = [640, 610, 25];
  const curve = [...keel(w, h)].flatMap((c) => Array.from({ length: 60 }, (_, i) => { const t = i / 60; return [0, 1].map((k) => (1 - t) ** 3 * c[0][k] + 3 * (1 - t) ** 2 * t * c[1][k] + 3 * (1 - t) * t * t * c[2][k] + t ** 3 * c[3][k]); }));
  curve.push([0, -h]);
  const reach = (a) => { // how far the arch is in the direction a, 0 to the right and 180 to the left
    const b = Math.min(a, 180 - a);
    const i = Math.min(curve.length - 2, curve.findIndex((p, j) => j === curve.length - 2 || Math.atan2(-curve[j + 1][1], curve[j + 1][0]) / deg >= b));
    const [p, q] = [curve[i], curve[i + 1]].map((v) => [Math.atan2(-v[1], v[0]) / deg, len(v)]);
    return mix(p[1], q[1], q[0] === p[0] ? 0 : (b - p[0]) / (q[0] - p[0]));
  };
  const on = (a, k, more = 0) => at(reach(a) * k + more, -a);
  const step = 180 / n;
  const deep = [], ribs = [], ends = [], drops = [];
  for (let i = 0; i < n; i++) {
    const [a, m, b] = [i * step, (i + 0.5) * step, (i + 1) * step];
    const [p, q, tip] = [on(a, 0.8), on(b, 0.8), on(m, 0.9)];
    const [up, down] = [[p, on(a + step * 0.02, 0.855), on(m - step * 0.24, 0.875), tip], [tip, on(m + step * 0.24, 0.875), on(b - step * 0.02, 0.855), q]];
    // the flute is hollow: the half towards the middle lies in shadow
    const [side, foot] = m > 90 ? [back([down])[0], a + step] : [up, a];
    deep.push(draw([piece([[at(120, -m), at(120, -m), at(120, -foot), at(120, -foot)], [at(120, -foot), at(120, -foot), side[0], side[0]], side], true)]));
    if (i) ribs.push(poly([at(110, -a), p]));
    ribs.push(poly([at(300, -m), tip]));
    ends.push(draw([piece([up, down])]));
    drops.push(on(b, 0.905));
  }
  const line = (o) => { const c = keel(w + o, h + o * 1.12); return draw([piece([...c, ...back(c.map((g) => g.map(([x, y]) => [-x, y])))])]); };
  const band = Array.from({ length: 75 }, (_, i) => on(((i + 0.5) * 180) / 75, 1, 19));
  return svg([-720, -660, 1440, 660], `<style>.m{stroke-width:1.3}.f{stroke-width:.8}@media(max-width:700px){.m{stroke-width:2.6}.f{stroke-width:1.7}}@media(max-width:300px){.m{stroke-width:7}.f{stroke-width:4}}</style><defs>${sheen('g', -640, -300, 640, 0, ['middle', 'pale', 'middle', 'light', 'deep', 'light', 'middle'])}` +
    `<radialGradient id='r' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='600'><stop offset='.3' stop-color='#fff' stop-opacity='0'/><stop offset='.8' stop-color='#fff'/></radialGradient><mask id='m' maskUnits='userSpaceOnUse' x='-720' y='-660' width='1440' height='660'><path d='M-720-660H720V0H-720Z' fill='url(#r)'/></mask></defs>` +
    `<path d='M-720-660H720V0H${w + 38}${line(38).replace(/^M[^C]*/, '')}H-720Z' fill='#0d3126' fill-opacity='.45'/>` +
    `<g class='m' mask='url(#m)' fill='none' stroke='url(#g)' stroke-linejoin='round'><path d='${deep.join('')}' fill='#0b2c22' fill-opacity='.55' stroke='none'/><path class='f' d='${ribs.join('')}'/><path d='${ends.join('')}'/><g fill='url(#g)' stroke='none'>${drops.map((p) => grain(p, 2.6)).join('')}${band.map((p) => grain(p, 1.9)).join('')}</g></g>` +
    `<path d='${line(0)}' fill='none' stroke='url(#g)' stroke-width='1' stroke-opacity='.7'/>`);
}

/* ------------------------------------------------------------------ a rosette of straps */

/** A sixteen-pointed star with its petals, laid as straps: each comes in along a petal, turns at the star and goes out
 *  along the next petal but one, over the first strap it meets and under the second. Round it the circles and points
 *  it was set out with. */
function rosette() {
  const [n, d, shoulder, tip] = [16, 21, 196, 236];
  const a = 360 / n;
  const local = (k, x, y) => { const [c, s] = [Math.cos(k * a * deg), Math.sin(k * a * deg)]; return [x * c - y * s, x * s + y * c]; };
  const cross1 = d / Math.sin((a / 2) * deg);
  const inner = d / Math.sin(a * deg);
  const slope = d / (tip - shoulder);
  const x = (slope * tip) / (slope - Math.tan((a / 2) * deg));
  const outer = x / Math.cos((a / 2) * deg);
  // one strap, about the petal axis 0; the others are the same, turned
  const strap = [at(outer, -1.5 * a), local(-1, tip, 0), local(-1, shoulder, d), at(inner, 0), local(1, shoulder, -d), local(1, tip, 0), at(outer, 1.5 * a)];
  const near = (p, q) => add(p, unit(less(q, p)), 16); // its two ends turn the corner, so that the points close
  const passes = (p, q, o) => { const u = unit(less(q, p)); return poly([add(o, u, -13), add(o, u, 13)]); };
  const over = passes(strap[2], strap[3], at(cross1, -a / 2)) + passes(strap[4], strap[5], strap[5]);
  const turned = (id, count = n) => Array.from({ length: count }, (_, i) => `<use href='#${id}' transform='rotate(${f((360 * i) / count)})'/>`).join('');
  const wide = 8.4;
  const lay = [['s', '#fff', wide], ['s', '#454545', wide - 2.6], ['o', '#000', wide + 3.4], ['o', '#fff', wide], ['o', '#454545', wide - 2.6]].map(([i, c, w]) => `<g stroke='${c}' stroke-width='${f(w)}'>${turned(i)}</g>`).join('');
  const petal = poly(inset([[tip, 0], [shoulder, d], at(cross1, a / 2), [inner, 0], at(cross1, -a / 2), [shoulder, -d]], 8), true);
  const dart = poly(inset([at(outer, a / 2), local(1, tip, 0), local(1, shoulder, -d), at(cross1, a / 2), local(0, shoulder, d), local(0, tip, 0)], 8), true);
  const leaves = Array.from({ length: n / 2 }, (_, i) => { const l = lobe({ from: at(9, i * 2 * a), dir: i * 2 * a, size: 34, bend: 0, wide: [0.2, 0.2], belly: 0.5 }); return outline(l, 2); });
  const body = `<defs><path id='s' d='${poly([near(strap[0], local(-2, tip, 0)), ...strap, near(strap[6], local(2, tip, 0))])}'/><path id='o' d='${over}'/><path id='p' d='${petal}'/><path id='t' d='${dart}'/></defs><g fill='none' stroke='#fff' stroke-linejoin='miter' stroke-miterlimit='9'>` +
    `<g class='f'><g fill='#3c3c3c'>${turned('p')}</g><g fill='#161616'>${turned('t')}</g><path d='${draw(leaves)}' fill='#555'/><circle r='5' fill='#fff'/><circle r='${f(inner - 9)}'/></g>` +
    `${beads((shoulder + cross1) / 2 + 8, n, 5)}<g transform='rotate(${f(a / 2)})'>${beads((outer + cross1) / 2 - 6, n, 4.2)}</g>${lay}` +
    `<g class='m'><circle r='${f(outer + 13)}'/><circle r='${f(outer + 34)}'/>${beads(outer + 23.5, 112, 4.6)}</g><g class='f'><circle r='${f(outer + 17)}'/><circle r='${f(outer + 30)}'/></g>` +
    `<g class='f' opacity='.62'>${[448, 520, 610].map((r) => `<circle r='${r}' stroke-dasharray='${r === 520 ? '1 7' : 'none'}'/>`).join('')}<path d='${Array.from({ length: n }, (_, i) => poly([at(outer + 34, (i + 0.5) * a), at(i % 2 ? 610 : 700, (i + 0.5) * a)])).join('')}'/></g><g transform='rotate(${f(a / 2)})'>${beads(448, n, 7)}${beads(610, n, 6)}</g><g transform='rotate(${f(a / 4)})'>${beads(520, 2 * n, 3.6)}</g></g>`;
  const box = [-700, -700, 1400, 1400];
  return svg(box, `<style>.m{stroke-width:1.5}.f{stroke-width:.95}@media(max-width:560px){.m{stroke-width:3.2}.f{stroke-width:2}}</style>` + sheet(box, sheen('g', -420, -420, 420, 420, ['middle', 'pale', 'middle', 'light', 'deep', 'light', 'middle']), body, `<circle r='${f(outer + 34)}' fill='#123f33' fill-opacity='.9'/>`));
}

/* ------------------------------------------------------------------ linked medallions */

/** Two straps wind round a large medallion and a small one in turn, as on Fatimid silks and ivories. It repeats downwards. */
function medallions() {
  const [H, R, r, half] = [380, 128, 34, 190];
  const [p, q] = [at(R, 56), at(r, 200, 0, half)];
  const link = [p, add(p, [-Math.sin(56 * deg), Math.cos(56 * deg)], 40), add(q, [-0.342, 0.94], -30), q]; // from the large one's right to the small one's left
  const up = back([link])[0].map(([x, y]) => [x, -y]);
  const pt = (v) => v.map(f).join(' ');
  const to = (c) => `C${c.slice(1).map(pt).join(' ')}`;
  const strap = `M${-r} ${-half}A${r} ${r} 0 0 0 ${pt(up[0])}${to(up)}A${R} ${R} 0 0 1 ${pt(p)}${to(link)}A${r} ${r} 0 0 0 ${-r} ${half}`;
  const over = draw([through((t) => bezier(link, t), 0.2, 0.75, 2)]);
  const lay = [['s', '#fff', 11], ['s', '#404040', 8.2], ['o', '#000', 15], ['o', '#fff', 11], ['o', '#404040', 8.2]].map(([i, c, w]) => `<g stroke='${c}' stroke-width='${w}'><use href='#${i}'/><use href='#${i}' transform='${i === 's' ? 'scale(-1 1)' : 'scale(-1 -1)'}'/></g>`).join('');
  const flower = around('l', 8, (() => {
    const mid = lobe({ from: at(31, 0), dir: 0, size: 60, bend: 0, wide: [0.17, 0.17], belly: 0.46 });
    const sides = [1, -1].map((e) => lobe({ from: at(33, e * 9), dir: e * 30, size: 53, bend: -e * 66, curl: 1.4, wide: e > 0 ? [0.04, 0.23] : [0.23, 0.04], belly: 0.42 }));
    return sides.map((l) => `<path d='${draw([outline(l, 3)])}'/>`).join('') + `<path d='${draw([outline(mid, 3)])}' fill='#4a4a4a'/><path class='f' fill='none' d='${draw([through(mid(0), 0, 0.84, 2), ...sides.flatMap((l, j) => grooves(l, [j ? 0.5 : -0.5], 0.14, 0.8))])}'/>`;
  })());
  const star = (R1, R2, n) => poly(Array.from({ length: 2 * n }, (_, i) => at(i % 2 ? R2 : R1, (i * 180) / n)), true);
  const large = `<circle r='${R - 13}'/><g class='f'><circle r='${R - 17}'/><circle r='${R - 28}'/></g>${beads(R - 22.5, 64, 3.8)}<g fill='#262626'>${flower}</g><circle r='26'/><g transform='rotate(22.5)'><path d='${star(20, 9, 8)}' fill='#4a4a4a'/></g><circle r='3.6' fill='#fff'/>`;
  const small = `<circle r='${r - 11}'/><circle r='${r - 14}' class='f'/><path d='${star(16, 6.5, 8)}' fill='#4a4a4a'/><circle r='2.4' fill='#fff'/>`;
  const beside = [1, -1].map((e) => split([e * 47, 0], e > 0 ? -38 : -142, 62, e, null) + split([e * 47, 0], e > 0 ? 38 : 142, 62, -e, null) + `<circle cx='${e * 44}' r='4'/>`).join('');
  const box = [-170, -half, 340, H];
  return svg(box, `<style>.m{stroke-width:1.35}.f{stroke-width:.85}@media(max-width:240px){.m{stroke-width:2.2}.f{stroke-width:1.2}}</style>` + sheet(box, sheen('g', -120, -half, 120, half, ['middle', 'light', 'middle', 'pale', 'middle', 'deep', 'middle']),
    `<defs><path id='s' d='${strap}'/><path id='o' d='${over}'/></defs><g class='m' fill='none' stroke='#fff' stroke-linejoin='round'>${large}<g id='b' transform='translate(0 ${half})'>${small}<g fill='#262626'>${beside.replace(/ fill='null'/g, '')}</g></g><use href='#b' y='${-H}'/>${lay}</g>`,
    `<circle r='${R - 13}' fill='#123f33'/>`), 340, H);
}

/* ------------------------------------------------------------------ carved stucco */

/** A net of pointed ovals with a palmette in each, cut in relief: every leaf has its shadow, its lit edge and a
 *  thread of gold. A repeating tile, in the green's own light and shade. */
function stucco() {
  const [w, h] = [184, 264];
  const [cx, cy] = [w / 2, h / 2];
  const leaves = [];
  const add2 = (o, us) => [1, -1].forEach((e) => {
    const l = lobe({ ...o, from: [e * o.from[0], o.from[1]], dir: -90 + e * o.dir, bend: e * o.bend, wide: e > 0 ? o.wide : [o.wide[1], o.wide[0]] });
    leaves.push([draw([outline(l, 4)]), draw(grooves(l, us.map((u) => u * e), 0.12, 0.84))]);
  });
  // the pair that follows the oval's sides, then the fan above it, from the outside in
  add2({ from: [2, 92], dir: 66, size: 152, bend: -118, curl: 1.15, wide: [0.03, 0.15], belly: 0.42 }, [-0.3, -0.62]);
  add2({ from: [2, 92], dir: 92, size: 66, bend: 84, curl: 1.2, wide: [0.19, 0.05], belly: 0.42 }, [0.4]);
  add2({ from: [2, 22], dir: 96, size: 46, bend: 70, curl: 1.2, wide: [0.22, 0.1], belly: 0.46 }, [0.35]);
  add2({ from: [2, 20], dir: 58, size: 62, bend: 62, curl: 1.3, wide: [0.18, 0.11], belly: 0.5 }, [0.35]);
  add2({ from: [1.5, 18], dir: 26, size: 78, bend: 48, curl: 1.5, wide: [0.14, 0.11], belly: 0.52 }, [0.35]);
  const mid = lobe({ from: [0, 20], dir: -90, size: 100, bend: 0, wide: [0.13, 0.13], belly: 0.56 });
  leaves.push([draw([outline(mid, 4)]), draw([through(mid(0), 0.1, 0.86, 2)])]);
  const stalk = `M-3.4 92C-3.4 70-4.4 46-3 24H3C4.4 46 3.4 70 3.4 92Z`;
  const cell = [[stalk, ''], ...leaves].map(([d, cuts]) => `<path class='d' d='${d}' transform='translate(1.7 2.1)'/><path class='l' d='${d}' transform='translate(-.8 -1)'/><path class='b' d='${d}'/>${cuts ? `<path class='c' d='${cuts}'/>` : ''}`).join('') +
    `<g class='b'><circle cy='21' r='6.5'/><circle cy='96' r='5'/></g><circle cy='21' r='2.2' class='g'/>`;
  // the net: two bands that sway apart and touch
  const edge = (e, k) => `M${f(e * k)} ${-cy}C${f(e * k)} ${f(-cy + 50)} ${f(e * (cx - 14 + k))} ${f(-cy + 74)} ${f(e * (cx - 14 + k))} 0S${f(e * k)} ${f(cy - 50)} ${f(e * k)} ${cy}`;
  const band = [1, -1].map((e) => `<path class='n' d='${edge(e, 7)}'/>`).join('');
  const lit = [1, -1].map((e) => `<path d='${edge(e, 0.6)}'/><path d='${edge(e, 13.4)}'/>`).join('');
  const net = `<g transform='translate(1.6 2)' stroke='#0a2a20' stroke-width='15.5'>${band}</g><g stroke='#3b7a68' stroke-width='14'>${band}</g><g transform='translate(.7 .9)' stroke='#1d5747' stroke-width='13.4'>${band}</g><g class='e'>${lit}</g><g class='p'>${band}</g>`;
  return svg([0, 0, w, h], `<style>.d{fill:#0a2a20;fill-opacity:.8}.l{fill:#4c8b78}.b{fill:#1f5b4a;stroke:#d9bd74;stroke-width:.8;stroke-opacity:.8}.c{fill:none;stroke:#0c3126;stroke-width:1}.g{fill:#e6cd8c}.e{stroke:#d9bd74;stroke-width:.8;stroke-opacity:.8}.p{stroke:#d9bd74;stroke-opacity:.75;stroke-width:3;stroke-linecap:round;stroke-dasharray:0 9.4}</style><rect width='${w}' height='${h}' fill='#0f3a2e'/>` +
    `<g id='c' transform='translate(${cx} ${cy})'>${cell}</g>${[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => `<use href='#c' x='${x - cx}' y='${y - cy}'/>`).join('')}` +
    `<g transform='translate(${cx} ${cy})' fill='none'>${net}</g>`, w, h);
}

/* ------------------------------------------------------------------ rock crystal */

/** One great half-palmette, as the Fatimid cutters gave their ewers, opening from the lower corner: the longest lobe
 *  reaches up beside the words, and to both sides they grow shorter. Every lobe is ground hollow, so one side of it
 *  catches the light and the other lies in shade, and carries a row of drilled beads. */
function crystal() {
  const base = [34, 392];
  const lobes = [[-3, 452, -28], [-14, 492, -34], [-26.5, 506, -40], [-40, 492, -45], [-54, 448, -50], [-68.5, 384, -54], [-84, 306, -58], [-101, 222, -61]];
  const cut = ([dir, size, bend], k) => {
    const l = lobe({ from: add(base, at(20, dir)), dir, size, bend, curl: 1.7, wide: [0.105 + k * 0.006, 0.085 + k * 0.006], belly: 0.6 });
    const strip = (a, b, t0 = 0.03, t1 = 0.99) => draw([piece([...through(l(a), t0, t1, 6), ...back(through(l(b), t0, t1, 6))], true)]);
    const n = Math.round(4 + size / 90);
    const drill = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return grain(l(-0.34)(mix(0.52, 0.88, u)), f((2.4 + size * 0.0052) * mix(1, 0.4, u))); }).join('');
    const whole = draw([outline(l, 6)]);
    return `<path class='s' d='${whole}' transform='translate(5 4)'/><path class='b' d='${whole}'/><path class='c' d='${strip(0.98, 0.08)}'/><path class='d' d='${strip(-0.98, -0.66)}'/><path class='i' d='${draw([through(l(0.08), 0.03, 0.99, 6)])}'/><g class='h'>${drill}</g>`;
  };
  return svg([0, -40, 530, 440], `<style>.b{fill:url(#w);stroke:#f6f2e4;stroke-opacity:.8;stroke-width:1.2;stroke-linejoin:round}.s{fill:#0a2a20;fill-opacity:.42}.c{fill:url(#l)}.d{fill:#0a2a20;fill-opacity:.26}.i{fill:none;stroke:#f6f2e4;stroke-opacity:.5;stroke-width:.8}.h{fill:#fbf8ec;fill-opacity:.9}@media(max-width:480px){.b{stroke-width:2.2}.i{stroke-width:1.4}}</style>` +
    `<linearGradient id='w' gradientUnits='userSpaceOnUse' x1='60' y1='40' x2='420' y2='420'><stop stop-color='#3f8672'/><stop offset='.6' stop-color='#22594a'/><stop offset='1' stop-color='#194b3c'/></linearGradient><linearGradient id='l' gradientUnits='userSpaceOnUse' x1='470' y1='20' x2='60' y2='400'><stop stop-color='#f3f6ea' stop-opacity='.6'/><stop offset='1' stop-color='#cfe3d8' stop-opacity='.12'/></linearGradient>` +
    lobes.map(cut).join(''));
}

/* ------------------------------------------------------------------ a tent */

const quad = (a, b, c) => (t) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k]);
/** The roof of a great tent sweeps in from the upper left: seams from its peak, panels plain and figured in turn, and
 *  along the edge a band with points, pulled up between the ropes */
function tent() {
  const peak = [-150, -190];
  const ends = [[-70, 262], [92, 200], [232, 138], [352, 74], [456, 10], [548, -56]];
  const seams = ends.map((e) => quad(peak, [mix(peak[0], e[0], 0.42), mix(peak[1], e[1], 0.42) + 34], e));
  const between = (i, u) => (t) => { const [p, q] = [seams[i](t), seams[i + 1](t)]; return add(p, less(q, p), u); }; // a line down the panel
  const rim = (i, drop = 0) => { const [p, q] = [ends[i], ends[i + 1]]; const m = middle(p, q); const c = add(m, less(peak, m), 0.1); return (u) => add(quad(p, c, q)(u), [0, drop]); };
  const hang = [16, 31]; // the band below the edge: its lower line, and the points
  const parts = [];
  for (let i = ends.length - 2; i >= 0; i--) {
    const edge = through(rim(i), 0, 1, 2);
    const roof = piece([...through(seams[i], 0, 1, 2), ...edge, ...back(through(seams[i + 1], 0, 1, 2))], true);
    const figured = i % 2 === 1;
    // meet the rim: a point on the rim at u, seen from the peak
    const down = (u, t) => { const r = rim(i)(u); const g = between(i, u); const e = g(1); return add(g(t), less(r, e), t * t); };
    const figures = figured ? [0.95, 0.84, 0.73, 0.62, 0.52].map((t, k) => {
      const c = down(0.5, t - 0.045); const wide = len(less(down(0.72, t), down(0.28, t))) * 0.42; const long = len(less(down(0.5, t), down(0.5, t - 0.1)));
      const turn = Math.atan2(...less(down(0.5, t), down(0.5, t - 0.1)).reverse()) / deg - 90;
      return `<g transform='translate(${f(c[0])} ${f(c[1])})rotate(${f(turn)})'><path d='M0 ${f(-long * 0.5)}C${f(wide * 0.25)} ${f(-long * 0.2)} ${f(wide)} ${f(-long * 0.18)} ${f(wide)} 0S${f(wide * 0.25)} ${f(long * 0.2)} 0 ${f(long * 0.5)}C${f(-wide * 0.25)} ${f(long * 0.2)} ${f(-wide)} ${f(long * 0.18)} ${f(-wide)} 0S${f(-wide * 0.25)} ${f(-long * 0.2)} 0 ${f(-long * 0.5)}Z'/><path class='f' d='M0 ${f(-long * 0.3)}L${f(wide * 0.45)} 0L0 ${f(long * 0.3)}L${f(-wide * 0.45)} 0Z'/><circle class='s' r='${f(1 + wide * 0.07)}'/></g>`;
    }).join('') : '';
    const lines = (figured ? [0.12, 0.88] : [0.14, 0.38, 0.62, 0.86]).map((u) => draw([through((t) => down(u, t), 0.25, 1, 3)])).join('');
    const n = 7;
    const points = Array.from({ length: n }, (_, k) => { const [a, t, c] = [[k / n, 0], [(k + 0.5) / n, 1], [(k + 1) / n, 0]].map(([u, low]) => rim(i, hang[low])(u)); return [[a, add(a, [0, 7]), add(t, [-4, -5]), t], [t, add(t, [4, -5]), add(c, [0, 7]), c]]; }).flat();
    const tabs = draw([piece([...points, ...back(through(rim(i, hang[0]), 0, 1, 2))])]);
    const drops = Array.from({ length: n }, (_, k) => rim(i, hang[1] + 4)((k + 0.5) / n));
    const studs = Array.from({ length: 13 }, (_, k) => rim(i, hang[0] / 2)((k + 0.5) / 13));
    parts.push(`<path d='${draw([roof])}' fill='${figured ? '#0f382d' : LEAFGREEN}'/><path class='f' d='${lines}'/>${figures}` +
      `<path d='${draw([piece([...through(rim(i), 0, 1, 2), [rim(i)(1), rim(i)(1), rim(i, hang[0])(1), rim(i, hang[0])(1)], ...back(through(rim(i, hang[0]), 0, 1, 2))], true)])}' fill='#123f33'/><path d='${tabs}' fill='#123f33'/><g class='s'>${studs.map((p) => grain(p, 1.5)).join('')}${drops.map((p) => grain(p, 2.1)).join('')}</g>`);
  }
  // two ropes go down to their pegs
  const rope = (a, z) => `<path d='${poly([a, z])}'/><path d='${poly([add(z, [-5, -9]), add(z, [3, 12])])}' stroke-width='3'/>`;
  const ropes = rope(add(ends[1], [0, 20]), [176, 351]) + rope(add(ends[2], [0, 20]), [304, 345]);
  return svg([0, 0, 640, 365], `<style>.f{fill:none;stroke-width:.7}.s{fill:url(#g);stroke:none}@media(max-width:420px){.m{stroke-width:2.1}.f{stroke-width:1.1}}</style><defs>${sheen('g', 0, 0, 520, 300, ['light', 'middle', 'pale', 'middle', 'deep'])}</defs><g class='m' fill='none' stroke='url(#g)' stroke-width='1.3' stroke-linejoin='round' stroke-linecap='round'>${ropes}${parts.join('')}</g>`);
}

/* ------------------------------------------------------------------ a carved stair */

/** It climbs to the right edge: steps, a rail of turned wood above them, and below them star panels, as on a pulpit's side */
function stair() {
  const [tread, rise, n] = [44, 27, 12];
  const [x0, y0] = [150, 365];
  const at0 = (i) => [x0 + i * tread, y0 - i * rise];
  const slope = -rise / tread;
  const line = (x, off) => y0 + (x - x0) * slope + off;
  const right = 660;
  const steps = Array.from({ length: n }, (_, i) => { const [x, y] = at0(i); return `V${f(y - rise)}h${tread}`; }).join('');
  const nose = Array.from({ length: n }, (_, i) => { const [x, y] = at0(i); return `M${f(x - 3)} ${f(y - rise + 4)}h${tread}`; }).join('');
  // the rail
  const rail = 64;
  const spindles = [];
  for (let i = 0; i < n * 2; i++) {
    const x = x0 + 11 + i * (tread / 2);
    const foot = y0 - (Math.floor(i / 2) + 1) * rise;
    const top = line(x, -rise - rail + 14);
    if (top < -60) break;
    const m = (foot + top) / 2;
    const k = (foot - top) / 60;
    spindles.push(`<path d='M${f(x)} ${f(foot)}v-5m0 0c-4-2-4-7 0-9c4 2 4 7 0 9m0-9V${f(m + 7)}m0 0c-5.5-3-5.5-11 0-14c5.5 3 5.5 11 0 14m0-14V${f(top + 14)}m0 0c-4-2-4-7 0-9c4 2 4 7 0 9m0-9V${f(top)}'/>`);
  }
  const bar = (off) => poly([[x0 - 8, line(x0 - 8, off)], [right, line(right, off)]]);
  const post = `<path d='M${x0 - 26} 365V${f(line(x0, -rail - 20))}h20V365'/><path class='f' d='M${x0 - 22} 365V${f(line(x0, -rail - 14))}h12V365'/><path d='M${x0 - 29} ${f(line(x0, -rail - 20))}h26v-6h-26z'/><path d='M${x0 - 16} ${f(line(x0, -rail - 26))}c-3-2-11-7-11-16c0-9 8-12 11-22c3 10 11 13 11 22c0 9-8 14-11 16z'/><circle class='s' cx='${x0 - 16}' cy='${f(line(x0, -rail - 68))}' r='2.6'/>`;
  // the side below the steps
  const inner = [[x0 + 78, 372], [right + 4, line(right + 4, 40)], [right + 4, 372]];
  const { tiles } = decagons(27, 560, 330);
  const l = lattice(tiles.map((t) => t.map(([x, y]) => [x + 236, y + 62])).filter((t) => t.some(([x, y]) => x < right && y < 375 && y > line(x, 36))), 54, 5);
  const panels = l.stars.map((t) => (t.sides === 10 ? starOf(t, 0.62) : '')).join('');
  const kites = l.kites.map(({ v, pts }) => shrunk(pts, v, 0.6)).join('');
  const seeds = l.stars.filter((t) => t.sides === 10).map((t) => grain(t.middle, 3)).join('');
  const box = [0, -45, right, 410]; // high enough for the rail to leave at the right
  const body = `<clipPath id='c'><path d='${poly(inner, true)}'/></clipPath><defs>${straps('p', l)}</defs><g fill='none' stroke='#fff' stroke-width='1.3' stroke-linejoin='round'>` +
    `<g clip-path='url(#c)'><g class='f'><path d='${panels}' fill='#3a3a3a'/><path d='${kites}' fill='#202020'/></g><g fill='#fff' stroke='none'>${seeds}</g><g stroke-linejoin='miter'>${weave('p', 5.4, { edge: 1.1, gap: 2.2, body: '#4a4a4a' })}</g></g><path d='${poly(inner, true)}'/>` +
    `<path d='M${x0} 365${steps}'/><path class='f' d='${nose}'/><path d='${bar(14)}'/><path class='f' d='${bar(27)}'/>` +
    `${spindles.join('')}<path d='${bar(-rise - rail + 14)}${bar(-rise - rail)}'/><path class='f' d='${bar(-rise - rail + 4)}'/>${post}</g>`;
  return svg(box, `<style>.f,.f path{stroke-width:.8}.s{fill:#fff;stroke:none}</style>` + sheet(box, sheen('g', right, 0, 160, 365, ['light', 'middle', 'pale', 'middle', 'light', 'deep']), body, `<path d='M${x0} 365${steps}H${right}V365Z' fill='#103a2e' fill-opacity='.75'/>`));
}

export const files = { 'header-wheel': wheel(), 'header-bough': bough(), 'header-lattice': screen(), 'header-arcade': arcade(), 'header-colonnade': colonnade(), 'header-vine': vine(), 'header-keel': hood(), 'header-rosette': rosette(), 'header-roundel': medallions(), 'header-palmettes': stucco(), 'header-crystal': crystal(), 'header-tent': tent(), 'header-stair': stair() };

/* the vine's own tools, for the heads of stories (story-heads.mjs) */
export { add, at, deg, mix, spline, heading, stem, draw, moved, wire, sheen, split, winding, leaf, tendril, keel, shift, piece, poly, LEAFGREEN };
