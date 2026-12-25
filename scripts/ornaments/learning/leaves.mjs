/**
 * Leaves along a stem: the arabesque of Fatimid carved wood and stucco. A leaf is drawn once, along a
 * straight stem, from where it leaves it, in the stem's own direction, to its tip near 1; then it is laid
 * along any curve and bends with it.
 */
import { Pen, clamp, dist, lengthOf, pathOf, range, sample, strip } from './kit.mjs';

const LEAVES = {
  // a split palmette of three blades, for the hollow side of a curve
  inner: {
    edge: [[0, 0], [0.16, 0, 0.3, 0.02, 0.44, 0.05], [0.64, 0.092, 0.86, 0.13, 1, 0.36], [0.91, 0.268, 0.82, 0.258, 0.73, 0.252], [0.665, 0.247, 0.615, 0.225, 0.585, 0.18], [0.59, 0.245, 0.55, 0.3, 0.46, 0.335], [0.475, 0.27, 0.43, 0.225, 0.375, 0.2], [0.335, 0.182, 0.305, 0.155, 0.29, 0.115], [0.302, 0.2, 0.27, 0.3, 0.125, 0.35], [0.175, 0.29, 0.18, 0.235, 0.155, 0.175], [0.13, 0.115, 0.1, 0.045, 0, 0]],
    veins: [[[0.15, 0.03], [0.42, 0.06, 0.68, 0.13, 0.86, 0.225]], [[0.32, 0.065], [0.44, 0.11, 0.53, 0.18, 0.525, 0.255]], [[0.175, 0.06], [0.245, 0.12, 0.25, 0.22, 0.195, 0.285]]],
  },
  // the same, lying closer to the stem, for the outer side
  outer: {
    edge: [[0, 0], [0.2, 0, 0.38, 0.012, 0.54, 0.036], [0.74, 0.066, 0.93, 0.1, 1.02, 0.31], [0.93, 0.21, 0.84, 0.196, 0.74, 0.198], [0.665, 0.2, 0.61, 0.185, 0.575, 0.145], [0.585, 0.205, 0.55, 0.265, 0.465, 0.3], [0.475, 0.24, 0.43, 0.2, 0.375, 0.18], [0.335, 0.165, 0.305, 0.14, 0.29, 0.1], [0.302, 0.18, 0.27, 0.27, 0.14, 0.32], [0.18, 0.265, 0.18, 0.215, 0.155, 0.16], [0.13, 0.105, 0.1, 0.04, 0, 0]],
    veins: [[[0.16, 0.022], [0.42, 0.04, 0.7, 0.085, 0.89, 0.165]], [[0.32, 0.05], [0.44, 0.09, 0.52, 0.15, 0.52, 0.225]], [[0.175, 0.05], [0.24, 0.105, 0.245, 0.19, 0.2, 0.26]]],
  },
  // two blades, slim
  two: { edge: [[0, 0], [0.18, 0, 0.32, 0.012, 0.46, 0.04], [0.68, 0.084, 0.9, 0.15, 1.02, 0.4], [0.92, 0.27, 0.78, 0.235, 0.64, 0.215], [0.5, 0.195, 0.4, 0.17, 0.335, 0.1], [0.35, 0.18, 0.33, 0.29, 0.2, 0.36], [0.235, 0.29, 0.232, 0.225, 0.2, 0.16], [0.17, 0.1, 0.12, 0.035, 0, 0]], veins: [] },
};
const TENDRIL = [[0.26, 0], [0.42, 0, 0.62, 0.05, 0.62, 0.17], [0.62, 0.25, 0.5, 0.275, 0.455, 0.205], [0.425, 0.155, 0.48, 0.11, 0.52, 0.145]];
const STALK = [[0.24, 0], [0.38, 0.005, 0.5, 0.03, 0.56, 0.11]];
const BUD = [[0.56, 0.11], [0.5, 0.15, 0.5, 0.2, 0.545, 0.225], [0.548, 0.2, 0.556, 0.19, 0.572, 0.182], [0.58, 0.22, 0.61, 0.255, 0.655, 0.275], [0.66, 0.225, 0.65, 0.185, 0.622, 0.155], [0.64, 0.15, 0.655, 0.152, 0.675, 0.162], [0.67, 0.115, 0.62, 0.085, 0.56, 0.11]];

const same = (p) => p;
/** a shape written as [start, [x1, y1, x2, y2, x, y], …], put in its place point by point */
const lay = (pen, shape, put) => shape.slice(1).reduce((q, s) => q.C(put(s[0], s[1]), put(s[2], s[3]), put(s[4], s[5])), pen.M(put(...shape[0])));

/** What grows on a stem. Each item is [how far along, on which side (1: left of the way the stem runs, -1: right),
 *  what ('inner', 'outer', 'two', 'tendril' or 'bud'), how large, how many veins]. `half(s)`: half the width of
 *  the stem there. `tall`: stretches the leaves of the two sides away from it. `map` takes the flat drawing to the
 *  paper. Gives the leaves, their veins, and the lines that belong to the stem. */
export function growth(points, items, half, { map = same, tall = [1, 1] } = {}) {
  const along = strip(points);
  const [leaves, veins, lines] = [new Pen(), new Pen(), new Pen()];
  for (const [s, side, what, size, ribs = 0] of items) {
    const put = (x, y) => map(along(s + x * size, side * (half(s) + y * size * tall[side > 0 ? 0 : 1])));
    if (what === 'tendril') lay(lines, TENDRIL, put);
    else if (what === 'bud') {
      lay(lines, STALK, put);
      lay(leaves, BUD, put).Z();
    } else {
      lay(leaves, LEAVES[what].edge, put).Z();
      for (const v of LEAVES[what].veins.slice(0, ribs)) lay(veins, v, put);
    }
  }
  return { leaves: leaves.d, veins: veins.d, lines: lines.d };
}
/** both edges of a stem; half its width is given for every place along it */
export const stemOf = (points, half, map = same) => {
  const along = strip(points);
  return pathOf([1, -1].map((k) => range(241, (i) => map(along((along.L * i) / 240, k * half((along.L * i) / 240))))));
};
/** a stem whose two edges draw together `at` some way along it, and run on as one line */
export const tapering = (points, width, at, map = same) => {
  const along = strip(points);
  const half = (s) => width * Math.sqrt(clamp(1 - s / at, 0, 1));
  const edges = [1, -1].map((k) => range(161, (i) => map(along((at * i) / 160, k * half((at * i) / 160)))));
  const rest = along.L > at + 2 ? [range(121, (i) => map(along(at + ((along.L - at) * i) / 120)))] : [];
  return { path: pathOf([...edges, ...rest]), half };
};

/* the bloom a stem ends in: an almond, two blades, two curling leaves; about 50 long */
const CURL = [[2, 0], [7, -2, 13, -6, 15, -12], [18, -20, 13, -28, 3, -29], [8, -25, 8, -19, 3, -15.5], [-3, -11, -4, -4, 2, 0]];
const BLADE = [[6, -1], [12, -6, 17, -10, 20, -16], [23, -22, 28, -27, 38, -28], [33, -23, 32, -17, 28, -11], [24, -5, 16, -1, 6, -1]];
const ALMOND = [[10, 0], [17, -9, 32, -9, 50, 0], [32, 9, 17, 9, 10, 0]];
/** a bloom at the end of a row of points, going on the way it runs; a small one has no blades */
export const bloom = (points, size, { small = false, map = same } = {}) => {
  const { p, t } = place(points, points.length - 2);
  const pen = new Pen();
  const put = (side) => (x, y) => map([p[0] + (x * t[0] - side * y * t[1]) * size, p[1] + (x * t[1] + side * y * t[0]) * size]);
  for (const side of [1, -1]) for (const shape of small ? [CURL] : [CURL, BLADE]) lay(pen, shape, put(side)).Z();
  return lay(pen, ALMOND, put(1)).Z().d;
};

/** a point of a row, and the way the row runs there */
export const place = (points, i) => {
  const [a, b] = [points[i], points[i + 1]];
  const l = dist(a, b);
  return { p: a, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
};
/** a smooth way from one such place to another */
export const joint = (a, b, pull = 0.5) => {
  const d = dist(a.p, b.p) * pull;
  return sample([a.p, [a.p[0] + a.t[0] * d, a.p[1] + a.t[1] * d, b.p[0] - b.t[0] * d, b.p[1] - b.t[1] * d, ...b.p]], 50);
};
/** a coil round a point: radius and angle at its start, clockwise (1) or not (-1), how many turns, how fast it closes */
export const coil = ([x, y], r, from, way, turns, close = 0.2) =>
  range(Math.round(turns * 90) + 1, (i) => {
    const t = (i / 90) * 2 * Math.PI;
    const [k, a] = [r * Math.exp(-close * t), (from * Math.PI) / 180 + way * t];
    return [x + k * Math.cos(a), y + k * Math.sin(a)];
  });
/** things on a coil, each [turns from its start, side: 1 outside, -1 inside, what, size against the radius], as items for growth() */
export const onCoil = (points, r, way, list, before = 0) => list.map(([t, side, what, size]) => [before + lengthOf(points.slice(0, Math.round(t * 90) + 1)), side * way, what, size * r]);
