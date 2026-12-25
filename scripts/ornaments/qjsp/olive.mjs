/**
 * The Harmony Prize, beside its statement: olive, for peace, and roses, two different plants held together by one
 * cord. The bunch lies in from the left edge of the window and opens towards the words.
 */
import { f, svg } from '../tools.mjs';
import { along, beside, bough, cubic, dice, go, inside, longOf, mix, path, range, seen, way } from './lines.mjs';

const back = (line) => (t) => line(1 - t);
const around = (lines, n = 9) => lines.flatMap((line) => range(n).map((i) => line(i / (n - 1))));

/* Every piece says what its outline is, which fine lines are in it, between which two lines it lies in shade, and the ground it covers */

/** A leaf along a bent line. `teeth`: so many on each side */
function leaf({ from, to, long, wide, bend = 0, belly = 0.45, teeth = 0, veins = 0, shade = 1 }) {
  const middle = bough({ from, to, long, bend, late: 1 });
  const turn = Math.log(0.5) / Math.log(belly);
  const full = (t) => wide * Math.sin(Math.PI * Math.min(1, t) ** turn) ** 0.9;
  const half = teeth ? (t) => full(t) * (0.9 + 0.16 * ((t * teeth) % 1)) : full;
  const side = (k) => beside(middle, (t) => k * half(t));
  const vein = (k, t) => cubic(middle(t), go(middle(t), way(middle, t) + k * 40, full(t) * 0.5), go(middle(t + 0.13), way(middle, t) + k * 78, full(t) * 0.55), beside(middle, () => k * full(t + 0.2) * 0.84)(t + 0.2));
  return {
    outline: [side(1), side(-1)].map((line) => [line, teeth ? { each: (long / teeth) * 0.55, steps: teeth * 12 } : {}]),
    fine: [[middle, { from: 0.02, to: 0.92 }], ...range(veins).flatMap((i) => [-1, 1].map((k) => [vein(k, 0.12 + (0.56 * i) / veins), {}]))],
    shade: [middle, side(shade)],
    ground: around([side(1), back(side(-1))]),
  };
}

/** An olive on its stalk, hanging by its weight */
function olive({ from, to, long, size }) {
  const out = go(from, to, long * 0.55);
  const foot = go(out, 90, long * 0.6);
  const stalk = cubic(from, go(from, to, long * 0.5), out, foot);
  const lean = 90 + 12 * Math.cos((to * Math.PI) / 180);
  const middle = go(stalk(1), lean, size * 1.26);
  const oval = (r, a0, a1) => (t) => {
    const a = (mix(a0, a1, t) * Math.PI) / 180;
    return go(go(middle, lean, Math.cos(a) * size * 1.28 * r), lean + 90, Math.sin(a) * size * (0.94 + 0.06 * Math.cos(a)) * r);
  };
  return { outline: [[oval(1, 0, 360), {}]], loose: [stalk], fine: [[oval(0.66, 205, 268), {}]], shade: [oval(0.98, -30, 150), oval(0.7, -10, 130)], ground: around([oval(1, 0, 360)], 20) };
}

/** A rose seen nearly from the front: five broad petals, five smaller ones over the gaps between them, and its stamens */
function rose({ at, size, turn, tilt = 0.9, lean = 0 }) {
  const chance = dice(Math.round(size * 37 + turn));
  const [c, s] = [Math.cos((lean * Math.PI) / 180), Math.sin((lean * Math.PI) / 180)];
  /** From the rose's own round measure (its edge is 1, straight ahead) to where it is seen */
  const put = (deg, line) => (t) => {
    const [along_, across] = line(t);
    const [x, y] = go(go([0, 0], deg, along_), deg + 90, across);
    const [u, v] = [(x * c + y * s) * tilt, y * c - x * s];
    return [at[0] + size * (u * c - v * s), at[1] + size * (u * s + v * c)];
  };
  const petal = (deg, r, wide) => {
    const dent = 0.03 + 0.03 * chance();
    const half = (k) => [
      cubic([0.1, 0], [0.22 * r, 0.3 * wide * k], [0.42 * r, 0.6 * wide * k], [0.78 * r, 0.56 * wide * k]),
      cubic([0.78 * r, 0.56 * wide * k], [(1.02 + dent) * r, 0.53 * wide * k], [1.06 * r, 0.2 * wide * k], [(0.97 - dent) * r, 0]),
    ];
    const [right, left] = [half(1), half(-1)].map((lines) => lines.map((line) => put(deg, line)));
    const creases = range(7).map((i) => {
      const a = (i - 3) / 3;
      const end = 0.66 - 0.13 * Math.abs(a) + 0.07 * chance();
      return [put(deg, (t) => [mix(0.32, end, t) * r, a * 0.4 * wide * mix(0.45, 1, t) * r]), {}];
    });
    const lip = [-1, 1].map((k) => [put(deg, cubic([0.86 * r, 0.4 * wide * k], [0.95 * r, 0.36 * wide * k], [0.97 * r, 0.22 * wide * k], [0.9 * r, 0.1 * wide * k])), {}]);
    return { outline: [...right, ...left].map((line) => [line, {}]), fine: [...creases, ...lip], shade: [-1, 1].map((k) => put(deg, (t) => [mix(0.12, 0.5, t) * r, 0.3 * wide * k * t * r])), ground: around([...right, back(left[1]), back(left[0])], 8) };
  };
  const stamens = range(22).map((i) => {
    const [deg, end] = [(360 * i) / 22 + 4 * chance(), (i % 2 ? 0.25 : 0.33) + 0.02 * chance()];
    return put(deg, (t) => [mix(0.12, end, t), 0]);
  });
  const eye = put(0, (t) => go([0, 0], t * 360, 0.105));
  return [
    { outline: [[eye, {}]], fine: stamens.map((l) => [l, {}]), beads: [...stamens.map((l) => l(1)), ...range(6).map((i) => put(60 * i, () => [0.055, 0])(0))], ground: [] },
    ...range(5).map((i) => petal(turn + 36 + 72 * i, 0.68, 0.72)),
    ...range(5).map((i) => petal(turn + 72 * i, 1, 0.98)),
  ];
}

/** A rosebud about to open, in its calyx, on its stalk */
function bud({ from, to, long, size, bend = 16 }) {
  const stalk = bough({ from, to, long, bend });
  const [foot, lean] = [stalk(1), way(stalk, 1)];
  const petal = (off, l, w, b) => leaf({ from: go(foot, lean, size * 0.05), to: lean + off, long: size * l, wide: size * w, belly: 0.5, bend: b });
  const sepal = (off, l, b) => leaf({ from: foot, to: lean + off, long: size * l, wide: size * 0.11, belly: 0.3, bend: b });
  return [sepal(-4, 0.95, 10), sepal(24, 1.15, 42), sepal(-28, 1.1, -48), petal(9, 1.5, 0.36, -22), petal(-9, 1.62, 0.4, 20), petal(0, 1.74, 0.42, 0), { outline: [], loose: [stalk], fine: [], ground: [] }];
}

/** A leaf of the rose: five toothed leaflets on one stalk */
function spray({ from, to, long, bend }) {
  const stalk = bough({ from, to, long, bend });
  const one = (t, side) => leaf({ from: stalk(t), to: way(stalk, t) + side * 62, long: long * (side ? 0.46 : 0.6) * (t < 0.6 ? 0.86 : 1), wide: long * 0.15 * (t < 0.6 ? 0.86 : 1), bend: -side * 20, belly: 0.44, teeth: 7, veins: 4, shade: side || 1 });
  return [one(1, 0), one(0.9, 1), one(0.84, -1), one(0.5, 1), one(0.42, -1), { outline: [], loose: [stalk], fine: [], ground: [] }];
}

function stem(line, thick, thin, thorns = []) {
  const half = (t) => mix(thick, thin, t);
  const sides = [1, -1].map((k) => beside(line, (t) => k * half(t)));
  const spikes = thorns.flatMap((s, i) => {
    const k = i % 2 ? 1 : -1;
    const [a, b, tip] = [beside(line, (t) => k * half(t))(s), beside(line, (t) => k * half(t))(s + 0.022), go(beside(line, (t) => k * half(t))(s + 0.004), way(line, s) + k * 78, 6)];
    return [[cubic(a, a, tip, tip), {}], [cubic(tip, go(tip, way(line, s), 2), b, b), {}]];
  });
  return { outline: [...sides.map((l) => [l, { steps: 400, least: 0.006 }]), ...spikes], fine: [], shade: [line, sides[0]], ground: around([sides[0], back(sides[1])], 60) };
}

/** A twig of olive: leaves in pairs, smaller towards its end, each lying over the one before it, and fruit where they join */
function twig(line, { size, from = 0.06, fruit = [], seed, thick = 0.032 }) {
  const chance = dice(seed);
  const long = longOf(line);
  const n = Math.round(((1 - from) * long) / (size * 0.37));
  const leaves = range(n).flatMap((i) => {
    const s = mix(from, 0.97, i / n);
    const young = 1 - 0.4 * s ** 2;
    return [1, -1].map((side) => {
      const at = s + (side * 0.07 * size) / long;
      return leaf({ from: line(at), to: way(line, at) + side * (mix(52, 30, s) + 9 * chance()), long: size * young * (1 + 0.13 * chance()), wide: size * 0.092 * young * (1 + 0.1 * chance()), bend: -side * (20 + 18 * chance()), belly: 0.43, shade: chance() > 0 ? 1 : -1 });
    });
  });
  leaves.push(leaf({ from: line(0.99), to: way(line, 0.99), long: size * 0.62, wide: size * 0.06, bend: 12 }));
  const olives = fruit.flatMap(([s, side, k = 1]) => [olive({ from: line(s), to: way(line, s) + side * 96, long: size * 0.24, size: size * 0.115 * k }), olive({ from: line(s + 0.01), to: way(line, s) + side * 40, long: size * 0.42, size: size * 0.1 * k })]);
  return { front: olives, stem: stem(line, size * thick, size * 0.012), leaves: leaves.reverse() };
}

/** The cord wound round the stems, and its two loose ends */
function cord({ at, deg, wide, ends }) {
  const turns = range(5).map((i) => {
    const middle = go(at, deg, (i - 2) * wide * 0.27);
    const [a, b] = [-1, 1].map((side) => go(middle, deg + 78, side * wide * 0.5));
    const sides = [-1, 1].map((k) => cubic(go(a, deg, k * wide * 0.125), go(go(a, deg, k * wide * 0.14 + wide * 0.12), deg + 78, wide * 0.3), go(go(b, deg, k * wide * 0.14 + wide * 0.12), deg + 78, -wide * 0.3), go(b, deg, k * wide * 0.125)));
    return { outline: sides.map((l) => [l, {}]), fine: [], shade: sides, ground: around([sides[0], back(sides[1])]) };
  });
  const loose = ends.map(({ knots }) => along(knots)).map((line) => {
    const tip = [line(1), way(line, 1)];
    return { outline: [1, -1].map((k) => [beside(line, () => k * 1.3), {}]), fine: range(5).map((i) => [bough({ from: tip[0], to: tip[1] + (i - 2) * 9, long: 13, bend: (i - 2) * 5 }), {}]), beads: [tip[0]], ground: around([beside(line, () => 1.3), back(beside(line, () => -1.3))], 30) };
  });
  return [...turns, ...loose];
}

/** Everything from the front to the back: a piece hides what lies behind it */
function drawn(box, pieces) {
  const grounds = pieces.map(({ ground }) => {
    const [x, y] = [0, 1].map((n) => ground.map((p) => p[n]));
    return { ground, box: [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)] };
  });
  const [edges, fine, beads, shades] = [[], [], [], []];
  pieces.forEach(({ outline, loose = [], fine: inner, beads: grains = [], shade }, i) => {
    const front = grounds.slice(0, i).filter(({ ground }) => ground.length);
    const hidden = (p) => front.some(({ ground, box: [x0, x1, y0, y1] }) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1 && inside(p, ground));
    for (const [line, options] of outline) edges.push([line, hidden, { least: 0.02, steps: 90, ...options }]);
    for (const line of loose) edges.push([line, hidden, { least: 0.02, steps: 60 }]);
    for (const [line, options] of inner) fine.push([line, hidden, { least: 0.12, steps: 40, ...options }]);
    beads.push(...grains.filter((p) => !hidden(p)));
    if (!shade) return;
    const [a, b] = shade;
    const covered = (p, t) => hidden(p) || hidden(b(t)) || hidden([0, 1].map((n) => (p[n] + b(t)[n]) / 2));
    for (const [from, to] of seen(a, covered, { steps: 60, least: 0.05 })) {
      const points = range(9).map((k) => mix(from, to, k / 8));
      shades.push(`M${[...points.map(a), ...points.reverse().map(b)].map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L')}Z`);
    }
  });
  return svg(
    box,
    `<g fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'>${path(edges, "stroke-width='1.15'")}${path(fine, "stroke-width='.65' stroke-opacity='.75'")}<path stroke-width='2.1' d='${beads.map((p) => `M${p.map(f).join(' ')}h0`).join('')}'/></g><path fill-opacity='.13' d='${shades.join('')}'/>`,
  );
}

/** Beside the words on a wide screen: 620 by 460, its lower left corner in the corner of the window */
export function wide() {
  const main = along([[22, 476], [90, 372], [132, 262], [212, 156], [326, 92], [446, 72], [562, 96]]);
  const second = along([main(0.27), [108, 214], [80, 146], [88, 70]]);
  const third = along([main(0.47), [286, 180], [388, 170], [484, 200], [552, 252]]);
  const stock = along([[-14, 432], [90, 372], [186, 330], [290, 306], [396, 310], [486, 340]]);
  const low = along([stock(0.36), [236, 372], [312, 404], [404, 408]]);
  const twigs = [
    twig(third, { size: 66, from: 0.12, fruit: [[0.5, 1, 0.95]], seed: 14 }),
    twig(main, { size: 84, from: 0.3, fruit: [[0.5, 1], [0.8, 1, 0.9]], seed: 5 }),
    twig(second, { size: 74, from: 0.1, fruit: [[0.5, -1]], seed: 9 }),
  ];
  return drawn([0, 0, 620, 460], [
    ...cord({ at: [88, 374], deg: -42, wide: 34, ends: [{ knots: [[98, 390], [122, 412], [106, 434], [128, 452]] }, { knots: [[104, 384], [150, 394], [172, 424], [222, 424], [262, 442]] }] }),
    ...rose({ at: [204, 312], size: 66, turn: 14, tilt: 0.94, lean: 30 }),
    ...rose({ at: [344, 288], size: 44, turn: 50, tilt: 0.84, lean: -20 }),
    ...bud({ from: stock(0.88), to: 6, long: 30, size: 30 }),
    ...bud({ from: low(0.98), to: 4, long: 10, size: 24, bend: -14 }),
    stem(stock, 3.1, 1.5, [0.2, 0.55, 0.78]),
    stem(low, 2.2, 1.2, [0.5]),
    ...spray({ from: stock(0.64), to: 78, long: 58, bend: -24 }),
    ...spray({ from: stock(0.76), to: -50, long: 50, bend: 26 }),
    ...spray({ from: low(0.46), to: 74, long: 40, bend: -30 }),
    ...twigs.flatMap(({ front }) => front),
    ...twigs.map(({ stem: own }) => own),
    ...twigs.flatMap(({ leaves }) => leaves),
  ]);
}

/** On a phone, under the words: 390 by 220 */
export function low() {
  const main = along([[2, 236], [40, 178], [64, 118], [116, 66], [186, 44], [264, 52], [330, 84]]);
  const second = along([main(0.3), [44, 92], [34, 46]]);
  const stock = along([[-10, 206], [40, 178], [104, 152], [176, 140], [240, 148], [290, 166]]);
  const twigs = [twig(main, { size: 54, from: 0.32, fruit: [[0.56, 1], [0.8, 1, 0.9]], seed: 5, thick: 0.036 }), twig(second, { size: 48, from: 0.14, seed: 9, thick: 0.036 })];
  return drawn([0, 0, 390, 220], [
    ...cord({ at: [38, 179], deg: -40, wide: 23, ends: [{ knots: [[46, 190], [60, 200], [52, 210], [66, 217]] }] }),
    ...rose({ at: [112, 144], size: 42, turn: 14, tilt: 0.94, lean: 30 }),
    ...rose({ at: [203, 138], size: 27, turn: 50, tilt: 0.84, lean: -20 }),
    ...bud({ from: stock(0.92), to: 10, long: 18, size: 21 }),
    stem(stock, 2.3, 1.3),
    ...spray({ from: stock(0.64), to: 66, long: 38, bend: -24 }),
    ...spray({ from: stock(0.8), to: -48, long: 32, bend: 26 }),
    ...twigs.flatMap(({ front }) => front),
    ...twigs.map(({ stem: own }) => own),
    ...twigs.flatMap(({ leaves }) => leaves),
  ]);
}
