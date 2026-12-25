/** A bough of the vine that hangs in from the upper corner, heavy with grapes. */
import { add, gap, way, mix, RAD, chance, through, twin, leaf, stem, tendril, ribbon, Sheet } from '../arabesque.mjs';

/** A vine leaf from where its stalk joins it: five lobes with a few teeth, an eye drilled between them */
const VINE_LEAF = twin({
  edge: [
    [[0, 0], [-8, 2], [-20, 9], [-29, 21], [-30, 35]],
    [[-30, 35], [-19, 36], [-6, 34], [5, 24]],
    [[5, 24], [1, 36], [2, 47], [9, 57]],
    [[9, 57], [18, 61], [28, 70], [39, 85]],
    [[39, 85], [41, 71], [46, 61], [54, 53]],
    [[54, 53], [49, 45], [45, 36], [41, 25]],
    [[41, 25], [50, 32], [58, 36], [68, 37]],
    [[68, 37], [71, 25], [83, 11], [104, 0]],
  ],
  spine: [[3, 0], [40, 0], [94, 0]],
  veins: [[[3, 1], [16, 32], [34, 74]], [[2, 2], [-7, 14], [-22, 29]], [[34, 1], [48, 14], [62, 31]], [[18, 38], [30, 46], [46, 52]], [[12, 24], [8, 36], [10, 50]], [[58, 1], [68, 8], [78, 13]]],
  beads: [[9, 17, 1.6], [43, 17, 1.6]],
});
/** A bunch of grapes hanging from a place; those along its middle lie in front */
function bunch(sheet, from, { long = 170, wide = 84, r = 8.6, swing = 0, wing = 0, luck }) {
  // its middle line, and how wide it is on its way down
  const mid = (t) => [from[0] + swing * t * t * long, from[1] + r + t * (long - 2 * r)];
  const half = (t) => (wide / 2) * (t < 0.24 ? Math.sin((0.3 + (0.7 * t) / 0.24) * 90 * RAD) : 1 - ((t - 0.24) / 0.76) ** 1.8);
  const rows = Math.round((long - 2 * r) / (r * 1.42));
  const all = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const h = half(t);
    const shoulder = wing && t > 0.08 && t < 0.44 ? r * 3.2 * Math.sin(((t - 0.08) / 0.36) * Math.PI) : 0;
    for (let x = -h - (wing < 0 ? shoulder : 0) + (j % 2) * r * 0.8; x <= h + (wing > 0 ? shoulder : 0) + 0.1; x += r * 1.62) all.push({ c: add(mid(t), [x + (luck() - 0.5) * r * 0.5, (luck() - 0.5) * r * 0.5]), z: -Math.abs(x) / (wide / 2) + luck() * 0.8 });
  }
  all.sort((a, b) => a.z - b.z);
  const rim = (s) => Array.from({ length: 12 }, (_, i) => add(mid(i / 11), [s * half(i / 11), 0]));
  sheet.hide([...rim(-1), ...rim(1).reverse()]);
  // the light falls on those in front
  all.forEach(({ c }, i) => sheet.berry(c, r, { fine: i > all.length * 0.4 ? [Array.from({ length: 6 }, (_, n) => add(c, way((200 + n * 10) * RAD, r * 0.6)))] : [] }));
}
/** A bough from the upper right corner: its `canes`, and what hangs on them, from the furthest to the nearest.
 *  A leaf: [cane, foot, direction, size, bend, how wide each half is]; a bunch: [cane, from where, its form] */
function grapes({ box, canes, things }) {
  const luck = chance(11);
  const sheet = new Sheet(box);
  const st = Object.fromEntries(Object.entries(canes).map(([name, { knots, wide }]) => [name, stem(through(knots), wide)]));
  const on = (name, x) => st[name].p.reduce((best, p, i) => (gap(p, x) < gap(st[name].p[best], x) ? i : best), 0);
  for (const { cane, leaf: l, bunch: b, curl } of things) {
    if (l) {
      const [name, foot, a, size, bend, wide] = l;
      const p = st[name].p[Math.max(0, on(name, foot) - 4)];
      const stalk = through([p, add([mix(p[0], foot[0], 0.5), mix(p[1], foot[1], 0.5)], way(a - Math.PI / 2, 4)), foot]);
      const { edge, veins, beads } = leaf(VINE_LEAF, { at: foot, a, size, bend, side: 1, wide });
      // a leaf at the end of a cane needs no stalk
      if (gap(p, foot) > 14) sheet.lay({ outline: [ribbon(stem(stalk, [2, 1.3]))], halo: 1.2 });
      sheet.lay({ outline: [edge], fine: size > 40 ? veins : veins.slice(0, 5), dots: size > 60 ? beads : [], halo: 1.4 });
    } else if (b) {
      const [name, from, form] = b;
      const p = st[name].p[on(name, from)];
      const to = [from[0], p[1] + form.drop];
      sheet.lay({ outline: [ribbon(stem(through([p, add(p, [4, form.drop * 0.36]), to]), [2.1, 1.5]))], halo: 1.2 });
      bunch(sheet, to, { ...form, luck });
    } else if (curl) {
      const [name, from, a, size, turn] = curl;
      sheet.lay({ lines: [tendril(st[name].p[on(name, from)], a, size, turn)] });
    } else sheet.lay({ outline: [ribbon(st[cane])], halo: 1.5 });
  }
  return sheet.svg({ tol: 0.3 });
}
export const grapesWide = () =>
  grapes({
    box: [0, 0, 671, 560],
    canes: {
      along: { knots: [[700, -20], [600, 32], [500, 34], [400, 62], [300, 58], [210, 92], [130, 86]], wide: [7, 4.8, 3, 1.3] },
      across: { knots: [[640, 14], [566, 70], [540, 150], [480, 230], [440, 320], [360, 384], [330, 400]], wide: [4.6, 3.2, 1.3] },
      down: { knots: [[690, 0], [646, 80], [652, 180], [622, 280], [634, 370], [600, 440]], wide: [4.6, 3.2, 1.3] },
    },
    things: [
      { curl: ['along', [250, 80], 2.5, 78, 1] },
      { curl: ['across', [396, 360], 2.9, 36, 1] },
      { curl: ['down', [630, 330], 2.4, 62, 1] },
      { cane: 'down' },
      { leaf: ['down', [636, 262], 1.9, 108, 0.25, [0.62, 1]] },
      { leaf: ['down', [602, 440], 2, 74, -0.3, [1, 0.72]] },
      { cane: 'across' },
      { leaf: ['across', [452, 262], 2.65, 100, -0.35, [1, 0.6]] },
      { bunch: ['across', [540, 140], { long: 168, wide: 88, swing: -0.06, drop: 26, wing: 1 }] },
      { bunch: ['across', [420, 340], { long: 104, wide: 64, swing: -0.08, drop: 18 }] },
      { leaf: ['across', [338, 398], 2.8, 62, 0.4, [0.55, 1]] },
      { leaf: ['along', [452, 66], 2.1, 112, 0.25, [1, 0.8]] },
      { cane: 'along' },
      { bunch: ['along', [372, 60], { long: 206, wide: 98, wing: -1, swing: -0.05, drop: 34 }] },
      { leaf: ['along', [590, 62], 1.35, 134, 0.25] },
      { leaf: ['along', [284, 84], 2.1, 96, 0.4, [0.66, 1]] },
      { leaf: ['along', [212, 74], -2.75, 66, -0.5, [0.4, 1]] },
      { leaf: ['along', [128, 88], 2.6, 56, -0.4, [1, 0.6]] },
    ],
  });
export const grapesLow = () =>
  grapes({
    box: [0, 0, 390, 210],
    canes: {
      along: { knots: [[420, -16], [340, 18], [262, 14], [186, 34], [112, 26], [50, 44]], wide: [5, 3.4, 1.2] },
      down: { knots: [[396, 2], [366, 58], [367, 112], [350, 154]], wide: [3.4, 2.2, 1.2] },
    },
    things: [
      { curl: ['down', [366, 110], 2.5, 34, 1] },
      { cane: 'down' },
      { leaf: ['down', [351, 153], 2.2, 46, -0.3, [1, 0.7]] },
      { leaf: ['along', [226, 38], 2, 68, 0.25, [1, 0.8]] },
      { cane: 'along' },
      { bunch: ['along', [282, 18], { long: 146, wide: 72, r: 7, wing: -1, swing: -0.05, drop: 26 }] },
      { leaf: ['along', [330, 34], 1.35, 82, 0.25] },
      { bunch: ['along', [172, 34], { long: 92, wide: 52, r: 6.4, swing: -0.08, drop: 20 }] },
      { leaf: ['along', [118, 42], 2.1, 56, 0.4, [0.66, 1]] },
      { leaf: ['along', [48, 44], 2.6, 38, -0.4, [1, 0.6]] },
    ],
  });
