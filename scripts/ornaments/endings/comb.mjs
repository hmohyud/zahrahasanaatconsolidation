/** A wild honeycomb on the bough of a jujube in flower, for what many do together: its cells empty at the rim, filling, full, and
 *  sealed with wax where they were begun, at the top. */
import { gap } from '../arabesque.mjs';
import { Painting, shape, put, crooked, strip, wood, on, add, chance, last, mix, through, way, RAD } from './plants/paint.mjs';

/* ------------------------------------------------------------------ the cells */

/** Corner `i` of a hexagon that stands on a corner, `r` from its middle `at` */
const corner = (i, r, at = [0, 0]) => add(at, way((i * 60 - 90) * RAD, r));
/** Its outline, the corners a little round: `soft`, the share of a side that is */
const hexagon = (r, at, soft = 0.2) =>
  Array.from({ length: 6 }, (_, i) => {
    const [a, p, b, c] = [i - 1, i, i + 1, i + 2].map((k) => corner(k, r, at));
    const on = (from, to, t) => [mix(from[0], to[0], t), mix(from[1], to[1], t)];
    const round = [on(p, a, soft), on(on(p, a, soft / 3), on(p, b, soft / 3), 0.5), on(p, b, soft)];
    return [round, [round[2], on(b, p, soft)]];
  }).flat();

/** Drawn once each, `r` from the middle to a corner */
function cells(paint, r) {
  const row = (points, step = 1.5) => through(points.map(([x, y]) => [x * r, y * r]), step);
  const base = [r * 0.05, r * 0.2];
  // one looks down the walls to where a cell ends
  const walls = (p) => p.lay({ edge: [hexagon(r)], dusk: [hexagon(r * 0.6, base, 0.3)] }, { wash: 'faint' }).lay({ fine: [0, 1, 2, 3, 4, 5].map((i) => [corner(i, r * 0.95), corner(i, r * 0.6, base)]) });
  const level = row([[-0.86, 0.02], [-0.3, 0.18], [0.3, 0.18], [0.86, 0.02]]);
  const light = (points) => paint.motif((p) => p.lay({ edge: [hexagon(r)] }, { wash: 'rich' }).lay({ glint: [row(points)] }, { weight: r * 0.12 }));
  const lid = (fold) => paint.motif((p) => p.lay({ edge: [hexagon(r)], dusk: [[row([[0.62, -0.34], [0.36, 0.26], [-0.2, 0.68]]), [[-0.2 * r, 0.68 * r], corner(3, r * 0.86)], [corner(3, r * 0.86), corner(2, r * 0.86)], [corner(2, r * 0.86), [0.62 * r, -0.34 * r]]]], fine: fold.map((l) => row(l)) }));
  return {
    empty: [paint.motif(walls)],
    filling: [paint.motif((p) => walls(p).lay({ edge: [[level, [last(level), corner(2, r * 0.97)], [corner(2, r * 0.97), corner(3, r * 0.97)], [corner(3, r * 0.97), corner(4, r * 0.97)], [corner(4, r * 0.97), level[0]]]] }, { wash: 'rich', weight: 0.8 }))],
    full: [light([[-0.58, 0.2], [-0.56, -0.28], [-0.16, -0.58]]), light([[-0.6, -0.12], [-0.42, -0.44], [-0.04, -0.62]])],
    // the lid of wax stands out a little, and is not quite smooth
    sealed: [lid([[[-0.5, 0.06], [-0.44, -0.3], [-0.12, -0.52]], [[-0.2, 0.1], [0, 0], [0.18, -0.16]]]), lid([[[-0.4, 0.3], [-0.52, -0.04], [-0.36, -0.36]], [[-0.1, -0.34], [0.1, -0.4], [0.26, -0.36]]])],
    begun: [paint.motif((p) => p.lay({ edge: [hexagon(r, [0, 0], 0.4)] }, { wash: 'faint', weight: 0.9 }))],
  };
}

/* ------------------------------------------------------------------ the comb */

const inside = ([x, y], line) => line.reduce((odd, [ax, ay], i) => {
  const [bx, by] = line[(i + 1) % line.length];
  return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !odd : odd;
}, false);

/** A comb inside `rim` (places its edge goes through, from where it leaves the bough round to where it comes back), of cells `r` from
 *  corner to middle, `thick` seen from the side. `stage`: how far a place is from the first cells, 0 to 1 */
function comb(paint, { rim, r, stage, thick }, luck) {
  const edge = through(rim, 2);
  const back = edge.map(([x, y], i) => [x - thick * Math.sin((Math.PI * i) / (edge.length - 1)) ** 0.5, y + (thick * i) / edge.length / 2]);
  if (thick) paint.lay({ edge: [strip(back, edge)] }, { wash: 'deep' });
  paint.lay({ edge: [[edge, [last(edge), edge[0]]]] });
  const kinds = cells(paint, r * 0.86);
  const [xs, ys] = [0, 1].map((i) => edge.map((p) => p[i]));
  const [left, top, foot] = [Math.min(...xs), Math.min(...ys), Math.max(...ys)];
  const right = Math.min(Math.max(...xs), paint.box[0] + paint.box[2] + r);
  const wide = r * Math.sqrt(3);
  for (let row = 0, y = top - r; y < foot + r; y += r * 1.5, row++) {
    for (let x = right - (row % 2 ? wide / 2 : 0); x > left - r; x -= wide) {
      // the rows sag a little, as wax does
      const at = [x + 0.03 * (y - top), y + (((x - right) / 100) ** 2 * r) / 6];
      if (!inside(at, edge)) continue;
      const room = Math.min(...edge.map((p) => gap(p, at)));
      const k = Math.min(1, (room - r * 0.2) / (r * 0.84));
      if (k < 0.4) continue;
      const s = stage(at) + (luck() - 0.5) * 0.14;
      const kind = k < 0.74 ? 'begun' : s < 0.3 ? 'sealed' : s < 0.64 ? 'full' : s < 0.76 ? 'filling' : 'empty';
      paint.use(kinds[kind][Math.floor(luck() * kinds[kind].length)], { at, k: k < 1 ? Math.round(mix(0.45, 1, k) * 100) / 100 : 1 });
    }
  }
}

/** Honey running down from `from`, drawn out to a drop */
function drip(paint, [x, y], long, r) {
  const half = (s) => through([[x + s * r * 0.5, y], [x + s * r * 0.2, y + long * 0.3], [x + s * r * 0.2, y + long * 0.62], [x + s * r * 0.92, y + long - r * 0.5], [x, y + long + r * 0.5]], 1.5);
  paint.lay({ edge: [[half(1), [...half(-1)].reverse()]] }, { wash: 'rich' });
  paint.lay({ glint: [through([[x - r * 0.4, y + long - r * 0.1], [x - r * 0.36, y + long - r * 0.7], [x - r * 0.06, y + long - r * 1.3]], 1.5)] }, { weight: r * 0.2 });
}

/* ------------------------------------------------------------------ the bough: a jujube, whose honey is the best there is */

/** Three veins run from the foot of its leaf towards the tip */
const LEAF = shape([[0, 1.4], [8, 9], [26, 21], [52, 23], [78, 14], [100, 0]], { spine: [[0, 0], [50, 1], [100, 0]], veins: [[[2, 1], [20, 10], [46, 13], [72, 9]], [[16, 9], [26, 18]], [[32, 12], [43, 20]], [[48, 13], [60, 18]], [[26, 0], [40, 11]], [[48, 0], [62, 10]], [[70, 0], [82, 8]]] });
/** and its veins as the small box has room for them */
const LEAF_SMALL = { ...LEAF, veins: [[[22, 0], [38, 13]], [[44, 0], [60, 13]], [[66, 0], [79, 8]]] };
const SEPAL = shape([[0, 12], [34, 25], [66, 19], [100, 0]], { flat: true, spine: [[24, 0], [50, 0], [76, 0]] });

function jujube(size, { seed, limbs, leaf, bloom, leaves, flowers, combs, drop }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const stems = limbs.map(({ way: corners, wide }) => crooked(corners, wide, { soft: 14, knot: 0.3 }));
  drip(paint, ...drop);
  combs.forEach((c) => comb(paint, c, luck));
  for (const st of [...stems].reverse()) {
    const bark = [];
    for (let d = 6; st.w[0] > 5 && d < st.total * 0.6; d += mix(7, 20, luck())) {
      const { at, a, w } = on(st, d / st.total, mix(-0.6, 0.3, luck()));
      if (w > 3) bark.push([0, 1, 2].map((i) => add(add(at, way(a, (i - 1) * mix(5, 9, luck()))), way(a + Math.PI / 2, (i % 2) * 0.9))));
    }
    paint.lay(wood(st, bark));
  }
  const out = ({ on: i, u, s, turn = 55, stalk = 6 }) => {
    const { at, a } = on(stems[i], u, s * 0.7);
    const to = a + s * turn * RAD;
    return { foot: at, at: add(at, way(to, stalk)), a: to };
  };
  const flower = paint.motif((p) => {
    for (let i = 0; i < 5; i++) p.lay(put(SEPAL, { at: way((i * 72 + 10) * RAD, bloom * 0.2), a: (i * 72 + 10) * RAD, size: bloom * 0.8 }));
    p.lay({ edge: [[Array.from({ length: 13 }, (_, i) => way(i * 30 * RAD, bloom * 0.3))]] }, { wash: 'deep', weight: 0.8 });
  });
  for (const { n = 4, size: k = 1, ...g } of flowers) {
    // a small cluster on short stalks, where a leaf leaves the twig
    const { foot, a } = out(g);
    const spots = Array.from({ length: n }, (_, i) => add(foot, way(a + mix(-62, 62, n > 1 ? i / (n - 1) : 0.5) * RAD, bloom * k * (i % 2 ? 2.9 : 2))));
    paint.lay({ fine: spots.map((p) => [foot, p]) });
    spots.forEach((at) => paint.use(flower, { at, a: luck() * 72 * RAD, k: Math.round(k * mix(0.9, 1.08, luck()) * 100) / 100 }));
  }
  const kinds = [0.35, -0.25].map((bend) => paint.motif((p) => {
    const piece = put(size === 'wide' ? LEAF : LEAF_SMALL, { at: [0, 0], a: 0, size: leaf, bend });
    p.hide(piece.edge[0], 1.2).lay(piece);
  }));
  for (const { k = 1, kind = 0, ...g } of leaves) {
    const { foot, at, a } = out(g);
    paint.lay({ line: [[foot, at]] }, { weight: 1.6 }).use(kinds[kind], { at, a, k, flip: g.s < 0 });
  }
  return paint.svg();
}

const wide = jujube('wide', {
  seed: 5,
  limbs: [
    { way: [[24, -204], [-66, -176], [-150, -184], [-236, -152], [-322, -150], [-404, -112], [-484, -116], [-552, -88], [-612, -92]], wide: [12, 8, 5, 2.4, 1] },
    { way: [[-236, -152], [-296, -186], [-346, -186], [-384, -200]], wide: [3.6, 2, 0.9] },
    { way: [[-322, -150], [-366, -92], [-370, -44]], wide: [3, 1.8, 0.9] },
  ],
  combs: [
    { rim: [[-222, -154], [-236, -104], [-224, -48], [-190, -14], [-150, -22], [-128, -70], [-124, -168]], r: 14.5, thick: 0, stage: ([x, y]) => (y + 150) / 170 + 0.1 },
    { rim: [[-142, -172], [-148, -90], [-136, 0], [-110, 80], [-62, 136], [-4, 158], [60, 150], [70, -10], [60, -186]], r: 14.5, thick: 12, stage: ([x, y]) => (y + 170) / 340 + Math.max(0, -x - 60) / 400 },
  ],
  drop: [[-66, 128], 40, 7],
  leaf: 50,
  bloom: 8.5,
  leaves: [
    { on: 0, u: 0.42, s: -1, k: 1.05, turn: 50 },
    { on: 1, u: 0.3, s: -1, k: 0.86, kind: 1, turn: 70 },
    { on: 1, u: 0.72, s: 1, k: 0.8, turn: 40 },
    { on: 1, u: 0.99, s: 1, k: 0.74, turn: 8 },
    { on: 0, u: 0.555, s: 1, k: 0.96, kind: 1, turn: 46 },
    { on: 2, u: 0.5, s: 1, k: 0.86 },
    { on: 2, u: 0.99, s: -1, k: 0.86, turn: 10 },
    { on: 0, u: 0.7, s: -1, k: 0.86, turn: 40 },
    { on: 0, u: 0.75, s: 1, k: 0.84 },
    { on: 0, u: 0.87, s: 1, k: 0.7, kind: 1 },
    { on: 0, u: 0.88, s: -1, k: 0.7 },
    { on: 0, u: 0.99, s: 1, k: 0.56, turn: 12 },
  ],
  flowers: [
    { on: 0, u: 0.49, s: -1, n: 5 },
    { on: 0, u: 0.68, s: 1, n: 5 },
    { on: 0, u: 0.81, s: 1, n: 4, size: 0.9 },
    { on: 1, u: 0.5, s: -1, n: 3, size: 0.85 },
    { on: 2, u: 0.6, s: -1, n: 4, size: 0.9 },
    { on: 0, u: 0.94, s: -1, n: 3, size: 0.8 },
  ],
});

/* the small box: larger cells and fewer, one spray of leaves */
const small = jujube('small', {
  seed: 3,
  limbs: [
    { way: [[18, -92], [-36, -78], [-88, -82], [-140, -64], [-196, -62], [-244, -44], [-288, -46]], wide: [6.4, 4.4, 2.4, 0.9] },
    { way: [[-140, -64], [-170, -34], [-172, -8]], wide: [2, 1.4, 0.8] },
  ],
  combs: [
    { rim: [[-84, -72], [-91, -46], [-84, -18], [-66, -2], [-48, -8], [-38, -30], [-36, -78]], r: 9.4, thick: 0, stage: ([x, y]) => (y + 70) / 84 + 0.1 },
    { rim: [[-46, -76], [-49, -36], [-42, 8], [-26, 44], [0, 64], [34, 70], [44, 0], [40, -84]], r: 9.4, thick: 6, stage: ([x, y]) => (y + 74) / 150 + Math.max(0, -x - 16) / 200 },
  ],
  drop: [[-18, 54], 22, 4.4],
  leaf: 30,
  bloom: 5.6,
  leaves: [
    { on: 0, u: 0.4, s: 1, k: 0.88, turn: 34, stalk: 4 },
    { on: 0, u: 0.41, s: -1, k: 0.96, turn: 50, stalk: 4 },
    { on: 1, u: 0.55, s: 1, k: 0.86, stalk: 4 },
    { on: 1, u: 0.98, s: -1, k: 0.86, turn: 10, stalk: 3 },
    { on: 0, u: 0.64, s: 1, k: 0.9, kind: 1, stalk: 4 },
    { on: 0, u: 0.78, s: -1, k: 0.8, stalk: 4 },
    { on: 0, u: 0.88, s: 1, k: 0.7, stalk: 3 },
    { on: 0, u: 0.99, s: -1, k: 0.6, turn: 12, stalk: 3 },
  ],
  flowers: [
    { on: 0, u: 0.52, s: 1, n: 4 },
    { on: 0, u: 0.7, s: -1, n: 4 },
    { on: 1, u: 0.6, s: -1, n: 3, size: 0.9 },
  ],
});

export const files = { 'ending-comb': wide, 'ending-comb-small': small };
