/** The crown of a date palm that leans in from the edge. */
import { add, way, mix, RAD, last, chance, through, lengths, along, twin, winding, leaf, stem, beside, ribbon, Sheet } from '../arabesque.mjs';

const LEAFLET = { edge: [[[0, 1.6], [22, 4.2], [54, 3.8], [100, 0]], [[100, 0], [54, -2], [22, -3], [0, -1.6]]] };
/** A frond: leaflets on both sides of a rib. Nothing behind it shows through between them */
function frond(sheet, knots, { longest = 120, every = 17, bare = 0.12, droop = 0.3, wide = [3.2, 0.9] }) {
  const rib = stem(through(knots), wide);
  const pairs = Math.round((rib.total * (1 - bare)) / every);
  const leaflets = [];
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const j = Math.round(mix(bare, 0.97, t ** 1.2) * (rib.p.length - 1));
    const size = longest * (t < 0.3 ? mix(0.42, 1, Math.sin((t / 0.3) * 90 * RAD)) : mix(1, 0.3, ((t - 0.3) / 0.7) ** 1.4));
    for (const s of [1, -1]) {
      const dir = rib.a[j] + s * mix(66, 20, t ** 0.8) * RAD;
      // they bend towards the tip of the frond, and hang a little
      leaflets.push({ at: beside(rib, j, s * (rib.w[j] + 0.9)), a: dir, size, bend: -s * 0.4 + Math.cos(dir) * droop * (size / longest), side: -s, wide: 0.6 + 46 / size });
    }
  }
  const tips = (s) => leaflets.filter((_, i) => i % 2 === s).map((l) => winding(l)(1, 0));
  sheet.hide([rib.p[0], ...tips(0), last(rib.p), ...tips(1).reverse()]);
  for (const place of leaflets.reverse()) sheet.lay({ outline: [leaf(LEAFLET, place).edge], halo: 0.8 });
  sheet.lay({ outline: [leaf(LEAFLET, { at: last(rib.p), a: last(rib.a), size: longest * 0.3, side: 1, wide: 1.6 }).edge] });
  sheet.lay({ outline: [ribbon(rib)] });
}
/** The trunk: the feet of old leaves, each a pointed scale, the lower ones over the upper */
function trunk(sheet, foot, top, wide, rows) {
  const SCALE = twin({ edge: [[[0, 34], [30, 36], [60, 30], [82, 14], [100, 0]]], spine: [[60, 0], [88, 0]] });
  const a = Math.atan2(top[1] - foot[1], top[0] - foot[0]);
  const side = (s) => [add(foot, way(a + Math.PI / 2, s * wide[0] * 1.3)), add(top, way(a + Math.PI / 2, s * wide[1] * 1.3))];
  sheet.lay({ outline: [[[...side(1), ...side(-1).reverse()]]], drawn: false });
  for (let j = rows; j >= 0; j--) {
    const c = [mix(foot[0], top[0], j / rows), mix(foot[1], top[1], j / rows)];
    const w = mix(wide[0], wide[1], (j / rows) ** 0.7);
    const n = j % 2 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const l = leaf(SCALE, { at: add(c, way(a + Math.PI / 2, (i - (n - 1) / 2) * w)), a: a + (i - (n - 1) / 2) * 0.12, size: w * 1.7, side: 1, wide: 0.9 });
      sheet.lay({ outline: [l.edge], fine: l.veins });
    }
  }
}
/** Dates on hanging strings, the outer strings behind the inner ones */
function dates(sheet, line, { strings = 5, long = 126, luck }) {
  const st = stem(through(line), [2.4, 1.3]);
  const p = last(st.p);
  const DATE = twin({ edge: [[[0, 0], [10, 26], [48, 36], [88, 24], [100, 0]]] });
  const hung = [];
  for (let i = 0; i < strings; i++) {
    const t = (i + 0.5) / strings - 0.5;
    const l = long * (1 - 0.9 * t * t) * mix(0.8, 1.04, luck());
    hung.push({ t, line: through([p, add(p, [t * 34, l * 0.24]), add(p, [t * 62, l * 0.6]), add(p, [t * 64, l])]) });
  }
  hung.sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
  for (const { line: l } of hung) {
    sheet.lay({ fine: [l] });
    const n = Math.round(last(lengths(l)) / 11);
    for (let i = 3; i <= n; i++) {
      const { p: q, a } = along(l, i / n);
      const d = leaf(DATE, { at: q, a: i === n ? a : a + (i % 2 ? 0.7 : -0.7), size: 13, side: 1 });
      sheet.lay({ outline: [d.edge] });
    }
  }
  sheet.lay({ outline: [ribbon(st)], halo: 1 });
}
export const palmWide = () => {
  const luck = chance(2);
  const sheet = new Sheet([0, 0, 671, 560]);
  const c = [26, 232];
  frond(sheet, [c, [26, 160], [58, 100], [124, 62], [204, 70]], { longest: 78 });
  frond(sheet, [c, [100, 138], [232, 92], [386, 118], [506, 214]], { longest: 122 });
  frond(sheet, [c, [56, 270], [82, 344], [78, 436]], { longest: 76, every: 16 });
  frond(sheet, [c, [124, 202], [256, 240], [364, 334], [414, 452]], { longest: 112 });
  dates(sheet, [c, [72, 230], [134, 248], [162, 300]], { luck });
  trunk(sheet, [2, 590], [20, 240], [28, 20], 11);
  return sheet.svg({ tol: 0.3 });
};
/** On a phone the crown alone leans in from the edge */
export const palmLow = () => {
  const luck = chance(2);
  const sheet = new Sheet([0, 0, 390, 210]);
  const c = [-34, 150];
  frond(sheet, [c, [40, 84], [146, 56], [262, 72], [350, 136]], { longest: 64, every: 12 });
  frond(sheet, [c, [50, 134], [132, 142], [204, 178], [244, 226]], { longest: 58, every: 12 });
  return sheet.svg({ tol: 0.3 });
};
