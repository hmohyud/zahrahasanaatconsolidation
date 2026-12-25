/** The olive outlives everybody: a hollow, twisted trunk at the edge, and from its head young shoots, their narrow leaves in pairs. */
import { Painting, shape, put, branch, strip, wood, on, add, beside, chance, mix, way, RAD } from './paint.mjs';

const LEAF = shape([[0, 1.3], [10, 3.4], [40, 9.6], [72, 8.6], [94, 2.6], [100, 0]]);
const FRUIT = shape([[0, 0], [4, 17], [26, 32], [60, 33], [87, 17], [100, 0]], { spine: [[2, -10], [44, -13], [92, -8]] });
const HOLLOW = { ...shape([[0, 0], [16, 15], [44, 17], [74, 22], [96, 11], [100, 0]], { other: [[0, 0], [10, 10], [36, 21], [66, 16], [92, 14], [100, 0]], flat: true }), spine: [[0, 0], [1, 0], [2, 0]] };

/** The trunk grows in strands that wind around it, some of them in shadow, with a hollow where a bough has died */
function trunk(paint, { way: knots, wide, twist, strands, dark, hollow }, luck) {
  const st = branch(knots, wide);
  const n = st.p.length - 1;
  const lump = (i, s) => 1 + 0.13 * Math.sin((i / n) * 15 + s * 1.7) + 0.06 * Math.sin((i / n) * 33 + s * 4);
  // it ends in a rounded head
  const head = (i) => Math.sqrt(Math.max(0, 1 - Math.max(0, (i / n - 0.86) / 0.14) ** 2));
  const place = (i, s) => beside(st, i, s * st.w[i] * lump(i, Math.sign(s)) * head(i));
  const row = (s) => st.p.map((_, i) => place(i, s));
  const starts = Array.from({ length: strands }, (_, k) => (k / strands) * 360 + luck() * 16);
  const turned = (k, i) => (starts[k % strands] + (twist * i) / n + 9 * Math.sin((i / n) * 9 + k)) * RAD;
  const seen = (t) => Math.cos(t) > 0.16;
  // the stretches of the trunk where something is on this side of it
  const runs = (test) => {
    const out = [];
    for (let i = 0; i <= n * 0.97; i++) if (test(i)) (i && test(i - 1) && out.length ? out[out.length - 1] : (out.push([]), out[out.length - 1])).push(i);
    return out.filter((r) => r.length > n * 0.08);
  };
  const fine = starts.flatMap((_, k) => runs((i) => seen(turned(k, i))).map((r) => r.map((i) => place(i, Math.sin(turned(k, i))))));
  // where one side of a shaded strand has gone round the back, the edge of the trunk bounds it
  const border = (k) => (i) => place(i, seen(turned(k, i)) ? Math.sin(turned(k, i)) : Math.sign(Math.sin(turned(k, i))) * 0.97);
  const dusk = dark.flatMap((k) => runs((i) => seen(turned(k, i)) || seen(turned(k + 1, i))).map((r) => strip(r.map(border(k)), r.map(border(k + 1)))));
  paint.lay({ edge: [strip(row(1), row(-1))], dusk, fine });
  for (const { u, s, size, turn } of hollow) {
    const { at, a } = on(st, u, s);
    const whole = { at, a: a + turn * RAD, size };
    paint.lay(put(HOLLOW, whole)).lay(put(HOLLOW, { ...whole, at: add(at, way(whole.a, size * 0.14)), size: size * 0.74, wide: 0.78 }), { wash: 'dark' });
  }
}

/** Leaves in pairs along a shoot; every third shows its silver under side */
function shoot(paint, { leaf, back, fruit }, { way: knots, wide, step, long, from = 0.08, olives = [] }, luck) {
  const st = branch(knots, wide);
  const pairs = [];
  let i = 0;
  for (let d = st.total * from; d < st.total - step * 0.4; d += step * mix(0.9, 1.1, luck())) {
    const u = d / st.total;
    const size = long * mix(0.72, 1, Math.sin(Math.PI * mix(0.2, 0.75, u))) * mix(1, 0.6, Math.max(0, u - 0.7) / 0.3);
    for (const s of [1, -1]) {
      const { at, a } = on(st, u, s * 0.6);
      pairs.push({ id: (i++ + (s > 0 ? 1 : 0)) % 3 ? leaf.id : back, at, a: a + s * mix(50, 30, u) * mix(0.86, 1.14, luck()) * RAD, k: Math.round((size / leaf.size) * mix(90, 106, luck())) / 100, flip: s < 0 });
    }
  }
  const tip = on(st, 1);
  pairs.push({ id: leaf.id, at: tip.at, a: tip.a, k: Math.round((long / leaf.size) * 62) / 100 });
  for (const [u, s] of olives) {
    // an olive hangs on a short stalk where a leaf leaves the shoot
    const { at, a } = on(st, u, s * 0.6);
    const foot = add(at, way(mix(a + s * 1.2, Math.PI / 2, 0.75), 9));
    paint.lay({ line: [[at, foot]] });
    pairs.push({ id: fruit, at: foot, a: Math.PI / 2 + mix(-0.3, 0.3, luck()) });
  }
  for (const { id, ...p } of pairs) paint.use(id, p);
  paint.lay(wood(st));
}

function olive(size, { seed, leaf: long, fruit: round, tree, shoots }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const at = { at: [0, 0], a: 0 };
  const motifs = {
    leaf: { size: long, id: paint.motif((p) => p.lay(put(LEAF, { ...at, size: long, bend: 0.2 }))) },
    back: paint.motif((p) => {
      const { edge, shade } = put(LEAF, { ...at, size: long * 0.96, bend: -0.12, wide: 0.86 });
      p.lay({ edge, fine: [shade[0][0]] }, { wash: 'faint' });
    }),
    fruit: paint.motif((p) => {
      const { edge, shade } = put(FRUIT, { ...at, size: round });
      p.lay({ edge, dusk: shade }, { wash: 'pale' });
    }),
  };
  shoots.forEach((s) => shoot(paint, motifs, s, luck));
  trunk(paint, tree, luck);
  return paint.svg();
}

export const oliveWide = () =>
  olive('wide', {
    seed: 2,
    leaf: 50,
    fruit: 20,
    tree: { way: [[60, 146], [-12, 74], [-42, 4], [-78, -50], [-112, -72]], wide: [66, 46, 36, 33, 26], twist: 150, strands: 12, dark: [0, 1, 4, 8, 9], hollow: [{ u: 0.36, s: 0.05, size: 66, turn: 8 }] },
    shoots: [
      { way: [[-66, -46], [-50, -114], [-16, -160], [22, -184]], wide: [3, 1.8, 0.9], step: 23, long: 46, from: 0.2 },
      { way: [[-84, -56], [-112, -126], [-160, -166], [-224, -180]], wide: [3, 1.8, 0.9], step: 23, long: 46, from: 0.22, olives: [[0.5, 1]] },
      { way: [[-106, -76], [-190, -112], [-300, -112], [-430, -78], [-584, -92]], wide: [4.4, 2.8, 1.8, 0.8], step: 25, long: 54, from: 0.12, olives: [[0.2, -1], [0.34, -1], [0.38, -1], [0.56, -1]] },
      { way: [[-104, -56], [-180, -44], [-250, 4], [-296, 74], [-300, 140]], wide: [4, 2.6, 1.6, 0.8], step: 24, long: 50, from: 0.14, olives: [[0.24, -1], [0.44, -1], [0.62, 1]] },
      { way: [[-30, 64], [-86, 70], [-118, 110], [-124, 158]], wide: [2.4, 1.6, 0.8], step: 21, long: 40, from: 0.3 },
    ],
  });

export const oliveSmall = () =>
  olive('small', {
    seed: 7,
    leaf: 30,
    fruit: 12.5,
    tree: { way: [[52, 70], [16, 40], [-6, 8], [-28, -20], [-44, -32]], wide: [30, 24, 18, 16, 13], twist: 150, strands: 8, dark: [0, 3, 6], hollow: [{ u: 0.5, s: -0.04, size: 27, turn: 8 }] },
    shoots: [
      { way: [[-24, -20], [-20, -50], [-4, -72]], wide: [1.9, 1.3, 0.7], step: 14, long: 26, from: 0.4 },
      { way: [[-40, -30], [-88, -56], [-146, -54], [-208, -36], [-278, -42]], wide: [2.8, 1.9, 1.2, 0.7], step: 15, long: 31, from: 0.12, olives: [[0.22, -1], [0.4, -1]] },
      { way: [[-42, -22], [-74, -18], [-96, 0], [-103, 22]], wide: [2.4, 1.6, 0.8], step: 14, long: 28, from: 0.16, olives: [[0.36, -1]] },
      { way: [[8, 24], [-28, 28], [-47, 50], [-49, 76]], wide: [1.6, 1.2, 0.7], step: 13, long: 23, from: 0.36 },
    ],
  });
