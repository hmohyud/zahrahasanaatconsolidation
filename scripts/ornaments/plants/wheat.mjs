/** Ears of wheat bent by a wind that carries off a few grains. */
import { add, way, mix, clamp, last, chance, through, lengths, along, leaf, stem, ribbon, Sheet } from '../arabesque.mjs';

const GRAIN = { edge: [[[0, 1], [20, 16], [50, 20], [80, 11], [100, 0]], [[100, 0], [80, -7], [52, -13], [22, -11], [0, -1]]], veins: [[[16, 2], [46, 5], [80, 2.5]]] };
export const BLADE = { edge: [[[0, 1.6], [24, 3.4], [58, 3], [84, 1.4], [100, 0]], [[100, 0], [84, -0.6], [58, -1.6], [24, -2.2], [0, -1.6]]], veins: [[[8, 0.4], [44, 0.8], [82, 0.4]]] };
/** An ear on the last part of a stalk: grains left and right and in the middle, each with its beard */
function ear(sheet, line, { long = 128, size = 27, beard = 60, luck }) {
  const total = last(lengths(line));
  const end = along(line, 1);
  const swell = (t) => size * (t < 0.3 ? mix(0.82, 1.06, t / 0.3) : mix(1.06, 0.5, ((t - 0.3) / 0.7) ** 1.5));
  const grains = [];
  for (let d = 0; d < long; ) {
    const t = d / long;
    const k = swell(t);
    const { p, a } = along(line, 1 - (long - d) / total);
    for (const s of [1, -1]) grains.push({ p: add(p, way(a + (s * Math.PI) / 2, 1.6 * (1 - t))), a: a + s * mix(0.52, 0.2, t), size: k, s });
    grains.push({ p: add(p, way(a, k * 0.32)), a, size: k * 0.86, s: 0 });
    d += k * 0.6;
  }
  for (const g of grains.reverse()) {
    if (g.s) {
      const tip = add(g.p, way(g.a, g.size));
      const b = beard * mix(0.8, 1.15, luck());
      const aim = mix(g.a, end.a, 0.72);
      sheet.lay({ fine: [through([tip, add(tip, way(mix(g.a, aim, 0.55), b * 0.42)), add(tip, way(aim, b))])] });
    }
    const l = leaf(GRAIN, { at: g.p, a: g.a, size: g.size, bend: -g.s * 0.3, side: -g.s || 1 });
    sheet.lay({ outline: [l.edge], fine: g.s && g.size > size * 0.7 ? l.veins : [], halo: 0.7 });
  }
}
/** Everything stands on the lower left corner and leans the way the wind goes. A stalk runs from its foot to the tip of
 *  its ear, `long` of which is the ear; those behind come first, and blades wherever they lie between them */
function wheat({ box, seed = 5, size, beard, things, loose }) {
  const luck = chance(seed);
  const sheet = new Sheet(box);
  for (const { stalk, long, blade, lean, tall, bend } of things) {
    if (stalk) {
      const line = through(stalk);
      sheet.lay({ outline: [ribbon(stem(line, [2.4, 1.1]))], halo: 1.4 });
      ear(sheet, line, { long, size, beard, luck });
    } else {
      const l = leaf(BLADE, { at: blade, a: lean, size: tall, bend, side: 1, wide: clamp(190 / tall, 0.8, 1.8) });
      sheet.lay({ outline: [l.edge], fine: l.veins, halo: 1.3 });
    }
  }
  // a few grains that the wind has carried off
  for (const [x, y, a, k] of loose) {
    const l = leaf(GRAIN, { at: [x, y], a, size: k, side: 1 });
    sheet.lay({ outline: [l.edge], fine: k > 14 ? l.veins : [] });
  }
  return sheet.svg();
}
export const wheatWide = () =>
  wheat({
    box: [0, 0, 671, 560],
    things: [
      { blade: [-50, 600], lean: -1.5, tall: 330, bend: 1 },
      { stalk: [[-80, 520], [-52, 350], [-8, 206], [56, 104], [134, 56]], long: 104 },
      { stalk: [[-10, 600], [2, 460], [32, 338], [92, 236], [180, 178]], long: 106 },
      { stalk: [[-44, 600], [-20, 420], [38, 246], [150, 124], [296, 84], [374, 104]], long: 138 },
      { blade: [96, 590], lean: -1.2, tall: 220, bend: 1.7 },
      { stalk: [[70, 600], [104, 510], [164, 430], [250, 384], [336, 382]], long: 112 },
      { blade: [28, 520], lean: -1.28, tall: 250, bend: 1.5 },
      { stalk: [[10, 600], [48, 450], [130, 320], [252, 240], [392, 230], [474, 270]], long: 142 },
      { stalk: [[126, 600], [196, 524], [306, 474], [426, 470], [520, 504]], long: 126 },
      { blade: [-30, 600], lean: -1.25, tall: 290, bend: 1.5 },
      { blade: [40, 610], lean: -1.05, tall: 200, bend: 1.3 },
    ],
    loose: [[470, 128, -0.1, 19], [548, 176, 0.35, 16], [600, 120, -0.3, 13]],
  });
export const wheatLow = () =>
  wheat({
    box: [0, 0, 390, 200],
    size: 21,
    beard: 40,
    things: [
      { stalk: [[-70, 190], [-46, 110], [0, 48], [62, 26]], long: 72 },
      { stalk: [[-30, 230], [-6, 150], [48, 78], [130, 48], [186, 58]], long: 84 },
      { blade: [-10, 220], lean: -1.2, tall: 130, bend: 1.4 },
      { stalk: [[10, 230], [40, 172], [100, 126], [180, 112], [244, 130]], long: 86 },
      { blade: [70, 220], lean: -0.95, tall: 110, bend: 1.2 },
      { stalk: [[60, 240], [110, 196], [190, 168], [270, 168], [326, 184]], long: 78 },
      { blade: [-30, 214], lean: -1.0, tall: 130, bend: 1.3 },
    ],
    loose: [[250, 66, -0.05, 14], [306, 92, 0.3, 12], [348, 62, -0.3, 10]],
  });
