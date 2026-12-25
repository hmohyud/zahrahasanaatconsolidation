/** Black seed: thread-fine leaves, a flower of five petals, and swollen horned seed heads; one has tipped over and lets its seeds fall. */
import { Painting, shape, put, petals, view, branch, wood, on, add, chance, mix, through, way, RAD } from './paint.mjs';

const PETAL = shape([[2, 2.4], [14, 4], [26, 12], [46, 29], [66, 31], [84, 18], [94, 6], [100, 0]], { flat: true, spine: [[20, 0], [50, 0], [88, 0]], veins: [[[30, 6], [50, 14], [68, 15], [82, 9]]] });
const HORN = shape([[0, 4], [30, 3.4], [70, 2.6], [96, 2], [100, 0]], { flat: true, spine: [[0, 0], [1, 0], [2, 0]] });
const SEED = shape([[0, 0], [16, 26], [50, 34], [86, 20], [100, 0]], { other: [[0, 0], [30, 14], [66, 20], [90, 12], [100, 0]], flat: true, spine: [[10, 4], [50, 8], [92, 3]] });

/** A leaf that is nothing but threads: every one parts again */
const threads = (long, luck) => {
  const line = [];
  const part = (at, a, size, depth) => {
    const bend = mix(-0.35, 0.35, luck());
    const row = [at, add(at, way(a, size * 0.5)), add(add(at, way(a, size * 0.5)), way(a + bend, size * 0.5))];
    line.push(through(row));
    if (!depth) return;
    for (const [u, s] of [[0.24, 1], [0.36, -1], [0.52, 1], [0.66, -1], [0.82, 1]]) {
      const from = u < 0.5 ? add(at, way(a, size * u)) : add(row[1], way(a + bend, size * (u - 0.5)));
      part(from, a + s * mix(28, 44, luck()) * RAD, size * mix(0.6, 0.36, u), depth - 1);
    }
  };
  part([0, 0], 0, long, long > 30 ? 2 : 1);
  return { line };
};

/** An open flower, from any side: its petals, a ring of stamens, and in the middle the horns that will crown the seed head */
function flower(paint, look, luck) {
  const { r, tilt } = look;
  const see = view(look);
  const all = petals(PETAL, 5, look, { rise: [26, 12, -4], from: look.from, long: () => mix(0.94, 1.06, luck()) });
  all.forEach((p) => paint.lay(p.piece, { wash: p.outside ? 'pale' : 'faint' }));
  const fine = [];
  const dots = [];
  const n = Math.round(r * 0.56);
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5 * luck()) / n) * 2 * Math.PI;
    const [out, up] = i % 2 ? [0.36, 0.2] : [0.25, 0.3];
    const end = see(out * Math.cos(t), out * Math.sin(t), up);
    fine.push([see(0.1 * Math.cos(t), 0.1 * Math.sin(t), 0.04).slice(0, 2), end.slice(0, 2)]);
    dots.push([end[0], end[1], 0.7 + r * 0.016]);
  }
  paint.lay({ fine, dots });
  const line = Array.from({ length: 5 }, (_, i) => {
    const t = (i * 72 + 20) * RAD;
    return through([[0.03, 0.05], [0.07, 0.34], [0.2, 0.5]].map(([o, u]) => see(o * Math.cos(t), o * Math.sin(t), u).slice(0, 2)));
  });
  if (tilt) paint.lay({ line }, { weight: 1.6 });
}

/** A seed head, swollen, in five parts that end in horns. It stands on 0, 0 and is a hundredth of `size` in these numbers */
function head(paint, { at, a, size, open = false }) {
  const spot = ([x, y]) => add(add(at, way(a, (x * size) / 100)), way(a + Math.PI / 2, (y * size) / 100));
  const line = (knots) => through(knots.map(spot));
  const wide = 34;
  const side = (k) => [[0, 3 * k], [10, 17 * k], [30, (wide - 2) * k], [48, wide * k], [66, 27 * k], [76, 17 * k]];
  // horns behind, then the body, then the horns that stand nearer
  const horn = (y, turn, long) => put(HORN, { at: spot([74 - Math.abs(y) * 0.16, y]), a: a + turn * RAD, size: (long * size) / 100, bend: Math.sign(turn) * 0.9 });
  [horn(-5, -12, 40), horn(6, 14, 38)].forEach((h) => paint.lay(h, { wash: 'deep' }));
  const top = [[76, -17], [80, -9], [77, 0], [80, 9], [76, 17]];
  paint.lay({
    edge: [[line(side(1)), line([...top].reverse()), line([...side(-1)].reverse())]],
    dusk: [[line([[1, 0], [12, 11], [32, 20], [50, 21], [66, 17], [77, 9]]), [spot([77, 9]), spot([76, 17])], line([[76, 17], [66, 27], [48, wide], [30, wide - 2], [10, 17], [1, 0]])]],
    fine: [line([[2, 1], [14, 10], [34, 17], [54, 17], [70, 11], [79, 8]]), line([[2, -1], [14, -8], [34, -13], [54, -13], [70, -9], [79, -8]]), line([[24, 26], [40, 28], [56, 26]])],
  });
  if (open) paint.lay({ edge: [[line([[77, -15], [85, -8], [87, 0], [85, 8], [77, 15]]), line([[77, 15], [73, 8], [72, 0], [73, -8], [77, -15]])]] }, { wash: 'dark' });
  [horn(-15, -34, 44), horn(0, open ? 24 : -4, 44), horn(15, 36, 42)].forEach((h) => paint.lay(h));
}

function nigella(size, { seed, leaf: long, seedling, stems, leaves, heads, flowers, buds, seeds }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const all = stems.map(({ way: knots, wide }) => branch(knots, wide));
  const kinds = [1, 0.8, 0.6].map((k) => paint.motif((p) => p.lay(threads(long * k, luck), { weight: 0.9 })));
  const seedMotif = paint.motif((p) => p.lay(put(SEED, { at: [0, 0], a: 0, size: seedling }), { wash: 'dark' }));
  for (const [i, u, s, kind, turn = 34] of leaves) {
    const { at, a } = on(all[i], u);
    paint.use(kinds[kind], { at, a: a + s * turn * RAD, flip: s < 0 });
  }
  for (const st of [...all].reverse()) paint.lay(wood(st));
  const end = (i, lift = 0) => {
    const { at, a } = on(all[i], 1);
    return { at: add(at, way(a, lift)), a };
  };
  for (const { on: i, ...h } of heads) head(paint, { ...end(i, -1), ...h });
  for (const { on: i, ...o } of flowers) flower(paint, { ...end(i), ...o }, luck);
  for (const { on: i, size: big } of buds) {
    const { at, a } = end(i);
    paint.lay(put(PETAL, { at: add(at, way(a - 0.2, -2)), a: a - 0.24, size: big, bend: 0.5, wide: 0.72 })).lay(put(PETAL, { at: add(at, way(a + 0.2, -2)), a: a + 0.2, size: big, bend: -0.5, wide: 0.72 }));
  }
  seeds.forEach(([x, y, a]) => paint.use(seedMotif, { at: [x, y], a: a * RAD }));
  return paint.svg();
}

export const nigellaWide = () =>
  nigella('wide', {
    seed: 9,
    leaf: 78,
    seedling: 11,
    stems: [
      { way: [[34, 160], [-50, 70], [-130, -20], [-206, -104]], wide: [4.2, 3, 2] },
      { way: [[-34, 86], [-40, 0], [-30, -70], [-44, -108]], wide: [3, 2.2, 1.7] },
      { way: [[-112, 0], [-210, -26], [-310, -74], [-396, -96]], wide: [2.6, 1.9, 1.3] },
      { way: [[-286, -62], [-380, -46], [-470, -76], [-540, -70]], wide: [1.7, 1.2, 0.8] },
      { way: [[34, 60], [-10, 40], [-80, 40], [-150, 62], [-186, 92]], wide: [3.2, 2.4, 1.7] },
      { way: [[34, 20], [16, -30], [4, -74]], wide: [3, 2.2, 1.7] },
    ],
    leaves: [
      [0, 0.24, -1, 0], [0, 0.36, 1, 0], [0, 0.56, -1, 0], [0, 0.72, 1, 1], [0, 0.86, -1, 2],
      [1, 0.3, 1, 1], [1, 0.52, -1, 0], [1, 0.76, 1, 1],
      [2, 0.24, -1, 1], [2, 0.42, 1, 0], [2, 0.6, -1, 1], [2, 0.78, 1, 1], [2, 0.88, -1, 2],
      [3, 0.3, -1, 1], [3, 0.46, 1, 1], [3, 0.66, -1, 2], [3, 0.8, 1, 2], [3, 0.98, -1, 2, 22], [3, 0.98, 1, 2, 22],
      [4, 0.3, 1, 1], [4, 0.52, -1, 1], [4, 0.72, 1, 1],
    ],
    heads: [
      { on: 1, size: 84 },
      { on: 5, size: 70 },
      { on: 4, size: 78, open: true },
    ],
    flowers: [
      { on: 0, r: 46, tilt: 34, from: 14 },
      { on: 2, r: 38, tilt: 56, from: 40 },
    ],
    buds: [{ on: 3, size: 26 }],
    seeds: [[-252, 140, 70], [-262, 158, 20], [-240, 156, 110], [-272, 176, 60], [-250, 176, 150]],
  });

export const nigellaSmall = () =>
  nigella('small', {
    seed: 4,
    leaf: 46,
    seedling: 7.5,
    stems: [
      { way: [[18, 74], [-18, 30], [-54, -14], [-84, -46]], wide: [2.7, 2, 1.4] },
      { way: [[-10, 38], [-12, 4], [-4, -24], [-10, -42]], wide: [1.9, 1.5, 1.2] },
      { way: [[-48, -6], [-104, -18], [-150, -42], [-196, -44]], wide: [1.7, 1.3, 0.9] },
      { way: [[-128, -32], [-186, -18], [-232, -34], [-270, -30]], wide: [1.2, 0.9, 0.7] },
      { way: [[18, 26], [4, 16], [-20, 18], [-38, 36]], wide: [2, 1.6, 1.2] },
    ],
    leaves: [
      [0, 0.3, -1, 0], [0, 0.46, 1, 0], [0, 0.62, -1, 1], [0, 0.78, 1, 2],
      [1, 0.36, 1, 1], [1, 0.56, -1, 1],
      [2, 0.3, -1, 1], [2, 0.5, 1, 0], [2, 0.74, -1, 2], [2, 0.82, 1, 2],
      [3, 0.36, -1, 1], [3, 0.62, 1, 2], [3, 0.96, -1, 2, 24], [3, 0.96, 1, 2, 24],
      [4, 0.4, -1, 2],
    ],
    heads: [
      { on: 1, size: 40 },
      { on: 4, size: 38, open: true },
    ],
    flowers: [
      { on: 0, r: 26, tilt: 34, from: 14 },
      { on: 2, r: 20, tilt: 56, from: 40 },
    ],
    buds: [{ on: 3, size: 14 }],
    seeds: [[-68, 71, 70], [-75, 84, 20], [-61, 86, 120]],
  });
