/** Citron: a thorny bough bowed like an arch by its knobbly fruit, and under the arch a fruit cut open, a wheel of juice in a thick rind. */
import { Painting, shape, put, petals, view, branch, strip, wood, on, add, chance, mix, through, way, RAD } from './paint.mjs';

// a citrus leaf has a small wing on its stalk, and a joint above it
const LEAF = shape([[0, 1.4], [7, 5.4], [13, 5.6], [17, 1.6], [26, 13], [44, 23], [64, 24], [84, 15], [95, 5], [100, 0]], { veins: [[[34, 1], [44, 9], [52, 17]], [[50, 1], [61, 9], [68, 16]], [[66, 1], [76, 7], [81, 11]]] });
const THORN = shape([[0, 13], [30, 7], [100, 0]], { flat: true, spine: [[0, 0], [1, 0], [2, 0]] });
const PETAL = shape([[0, 9], [30, 17], [66, 17], [90, 9], [100, 0]], { flat: true, spine: [[20, 0], [50, 0], [80, 0]] });
const BUD = shape([[0, 7], [14, 15], [44, 19], [76, 17], [96, 7], [100, 0]], { spine: [[2, 0], [50, 4], [96, 0]] });
const PIP = shape([[0, 0], [30, 22], [66, 30], [92, 16], [100, 0]], { flat: true, spine: [[20, 0], [50, 0], [80, 0]] });

const round = (n, place) => {
  const loop = Array.from({ length: n }, (_, i) => place((i / n) * 2 * Math.PI, i));
  return [...loop, loop[0]];
};

/** The whole fruit hangs from `at`: knobbly, longer than wide, with a nipple at its lower end */
function whole(paint, { at, a, long, wide }, luck) {
  const spot = (u, v) => add(add(at, way(a, u * long)), way(a + Math.PI / 2, v * wide));
  // half its width between stalk and tip, uneven on both sides
  const form = [[0, 0], [0.015, 0.16], [0.09, 0.33], [0.22, 0.45], [0.38, 0.5], [0.54, 0.46], [0.69, 0.35], [0.8, 0.2], [0.87, 0.13], [0.94, 0.12], [0.985, 0.07], [1, 0]];
  const side = (s) => form.map(([u, v], i) => [u, s * v * (i > 1 && i < 9 ? mix(0.95, 1.06, luck()) : 1)]);
  const [right, left] = [side(1), side(-1)];
  // laid out large first: its narrow tip has knots close to each other
  const line = (knots) => through(knots.map(([u, v]) => [u * 1000, (v * 1000 * wide) / long]), 12).map(([x, y]) => spot(x / 1000, (y * long) / wide / 1000));
  const inner = (k) => [...right.slice(1, 10).map(([u, v]) => [u, v * k]), [0.985, 0]];
  paint.lay({ edge: [[line(right), line([...left].reverse())]], dusk: [strip(line(inner(0.3)), line(inner(0.93)))] });
  const half = (u) => {
    const i = Math.max(1, form.findIndex(([x]) => x >= u));
    return mix(form[i - 1][1], form[i][1], (u - form[i - 1][0]) / (form[i][0] - form[i - 1][0]));
  };
  // pits, and the folds between its knobs
  const dots = [];
  for (let tries = 0; dots.length < long * 0.4 && tries < 900; tries++) {
    const u = mix(0.08, 0.84, luck());
    const p = spot(u, mix(-0.84, 0.84, luck()) * half(u));
    if (dots.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) > long * 0.062)) dots.push([...p, 0.55 + luck() * 0.3]);
  }
  const fold = (v, from, to) => through([0, 0.35, 0.7, 1].map((k) => { const u = mix(from, to, k); return spot(u, (v + mix(-0.05, 0.05, luck())) * half(u)); }));
  paint.lay({ fine: [[-0.64, 0.1, 0.42], [-0.34, 0.3, 0.68], [0.06, 0.06, 0.36], [0.02, 0.5, 0.82], [0.5, 0.2, 0.52], [-0.5, 0.62, 0.84], [0.44, 0.62, 0.84]].map((k) => fold(...k)), dots });
}

/** The cut one shows its face: rind, white, nine segments with a pip here and there */
function open(paint, { at: [x, y], r, turn = 0, segments = 9 }, luck) {
  const skin = round(72, (t) => [x + Math.cos(t) * r * (1 + 0.012 * Math.sin(3 * t + 1) + 0.007 * Math.sin(8 * t)), y + Math.sin(t) * r * (0.98 + 0.01 * Math.sin(5 * t))]);
  paint.lay({ edge: [[skin.map(([a, b]) => [a + r * 0.1, b - r * 0.12])]] }, { wash: 'deep' });
  paint.lay({ edge: [[skin]] }, { wash: 'pale' });
  paint.lay({ edge: [[round(48, (t) => [x + Math.cos(t) * r * 0.9, y + Math.sin(t) * r * 0.88])]] }, { wash: 'faint', weight: 0.8 });
  const cells = [];
  const fine = [];
  const pips = [];
  for (let i = 0; i < segments; i++) {
    const step = (2 * Math.PI) / segments;
    const mid = turn * RAD + i * step + mix(-0.03, 0.03, luck());
    const p = (k, t) => [x + Math.cos(mid + t) * r * k, y + Math.sin(mid + t) * r * k * 0.98];
    const w = step / 2;
    const out = 0.79 * mix(0.97, 1.02, luck());
    cells.push([through([p(0.1, 0), p(0.34, w * 0.66), p(out * 0.84, w * 0.84), p(out * 0.97, w * 0.6), p(out, 0), p(out * 0.97, -w * 0.6), p(out * 0.84, -w * 0.84), p(0.34, -w * 0.66), p(0.1, 0)])]);
    // the juice lies in it in long drops
    for (const [k, t, far] of [[0.66, 0.5, 0.42], [0.7, 0, 0.36], [0.66, -0.5, 0.42]]) fine.push([p(k, t * w), p(far, t * w * 0.7)]);
    if (i % 3 === 1) pips.push(put(PIP, { at: p(0.2, 0), a: mid, size: r * 0.22 }));
  }
  paint.lay({ edge: cells }, { wash: 'deep', weight: 1 }).lay({ fine }).lay(pips, { wash: 'faint', weight: 0.8 });
}

/** A blossom with five thick petals and a crown of stamens */
function blossom(paint, look, luck) {
  const see = view(look);
  const all = petals(PETAL, 5, look, { rise: [50, 14, -24], from: look.from, long: () => mix(0.94, 1.06, luck()) });
  const near = (p) => p.near > 0.3 * Math.cos(look.tilt * RAD);
  const lay = (p) => paint.lay(p.piece, { wash: p.outside ? 'pale' : 'faint' });
  all.filter((p) => !near(p)).forEach(lay);
  const line = [];
  const dots = [];
  for (let i = 0; i < 11; i++) {
    const t = (i / 11) * 2 * Math.PI;
    const end = see(0.2 * Math.cos(t), 0.2 * Math.sin(t), 0.56 + 0.06 * luck()).slice(0, 2);
    line.push([see(0.1 * Math.cos(t), 0.1 * Math.sin(t), 0.1).slice(0, 2), end]);
    dots.push([...end, look.r * 0.05]);
  }
  paint.lay({ fine: line, dots });
  all.filter(near).forEach(lay);
}

function citron(size, { seed, leaf: long, shoots, leaves, thorns, whole: fruit, open: half, blossoms, buds }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const o = { at: [0, 0], a: 0 };
  const kinds = [paint.motif((p) => p.lay(put(LEAF, { ...o, size: long, bend: 0.3 }))), paint.motif((p) => p.lay(put(LEAF, { ...o, size: long, bend: -0.24, wide: 0.84 })))];
  const thorn = paint.motif((p) => p.lay(put(THORN, { ...o, size: long * 0.26, bend: 0.2 })));
  const bud = paint.motif((p) => p.lay(put(BUD, { ...o, size: long * 0.3 })));
  const stems = shoots.map(({ way: knots, wide }) => branch(knots, wide));
  const place = ([i, u, s, turn]) => {
    const { at, a } = on(stems[i], u, s * 0.6);
    return { at, a: a + s * turn * RAD, flip: s < 0 };
  };
  const leafAt = ([i, u, s, turn, k = 1, kind = 0]) => paint.use(kinds[kind], { ...place([i, u, s, turn]), k });
  leaves.filter((l) => !l[6]).forEach(leafAt);
  thorns.forEach(([i, u, s]) => paint.use(thorn, place([i, u, s, 62])));
  [...stems].reverse().forEach((st) => paint.lay(wood(st)));
  const hang = ({ on: i }) => on(stems[i], 1);
  whole(paint, { ...fruit, at: hang(fruit).at, a: fruit.turn * RAD }, luck);
  open(paint, { ...half, at: add(hang(half).at, half.off) }, luck);
  // a small green star holds each fruit
  leaves.filter((l) => l[6]).forEach(leafAt);
  for (const [i, u, s, turn, k = 1] of buds) paint.use(bud, { ...place([i, u, s, turn]), k });
  for (const { on: [i, u, s, turn], ...b } of blossoms) blossom(paint, { ...place([i, u, s, turn]), ...b }, luck);
  return paint.svg();
}

export const citronWide = () =>
  citron('wide', {
    seed: 5,
    leaf: 72,
    shoots: [
      { way: [[34, 10], [-6, -76], [-90, -146], [-190, -142], [-256, -84], [-272, -26]], wide: [7, 5.4, 4, 2.8] },
      { way: [[-124, -148], [-230, -170], [-350, -152], [-470, -112], [-584, -116]], wide: [3, 2.2, 1.5, 0.8] },
      { way: [[-34, -108], [-72, -76], [-84, -30]], wide: [3, 2.4] },
      { way: [[-256, -84], [-330, -62], [-396, -14]], wide: [2.4, 1.7, 0.9] },
      { way: [[18, -20], [-6, -140], [16, -196]], wide: [2.8, 2, 0.9] },
    ],
    leaves: [
      [0, 0.3, -1, 60, 0.95, 1], [0, 0.5, -1, 40, 1], [0, 0.62, 1, 46, 0.9], [0, 0.78, 1, 60, 0.9, 1], [0, 0.86, -1, 60, 0.86],
      [1, 0.2, 1, 34, 0.8], [1, 0.36, -1, 46, 0.86, 1], [1, 0.5, 1, 36, 0.8], [1, 0.64, -1, 44, 0.76], [1, 0.8, 1, 40, 0.62, 1], [1, 0.9, -1, 40, 0.54], [1, 1, 1, 0, 0.56],
      [3, 0.4, -1, 48, 0.8, 1], [3, 0.56, 1, 44, 0.74], [3, 1, 1, 0, 0.7],
      [4, 0.6, 1, 50, 0.8], [4, 0.8, -1, 46, 0.7, 1],
      [2, 0.5, -1, 60, 0.7, 1],
    ],
    thorns: [[0, 0.24, 1], [0, 0.4, -1], [0, 0.56, 1], [0, 0.7, -1], [1, 0.3, -1], [1, 0.46, 1], [1, 0.6, 1], [3, 0.3, 1], [4, 0.4, -1]],
    whole: { on: 0, turn: 96, long: 138, wide: 92 },
    open: { on: 2, off: [-8, 62], r: 62, turn: 12 },
    blossoms: [{ on: [1, 0.7, 1, 60], r: 32, tilt: 54, from: 10 }, { on: [3, 0.82, 1, 40], r: 27, tilt: 62, from: 40 }],
    buds: [[1, 0.72, 1, 14, 1], [1, 0.86, -1, 60, 0.86], [3, 0.88, -1, 40, 0.9]],
  });

export const citronSmall = () =>
  citron('small', {
    seed: 8,
    leaf: 40,
    shoots: [
      { way: [[20, 20], [0, -24], [-42, -52], [-84, -46], [-108, -22], [-112, -6]], wide: [4, 3, 2.2, 1.7] },
      { way: [[-52, -52], [-100, -62], [-156, -54], [-212, -34], [-276, -40]], wide: [1.8, 1.4, 1, 0.7] },
      { way: [[-14, -36], [-34, -22], [-40, 2]], wide: [1.7, 1.4] },
      { way: [[-104, -30], [-138, -20], [-164, 4]], wide: [1.5, 1.1, 0.7] },
    ],
    leaves: [
      [0, 0.44, -1, 40, 0.86], [0, 0.6, 1, 40, 0.72], [0, 0.78, 1, 60, 0.8, 1],
      [1, 0.34, -1, 46, 0.84, 1], [1, 0.5, 1, 34, 0.76], [1, 0.64, -1, 42, 0.74], [1, 0.82, 1, 38, 0.64, 1], [1, 0.9, -1, 40, 0.56], [1, 1, 1, 0, 0.56],
      [3, 0.5, -1, 48, 0.7, 1], [3, 1, 1, 0, 0.66],
      [0, 0.24, 1, 40, 0.7],
    ],
    thorns: [[0, 0.34, 1], [0, 0.54, -1], [1, 0.26, 1], [1, 0.42, -1], [3, 0.3, 1]],
    whole: { on: 0, turn: 94, long: 45, wide: 33 },
    open: { on: 2, off: [-4, 33], r: 33, turn: 12 },
    blossoms: [{ on: [1, 0.7, 1, 60], r: 18, tilt: 54, from: 10 }],
    buds: [[1, 0.73, 1, 14, 0.95], [3, 0.84, 1, 40, 0.9]],
  });
