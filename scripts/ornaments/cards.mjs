/**
 * The gold in highlight cards and short topics (styles/looks/cards.css). A drawing comes in from one side of its card,
 * dense at the edge, and is gone before the words.
 *
 *   filigree   a band of goldsmith's wire that runs in along the foot and winds round a boss at the right   figures
 *   marbling   a sheet of marbled paper (cards/marbling.mjs)                                                figures, by turns
 *   palmette   a carved half-palmette climbing out of the left edge; palmette-low: the same lying down      quote
 *   flap       the pointed flap of a book's binding, with the thong that ties the book                      quote, by turns
 *   star       a strapwork star in its ring; the lines of its straps run on and meet in a larger star       plaque
 *   thread     hangs from one numeral to the next, with its beads; the last one, thread-end, hangs free     steps
 *   sprigs     four low ones, running in along the foot of a panel                                          topics on cards
 *
 * They are shapes only (alpha): the gold behind them is the page's --gold-line.
 */
import { f, at, line, svg, beads, curves, turned } from './tools.mjs';
import { marbling } from './cards/marbling.mjs';

const RAD = Math.PI / 180;
const cos = (deg) => Math.cos(deg * RAD);
const tan = (deg) => Math.tan(deg * RAD);
const mix = (a, b, t) => a + (b - a) * t;
const range = (n, each) => Array.from({ length: n }, (_, i) => each(i));
const two = (n) => Math.round(n * 100) / 100;

/** A value that changes smoothly between keys [[place, value], …] */
const keyed = (keys) => (t) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [[a, from], [b, to]] = [keys[i], keys[i + 1]];
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return mix(from, to, k * k * (3 - 2 * k));
};

/* ------------------------------------------------------------------ on paper */

const sheet = (box, body) => svg(box, `<g fill='none' stroke='#000' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'>${body}</g>`);
const path = (list, width) => `<path d='${curves(list)}'${width ? ` stroke-width='${width}'` : ''}/>`;
const lines = (list, width) => `<path d='${list.map((pts) => line(pts)).join('')}'${width ? ` stroke-width='${width}'` : ''}/>`;
const wash = (list, how = 0.07) => `<path d='${curves(list)}' fill='#000' fill-opacity='${how}' stroke='none'/>`;
const ring = ([x, y], r, width) => `<circle${x || y ? ` cx='${f(x)}' cy='${f(y)}'` : ''} r='${two(r)}'${width ? ` stroke-width='${width}'` : ''}/>`;
/** grains of gold: [place, radius] */
const grains = (list) => `<g fill='#000' stroke='none'>${list.map(([[x, y], r]) => `<circle cx='${f(x)}' cy='${f(y)}' r='${two(r)}'/>`).join('')}</g>`;
/** a shape through bezier points: x, y, then six numbers for every curve */
const shape = ([x, y, ...by], close) => ({ start: [x, y], close, by: range(by.length / 6, (i) => by.slice(i * 6, i * 6 + 6)) });

/** A smooth curve through a moving point p(t), with a node at each of `places` */
function through(p, places, close) {
  const slope = (t) => { const [a, b] = [p(t - 1e-2), p(t + 1e-2)]; return [(b[0] - a[0]) * 50, (b[1] - a[1]) * 50]; };
  return {
    start: p(places[0]),
    close,
    by: places.slice(1).map((b, i) => {
      const a = places[i];
      const k = (b - a) / 3;
      const [pa, pb, u, v] = [p(a), p(b), slope(a), slope(b)];
      return [pa[0] + u[0] * k, pa[1] + u[1] * k, pb[0] - v[0] * k, pb[1] - v[1] * k, ...pb];
    }),
  };
}
/** one line round two curves, the second drawn backwards */
const around = (a, b) => ({ start: a.start, close: true, by: [...a.by, [...a.by[a.by.length - 1].slice(4), ...b.start, ...b.start], ...b.by] });

/* ------------------------------------------------------------------ bent wire */

/**
 * A wire laid from a place in a direction (degrees, clockwise), bent as a hand would: [turn, first radius, last radius],
 * where a first radius of Infinity begins straight. at(s, out) is the place s along it and so far to its right.
 */
function wire(x, y, heading, bends) {
  const steps = [[0, x, y, heading * RAD]];
  for (const [turn, r0, r1 = r0] of bends) {
    const n = Math.max(6, Math.ceil(Math.abs(turn) * 1.5));
    for (let i = 0; i < n; i++) {
      const [s, px, py, a] = steps[steps.length - 1];
      const bend = ((turn * RAD) / n) * (r0 === Infinity ? (2 * i + 1) / n : 1);
      const go = r0 === Infinity ? (2 * r1 * Math.abs(turn * RAD)) / n : mix(r0, r1, (i + 0.5) / n) * Math.abs(bend);
      steps.push([s + go, px + Math.cos(a + bend / 2) * go, py + Math.sin(a + bend / 2) * go, a + bend]);
    }
  }
  const length = steps[steps.length - 1][0];
  const near = (s) => {
    const want = Math.min(length - 1e-6, Math.max(0, s));
    let [lo, hi] = [0, steps.length - 1];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (steps[mid][0] <= want) lo = mid; else hi = mid; }
    const t = (want - steps[lo][0]) / (steps[hi][0] - steps[lo][0]);
    return steps[lo].map((v, i) => mix(v, steps[hi][i], t));
  };
  return {
    length,
    at: (s, out = 0) => { const [, px, py, a] = near(s); return [px - Math.sin(a) * out, py + Math.cos(a) * out]; },
    heading: (s) => near(s)[3] / RAD,
  };
}
const endOf = (w) => w.at(w.length);

/** Places along a wire for the nodes of a curve: one for every `per` degrees it turns, and one at least every `max` */
function nodes(w, from = 0, to = w.length, per = 45, max = 90) {
  const n = Math.max(60, Math.round((to - from) / 1.5));
  const s = (i) => mix(from, to, i / n);
  const load = [0];
  for (let i = 1; i <= n; i++) load.push(load[i - 1] + Math.max(Math.abs(w.heading(s(i)) - w.heading(s(i - 1))) / per, (to - from) / n / max));
  const parts = Math.max(1, Math.round(load[n] + 0.25));
  return range(parts + 1, (k) => {
    const want = (load[n] * k) / parts;
    const i = load.findIndex((v) => v >= want - 1e-9);
    return i < 1 ? from : s(i - 1 + (want - load[i - 1]) / (load[i] - load[i - 1]));
  });
}
/** a stretch of a wire, or of a line that runs beside it at a distance out(s) */
const run = (w, from = 0, to = w.length, out = () => 0, per = 45, max = 90) => through((s) => w.at(s, out(s)), nodes(w, from, to, per, max));

/** A small leaf on a wire: its length and half its width, leaning so many degrees away from the wire */
function blade(w, s, lean, long, wide) {
  const P = (r, o) => { const [x, y] = w.at(s); const [u, v] = at(r, w.heading(s) + lean); const [p, q] = at(o, w.heading(s) + lean + 90); return [x + u + p, y + v + q]; };
  return shape([...P(0, 0), ...P(long * 0.2, -wide), ...P(long * 0.7, -wide), ...P(long, 0), ...P(long * 0.65, wide), ...P(long * 0.25, wide), ...P(0, 0)], true);
}

/* ------------------------------------------------------------------ filigree */

/** A scroll with a curl at both ends, in a cell of height 2: place(t) for t from -1 to 1 */
function scroll(steep, bends) {
  const half = wire(0, 0, 0, bends);
  const eye = endOf(half);
  const turn = steep * RAD - Math.atan2(eye[1], eye[0]);
  const spin = ([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  const all = range(500, (i) => spin(half.at((half.length * i) / 499)));
  const high = Math.max(...all.map((p) => Math.abs(p[1])));
  const places = nodes(half, 0, half.length, 92, 1e9).map((s) => s / half.length);
  return {
    wide: (2 * Math.max(...all.map((p) => Math.abs(p[0])))) / high,
    nodes: [...places.slice(1).reverse().map((t) => -t), ...places],
    place: (t) => spin(half.at(Math.abs(t) * half.length)).map((v) => (Math.sign(t) * v) / high),
  };
}

function filigree() {
  const beyond = 168; // so much of it lies outside the card's right edge
  const w = wire(-690 + beyond, -36, 78, [[-430, 5, 15], [-14, 2350, 1250], [-625, 108, 36]]);
  const L = w.length;
  const width = keyed([[0, 0.9], [0.1, 1.7], [0.2, 3.2], [0.4, 9], [0.6, 17], [0.78, 14.5], [0.92, 6.5], [1, 0.5]]);
  const half = (s) => width(s / L); // half the band's width
  const rails = [1, -1].map((side) => run(w, 0, L, (s) => side * half(s), 42, 80));
  const back = { ...w, at: (s, out) => w.at(L - s, -out), heading: (s) => w.heading(L - s) };
  const band = around(rails[0], run(back, 0, L, (s) => half(L - s), 42, 80));

  // scrolls between the rails, as large as the band is wide there, and grains where that is too narrow for them
  const S = scroll(58, [[50, Infinity, 0.5], [450, 0.5, 0.17]]);
  const scrolls = [];
  const grain = [];
  for (let s = L * 0.33; s < L * 0.93; ) {
    const fit = (place) => half(place) - 2.3;
    const step = fit(s + (fit(s) * S.wide) / 2) * S.wide * 1.05 + 1;
    const mid = s + step / 2;
    const k = fit(mid);
    scrolls.push(through((t) => { const [x, y] = S.place(t); return w.at(mid + x * k, y * k); }, S.nodes));
    if (k > 3) for (const side of [-1, 1]) grain.push([w.at(s, side * (half(s) - 2.4 - k * 0.12)), 0.6 + k * 0.05]);
    s += step;
  }
  for (let s = L * 0.33 - 4, r = 1.7; s > L * 0.15; s -= 2 + r * 3.4, r *= 0.962) grain.push([w.at(s), r]);
  for (let s = L * 0.36; s < L * 0.79; s += 5.2) grain.push([w.at(s, half(s) + 4.6), 0.55 + 0.75 * Math.sin(Math.PI * (s / L - 0.36) / 0.43) ** 0.6]);

  // the boss the band winds round
  const boss = w.at(L, -36);
  const petals = range(8, (i) => {
    const P = (r, a) => at(r, 45 * i + 11 + a, ...boss);
    grain.push([P(19, 0), 1.6], [P(29.5, 22.5), 1.3]);
    return shape([...P(9, 0), ...P(14, -30), ...P(22.5, -25), ...P(25, 0), ...P(22.5, 25), ...P(14, 30), ...P(9, 0)]);
  });

  // wires that spring up from the band as it thins, each with smaller ones on it
  const sprigs = [];
  const sprig = (place, size, small = []) => {
    const a = wire(...w.at(place, -half(place)), w.heading(place) + 184, [[40, size * 5, size * 1.5], [150, size * 1.5, size], [300, size, size * 0.3]]);
    sprigs.push(run(a, 0, a.length, undefined, 60));
    grain.push([endOf(a), size * 0.09 + 0.7]);
    for (const [where, k] of small) {
      const b = wire(...a.at(a.length * where), a.heading(a.length * where) - 12, [[-330, size * k, size * k * 0.26]]);
      sprigs.push(run(b, 0, b.length, undefined, 80));
      grain.push([endOf(b), size * k * 0.1 + 0.5]);
    }
  };
  sprig(L * 0.262, 19, [[0.2, 0.34], [0.36, 0.3]]);
  sprig(L * 0.186, 12, [[0.24, 0.36]]);
  sprig(L * 0.128, 7);

  return sheet([-560, -330, 560, 330], wash([band], 0.08) + path(rails) + path(scrolls, 0.9) + path(sprigs, 1.1) + path(petals, 1) + ring(boss, 35) + ring(boss, 6) + grains([...grain, [boss, 2.6], [w.at(0), 2]]));
}

/* ------------------------------------------------------------------ half-palmettes */

/** a moving point on joined bezier curves, one unit of t for each, every place carried over by `to` */
const cubics = (list, to) => (t) => {
  const i = Math.min(list.length - 1, Math.max(0, Math.floor(t)));
  const u = t - i;
  const m = 1 - u;
  return to([0, 1].map((k) => m * m * m * list[i][0][k] + 3 * m * m * u * list[i][1][k] + 3 * m * u * u * list[i][2][k] + u * u * u * list[i][3][k]));
};
const trace = (p, from, to, n = 200) => range(n + 1, (i) => p(mix(from, to, i / n)));
const inside = ([x, y], shape) => shape.reduce((yes, [ax, ay], i) => {
  const [bx, by] = shape[(i || shape.length) - 1];
  return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !yes : yes;
}, false);
/** a curve from a to b with a node at every half of t, so that the corners between its pieces stay corners */
function piece(p, a, b) {
  const at2 = [a, ...range(Math.ceil(b * 2) + 1, (i) => i / 2).filter((t) => t > a + 0.06 && t < b - 0.06), b];
  const e = 1e-4;
  const slope = (t, back) => { const [u, v] = [p(t - (back ? e : 0)), p(t + (back ? 0 : e))]; return [(v[0] - u[0]) / e, (v[1] - u[1]) / e]; };
  return {
    start: p(a + 1e-7),
    by: at2.slice(1).map((t1, i) => {
      const t0 = at2[i] + 1e-6;
      const k = (t1 - t0) / 3;
      const [q0, q1, u, v] = [p(t0), p(t1 - 1e-6), slope(t0), slope(t1 - 1e-6, true)];
      return [q0[0] + u[0] * k, q0[1] + u[1] * k, q1[0] - v[0] * k, q1[1] - v[1] * k, ...q1];
    }),
  };
}
/** the pieces of a curve that none of the shapes in front of it hides */
function seen(p, from, to, front) {
  const free = (t) => front.every((s) => !inside(p(t), s));
  const edge = (a, b) => { const is = free(a); for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (free(m) === is) a = m; else b = m; } return (a + b) / 2; };
  const n = 400;
  const parts = [];
  let start = free(from) ? from : null;
  for (let i = 1; i <= n; i++) {
    const [a, b] = [mix(from, to, (i - 1) / n), mix(from, to, i / n)];
    if (free(b) && start === null) start = edge(a, b);
    if (!free(b) && start !== null) { parts.push([start, edge(a, b)]); start = null; }
  }
  if (start !== null) parts.push([start, to]);
  return parts.filter(([a, b]) => b - a > (to - from) * 0.004).map(([a, b]) => piece(p, a, b));
}

/**
 * Half a palmette on a wire, on its left: `lobes` are their heights from the foot to the tip, `notch` the height of
 * the notches between them at both ends, `rib` half the wire's width along it. Each lobe lies over the one before;
 * `front` are shapes that lie over all of it.
 */
function palm(w, lobes, { from = 0.02, to = 0.68, notch = [20, 7], flutes = 3, rib }, front) {
  const L = w.length;
  const n = lobes.length;
  const leaf = ([s, high]) => w.at(s, -high);
  const notches = range(n + 1, (i) => [L * mix(from, to, (i / n) ** 0.96), mix(...notch, (i / n) ** 1.3)]);
  const each = lobes.map((high, i) => {
    const [[a, low], [b, next]] = [notches[i], notches[i + 1]];
    const wide = b - a;
    const foot = [a - wide * (i ? 0.62 : 0.05), rib(Math.max(0, a - wide * 0.6) / L)];
    const belly = [a - wide * 0.02, low + high * 0.36];
    const tip = [a + wide * 0.98, low + high];
    const edge = cubics([
      [foot, [a - wide * (i ? 0.36 : 0.04), foot[1] + 1.5], [a - wide * 0.1, low + high * 0.02], belly],
      [belly, [a + wide * 0.05, low + high * 0.62], [a + wide * 0.36, tip[1] + high * 0.05], tip],
      [tip, [b + wide * 0.44, tip[1] - high * 0.06], [b + wide * 0.42, next + high * 0.34], [b + wide * 0.05, next * 0.55]],
    ], leaf);
    return { high, wide, a, b, low, edge, body: [...trace(edge, 0, 3, 240), leaf([b, 0]), leaf([a, 0])] };
  });
  const over = (i) => [...each.slice(i + 1, i + 2).map((l) => l.body), ...front];
  const both = [1, -1].map((side) => (t) => w.at(t, side * rib(t / L)));
  const places = nodes(w, 0, L, 42, 70);
  const along = (t) => { const i = Math.min(places.length - 2, Math.max(0, Math.floor(t))); return mix(places[i], places[i + 1], t - i); };
  return {
    body: [...trace(both[0], 0, L), ...trace(both[1], L, 0)],
    stem: both.flatMap((side) => seen((t) => side(along(t)), 0, places.length - 1, front)),
    edges: each.flatMap((l, i) => seen(l.edge, 0, 3, over(i))),
    wash: each.map((l) => around(piece(l.edge, 0, 3), through((t) => leaf([mix(l.b, l.a, t), 0]), [0, 0.5, 1]))),
    flutes: each.flatMap(({ high, wide, a, low }, i) => range(flutes, (j) => (j + 1) / (flutes + 1)).flatMap((k) => {
      const root = [a + wide * (k * 0.55 - 0.5), rib(Math.max(0, a - wide * 0.4) / L) + 1];
      const end = [a + wide * (0.2 + k * 0.86), low + high * (0.9 - 0.75 * Math.abs(k - 0.42) ** 1.6)];
      return seen(cubics([[root, [a + wide * (k * 0.55 - 0.14), low * 0.35], [a + wide * (k * 0.62 - 0.04), low + high * 0.34], end]], leaf), 0.04, 0.94, over(i));
    })),
    // a drilled hole outside, where a lobe goes under the next
    holes: each.slice(0, -1).map(({ high, edge }, i) => {
      const under = seen(edge, 1.6, 3, over(i).slice(0, 1))[0].by;
      const [x, y] = under[under.length - 1].slice(4);
      const [cx, cy] = w.at(notches[i + 1][0]);
      const k = (2.6 + high * 0.1) / Math.hypot(x - cx, y - cy);
      return [[x + (x - cx) * k, y + (y - cy) * k], 0.9 + high * 0.026];
    }),
  };
}
/** Several from one root, the first in front of the others: [wire, lobes, how, size of the bead at its end] */
function spray(list) {
  const all = [];
  for (const [w, lobes, how] of list) all.push(palm(w, lobes, how, all.slice(0, 1).map((p) => p.body)));
  const every = (part) => all.flatMap((p) => p[part]);
  return wash(every('wash')) + path(every('edges'), 1.3) + path(every('flutes'), 0.8) + path(every('stem')) + grains([...list.map(([w, , , size]) => [endOf(w), size]), ...every('holes')]);
}
const branch = (w, part, lean, bends) => wire(...w.at(w.length * part), w.heading(w.length * part) + lean, bends);

function palmette() {
  // up from the foot along the left edge, over to the right, and in on itself
  const w = wire(58, 312, -97, [[18, 560, 330], [84, 150, 92], [104, 74, 44], [250, 38, 12]]);
  return sheet([0, 0, 400, 300], spray([
    [w, [44, 58, 62, 57, 47, 35, 23], { rib: keyed([[0, 5], [0.4, 3.4], [0.75, 1.9], [1, 0.7]]) }, 3],
    // a smaller one inside it, and a third that runs along the foot towards the words
    [branch(w, 0.085, 12, [[34, 170, 110], [80, 66, 44], [110, 36, 22], [240, 18, 6]]), [17, 23, 24, 21, 15, 10], { from: 0.2, to: 0.74, notch: [8, 3], flutes: 2, rib: keyed([[0, 2.4], [0.6, 1.5], [1, 0.6]]) }, 1.9],
    [branch(w, 0.02, 34, [[62, 74, 120], [14, 500, 260], [-34, 160, 120], [60, 90, 44], [250, 15, 4]]), [13, 16, 17, 16, 14, 11, 8], { from: 0.16, to: 0.8, notch: [5, 2], flutes: 1, rib: keyed([[0, 2.2], [0.6, 1.3], [1, 0.5]]) }, 1.4],
  ]));
}
function palmetteLow() {
  const w = wire(34, 200, -86, [[22, 270, 176], [82, 88, 55], [104, 43, 26], [250, 22, 8]]);
  return sheet([0, 34, 336, 160], spray([
    [w, [30, 38, 40, 36, 29, 21, 14], { notch: [13, 5], rib: keyed([[0, 3.8], [0.4, 2.6], [0.75, 1.6], [1, 0.6]]) }, 2.4],
    [branch(w, 0.035, 34, [[52, 60, 100], [11, 480, 240], [-36, 160, 120], [58, 90, 44], [250, 14, 4]]), [15, 19, 20, 19, 16, 12, 9], { from: 0.16, to: 0.8, notch: [5, 2], flutes: 2, rib: keyed([[0, 2.2], [0.6, 1.3], [1, 0.5]]) }, 1.5],
  ]));
}

/** Four low sprigs that run in along the foot of a panel, below each other, 60 to each */
function sprigs() {
  const curl = (w, part, side, size, turn = 330) => wire(...w.at(w.length * part), w.heading(w.length * part) + side * 14, [[side * turn, size, size * 0.26]]);
  const twig = (w, bends, leaves, grain, stem = 1.2) =>
    path([run(w, 0, w.length, undefined, 45), ...bends.map((b) => run(b, 0, b.length, undefined, 70))], stem) + path(leaves, 1) + grains([[endOf(w), 1.9], ...bends.map((b) => [endOf(b), 1.4]), ...grain]);

  const leaf = spray([[wire(-12, 51, -24, [[31, 124, 330], [-25, 330, 130], [66, 50, 26], [250, 9, 3.2]]), [13, 17, 18, 17, 14, 11, 8], { from: 0.08, to: 0.8, notch: [4, 2], flutes: 1, rib: keyed([[0, 2.2], [0.6, 1.3], [1, 0.5]]) }, 1.5]]);

  const vine = wire(-6, 35, 28, [[-66, 74, 62], [68, 60, 50], [-66, 48, 40], [62, 38, 32], [-50, 30, 24], [300, 11, 3.4]]);
  const V = (part, ...how) => blade(vine, vine.length * part, ...how);
  const vineSprig = twig(vine, [curl(vine, 0.2, -1, 9), curl(vine, 0.45, 1, 7.5), curl(vine, 0.66, -1, 6)], [V(0.12, 48, 20, 5), V(0.33, -52, 19, 4.8), V(0.38, 44, 14, 3.6), V(0.57, -50, 16, 4.2), V(0.62, 46, 12, 3.2), V(0.77, 50, 12, 3.2)], []);

  const olive = wire(-8, 50, -21, [[25, 210, 330], [-12, 420, 420], [12, 330, 200]]);
  const O = (part, ...how) => blade(olive, olive.length * part, ...how);
  const fruit = [[0.235, -1], [0.365, 1], [0.5, -1]].map(([part, side]) => wire(...olive.at(olive.length * part), olive.heading(olive.length * part) + side * 62, [[-side * 24, 26, 20]]));
  const oliveSprig = path([run(olive), ...fruit.map((b) => run(b))], 1.2) +
    path([...range(8, (i) => O(0.07 + i * 0.117, i % 2 ? 36 : -36, 30 - i * 1.5, 5 - i * 0.25)), O(0.995, 0, 19, 3.4)], 1) + grains(fruit.map((b, i) => [endOf(b), 3.2 - i * 0.4]));

  const thin = wire(-10, 47, 3, [[-5, 1500, 1500], [-13, 400, 200], [-300, 10, 3.2]]);
  const wireSprig = twig(thin, [curl(thin, 0.19, -1, 17), curl(thin, 0.38, -1, 13), curl(thin, 0.54, -1, 9.8), curl(thin, 0.67, -1, 7.2), curl(thin, 0.77, -1, 5.2)], [], range(30, (i) => [thin.at(10 + i * 6 - i * i * 0.04, 5), 1.6 - i * 0.037]));

  return sheet([0, 0, 280, 240], [leaf, vineSprig, oliveSprig, wireSprig].map((sprig, i) => `<g transform='translate(0 ${60 * i})'>${sprig}</g>`).join(''));
}

/* ------------------------------------------------------------------ the flap of a binding */

/** Two strands wound round each other along place(along, out): half a turn takes `step`; every second crossing one goes under */
function twist(place, from, n, step, high, gap) {
  const strand = (k) => {
    const cuts = range(n - 1, (i) => i + 1).filter((i) => (i % 2 === 0) === k > 0);
    const ends = [0, ...cuts.flatMap((i) => [i - gap / step, i + gap / step]), n];
    return range(ends.length / 2, (i) => {
      const [a, b] = [ends[2 * i], ends[2 * i + 1]];
      const places = [a, ...range(2 * n + 1, (q) => q / 2).filter((q) => q > a + 0.1 && q < b - 0.1), b];
      return through((t) => place(from + t * step, k * high * Math.sin(Math.PI * t)), places);
    });
  };
  return [...strand(1), ...strand(-1)];
}

function flap() {
  const point = [306, 150];
  const lean = 30.4; // how steeply its two edges rise from the point
  const [c, s] = [cos(lean), Math.sin(lean * RAD)];
  /** a place at the upper edge: so far from the point, so far inside */
  const edge = (along, inwards) => [point[0] - c * along - s * inwards, point[1] - s * along + c * inwards];
  const corner = (inwards) => (inwards * c) / s; // there a line at that distance meets its mirror image
  const far = 375; // beyond the left edge of the card
  const mirror = ([x, y]) => [x, 2 * point[1] - y];
  const twice = (list) => [...list, ...list.map(({ start, close, by }) => ({ start: mirror(start), close, by: by.map((p) => [0, 2, 4].flatMap((i) => mirror(p.slice(i, i + 2)))) }))];
  const grain = [];
  const pair = (place, size) => grain.push([place, size], [mirror(place), size]);

  const angle = (inwards) => [edge(far, inwards), edge(corner(inwards), inwards), mirror(edge(far, inwards))];
  const border = [[0, 1.4], [4.5, 0.8], [23.5, 0.8], [28, 1.2]].map(([inwards, width]) => lines([angle(inwards)], width)).join('');
  const first = corner(14) + 9;
  const cord = twice(twist((along, out) => edge(along, 14 + out), first, 22, 15.6, 4.6, 1.9));
  for (let i = 0; i < 21; i++) pair(edge(first + 15.6 * (i + 0.5), 14), 1.25);
  const stamps = [];
  for (let along = corner(35.5) + 30; along < far - 20; along += 11.5) stamps.push(edge(along, 35.5), mirror(edge(along, 35.5)));

  // the roundel: two cords of four loops each, laid through each other
  const O = [74, 150];
  const loops = [0, 1].flatMap((k) => [2.2, -2.2].flatMap((side) => {
    const place = (t) => at(34 + 13.5 * cos(1440 * t + 180 * k) + side, 360 * t, ...O);
    return range(4, (i) => { const a = (2 * i + k) / 8 + 1 / 16 + 0.0125; return through(place, range(9, (q) => a + (0.225 * q) / 8)); });
  }));
  const scallops = range(16, (i) => { const [a, b] = [at(55, i * 22.5, ...O), at(55, (i + 1) * 22.5, ...O)]; grain.push([at(56.5, i * 22.5 + 11.25, ...O), 1.5]); return `M${f(a[0])} ${f(a[1])}A12.5 12.5 0 0 1 ${f(b[0])} ${f(b[1])}`; }).join('');
  const petals = range(8, (i) => { const P = (r, a) => at(r, i * 45 + 22.5 + a, ...O); return shape([...P(5, 0), ...P(9, -28), ...P(15, -24), ...P(18, 0), ...P(15, 24), ...P(9, 28), ...P(5, 0)], true); });
  grain.push([O, 2.6]);

  // three leaves towards the point
  const leaves = [
    shape([143, 150, 155, 137, 184, 136, 219, 150, 184, 164, 155, 163, 143, 150], true),
    ...twice([shape([139, 147, 140, 134, 150, 121, 174, 119, 172, 130, 162, 139, 149.5, 142])]),
  ];
  const veins = [shape([152, 150, 168, 150, 186, 150, 203, 150]), ...twice([shape([145, 141, 148, 132, 155, 126, 164, 123])])];
  pair([181, 126], 1.7);
  // above and below the roundel a stem with leaves that rolls up
  const stem = wire(-6, 92, -58, [[64, 62, 46], [360, 19, 6]]);
  const blades = [[0.13, -42, 19, 4.6], [0.34, -50, 17, 4.2], [0.27, 58, 15, 3.8], [0.56, -62, 11, 3]].map(([part, ...how]) => blade(stem, stem.length * part, ...how));
  pair(endOf(stem), 2.6);

  // the thong, two lines from the point that hang to the foot on the right
  const thong = wire(...point, 8, [[66, 34, 60], [6, 160, 160], [-92, 40, 34], [-52, 40, 13], [-200, 9, 4]]);
  grain.push([endOf(thong), 2.4], [[edge(corner(14), 14)[0], 150], 1.6]);

  return sheet([0, -32, 420, 364],
    `<path d='${line(angle(0), true)}' fill='#000' fill-opacity='.045' stroke='none'/>` + border + path(cord, 1.1) +
      `<path d='${stamps.map(([x, y]) => `M${f(x - 1.8)} ${f(y)}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0`).join('')}' stroke-width='.8'/>` +
      path(loops, 1) + `<path d='${scallops}'/>` + ring(O, 52, 0.9) + path(petals, 0.9) + path([...leaves, ...twice([run(stem, 0, stem.length, undefined, 50)])], 1.1) + path([...veins, ...twice(blades)], 0.9) +
      path([1.5, -1.5].map((side) => run(thong, 0, thong.length, (along) => side * (1 - (0.6 * along) / thong.length), 45, 60))) +
      ring([edge(corner(14), 14)[0], 150], 5) + ring([point[0] + 1, 150], 3.4) + grains(grain));
}

/* ------------------------------------------------------------------ the star of the plaque */

/** One strap of a star of n points that joins each to the k-th after it: two edges, open where it goes under another */
function strap(n, k, distance, half, gap) {
  return [half, -half].flatMap((side) => {
    const x = distance + side;
    const end = x * tan((180 * k) / n);
    const others = range(2 * k - 1, (i) => i + 1 - k).filter(Boolean);
    const cuts = others.filter((_, i) => i % 2 === 0).flatMap((j) => {
      const turn = (360 * j) / n;
      return [half + gap, -half - gap].map((e) => (distance + e - x * cos(turn)) / Math.sin(turn * RAD)).sort((a, b) => a - b);
    });
    const ends = [-end, ...cuts, end];
    return range(ends.length / 2, (i) => [[x, ends[2 * i]], [x, ends[2 * i + 1]]]);
  });
}

function star() {
  const n = 10;
  const half = 6.5; // half the width of a strap
  const distance = 206 * cos(54) - half; // of a strap from the middle, so that the points are 206 from it
  const outer = distance / cos(72); // where the straps meet again, outside the ring
  const c = (distance + half) / cos(36); // the crossing under the leaf between two points
  const both = (pts) => [shape(pts), shape(pts.map((v, i) => (i % 2 ? -v : v)))];
  const petal = (a, b, wide) => shape([a, 0, mix(a, b, 0.3), -wide, mix(a, b, 0.72), -wide, b, 0, mix(a, b, 0.72), wide, mix(a, b, 0.3), wide, a, 0], true);
  const out = Math.sqrt(230 ** 2 - distance ** 2);
  const tenth =
    lines(strap(n, 3, distance, half, 2)) +
    path([
      shape([c + 12, 0, c + 20, -10, c + 36, -11, c + 56, 0, c + 36, 11, c + 20, 10, c + 12, 0], true),
      ...both([c + 10, -2.5, c + 13, -16, c + 27, -27, c + 51, -29, c + 46, -16, c + 32, -8, c + 15.5, -5]),
      ...both([c + 7, -1.5, c + 11, -14, c + 21, -29, c + 35, -37, c + 44, -42, c + 53, -40, c + 50.5, -34.5, c + 48.5, -30.5, c + 42.5, -32, c + 44, -36]),
      petal(31, 92, 14),
    ], 1) +
    path([shape([c + 18, 0, c + 28, 0, c + 36, 0, c + 43, 0]), ...both([c + 17, -9, c + 21, -16, c + 30, -22, c + 41, -25]), shape([44, 0, 56, 0, 66, 0, 78, 0])], 0.8) +
    `<g transform='rotate(18)'>${path([shape([31, 0, 46, 0, 58, 0, 71, 0]), petal(71, 95, 5)], 0.9)}</g>` +
    lines([[[distance, out], [distance, distance * tan(72)]], [[distance, -out], [distance, -distance * tan(72)]]], 0.8) +
    grains([[at(152, 18), 4], [at(163, 18), 2], [[outer, 0], 2.4]]);
  const rings = [[230, 1.2], [214, 1.2], [102, 0.9], [27, 1.1], [9, 1.1], [outer, 0.7]].map(([r, width]) => ring([0, 0], r, width)).join('');
  return sheet([-380, -380, 760, 760], `<defs><g id='s'>${tenth}</g></defs>${turned(n, 's')}${rings}${beads(222, 100, 3.4)}${beads(18, 20, 3)}`);
}

/* ------------------------------------------------------------------ the thread of the steps */

/** Stretched to the gap between two numerals; its beads, which must not be, are a drawing of their own */
const thread = () => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 40' preserveAspectRatio='none'><path d='M0 3C22 30 34 36 50 36S78 30 100 3' fill='none' stroke='#000' stroke-width='1.2' vector-effect='non-scaling-stroke'/></svg>`;
const BEADS = [-2, -1, 0, 1, 2].map((i) => [i, [3.5, 2.2, 1.4][Math.abs(i)]]);
const threadBeads = () => svg([-24, -8, 48, 16], grains(BEADS.map(([i, r]) => [[8.6 * i, -0.45 * i * i], r])));

/** It hangs, loops once and ends in a curl */
function threadEnd() {
  const w = wire(2, 52, 25, [[-50, 300, 130], [-350, 27, 19], [50, 70, 80], [-38, 150, 90], [52, 84, 40], [335, 17, 5]]);
  const L = w.length;
  // the loop comes back to within a hair of an earlier place: there it goes under
  const pts = range(701, (i) => w.at((L * i) / 700));
  let under = [Infinity];
  pts.forEach((p, i) => pts.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (j > i + 60 && j < 560 && d < under[0]) under = [d, (L * j) / 700]; }));
  return sheet([0, 0, 380, 136],
    path([run(w, 0, under[1] - 4, undefined, 50), run(w, under[1] + 4, L, undefined, 50)], 0.9) +
      path([blade(w, L * 0.665, -46, 17, 4.2), blade(w, L * 0.705, 44, 15, 3.8), blade(w, L * 0.755, -48, 12.5, 3.3)], 0.8) +
      grains([...BEADS.map(([i, r]) => [w.at(L * 0.185 + 8.6 * i), r]), [endOf(w), 2.6]]));
}

export const variables = { 'orn-thread': thread(), 'orn-thread-beads': threadBeads(), 'orn-thread-end': threadEnd() };
export const files = { 'card-filigree': filigree(), 'card-marbling': marbling(), 'card-palmette': palmette(), 'card-palmette-low': palmetteLow(), 'card-flap': flap(), 'card-star': star(), 'topic-sprigs': sprigs() };
