/** A market cart, for a story of earning one's living: its wheel at the edge of the window, pumpkins on its bed, and a gourd that has
 *  climbed out of the load along the shaft, in fruit and still in flower towards the words. */
import { tendril } from '../arabesque.mjs';
import { Painting, shape, put, petals, branch, wood, strip, on, add, beside, chance, mix, through, way, RAD } from './plants/paint.mjs';

const arc = (c, r, from = 0, to = 360) => {
  const n = Math.max(6, Math.round(Math.abs(to - from) / 6));
  const at = (i) => (from + ((to - from) * i) / n) * RAD;
  return Array.from({ length: n + 1 }, (_, i) => add(c, way(at(i), typeof r === 'function' ? r(i / n) : r)));
};
/** The side of something round that lies in shadow, below on the right, `deep` where it is broadest */
const crescent = (c, r, deep) => [arc(c, r, -46, 146), arc(c, (u) => r - deep * Math.sin(Math.PI * u) ** 0.7, 146, -46)];

/* ------------------------------------------------------------------ the cart */

const SPOKE = shape([[0, 1.9], [10, 2], [17, 4.6], [24, 4.9], [32, 2.4], [40, 1.9], [48, 2.1], [60, 4.6], [70, 4.6], [84, 2.6], [100, 2.8]], { flat: true, spine: [[98, 0], [99, 0], [100, 0]] });

/** A wheel of `n` turned spokes, `R` to the outer edge of its tyre */
function wheel(paint, { at: c, R, n }) {
  const [hub, felloe] = [R * 0.15, R * 0.82];
  const around = (turn, from, to) => Array.from({ length: n }, (_, i) => way((turn + (360 * i) / n) * RAD)).map((w) => [add(c, w, from), add(c, w, to)]);
  paint.lay({ edge: [[arc(c, R)]], dusk: [crescent(c, R, R * 0.19)] }).hide([arc(c, felloe)], 0);
  paint.lay({ line: [arc(c, felloe)], fine: [arc(c, R * 0.955), ...around(180 / n, felloe, R * 0.955)], dots: around(0, R * 0.888, 0).map(([[x, y]]) => [x, y, R * 0.015]) });
  const spoke = paint.motif((p) => {
    const long = felloe - hub * 0.9;
    p.lay(put(SPOKE, { at: [hub * 0.9, 0], a: 0, size: long })).lay({ edge: [[arc([hub * 0.9 + long * 0.4, 0], long * 0.036)]] }, { wash: 'deep' });
  });
  for (let i = 0; i < n; i++) paint.use(spoke, { at: c, a: ((360 * i) / n) * RAD });
  paint.lay({ edge: [[arc(c, hub)]], dusk: [crescent(c, hub, hub * 0.4)] });
  paint.lay({ edge: [[arc(c, hub * 0.6)]], dots: Array.from({ length: 16 }, (_, i) => [...add(c, way(i * 22.5 * RAD, hub * 0.8)), R * 0.008]) }, { wash: 'deep' });
  paint.lay({ edge: [[arc(c, hub * 0.24)]] }, { wash: 'dark' });
}

/** The side of the cart: two rails, and a row of keel arches with a bud in each. It starts at `from`, runs `long` in the direction `a` */
function side(paint, { from, a, long, high, unit }) {
  const down = a - Math.PI / 2;
  const at = (x, y) => add(add(from, way(a, x)), way(down, y));
  const plank = (x0, x1, y0, y1) => [[at(x0, y0), at(x1, y0)], [at(x1, y0), at(x1, y1)], [at(x1, y1), at(x0, y1)], [at(x0, y1), at(x0, y0)]];
  const [top, foot] = [high * 0.17, high * 0.86];
  const n = Math.round(long / unit);
  const w = long / n;
  const arch = paint.motif((p) => {
    const y = (k) => mix(top, foot, k);
    const row = (pts) => through(pts.map(([u, k]) => [u * w, y(k)]), 1.5);
    const half = (s) => row([[0.5 + s * 0.4, 1], [0.5 + s * 0.4, 0.5], [0.5 + s * 0.28, 0.26], [0.5, 0.07]]);
    const bud = (s) => row([[0.5, 0.96], [0.5 + s * 0.2, 0.7], [0.5, 0.34]]);
    p.lay({ fine: [half(-1), half(1)], shade: [[bud(-1), [...bud(1)].reverse()]] });
  });
  paint.lay({ edge: [plank(0, long, top, foot)] }, { wash: 'faint' });
  // (the arches are drawn upright: counted from the far end)
  for (let i = 0; i < n; i++) paint.use(arch, { at: at((i + 1) * w, 0), a: a - Math.PI });
  for (const [y0, y1] of [[0, top], [foot, high]]) paint.lay({ edge: [plank(-2, long + 5, y0, y1)], fine: [[at(-2, mix(y0, y1, 0.5)), at(long + 5, mix(y0, y1, 0.5))]] });
}

/* ------------------------------------------------------------------ its load */

/** A ribbed pumpkin, `r` half as wide as it is: its ribs from the outermost to the one in front */
function pumpkin(paint, { at: c, r, a = 0 }) {
  const turned = ([x, y]) => add(add(c, way(a * RAD, x * r)), way(a * RAD + Math.PI / 2, y * r));
  const rib = (x, w, h, y) => [arc([0, 0], 1).map(([p, q]) => turned([x + p * w, y + q * h * (1 - 0.1 * p * p)]))];
  for (const [x, w, h, y] of [[0.74, 0.25, 0.56, 0.02], [0.47, 0.3, 0.7, 0.01], [0.2, 0.27, 0.78, 0]]) paint.lay({ edge: [rib(-x, w, h, y), rib(x, w, h, y)], dusk: [rib(x, w, h, y)] });
  paint.lay({ edge: [rib(-0.05, 0.22, 0.81, 0)], fine: [through([[-0.12, -0.6], [-0.17, 0], [-0.1, 0.6]].map(turned))] });
  paint.lay(branch([[0, -0.68], [0.02, -0.92], [0.14, -1.1]].map(turned), [r * 0.12, r * 0.06]));
  const cap = (s) => through([[0, -0.74], [s * 0.16, -0.8], [s * 0.34, -0.6]].map(turned), 1.5);
  paint.lay({ edge: [[[...cap(-1)].reverse(), cap(1), through([[0.34, -0.6], [0, -0.7], [-0.34, -0.6]].map(turned), 1.5)]] }, { wash: 'deep' });
}

/** Lays a piece on with a little air around it */
const clear = (paint, piece, wash) => paint.hide(piece.edge[0], 1.5).lay(piece, { wash });

/** A gourd, thin at the stalk, under a cap of its own */
const GOURD = shape([[0, 2.6], [12, 6.4], [32, 8.6], [50, 13], [68, 19], [86, 17.5], [97, 7], [100, 0]], { spine: [[4, -2], [36, -4], [56, -5], [74, -9], [92, -8], [100, 0]] });
const CAP = shape([[-10, 1.6], [-2, 4.2], [4, 8], [14, 9.6], [9, 4.6], [17, 0]], { flat: true, spine: [[-9, 0], [0, 0], [8, 0]] });
const PETAL = shape([[0, 6], [22, 19], [48, 27], [74, 22], [92, 9], [100, 0]], { flat: true, veins: [[[14, 5], [42, 11], [70, 9]]] });

/** The leaf of a gourd, with five points: half of its edge, from the foot to the tip, in lines that meet at crisp corners */
const LOBES = [
  [[0, 0], [-13, 8], [-17, 24], [-4, 47]],
  [[-4, 47], [12, 41], [24, 28]],
  [[24, 28], [40, 38], [66, 52]],
  [[66, 52], [67, 36], [62, 21]],
  [[62, 21], [80, 18], [106, 0]],
];
const RIBS = [[[0, 0], [-6, 18], [-3, 38]], [[0, 0], [28, 18], [58, 43]]];
const over = (knots) => knots.map(([x, y]) => [x, -y]);
function gourdLeaf(place) {
  const row = (knots) => put({ half: knots, back: knots, spine: knots, veins: [], flat: true }, place).edge[0][0];
  const [one, two] = [LOBES.map(row), LOBES.map(over).map(row).reverse().map((l) => [...l].reverse())];
  const middle = row([[0, 0], [52, 0], [98, 0]]);
  return { edge: [[...one, ...two]], dusk: [[middle, ...two.slice(1)]], fine: [middle, ...[...RIBS, ...RIBS.map(over)].map(row)] };
}

/* ------------------------------------------------------------------ all of it */

function cart(size, { seed, wheels, body, load, shaft, vine, leaf, leaves, gourds, flowers, tendrils }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const st = branch(vine.way, vine.wide);
  const stalk = (u, s, turn, long) => {
    const { at, a } = on(st, u, s * 0.5);
    const to = a + s * turn * RAD;
    return { at, end: add(at, way(to, long)), a: to };
  };
  paint.lay(wood(st));
  load.forEach((p) => pumpkin(paint, p));
  side(paint, body);
  wheels.forEach((w) => wheel(paint, w));

  // what hangs from the vine lies behind the shaft
  for (const { u, long, hang = 90 } of gourds) {
    const { at } = on(st, u);
    const foot = add(at, [0, long * 0.16]);
    const { edge, shade } = put(GOURD, { at: foot, a: hang * RAD, size: long, side: -1 });
    paint.lay({ line: [[at, foot]] }, { weight: 1.8 }).lay({ edge, dusk: shade, fine: [through([[52, 7], [68, 12], [84, 11]].map(([x, y]) => add(add(foot, way(hang * RAD, (x * long) / 100)), [(-y * long) / 100, 0])))] });
    paint.lay(put(CAP, { at: foot, a: hang * RAD, size: long }), { wash: 'deep' });
  }
  paint.lay({ fine: tendrils.map(({ u, s, size: r, turn = 70, turns }) => tendril(on(st, u, s * 0.5).at, on(st, u).a + s * turn * RAD, r, -s, turns)) });
  const bar = branch(shaft.way, shaft.wide);
  const ring = (u) => [-1, 1].map((s) => on(bar, u, s).at);
  paint.lay(wood(bar, shaft.rings.flatMap((u) => [ring(u), ring(u + 0.014)])));
  const knob = on(bar, 1);
  paint.lay({ edge: [[arc(add(knob.at, way(knob.a, shaft.knob * 0.8)), shaft.knob)]] }, { wash: 'deep' });
  // and the vine comes round to the front of it here and there
  for (const [from, to] of vine.front) {
    const [i, j] = [from, to].map((u) => Math.round(u * (st.p.length - 1)));
    const row = (s, more = 0) => st.p.slice(i, j + 1).map((_, k) => beside(st, i + k, s * (st.w[i + k] + more)));
    paint.hide(strip(row(1, 1.8), row(-1, 1.8)), 0).lay({ line: [row(1), row(-1)] });
  }
  const kinds = [1, -1].map((s) => paint.motif((p) => clear(p, gourdLeaf({ at: [0, 0], a: 0, size: leaf, bend: s * 0.32 }))));
  for (const { u, s, k, turn = 60, stem: l = 12 } of leaves) {
    const { at, end, a } = stalk(u, s, turn * mix(0.9, 1.1, luck()), l);
    paint.lay({ line: [[at, end]] }, { weight: 1.6 }).use(kinds[s > 0 ? 1 : 0], { at: end, a, k });
  }
  for (const { u, s, r, tilt, turn = 50, stem: l = 12, from = 20 } of flowers) {
    const { at, end, a } = stalk(u, s, turn, l);
    paint.lay({ line: [[at, end]] }, { weight: 1.6 });
    petals(PETAL, 5, { at: end, a, tilt, r }, { rise: [60, 26, -6], from }).forEach((p) => clear(paint, p.piece, p.outside ? 'pale' : 'faint'));
    paint.lay({ edge: [[arc(end, r * 0.13)]] }, { wash: 'deep' });
  }
  return paint.svg();
}

const wide = cart('wide', {
  seed: 4,
  wheels: [{ at: [-34, 42], R: 138, n: 14 }],
  body: { from: [16, -138], a: 171 * RAD, long: 196, high: 42, unit: 17 },
  load: [{ at: [-106, -143], r: 28, a: -14 }, { at: [2, -169], r: 41, a: 6 }, { at: [-56, -156], r: 34, a: -6 }],
  shaft: { way: [[-176, -92], [-280, -78], [-390, -58], [-462, -60], [-500, -82]], wide: [7, 6.4, 5.6, 4.6, 3], rings: [0.03, 0.34, 0.66, 0.93], knob: 5.5 },
  vine: {
    way: [[-124, -150], [-172, -142], [-206, -106], [-238, -66], [-278, -64], [-314, -94], [-352, -84], [-386, -42], [-424, -42], [-462, -84], [-508, -98], [-556, -96], [-604, -118]],
    wide: [2.6, 2, 1.3, 0.6],
    front: [[0.19, 0.32], [0.52, 0.65]],
  },
  gourds: [{ u: 0.31, long: 100 }, { u: 0.585, long: 66, hang: 94 }],
  leaf: 38,
  leaves: [
    { u: 0.03, s: -1, k: 1.04, turn: 80 },
    { u: 0.12, s: 1, k: 1.1, turn: 60 },
    { u: 0.21, s: -1, k: 1.06, turn: 50 },
    { u: 0.4, s: 1, k: 1.04, turn: 50 },
    { u: 0.47, s: -1, k: 0.92, turn: 70 },
    { u: 0.66, s: -1, k: 0.86, turn: 60 },
    { u: 0.74, s: 1, k: 0.76, turn: 60 },
    { u: 0.84, s: -1, k: 0.66, turn: 50 },
    { u: 0.92, s: 1, k: 0.54, turn: 50 },
    { u: 0.985, s: -1, k: 0.46, turn: 30 },
  ],
  flowers: [{ u: 0.345, s: -1, r: 25, tilt: 30 }, { u: 0.79, s: 1, r: 18, tilt: 50 }],
  tendrils: [{ u: 0.44, s: 1, size: 22 }, { u: 0.7, s: 1, size: 20 }, { u: 0.8, s: -1, size: 18 }, { u: 0.95, s: -1, size: 12 }],
});

/* the small box: the wheel comes closer, and the vine takes the whole of the shaft */
const small = cart('small', {
  seed: 9,
  wheels: [{ at: [-10, 28], R: 66, n: 10 }],
  body: { from: [12, -58], a: 170 * RAD, long: 96, high: 23, unit: 12 },
  load: [{ at: [-52, -61], r: 16, a: -12 }, { at: [-10, -73], r: 23, a: 5 }],
  shaft: { way: [[-82, -35], [-132, -27], [-184, -20], [-218, -24], [-234, -36]], wide: [4.4, 4, 3.2, 2.2], rings: [0.04, 0.5, 0.92], knob: 3.6 },
  vine: {
    way: [[-56, -62], [-84, -60], [-104, -38], [-124, -18], [-146, -22], [-164, -38], [-186, -30], [-206, -12], [-226, -22], [-246, -44], [-284, -52]],
    wide: [1.7, 1.3, 0.6],
    front: [[0.2, 0.33], [0.55, 0.7]],
  },
  gourds: [{ u: 0.35, long: 41 }],
  leaf: 25,
  leaves: [
    { u: 0.1, s: 1, k: 1.02, turn: 66, stem: 6 },
    { u: 0.25, s: -1, k: 1, turn: 44, stem: 6 },
    { u: 0.53, s: 1, k: 0.96, turn: 70, stem: 6 },
    { u: 0.7, s: -1, k: 0.88, turn: 60, stem: 6 },
    { u: 0.83, s: 1, k: 0.76, turn: 54, stem: 5 },
    { u: 0.93, s: -1, k: 0.66, turn: 50, stem: 5 },
    { u: 0.985, s: 1, k: 0.5, turn: 20, stem: 3 },
  ],
  flowers: [{ u: 0.41, s: -1, r: 15, tilt: 30, stem: 6 }],
  tendrils: [{ u: 0.48, s: 1, size: 13 }, { u: 0.78, s: 1, size: 12 }],
});

export const files = { 'ending-cart': wide, 'ending-cart-small': small };
