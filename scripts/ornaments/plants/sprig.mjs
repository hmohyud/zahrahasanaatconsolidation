/** A sprig of lentils that comes out from behind a number and goes halfway round it. */
import { add, way, mix, clamp, RAD, last, through, twin, leaf, stem, beside, tendril, ribbon, Sheet } from '../arabesque.mjs';

const OVAL = twin({ edge: [[[0, 0], [14, 17], [46, 25], [78, 17], [100, 0]]], spine: [[8, 0], [48, 0], [84, 0]] });
/** A short pod; two lentils press through its side */
const POD = {
  edge: [[[0, 2], [14, 11], [30, 16], [47, 14], [64, 16], [82, 11], [96, 2], [112, 4]], [[112, 4], [96, -5], [80, -17], [62, -21], [46, -18], [28, -20], [12, -9], [0, -2]]],
  veins: [[[21, 6], [33, 8], [40, -3], [34, -12]], [[55, 6], [67, 7], [73, -4], [66, -13]]],
};
/** A lentil's leaf: small leaves in pairs on a fine rib, and a tendril at its end */
function feather(sheet, from, a, { long = 110, bend = -0.8 }) {
  const rib = [];
  for (let i = 0, p = from, h = a; i <= 40; i++) [rib[i], p, h] = [p, add(p, way(h, long / 40)), h + bend / 40];
  const st = stem(rib, [1.1, 0.8]);
  const pairs = clamp(Math.round(long / 20), 4, 7);
  for (let i = pairs - 1; i >= 0; i--) {
    const t = i / (pairs - 1);
    const j = Math.round(mix(0.2, 0.97, t) * (st.p.length - 1));
    const size = long * (0.17 + 0.07 * Math.sin(Math.PI * (0.12 + 0.68 * t))) + 4;
    for (const s of [1, -1]) {
      const l = leaf(OVAL, { at: beside(st, j, s * 1.4), a: st.a[j] + s * mix(1.05, 0.62, t), size, bend: -s * 0.25, side: -s });
      sheet.lay({ outline: [l.edge], fine: size > 15 ? l.veins : [], halo: 0.8 });
    }
  }
  sheet.lay({ lines: [st.p, tendril(last(st.p), last(st.a), long * 0.24, Math.sign(bend), 1.6)] });
}
/** The number stands from 60 to 280, two lines of 120, and ends at 339, on a phone at 365. The sprig comes out from under it,
 *  goes round its end and halfway back over it. `leaves` and `pods`: how far along the stem, how far away from it, how long.
 *  The pods stay to the right of where the number ends, so that they touch no letter, however large it is */
function sprig({ width, round, leaves, pods, line }) {
  const sheet = new Sheet([0, -45, width, 410]);
  const main = stem(through(round), [3.2, 2.7, 1.1]);
  const on = (u, s, lean) => {
    const i = Math.round(u * (main.p.length - 1));
    return [beside(main, i, s * main.w[i] * 0.6), main.a[i] + s * lean * RAD];
  };
  for (const [u, lean, long] of leaves) feather(sheet, ...on(u, 1, lean), { long });
  for (const [u, lean, ...sizes] of pods) {
    const [p, a] = on(u, -1, lean);
    const st = stem(through([p, add(p, way(a, 16)), add(p, way(a - 0.4, 32))]), [1.3, 1]);
    sheet.lay({ outline: [ribbon(st)], halo: 0.8 });
    sizes.forEach((size, i) => {
      const s = i ? -1 : 1;
      const l = leaf(POD, { at: last(st.p), a: last(st.a) + s * 0.5 * (sizes.length - 1), size, bend: s * 0.3, side: -s });
      sheet.lay({ outline: [l.edge], fine: l.veins, halo: 0.8 });
    });
  }
  sheet.lay({ outline: [ribbon(main)], halo: 1.2 });
  sheet.lay({ lines: [tendril(last(main.p), last(main.a), 46, 1, 1.8)] });
  return sheet.svg({ tol: 0.25, ...line });
}
export const sprigWide = () =>
  sprig({
    width: 612,
    round: [[-30, 312], [90, 322], [220, 318], [344, 292], [440, 222], [468, 132], [414, 58], [318, 30], [232, 42]],
    leaves: [[0.2, 32, 70], [0.35, 38, 104], [0.485, 46, 138], [0.615, 52, 146], [0.745, 34, 112], [0.86, 34, 80], [0.95, 30, 50]],
    pods: [[0.545, 66, 42, 34], [0.66, 62, 44], [0.785, 56, 34]],
  });
export const sprigLow = () =>
  sprig({
    width: 490,
    round: [[-30, 312], [90, 322], [210, 320], [320, 300], [404, 240], [432, 156], [398, 76], [312, 36], [226, 42]],
    leaves: [[0.2, 32, 66], [0.35, 36, 90], [0.49, 30, 100], [0.62, 26, 100], [0.75, 26, 92], [0.87, 28, 70], [0.955, 26, 46]],
    pods: [[0.6, 28, 36]],
    line: { line: 1.7, thin: 1.15 },
  });
