/** A long flowering branch, laid diagonally: full blossoms at the edge, buds towards the words. */
import { add, way, mix, clamp, RAD, last, through, twin, stem, beside, Plant, Sheet } from '../arabesque.mjs';

/** A shoot that leaves a stem along it, turns `out` degrees away and then `back` again */
export function shoot(st, i, { side = 1, length = 80, out = 50, back = 20, wide }) {
  const w = wide || Math.max(1.1, st.w[i] * 0.6);
  const ease = (u) => clamp(u) ** 2 * (3 - 2 * clamp(u));
  let p = beside(st, i, side * Math.max(0, st.w[i] - w));
  const line = [p];
  const n = Math.max(12, Math.round(length / 3));
  for (let j = 0; j < n; j++) {
    const u = (j + 0.5) / n;
    p = add(p, way(st.a[i] + side * (out * ease(u / 0.6) - back * ease((u - 0.45) / 0.55)) * RAD, length / n));
    line.push(p);
  }
  return stem(line, [w, 1], { parent: st, at: i });
}
export const pair = (shape) => {
  const over = (lines = []) => lines.map((line) => line.map(([x, y]) => [x, -y]));
  return [shape, { edge: over(shape.edge), veins: over(shape.veins) }];
};
const OUTER = pair({ edge: [[[10, 4], [22, 18], [34, 34], [44, 50], [58, 57], [68, 49]], [[68, 49], [58, 48], [52, 40], [47, 26], [36, 10], [22, 2]]], veins: [[[24, 12], [36, 25], [45, 41]]] });
const INNER = pair({ edge: [[[26, 4], [44, 22], [62, 36], [84, 42]], [[84, 42], [80, 28], [70, 14], [52, 2]]], veins: [[[44, 12], [58, 24], [74, 34]]] });
const row = (...at) => at.map(([x, r]) => [x, 0, r]);
/** Flowers as the carvers of Cairo drew them, seen from the side, back to front: the largest, open, opening, in bud */
export const LILY = {
  great: [
    ...pair({ edge: [[[30, 2], [50, 24], [70, 40], [94, 49]], [[94, 49], [91, 32], [80, 16], [56, 0]]], veins: [[[52, 16], [69, 30], [85, 41]]] }),
    ...pair({ edge: [[[28, 2], [54, 16], [82, 26], [109, 27]], [[109, 27], [100, 12], [86, 4], [60, 0]]], veins: [[[58, 10], [80, 18], [98, 23]]] }),
    twin({ edge: [[[24, 5], [46, 14], [74, 15], [98, 8], [116, 0]]], veins: [[[42, 7], [68, 10], [102, 1.5]]], beads: row([50, 2.1], [62, 2], [73, 1.7], [83, 1.4], [91, 1]) }),
    ...OUTER,
    twin({ edge: [[[0, 2.5], [8, 9], [19, 13], [32, 11]], [[32, 11], [26, 5], [24, 0]]], beads: [[12, 0, 1.5], [17, 5.5, 1.5]] }),
  ],
  open: [
    ...INNER,
    twin({ edge: [[[24, 5], [44, 14], [68, 14], [86, 7], [100, 0]]], beads: row([48, 2.2], [59, 2], [69, 1.6], [77, 1.2]) }),
    ...OUTER,
    twin({ edge: [[[0, 2.5], [8, 8], [18, 11], [30, 9]], [[30, 9], [25, 4], [24, 0]]] }),
  ],
  opening: [
    ...pair({ edge: [[[24, 3], [44, 14], [64, 22], [88, 24]], [[88, 24], [82, 14], [70, 6], [50, 0]]], veins: [[[46, 8], [62, 14], [78, 18]]] }),
    twin({ edge: [[[24, 5], [44, 11], [68, 11], [86, 5], [100, 0]]], spine: [[40, 0], [60, 0], [84, 0]] }),
    twin({ edge: [[[0, 2.5], [10, 9], [26, 16], [42, 20], [58, 26]], [[58, 26], [48, 12], [36, 5], [34, 0]]], veins: [[[10, 3], [26, 9], [42, 16]]] }),
  ],
  bud: [twin({ edge: [[[20, 8], [44, 15], [68, 13], [86, 6], [100, 0]]], veins: [[[52, 14], [68, 7], [84, 2]]] }), twin({ edge: [[[0, 2.5], [10, 9], [24, 14], [42, 18], [54, 24]], [[54, 24], [48, 14], [38, 7], [34, 0]]] })],
};
/** `heads`: where on the branch, on which side, how long the shoot, how far it turns out and back, how large, which flower */
function blossom({ box, field, seed, scale, branch, heads, tip, most, least, many, every = 12 }) {
  const p = new Plant({ field, seed, air: 0.11, scale });
  const main = p.stem(through(branch), [5.6, 4, 1.2]);
  for (const [i, side, length, out, back, size, kind] of heads) {
    const st = shoot(main, i, { side, length, out, back });
    p.stems.push(st);
    p.room.take(st.p.map((q, j) => [...q, st.w[j]]));
    p.put(LILY[kind], { at: last(st.p), a: last(st.a), size, bend: -side * 0.2, side: 1 });
  }
  p.put(LILY.bud, { at: last(main.p), a: last(main.a), size: tip });
  p.dress({ most, least, kinds: ({ i }) => (i % 2 ? ['split'] : ['half']), every, many });
  return p.onto(new Sheet(box)).svg({ tol: 0.25 });
}
export const blossomWide = () =>
  blossom({
    box: [0, 60, 671, 500],
    field: [[-60, 620], [-60, 250], [60, 130], [260, 60], [480, 8], [690, 8], [690, 250], [560, 330], [400, 430], [240, 560], [160, 640]],
    seed: 4,
    scale: ([x]) => mix(1, 0.42, clamp(x / 620)),
    branch: [[-40, 610], [24, 500], [130, 424], [260, 380], [380, 290], [470, 190], [560, 142], [612, 138]],
    heads: [
      [34, -1, 168, 46, 30, 148, 'great'], [62, 1, 92, 40, 60, 84, 'opening'], [98, -1, 138, 50, 24, 122, 'great'], [120, 1, 104, 62, 56, 104, 'open'], [154, -1, 94, 56, 40, 74, 'opening'], [174, 1, 92, 60, 58, 84, 'open'], [206, -1, 58, 48, 30, 44, 'bud'], [222, 1, 56, 54, 50, 40, 'bud'],
    ],
    tip: 36,
    most: 104,
    least: 56,
    many: 22,
  });
export const blossomLow = () =>
  blossom({
    box: [0, 0, 390, 200],
    field: [[-50, 250], [-50, 60], [60, 10], [240, 10], [400, 40], [400, 130], [300, 160], [200, 220]],
    seed: 6,
    scale: ([x]) => mix(1, 0.6, clamp(x / 380)),
    branch: [[-40, 214], [20, 176], [100, 160], [180, 142], [260, 100], [336, 76], [360, 78]],
    heads: [[22, -1, 88, 48, 30, 88, 'great'], [40, 1, 52, 50, 56, 52, 'opening'], [60, -1, 84, 50, 20, 76, 'open'], [84, 1, 62, 58, 54, 56, 'open'], [100, -1, 46, 50, 34, 38, 'opening'], [122, 1, 34, 52, 40, 27, 'bud']],
    tip: 25,
    most: 58,
    least: 36,
    many: 13,
    every: 9,
  });
