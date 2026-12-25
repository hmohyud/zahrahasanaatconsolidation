/** A date palm stands beyond the page: its fronds arch in from the edge, and under them hang the dates in heavy clusters. */
import { Painting, shape, put, branch, wood, on, add, chance, last, mix, way, RAD } from './paint.mjs';

const DATE = shape([[6, 11], [22, 24], [52, 28], [82, 23], [97, 9], [100, 0]], { spine: [[10, -8], [50, -13], [94, -6]] });
const CAP = shape([[-4, 0], [-1, 10], [8, 17], [19, 15], [14, 6], [17, 0]], { flat: true, spine: [[0, 0], [8, 0], [12, 0]] });
const LEAFLET = shape([[0, 1.6], [16, 4.6], [50, 5], [100, 0]]);

function frond(paint, leaflet, { way: knots, wide, from = 0.06, step, long }, luck) {
  const st = branch(knots, wide);
  const all = [];
  for (let d = st.total * from; d < st.total - 2; d += step * mix(0.88, 1.12, luck())) {
    const u = d / st.total;
    const size = long * mix(0.5, 1, Math.min(1, (u - from) / 0.24)) * mix(1, 0.5, Math.max(0, (u - 0.62) / 0.38));
    for (const s of [1, -1]) {
      const { at, a } = on(st, Math.min(1, u + (s > 0 ? 0.004 : 0)), s * 0.7);
      const open = mix(62, 24, u ** 0.8) * mix(0.92, 1.08, luck());
      all.push({ at, a: a + s * open * RAD, k: Math.round(size * mix(0.92, 1.06, luck())) / 100, flip: s < 0 });
    }
  }
  all.push({ at: on(st, 1).at, a: on(st, 1).a, k: Math.round(long * 0.5) / 100 });
  for (const l of all) paint.use(leaflet, l);
  paint.lay(wood(st));
}

/** Strands leave the end of a stalk on both sides, the middle ones last, and hang under the weight of their dates */
function cluster(paint, date, { stalk, wide, n, long, spread, size }, luck) {
  const st = branch(stalk, wide);
  const taken = [];
  const strands = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * 2 - 1).sort((a, b) => Math.abs(b) - Math.abs(a));
  const hung = strands.map((out) => {
    const foot = on(st, mix(1, 0.9, Math.abs(out)), out * -0.9);
    let p = foot.at;
    let a = foot.a - out * spread * RAD;
    const row = [p];
    const dates = [];
    const own = long * mix(1, 0.8, Math.abs(out) ** 1.6) * mix(0.88, 1.06, luck());
    let side = luck() < 0.5 ? 1 : -1;
    let next = own * mix(0.2, 0.32, luck());
    for (let d = 3; d <= own; d += 3) {
      a += Math.sin(Math.PI / 2 - a) * 0.05;
      p = add(p, way(a, 3));
      row.push(p);
      const end = d + 3 > own;
      if (d < next && !end) continue;
      side = -side;
      next = d + size * 0.46;
      const lean = end ? 0 : side * mix(20, 38, luck());
      const middle = add(p, way(a + lean * RAD, size * 0.5));
      if (taken.some(([x, y]) => Math.hypot(x - middle[0], y - middle[1]) < size * 0.52)) continue;
      taken.push(middle);
      dates.push({ at: p, to: row.length, a: a + lean * RAD, k: Math.round(mix(92, 106, luck())) / 100, flip: Math.cos(a + lean * RAD) < 0 });
    }
    return { row, dates };
  }).filter((s) => s.dates.length);
  // a strand ends with its last date
  for (const s of hung) s.row = s.row.slice(0, last(s.dates).to);
  // nothing behind it shows between the strands
  paint.hide([hung[0].row, [last(hung[0].row), last(hung[1].row)], [...hung[1].row].reverse()], size * 0.36);
  paint.lay({ line: hung.map((s) => s.row) });
  hung.forEach((s) => s.dates.forEach((d) => paint.use(date, d)));
  paint.lay(wood(st));
}

function dates(size, { seed, date: long, fronds, clusters }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const date = paint.motif((p) => {
    const { edge, shade } = put(DATE, { at: [0, 0], a: 0, size: long });
    p.lay({ edge, dusk: shade }).lay(put(CAP, { at: [0, 0], a: 0, size: long }), { wash: 'deep' });
  });
  const leaflet = paint.motif((p) => p.lay(put(LEAFLET, { at: [0, 0], a: 0, size: 100, bend: 0.16 })));
  fronds.forEach((o) => frond(paint, leaflet, o, luck));
  clusters.forEach((o) => cluster(paint, date, { size: long, ...o }, luck));
  return paint.svg();
}

export const datesWide = () =>
  dates('wide', {
    seed: 8,
    date: 21,
    fronds: [
      { way: [[34, -60], [-40, -20], [-150, 34], [-246, 96], [-296, 146]], wide: [4, 2.6, 1], step: 16, long: 58, from: 0.22 },
      { way: [[34, -84], [-90, -134], [-250, -148], [-420, -112], [-594, -34]], wide: [6, 4, 2.4, 1], step: 16, long: 72 },
    ],
    clusters: [
      { stalk: [[34, -66], [0, -58], [-26, -30], [-32, 0]], wide: [5, 4], n: 9, long: 130, spread: 34 },
      { stalk: [[34, -84], [-60, -106], [-134, -76], [-158, -26]], wide: [6, 5], n: 13, long: 176, spread: 44 },
    ],
  });

export const datesSmall = () =>
  dates('small', {
    seed: 5,
    date: 13.5,
    fronds: [{ way: [[16, -32], [-44, -53], [-120, -51], [-196, -32], [-272, 0]], wide: [3.4, 2.4, 1.5, 0.8], step: 10, long: 36 }],
    clusters: [
      { stalk: [[18, -14], [10, -12], [5, 2]], wide: [2.8, 2.4], n: 6, long: 58, spread: 24 },
      { stalk: [[16, -32], [-16, -42], [-39, -26], [-45, -4]], wide: [3.2, 2.8], n: 7, long: 84, spread: 24 },
    ],
  });
