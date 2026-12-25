/** A meadow that has grown up against the edge like a wave, and is low turf before it reaches the words. */
import { add, way, mix, clamp, RAD, last, chance, through, twin, leaf, stem, beside, curlInto, ribbon, Sheet } from '../arabesque.mjs';
import { LILY, pair, shoot } from './blossom.mjs';
import { BLADE } from './wheat.mjs';

const CAPSULE = twin({
  edge: [[[0, 2], [8, 6], [16, 20], [36, 30], [60, 27], [74, 17]], [[74, 17], [80, 24], [90, 27]], [[90, 27], [90, 14], [93, 0]]],
  spine: [[20, 0], [46, 1], [70, 0]],
  veins: [[[18, 10], [40, 16], [68, 9]], [[74, 17], [77, 8], [78, 0]]],
});
const BELL = twin({ edge: [[[0, 2], [12, 13], [34, 19], [62, 18], [84, 24], [100, 36]], [[100, 36], [90, 22], [96, 14]], [[96, 14], [102, 7], [106, 0]]], spine: [[14, 0], [50, 0], [94, 0]] });
const TULIP = [
  ...pair({ edge: [[[12, 6], [30, 24], [58, 30], [96, 34]], [[96, 34], [86, 18], [70, 8], [40, 0]]] }),
  twin({ edge: [[[0, 2], [10, 13], [34, 19], [64, 15], [86, 6], [100, 0]]], spine: [[16, 0], [50, 0], [82, 0]], veins: [[[20, 6], [46, 9], [74, 5]]] }),
];
const CLOVER = twin({ edge: [[[0, 0], [22, 20], [52, 30], [82, 24], [94, 8]], [[94, 8], [90, 3], [89, 0]]], spine: [[10, 0], [46, 0], [82, 0]] });
const DROP = twin({ edge: [[[0, 0], [30, 20], [66, 18], [100, 0]]] });

/** What grows in a meadow. All of it stands on the foot of the sheet: `x`, how `tall`, how far its head leans over */
class Meadow {
  constructor(sheet, seed) {
    [this.sheet, this.foot, this.luck] = [sheet, sheet.y + sheet.h, chance(seed)];
  }
  lay(kinds, place, more = {}) {
    [kinds].flat().forEach((kind, i) => {
      const l = leaf(kind, place);
      this.sheet.lay({ outline: [l.edge], fine: place.size > 17 ? l.veins : [], dots: l.beads.filter((d) => d[2] > 0.6), halo: i ? 0 : 1, ...more });
    });
  }
  stalk(knots, wide = 1.7) {
    const st = stem(through(knots), [wide, wide * 0.65]);
    this.sheet.lay({ outline: [ribbon(st)], halo: 1 });
    return { ...st, top: { at: last(st.p), a: last(st.a) } };
  }
  rise(x, tall, lean, wide) {
    const y = this.foot;
    return this.stalk([[x, y + 14], [x + lean * 0.1, y - tall * 0.34], [x + lean * 0.42, y - tall * 0.72], [x + lean, y - tall]], wide);
  }
  /** Long leaves from one foot, opening like a fan */
  tuft(x, tall, n, spread = 1) {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      const size = tall * mix(0.7, 1, this.luck()) * (1 - Math.abs(t) * 0.4);
      const lean = t * 1.9 * spread + (this.luck() - 0.5) * 0.3;
      this.lay(BLADE, { at: [x + t * 14, this.foot + 10], a: -Math.PI / 2 + lean * 0.35, size, bend: lean, side: lean > 0 ? 1 : -1, wide: clamp(150 / size, 0.9, 2.2) });
    }
  }
  lily(x, tall, lean, head = 'open', big = 0.36) {
    const st = this.rise(x, tall, lean, clamp(tall / 130, 1.2, 2.6));
    const s = lean > 0 ? -1 : 1;
    const bud = shoot(st, Math.round(st.p.length * 0.52), { side: s, length: tall * 0.28, out: 44, back: 36 });
    this.sheet.lay({ outline: [ribbon(bud)], halo: 1 });
    this.lay(LILY.bud, { at: last(bud.p), a: last(bud.a), size: tall * 0.15 });
    this.lay(LILY[head], { ...st.top, size: tall * big, bend: lean * 0.004 });
    for (const [u, side, z] of [[0.24, 1, 0.34], [0.38, -1, 0.3]]) {
      const i = Math.round(st.p.length * u);
      this.lay('split', { at: beside(st, i, side * st.w[i]), a: st.a[i] + side * 26 * RAD, size: tall * z, bend: -side * 0.5, side: -side });
    }
  }
  /** Broad split leaves from one foot, the largest in front */
  broad(x, tall, lean, n = 3) {
    for (let i = n - 1; i >= 0; i--) {
      const s = i % 2 ? 1 : -1;
      const size = tall * (1 - i * 0.2);
      this.lay(i % 3 === 1 ? 'half' : 'split', { at: [x + s * i * 5, this.foot + 8], a: -Math.PI / 2 + lean + s * (0.18 + i * 0.16), size, bend: s * (0.35 + i * 0.12), side: -s, wide: 1.15 });
    }
  }
  tulip(x, tall, lean) {
    const st = this.rise(x, tall, lean);
    this.lay(TULIP, { ...st.top, size: tall * 0.25, bend: lean * 0.004 });
    this.lay(BLADE, { at: [x - 5, this.foot + 10], a: -1.75, size: tall * 0.72, bend: -0.7, side: -1, wide: clamp(230 / tall, 1.4, 2.6) });
    this.lay(BLADE, { at: [x + 5, this.foot + 10], a: -1.3, size: tall * 0.6, bend: 0.9, side: 1, wide: clamp(230 / tall, 1.4, 2.6) });
  }
  poppy(x, tall, lean) {
    const st = this.rise(x, tall, lean, 1.4);
    this.lay(CAPSULE, { ...st.top, size: tall * 0.18 });
    const s = lean > 0 ? -1 : 1;
    const y = this.foot;
    const nod = this.stalk([[x, y + 14], [x + s * tall * 0.04, y - tall * 0.3], [x + s * tall * 0.14, y - tall * 0.6], [x + s * tall * 0.27, y - tall * 0.66], [x + s * tall * 0.33, y - tall * 0.55]], 1.3);
    this.lay(LILY.bud, { ...nod.top, size: tall * 0.13 });
    this.tuft(x, tall * 0.34, 3, 1.3);
  }
  /** Quaking grass: drops that hang on hairs */
  grass(x, tall, lean) {
    const s = Math.sign(lean) || 1;
    const st = this.rise(x, tall, lean, 1.1);
    for (let i = 0; i < 9; i++) {
      const j = Math.round(st.p.length * mix(0.56, 0.98, i / 8));
      const p = st.p[Math.min(j, st.p.length - 1)];
      const side = i % 2 ? 1 : -1;
      const reach = tall * 0.13 * (1 - i * 0.075);
      const to = add(p, [side * reach + s * 3, -reach * 0.1 + 3]);
      this.sheet.lay({ fine: [through([p, add(p, [side * reach * 0.5, -reach * 0.42]), to])] });
      this.lay(DROP, { at: to, a: Math.PI / 2 - side * 0.5, size: tall * 0.062 * (1 - i * 0.03) + 3 }, { fine: [], halo: 0.4 });
    }
    this.tuft(x, tall * 0.44, 3, 1.2);
  }
  bells(x, tall, lean) {
    const s = Math.sign(lean) || 1;
    const y = this.foot;
    const st = this.stalk([[x, y + 14], [x + lean * 0.05, y - tall * 0.5], [x + lean * 0.36, y - tall * 0.92], [x + lean * 0.8, y - tall * 0.96], [x + lean * 1.12, y - tall * 0.78]]);
    for (let i = 0; i < 5; i++) {
      const p = st.p[Math.min(Math.round(st.p.length * mix(0.6, 0.99, i / 4)), st.p.length - 1)];
      const drop = through([p, add(p, [s * 5, tall * 0.024]), add(p, [s * 6, tall * (0.06 - i * 0.004)])]);
      this.sheet.lay({ lines: [drop] });
      this.lay(BELL, { at: last(drop), a: Math.PI / 2 - s * 0.1, size: tall * (0.1 - i * 0.011) });
    }
    this.tuft(x, tall * 0.46, 4, 1.1);
  }
  /** A fern leaf still rolled up */
  crozier(x, tall, lean) {
    const s = Math.sign(lean) || 1;
    const st = stem(through([[x, this.foot + 14], [x, this.foot - tall * 0.3], [x + lean * 0.3, this.foot - tall * 0.74]]), [1.8, 1.8]);
    const R = tall * 0.17;
    const c = curlInto(st, add(last(st.p), [s * R, -R * 0.12]), R, { turn: s, turns: 1.5, eye: 0.16, width: 1, thin: 1, from: 0.5, to: 1, slack: 0 });
    const whole = stem([...st.p.slice(0, c.i), ...c.line], [1.8, 0.9]);
    const n = Math.round(whole.p.length / 7);
    for (let i = 0; i < n; i++) {
      const u = 0.28 + (0.5 * i) / n;
      const j = Math.round(whole.p.length * u);
      this.lay('blade', { at: beside(whole, j, -s * whole.w[j]), a: whole.a[j] - s * 0.9, size: tall * 0.1 * (1.2 - u), bend: s * 0.6, side: s, wide: 1.5 }, { halo: 0.3, fine: [] });
    }
    this.sheet.lay({ outline: [ribbon(whole)], halo: 1 });
    this.tuft(x, tall * 0.36, 2);
  }
  clover(x, tall, lean) {
    for (const [k, d] of [[1, 1], [0.62, -1.2]]) {
      const st = this.rise(x, tall * k, lean * d, 0.9);
      for (const t of [-1.25, 1.25, 0]) this.lay(CLOVER, { at: st.top.at, a: st.top.a + t, size: tall * 0.22 * (0.7 + 0.3 * k) });
    }
    const st = this.rise(x + 4, tall * 1.2, lean * 0.2, 0.9);
    this.sheet.lay({ dots: Array.from({ length: 19 }, (_, i) => [...add(st.top.at, way(i * 2.4, Math.sqrt(i) * tall * 0.032)), clamp(tall * 0.014, 0.9, 1.5)]) });
  }
}
const meadow = ({ box, seed, plants }) => {
  const m = new Meadow(new Sheet(box), seed);
  for (const [kind, ...how] of plants) m[kind](...how);
  return m.sheet.svg({ tol: 0.3 });
};
/** It has grown up against the edge of the window like a wave, and is low turf before it reaches the words */
export const meadowWide = () =>
  meadow({
    box: [0, 0, 1440, 500],
    seed: 8,
    plants: [
      // the tallest, at the edge
      ['bells', 1452, 446, -206],
      ['crozier', 1196, 300, -60],
      ['lily', 1396, 312, -16, 'great', 0.47],
      ['grass', 1096, 246, -50],
      // before them
      ['broad', 1448, 236, -0.16, 3],
      ['lily', 1284, 236, -40, 'open', 0.45],
      ['poppy', 1146, 176, -30],
      ['tulip', 1342, 196, -18],
      ['broad', 1300, 150, -0.1, 3],
      ['bells', 1050, 172, -66],
      ['tulip', 1216, 150, -18],
      ['lily', 1000, 112, -18, 'open'],
      ['clover', 1384, 116, -12],
      // the turf, lower and lower
      ['grass', 950, 82, -14],
      ['tulip', 908, 56, -8],
      ['clover', 872, 38, -6],
      ['poppy', 834, 32, -6],
      ['tuft', 796, 25, 4],
      ['tuft', 760, 18, 4],
    ],
  });

export const meadowLow = () =>
  meadow({
    box: [0, 0, 390, 210],
    seed: 8,
    plants: [
      ['bells', 398, 194, -96],
      ['crozier', 268, 134, -28],
      ['lily', 364, 134, -8, 'great', 0.5],
      ['broad', 392, 104, -0.16, 3],
      ['lily', 306, 98, -18, 'open', 0.48],
      ['grass', 224, 106, -22],
      ['tulip', 336, 78, -8],
      ['broad', 322, 60, -0.1, 3],
      ['poppy', 252, 70, -12],
      ['bells', 196, 72, -28],
      ['lily', 166, 46, -8, 'open', 0.42],
      ['tulip', 138, 30, -4],
      ['tuft', 112, 20, 4],
      ['tuft', 86, 13, 3],
      ['tuft', 62, 8, 3],
    ],
  });
