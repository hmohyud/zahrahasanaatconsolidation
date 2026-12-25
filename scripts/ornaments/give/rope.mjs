/**
 * Many hands make one rope. It comes in beside the title, laid of seven strands, each worked in its own way.
 * Where its binding ends it opens, and every strand runs to a line of the list below.
 */
import { f } from '../tools.mjs';
import { band, between, clamp, cut, dots, ease, joined, lines, shapes, shoot, trace, WASH } from './tools.mjs';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const back = (at) => (t) => at(-t);

/* ------------------------------------------------------------------ what the strands are worked with */

/** `at(s, x)`: the place `s` along a strand and `x` across it, from -1 to 1. `wide(s)`: how wide it is there, and `w` at its widest.
 *  A work is made of soft lines, of straight ones, through points, and of beads, [place, radius] */
const every = (a, b, by, draw) => {
  const n = Math.max(1, Math.round((b - a) / Math.max(by, 3.4))); // closer than that they would run together
  return range(n).map((i) => draw(between(a, b, (i + 0.5) / n), (b - a) / n));
};
const along = (at, x, a, b) => trace((s) => at(s, x), a, b, Math.max(2, Math.ceil((b - a) / 45)));
const beads = (at, wide, a, b, by, size) => every(a, b, by, (s) => [at(s, 0), Math.round(size * wide(s) * 2) / 2]);
const WORKS = [
  // laid
  (at, wide, a, b) => ({ soft: [[-0.6, 0, 0.8], [-0.2, 0.14, 1], [0.2, 0.04, 0.9], [0.6, 0.18, 0.96]].map(([x, u, v]) => along(at, x, between(a, b, u), between(a, b, v))) }),
  // beaded
  (at, wide, a, b, w) => ({ soft: [-0.64, 0.64].map((x) => along(at, x, a, b)), beads: beads(at, wide, a, b, w * 0.46, 0.15) }),
  // wound
  (at, wide, a, b, w) => ({ straight: every(a, b, w * 0.25, (s) => [at(s - w * 0.2, -0.84), at(s + w * 0.2, 0.84)]) }),
  // leaved
  (at, wide, a, b, w) => ({ soft: [along(at, 0, a, b), ...every(a, b, w * 0.44, (s, by) => [-1, 1].map((k) => trace((t) => at(s + (t - 0.5) * by * 1.5, k * 0.74 * Math.sin(t * Math.PI * 0.72)), 0, 1, 1))).flat()] }),
  // plaited
  (at, wide, a, b, w) => ({ straight: every(a, b, w * 0.29, (s) => [at(s + w * 0.17, -0.84), at(s - w * 0.17, 0), at(s + w * 0.17, 0.84)]) }),
  // waved
  (at, wide, a, b, w) => {
    const n = Math.max(1, Math.round((b - a) / (w * 0.62)));
    return { soft: [1, -1].map((k) => trace((s) => at(s, k * 0.6 * Math.sin(((s - a) / (b - a)) * n * Math.PI)), a, b, n * 2)), beads: beads(at, wide, a, b, (b - a) / n, 0.07) };
  },
  // with lozenges
  (at, wide, a, b, w) => ({ soft: [-0.72, 0.72].map((x) => along(at, x, a, b)), straight: every(a, b, w * 0.62, (s, by) => [[-0.4, 0], [0, 0.46], [0.4, 0], [0, -0.46], [-0.4, 0]].map(([u, x]) => at(s + u * by, x))) }),
];

const YARN = '#949494';
/** Straight lines through points */
const straight = (list) =>
  list
    .map((pts) => {
      const [p, ...rest] = pts.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
      let [x, y] = p;
      return `M${f(x / 10)} ${f(y / 10)}l${rest.map(([u, v]) => { const by = `${f((u - x) / 10)} ${f((v - y) / 10)}`; [x, y] = [u, v]; return by; }).join(' ')}`.replace(/ -/g, '-');
    })
    .join('');
/** Works that don't cover each other, painted together. A bead is a line without length, with a round end */
function worked(list) {
  const all = (kind) => list.flatMap((work) => work[kind] || []);
  const row = (r) => `<path d='${straight(all('beads').filter(([, size]) => size === r).map(([p]) => [p, p]))}' stroke-width='${2 * r}'/>`;
  const rows = (more) => [...new Set(all('beads').map(([, r]) => r))].map((r) => row(r).replace(/width='([^']+)'/, (_, w) => `width='${+(Number(w) + more).toFixed(1)}'`)).join('');
  return (
    lines(all('soft'), 0.8, YARN) +
    (all('straight').length ? `<path d='${straight(all('straight'))}' fill='none' stroke='${YARN}' stroke-width='.8'/>` : '') +
    (all('beads').length ? `<g stroke='#fff'>${rows(0.9)}</g><g stroke='${WASH}'>${rows(-0.9)}</g>` : '')
  );
}

/** The places beside a line that is given as a function, by the way along it: `half` says how far it is to its strand's edge.
 *  Only where the strand shows enough of itself to be worked */
function frame(line, from, to, half) {
  const n = 60;
  const run = (u) => {
    const h = (to - from) / 400;
    const [p, q] = [line(u - h), line(u + h)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  };
  const spots = range(n + 1).map((i) => between(from, to, i / n));
  const most = Math.max(...spots.map((u) => half(u, run(u))));
  const shown = spots.filter((u) => half(u, run(u)) > 0.5 * most);
  const way = [0];
  for (let i = 1; i < shown.length; i++) way.push(way[i - 1] + Math.hypot(...[0, 1].map((k) => line(shown[i])[k] - line(shown[i - 1])[k])));
  const spot = (s) => {
    const next = way.findIndex((w) => w >= s);
    const i = next < 0 ? way.length - 2 : Math.max(0, next - 1);
    return between(shown[i], shown[i + 1], (s - way[i]) / (way[i + 1] - way[i]));
  };
  const at = (s, x) => {
    const u = spot(s);
    const [p, d] = [line(u), run(u)];
    const h = half(u, d);
    return [p[0] - d[1] * x * h, p[1] + d[0] * x * h];
  };
  return { length: way[way.length - 1], at, wide: (s) => 2 * half(spot(s), run(spot(s))), most: 2 * most };
}

/* ------------------------------------------------------------------ the rope */

/** The twisted part, `axis` from its beginning to `to`: what shows of a strand is an S from one side to the other */
function twist(axis, to, half) {
  const turn = half * 7.7;
  const step = turn / 7;
  const q = turn / 4;
  const side = (u) => half * Math.sin((2 * Math.PI * clamp(u, -q, q)) / turn);
  const run = (a) => (u) => axis.beside(a + u, side(u));
  const round = (a, out) => (t) => axis.beside(a + t * step, out * half * (1 + 0.075 * Math.sin(Math.PI * t)));
  const passes = range(Math.ceil((to + 2 * q) / step)).map((i) => i * step - q);
  const gap = half * 0.026;
  const bodies = passes.map((a) => joined(trace(run(a + gap), -q, q, 4), trace(round(a + q, 1), 0, 1, 1), trace(back(run(a + step - gap)), -q, q, 4), trace((t) => round(a - q, -1)(1 - t), 0, 1, 1)));
  const works = passes.map((a, i) => {
    const toEdge = (u, [dx, dy]) => {
      const [p, r] = [run(a)(u), run(a + step)(u)];
      return Math.abs((r[1] - p[1]) * dx - (r[0] - p[0]) * dy) / 2;
    };
    const { at, wide, length, most } = frame(run(a + step / 2), -q, q, toEdge);
    return WORKS[(((i - passes.length) % 7) + 7) % 7](at, wide, 0, length, most);
  });
  return shapes(bodies, half < 20 ? 0.9 : 1.2, WASH, 3) + worked(works);
}

/** One strand by itself: it grows thin, and at last it is a single line. Where it crosses itself, after `over` of
 *  its way, what comes later lies on top */
function strand({ points, thick, work, over = [], piece = 95 }) {
  const way = shoot(...points);
  const half = (s) => between(thick, 0, ease(way.length * 0.06, way.length * 0.86, s));
  const edge = (k) => (s) => way.beside(s, k * half(s));
  const cuts = [0, ...over, 1].map((x) => x * way.length);
  const line = (at, stops) => ({ start: at(stops[0]), by: stops.slice(1).flatMap((s, i) => trace(at, stops[i], s, Math.ceil((s - stops[i]) / piece)).by) });
  const large = thick > 3;
  let thin = 0; // where it is too thin to be worked
  while (half(thin) > Math.max(3, thick * 0.36)) thin += 4;
  return range(cuts.length - 1)
    .map((i) => {
      const [a, b] = [cuts[i], cuts[i + 1]];
      const stops = [a, ...way.joints.filter((s) => s > a + 1 && s < b - 1), b];
      const sides = [line(edge(1), stops), line(edge(-1), stops)];
      const end = Math.min(b - 6, thin);
      return (
        band(sides, joined(sides[0], line((s) => edge(-1)(a + b - s), stops.map((s) => a + b - s).reverse())), large ? 1.1 : 1, large ? 6 : 3) +
        (end - a > thick * 3 ? worked([WORKS[work]((s, x) => way.beside(s, x * half(s)), (s) => 2 * half(s), a + 4, end, thick * 1.7)]) : '')
      );
    })
    .join('');
}

/** The cord wound round the rope where it opens, with a row of beads in it */
function binding(axis, from, half, k) {
  const bow = (s, out) => (t) => axis.beside(s + 9 * k * Math.cos((t * Math.PI) / 2), out * Math.sin((t * Math.PI) / 2));
  const ring = (s, out) => joined(trace(bow(s, out), -1, 1, 4), trace(back(bow(s + 6.6 * k, out)), -1, 1, 4));
  const rings = [0, 7.6, 15.2, 34, 41.6].map((s, i) => ring(from + s * k, half + [2.5, 4.5, 5, 5, 3.5][i] * k));
  const pearls = range(k < 0.6 ? 5 : 8).map((i, _, all) => {
    const x = between(-0.88, 0.88, i / (all.length - 1));
    return axis.beside(from + (29.5 + 9 * Math.sqrt(1 - x * x)) * k, x * (half + 4 * k));
  });
  return shapes(rings, k < 0.6 ? 0.9 : 1.2, WASH, 4 * k) + dots(pearls, +(k < 0.6 ? 4.5 * k : 3.4 * k).toFixed(1), k < 0.6 ? 0.9 : 1.1);
}

const ROW = 72; // the height of a line in the list, 4.5rem
const y = (i) => ROW * i; // the first line is at 0, and the rope above it

/** `rows`: the height of the whole, which ends 16 under the last line; `axis`: the rope's way to where it opens; `k`: the size of
 *  its binding; `strands`: each one's way to its line, and the `knot` where it meets that. All end at `from`: up to `full` they fade
 *  into the lines, so that one that has no line in the list ends softly */
function rope({ wide: w, rows, axis, thick, k, strands, from, full }) {
  const way = shoot(...axis);
  const open = way.length - 50 * k;
  // nothing of the twist shows beyond the binding
  const beyond = [way.beside(open + 26 * k, 3 * thick), way.beside(way.length + 3 * thick, 3 * thick), way.beside(way.length + 3 * thick, -3 * thick), way.beside(open + 26 * k, -3 * thick)];
  const end = `<path d='M${beyond.map((p) => p.map(Math.round).join(' ')).join('L')}Z'/>`;
  const drawn = strands.map(({ to, ...how }, i) => strand({ points: [way.beside(way.length - 10 * k, between(-0.8, 0.8, i / 6) * thick), ...to, [from + 4, y(i)], [from, y(i)]], work: i, ...how }));
  const soft = full ? `<rect x='${from - 2}' y='${-ROW / 2}' width='${full - from}' height='${7 * ROW}' fill='url(#soft)'/>` : '';
  // rows that are higher, because more is said in them, draw it out: its strands stay at the height of the lines
  return cut(
    [0, y(6) + 16.5 - rows * ROW, w, rows * ROW],
    twist(way, open, thick) + end + [1, 3, 5, 0, 2, 4, 6].map((i) => drawn[i]).join('') + soft + binding(way, open, thick, k) + dots(strands.map(({ knot }, i) => [knot, y(i)]), k < 0.6 ? 2.4 : 4.4, k < 0.6 ? 1 : 1.2),
    soft && `<linearGradient id='soft'><stop/><stop offset='1' stop-opacity='0'/></linearGradient>`,
  ).replace('<svg ', "<svg preserveAspectRatio='none' ");
}

/** Strands that fall and run straight on to their lines: [the pull of the binding, where they come down, the knot] */
const fallen = (falls, thick) => falls.map(([pull, down, knot], i) => ({ to: [pull, [down, y(i)], [knot, y(i)], [knot - 6, y(i)]], knot, thick }));

/** On a wide screen: in two bows from the edge towards the title and back. The last strand has fallen in a loop */
export function ropeOfSeven() {
  const falls = [[[470, -14], 330, 268], [[458, 34], 330, 274], [[460, 84], 354, 296], [[470, 130], 382, 326], [[484, 178], 414, 360], [[504, 226], 448, 398]];
  const loop = [[522, 100], [610, 170], [608, 282], [606, 352], [572, 396], [530, 390], [482, 383], [478, 308], [532, 304], [588, 300], [592, y(6)], [452, y(6)], [440, y(6)]];
  return rope({
    wide: 640,
    rows: 15,
    axis: [[740, -558], [620, -548], [336, -462], [342, -300], [347, -172], [506, -196], [498, -62]],
    thick: 45,
    k: 1.3,
    strands: [...fallen(falls, 10), { to: loop, knot: 440, thick: 10, over: [0.56], piece: 60 }],
    from: 170,
    full: 240,
  });
}

/** On a tablet: closer to the edge, for the words have most of the width there */
export function ropeMid() {
  const falls = [[[214, -14], 172, 136], [[208, 26], 172, 140], [[208, 72], 184, 152], [[214, 118], 200, 166], [[224, 168], 214, 182], [[238, 220], 232, 200]];
  const last = [[258, 60], [306, 170], [306, 280], [306, 384], [272, y(6)], [220, y(6)], [214, y(6)]];
  return rope({
    wide: 320,
    rows: 15,
    axis: [[392, -500], [310, -490], [96, -436], [98, -300], [101, -176], [246, -190], [240, -58]],
    thick: 33,
    k: 0.96,
    strands: [...fallen(falls, 7.4), { to: last, knot: 220, thick: 7.4 }],
    from: 112,
  });
}

/** On a phone: down the right edge, where each line of the list bends up to join it */
export function ropeLow() {
  const x = (i) => 106 + 4.6 * i;
  const way = (i) => [[x(i), -71], [x(i), -67], [x(i), -51], [x(i), -43], [x(i), y(i) - 34], [x(i), y(i) - 26], [x(i), y(i) - 10], [x(i) - 9, y(i)], [x(i) - 26, y(i)], [x(i) - 30, y(i)]];
  return rope({
    wide: 136,
    rows: 12,
    axis: [[190, -398], [150, -394], [74, -372], [78, -308], [81, -256], [124, -262], [121, -190], [120, -160], [119.5, -130], [119.5, -97]],
    thick: 13,
    k: 0.44,
    strands: range(7).map((i) => ({ to: way(i), knot: x(i) - 29, thick: 1.9, piece: 500 })),
    from: 68,
  });
}
