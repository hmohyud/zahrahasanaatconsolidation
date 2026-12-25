/** Jasmine opens at night and lets its flowers fall before morning: thin shoots trail down from above, their tips turned up again. */
import { Painting, shape, put, petals, view, branch, wood, on, add, chance, mix, way, RAD } from './paint.mjs';

// every lobe of the flower is turned a little, like the sail of a mill
const LOBE = shape([[0, 3], [12, 6], [32, 24], [58, 36], [82, 28], [97, 10], [100, 0]], { other: [[0, 3], [14, 4], [38, 11], [64, 19], [86, 16], [97, 7], [100, 0]], flat: true, spine: [[14, 0], [46, 5], [78, 5]] });
const LEAFLET = shape([[0, 1.6], [12, 9], [36, 18], [64, 17], [88, 7], [100, 0]]);
const BUD = shape([[0, 1.8], [30, 2.6], [50, 4.4], [66, 10], [80, 11], [94, 4.5], [100, 0]], { spine: [[56, 0], [78, 3], [100, 0]] });

/** A flower at the end of its long tube, which begins at 0, 0 */
function flower(paint, { tilt, r, n = 5, from = 0 }, luck) {
  const tube = 1.3;
  const look = { at: [tube * r * Math.sin(tilt * RAD), 0], a: 0, tilt, r };
  const see = view(look);
  const neck = () => paint.lay(wood(branch([[0, 0], see(0, 0, -tube * 0.4).slice(0, 2), look.at], [r * 0.045, r * 0.07, r * 0.13])));
  const all = petals(LOBE, n, look, { rise: [18, 4, -16], from, foot: 0.08, long: () => mix(0.95, 1.06, luck()) });
  if (tilt < 90) neck();
  all.forEach((p) => paint.lay(p.piece, { wash: p.outside ? 'pale' : 'faint' }));
  if (tilt >= 90) return neck();
  const eye = Array.from({ length: 13 }, (_, i) => see(Math.cos((i / 6) * Math.PI) * 0.12, Math.sin((i / 6) * Math.PI) * 0.12, 0.02).slice(0, 2));
  paint.lay({ edge: [[eye]] }, { wash: 'dark', weight: 0.9 });
}

/** A leaf of seven leaflets, the last the longest */
const leaf = (long) => (paint) => {
  const st = branch([[0, 0], [long * 0.36, long * 0.03], [long * 0.66, long * 0.1]], [0.9, 0.6]);
  paint.lay({ line: [st.p] });
  const each = [[0.34, 0.27], [0.62, 0.31], [0.9, 0.32]].flatMap(([u, k]) => [1, -1].map((s) => {
    const { at, a } = on(st, u);
    return put(LEAFLET, { at, a: a + s * 56 * RAD, size: long * k, bend: -s * 0.24 });
  }));
  const { at, a } = on(st, 1);
  paint.lay([...each, put(LEAFLET, { at, a, size: long * 0.44, bend: 0.1 })]);
};

/** `leaves`: [shoot, where, which, on which side, how far it leans] each. \`clusters\`: at a place on a shoot, buds and flowers
 *  on their stalks, [which, how far they lean, length of the stalk, how large]. \`falling\`: [which, x, y, direction] */
function jasmine(size, { seed, leaf: long, r, shoots, leaves, clusters, falling }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const kinds = [1, 0.76].map((k) => paint.motif(leaf(long * k)));
  const parts = {
    bud: paint.motif((p) => p.lay(put(BUD, { at: [0, 0], a: 0, size: r * 1.9, bend: 0.24 }))),
    front: paint.motif((p) => flower(p, { tilt: 20, r, from: 12 }, luck)),
    half: paint.motif((p) => flower(p, { tilt: 50, r: r * 0.96, from: 30 }, luck)),
    side: paint.motif((p) => flower(p, { tilt: 74, r: r * 0.92, from: 50 }, luck)),
    back: paint.motif((p) => flower(p, { tilt: 128, r: r * 0.92, from: 10 }, luck)),
  };
  const stems = shoots.map(({ way: knots, wide }) => branch(knots, wide));
  for (const [i, u, kind, s, turn = 50] of leaves) {
    const { at, a } = on(stems[i], u, s * 0.5);
    paint.use(kinds[kind], { at, a: a + s * turn * RAD, flip: s < 0 });
  }
  [...stems].reverse().forEach((st) => paint.lay(wood(st)));
  const all = clusters.flatMap(({ on: i, u, parts: own }) => {
    const { at, a } = on(stems[i], u);
    return own.map(([kind, turn, stalk, k = 1]) => ({ kind, k, at, a: a + turn * RAD, to: add(at, way(a + turn * RAD, stalk)), flip: turn < 0 }));
  });
  paint.lay({ line: all.map(({ at, to }) => [at, to]) });
  for (const now of ['bud', 'side', 'half', 'front']) for (const { kind, to, a, k, flip } of all) if (kind === now) paint.use(parts[kind], { at: to, a, k, flip });
  for (const [kind, x, y, a, k = 1] of falling) paint.use(parts[kind], { at: [x, y], a: a * RAD, k });
  return paint.svg();
}

export const jasmineWide = () =>
  jasmine('wide', {
    seed: 4,
    leaf: 70,
    r: 31,
    shoots: [
      { way: [[34, -152], [-70, -184], [-190, -160], [-300, -102], [-400, -84], [-500, -108], [-582, -154]], wide: [3, 2.1, 1.5, 0.8] },
      { way: [[34, -76], [-50, -86], [-118, -40], [-152, 28], [-196, 90], [-254, 116], [-306, 96]], wide: [2.8, 2, 1.4, 0.8] },
      { way: [[34, -34], [-4, -20], [-26, 30], [-26, 90], [-56, 132], [-98, 138]], wide: [2.5, 1.8, 1.3, 0.8] },
    ],
    leaves: [
      [0, 0.1, 1, -1], [0, 0.29, 0, -1], [0, 0.33, 1, 1, 42], [0, 0.5, 1, 1], [0, 0.535, 0, -1], [0, 0.66, 1, 1], [0, 0.69, 1, -1], [0, 0.85, 1, -1], [0, 0.87, 1, 1],
      [1, 0.14, 1, -1], [1, 0.31, 1, -1], [1, 0.56, 0, -1], [1, 0.83, 1, -1],
      [2, 0.28, 1, -1], [2, 0.5, 0, -1], [2, 0.62, 1, 1], [2, 0.8, 1, -1],
    ],
    clusters: [
      { on: 0, u: 0.2, parts: [['front', -56, 12], ['bud', -96, 10], ['bud', -22, 12, 0.86]] },
      { on: 0, u: 0.42, parts: [['half', -52, 12], ['bud', -88, 10, 0.9], ['bud', -20, 12, 0.8]] },
      { on: 0, u: 0.6, parts: [['side', -56, 10, 0.92], ['bud', -92, 8, 0.8]] },
      { on: 0, u: 0.77, parts: [['bud', 44, 8, 0.86], ['bud', -44, 8, 0.8]] },
      { on: 0, u: 1, parts: [['bud', 22, 4, 0.8], ['bud', -20, 4, 0.72]] },
      { on: 1, u: 0.44, parts: [['front', 62, 12], ['bud', 24, 12, 0.9], ['bud', 100, 8, 0.86]] },
      { on: 1, u: 0.7, parts: [['half', 58, 12, 0.94], ['bud', 96, 8, 0.8]] },
      { on: 1, u: 1, parts: [['front', 10, 6, 0.9], ['bud', 52, 6, 0.86], ['bud', -40, 6, 0.8]] },
      { on: 2, u: 0.38, parts: [['half', 60, 10], ['bud', 100, 8, 0.86]] },
      { on: 2, u: 1, parts: [['front', -6, 4, 0.94], ['bud', 40, 4, 0.86], ['bud', -52, 4, 0.8]] },
    ],
    falling: [['back', -276, -14, 60, 0.94], ['half', -398, -6, 150], ['front', -452, 78, 200, 0.92], ['back', -386, 122, 110, 0.94]],
  });

export const jasmineSmall = () =>
  jasmine('small', {
    seed: 7,
    leaf: 42,
    r: 19,
    shoots: [
      { way: [[18, -46], [-34, -64], [-98, -48], [-150, -24], [-206, -28], [-274, -58]], wide: [2, 1.4, 1, 0.7] },
      { way: [[18, -14], [-14, -18], [-38, 6], [-38, 42], [-50, 62]], wide: [1.8, 1.3, 0.7] },
    ],
    leaves: [
      [0, 0.3, 0, -1], [0, 0.34, 1, 1], [0, 0.6, 1, 1], [0, 0.63, 1, -1], [0, 0.84, 1, -1],
      [1, 0.24, 1, 1], [1, 0.42, 0, -1], [1, 0.74, 0, -1],
    ],
    clusters: [
      { on: 0, u: 0.18, parts: [['front', -58, 7], ['bud', -100, 6, 0.9]] },
      { on: 0, u: 0.47, parts: [['half', -56, 7, 0.94], ['bud', -96, 6, 0.86]] },
      { on: 0, u: 0.76, parts: [['bud', 44, 5, 0.86], ['bud', -44, 5, 0.8]] },
      { on: 0, u: 1, parts: [['bud', 22, 3, 0.8], ['bud', -20, 3, 0.72]] },
      { on: 1, u: 0.54, parts: [['half', 60, 7, 0.92], ['bud', 98, 5, 0.8]] },
      { on: 1, u: 1, parts: [['front', 0, 3, 0.86], ['bud', -46, 4, 0.8]] },
    ],
    falling: [['back', -168, 10, 60, 0.9], ['front', -114, 16, 150, 0.84]],
  });
