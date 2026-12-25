/** The almond flowers before anything else, on bare wood: a crooked bough with straight shoots, from the bud to the first leaf. */
import { Painting, shape, put, petals, view, crooked, wood, on, add, chance, mix, way, RAD } from './paint.mjs';

const PETAL = shape([[4, 3], [20, 11], [42, 27], [64, 38], [84, 35], [97, 20], [98, 8], [92, 0]], { flat: true, spine: [[24, 0], [46, 0], [70, 0]], veins: [[[24, 6], [44, 12], [66, 21]]] });
const SEPAL = shape([[0, 12], [30, 17], [66, 11], [100, 0]]);
const LEAF = shape([[0, 1.4], [20, 8], [48, 12], [78, 8], [100, 0]]);
const BUD = shape([[34, 17], [52, 26], [74, 24], [92, 11], [100, 0]], { spine: [[34, 0], [70, 4], [100, 0]] });
const CUP = shape([[0, 3], [14, 13], [32, 19], [50, 17], [62, 24], [56, 8], [60, 0]], { flat: true, spine: [[4, 0], [30, 0], [56, 0]] });

/** An open blossom, from any side */
function blossom(paint, look, luck) {
  const { r, tilt = 0, from = 0, rise = [52, 22, 6] } = look;
  const see = view(look);
  const cup = petals(PETAL, 5, look, { rise, from, long: () => mix(0.9, 1.08, luck()) });
  const sepals = petals(SEPAL, 5, { ...look, r: r * 0.44 }, { rise: [30, 20, 10], from: from + 36, lift: -0.12 }).map((s) => s.piece);
  const line = [];
  const dots = [];
  for (let i = 0; i < 13; i++) {
    const t = ((i + 0.6 * luck()) / 13) * 360 * RAD;
    const [out, up] = i % 2 ? [0.44, 0.3] : [0.26, 0.42];
    const k = mix(0.86, 1.12, luck());
    const end = see(out * k * Math.cos(t), out * k * Math.sin(t), up * k + 0.1);
    line.push([see(0.04 * Math.cos(t), 0.04 * Math.sin(t), 0.08).slice(0, 2), end.slice(0, 2)]);
    dots.push([end[0], end[1], r > 24 ? 1.5 : 1.25]);
  }
  const inFront = (p) => p.near > 0.45 * Math.cos(tilt * RAD) + 0.05;
  const lay = (p) => paint.lay(p.piece, { wash: p.outside ? 'pale' : 'faint' });
  if (tilt < 80) sepals.forEach((s) => paint.lay(s, { wash: 'deep' }));
  cup.filter((p) => !inFront(p)).forEach(lay);
  if (tilt < 100) paint.lay({ fine: line, dots });
  cup.filter(inFront).forEach(lay);
  if (tilt >= 80) sepals.forEach((s) => paint.lay(s, { wash: 'deep' }));
}

/** `limbs`: the ways of the wood, the bough first. `views`: the blossoms, each drawn once. \`grown\`: what sits on the wood:
 *  { on: which limb, u: where, s: on which side, turn: how far it leans from there }, and a \`view\`, a \`bud\` or a \`leaf\` */
function almond(size, { seed, limbs, views, grown, budding = 20 }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const stems = limbs.map(({ way: corners, wide }) => crooked(corners, wide));
  const open = views.map((v) => paint.motif((p) => blossom(p, { at: [0, 0], a: 0, ...v }, luck)));
  const bud = paint.motif((p) => p.lay(put(BUD, { at: [0, 0], a: 0, size: budding })).lay(put(CUP, { at: [0, 0], a: 0, size: budding })));
  // the thin shoots first: the bough lies over their feet
  for (const st of [...stems].reverse()) {
    const bark = [];
    // short strokes across the bark, as the almond has them
    for (let d = 8; st.w[0] > 3 && d < st.total * 0.8; d += mix(5, 22, luck())) {
      const { at, a, w } = on(st, d / st.total, mix(-0.55, 0.2, luck()));
      if (w > 2.6) bark.push([-1, 1].map((s) => add(at, way(a + Math.PI / 2, s * w * mix(0.14, 0.36, luck())))));
    }
    paint.lay(wood(st, bark));
  }
  const place = ({ on: i, u, s = 1, turn = 50, stalk = 4 }) => {
    const { at, a } = on(stems[i], u, s * 0.7);
    const to = a + s * turn * RAD;
    return { foot: at, at: add(at, way(to, stalk)), a: to };
  };
  const all = grown.map((g) => ({ ...g, ...place(g) }));
  paint.lay(all.filter((g) => g.leaf).map(({ foot, a, leaf, bend = 0.3 }) => put(LEAF, { at: foot, a, size: leaf, bend, wide: 0.85 })));
  paint.lay({ line: all.filter((g) => !g.leaf).map(({ foot, at }) => [foot, at]) }, { weight: 2.2 });
  for (const { view: v, at, a, k, flip } of all.filter((g) => g.view === undefined && !g.leaf).concat(all.filter((g) => g.view !== undefined))) paint.use(v === undefined ? bud : open[v], { at, a, k, flip });
  return paint.svg();
}

export const almondWide = () =>
  almond('wide', {
    seed: 3,
    limbs: [
      { way: [[24, -62], [-52, -82], [-116, -54], [-192, -92], [-262, -82], [-334, -122], [-414, -126], [-500, -166], [-590, -176]], wide: [11, 7, 4, 2.2, 1] },
      { way: [[-116, -54], [-160, -6], [-190, 52], [-256, 92], [-292, 140]], wide: [5.4, 3, 1.1] },
      { way: [[-52, -82], [-82, -134], [-74, -190]], wide: [5, 3, 1.2] },
      { way: [[-192, -92], [-242, -144], [-300, -192]], wide: [3.8, 2.2, 1] },
      { way: [[-334, -122], [-392, -76], [-458, -56]], wide: [2.6, 1.7, 0.9] },
      { way: [[20, -30], [-34, -4], [-60, 56], [-104, 96]], wide: [5, 3, 1.1] },
    ],
    views: [{ r: 33, tilt: 16, from: 10 }, { r: 30, tilt: 38, from: 50 }, { r: 28, tilt: 66, from: 20, rise: [70, 44, 20] }, { r: 27, tilt: 112, from: 0, rise: [70, 48, 26] }],
    grown: [
      { on: 0, u: 0.055, s: -1, view: 1 },
      { on: 0, u: 0.12, s: 1, view: 0, turn: 80 },
      { on: 0, u: 0.21, s: -1, view: 2, turn: 70 },
      { on: 0, u: 0.265, s: 1, view: 1, flip: true },
      { on: 0, u: 0.4, s: 1, view: 0, k: 0.86, turn: 20 },
      { on: 0, u: 0.46, s: -1, view: 3, k: 0.9, turn: 60 },
      { on: 0, u: 0.61, s: 1, view: 2, k: 0.8 },
      { on: 1, u: 0.3, s: 1, view: 0, k: 0.94, turn: 70 },
      { on: 1, u: 0.42, s: -1, view: 3 },
      { on: 1, u: 0.72, s: 1, view: 2, k: 0.86 },
      { on: 2, u: 0.42, s: 1, view: 0, k: 0.86 },
      { on: 2, u: 0.6, s: -1, view: 2, k: 0.86, turn: 60 },
      { on: 5, u: 0.42, s: -1, view: 1, k: 0.92 },
      { on: 5, u: 0.72, s: 1, k: 0.9 },
      { on: 5, u: 1, s: 1, turn: 6, k: 0.9 },
      { on: 2, u: 0.84, s: 1, k: 0.9 },
      { on: 2, u: 1, s: 1, turn: 4, k: 0.86 },
      { on: 3, u: 0.34, s: -1 },
      { on: 3, u: 0.56, s: 1, k: 0.92 },
      { on: 3, u: 0.8, s: -1, k: 0.82 },
      { on: 3, u: 1, turn: 0, k: 0.76 },
      { on: 0, u: 0.72, s: -1, k: 0.95 },
      { on: 0, u: 0.8, s: 1, k: 0.86 },
      { on: 0, u: 0.9, s: -1, k: 0.76 },
      { on: 0, u: 1, turn: 0, k: 0.7 },
      { on: 4, u: 0.5, s: 1, k: 0.86 },
      { on: 4, u: 0.96, leaf: 36, turn: 16 },
      { on: 4, u: 0.96, s: -1, leaf: 27, turn: 22 },
      { on: 1, u: 1, leaf: 36, turn: 14 },
      { on: 1, u: 0.97, s: -1, leaf: 28, turn: 26 },
      { on: 1, u: 0.86, s: 1, k: 0.8 },
    ],
  });

export const almondSmall = () =>
  almond('small', {
    seed: 5,
    budding: 14,
    limbs: [
      { way: [[14, -46], [-30, -58], [-68, -38], [-116, -60], [-160, -52], [-210, -76], [-276, -84]], wide: [6.4, 4, 2.2, 1] },
      { way: [[-30, -58], [-40, -14], [-67, 24], [-62, 70]], wide: [3.4, 2, 0.9] },
      { way: [[-68, -38], [-102, -64], [-137, -74]], wide: [2.6, 1.6, 0.8] },
      { way: [[-160, -52], [-194, -28], [-226, -20]], wide: [1.8, 1.3, 0.8] },
    ],
    views: [{ r: 21, tilt: 18, from: 10 }, { r: 19, tilt: 60, from: 30, rise: [66, 40, 16] }],
    grown: [
      { on: 0, u: 0.09, s: 1, view: 0, turn: 70 },
      { on: 0, u: 0.27, s: 1, view: 1, turn: 60 },
      { on: 0, u: 0.42, s: -1, view: 0, k: 0.84, turn: 40 },
      { on: 1, u: 0.3, s: 1, view: 1, k: 0.92 },
      { on: 1, u: 0.52, s: -1, view: 0, k: 0.86, turn: 60, flip: true },
      { on: 1, u: 0.78, s: 1, k: 0.9 },
      { on: 1, u: 0.98, leaf: 24, turn: 14 },
      { on: 1, u: 0.98, s: -1, leaf: 19, turn: 24 },
      { on: 2, u: 0.5, s: 1, k: 0.95 },
      { on: 2, u: 0.76, s: -1, k: 0.86 },
      { on: 2, u: 1, turn: 0, k: 0.8 },
      { on: 0, u: 0.62, s: 1, k: 0.95 },
      { on: 0, u: 0.78, s: -1, k: 0.86 },
      { on: 0, u: 1, turn: 0, k: 0.76 },
      { on: 3, u: 0.96, leaf: 24, turn: 16 },
      { on: 3, u: 0.96, s: -1, leaf: 18, turn: 22 },
    ],
  });
