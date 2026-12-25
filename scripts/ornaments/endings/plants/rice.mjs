/** Rice bows the lower the fuller its ears are: a tuft from the edge, low down, falls over to the left like a fountain. */
import { Painting, shape, put, branch, wood, blade, on, add, chance, mix, way, RAD } from './paint.mjs';

const GRAIN = shape([[0, 4], [14, 17], [42, 25], [74, 18], [93, 6], [100, 0]], { spine: [[4, 2], [46, -8], [100, 0]] });

/** A strand of grains that sets out `start` degrees from straight down, to the left, and hangs the more the farther it goes */
const strand = (grain, start, n, size) => (paint) => {
  let p = [0, 0];
  let a = Math.PI / 2 + start * RAD;
  const row = [p];
  const grains = [];
  const gap = size * 0.58;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      a -= (a - Math.PI / 2) * (0.35 / 4);
      p = add(p, way(a, (i ? gap : size * 0.7) / 4));
      row.push(p);
    }
    grains.push({ at: p, a: i === n - 1 ? a : a + (i % 2 ? 1 : -1) * 22 * RAD });
  }
  paint.lay({ fine: [row] });
  grains.forEach((g) => paint.use(grain, g));
};

/** An ear is the last part of a stem: strands leave it by turns on both sides */
function ear(paint, strands, st, { from, n }, luck) {
  for (let i = 0; i < n; i++) {
    const { at, a } = on(st, mix(from, 1, i / (n - 1)));
    const own = ((a / RAD + 450) % 360) - 180; // how far the stem is from straight down here
    const start = i === n - 1 ? own : own + (i % 2 ? 16 : -26);
    const near = strands.filter((s) => (i > n * 0.75 || i < 2 ? s.short : !s.short)).sort((b, c) => Math.abs(b.start - start) - Math.abs(c.start - start))[0];
    paint.use(near.id, { at, a: mix(-5, 5, luck()) * RAD, k: Math.round(mix(88, 108, luck())) / 100 });
  }
}

function rice(size, { seed, grain: long, strands: kinds, blades, stems }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const grain = paint.motif((p) => p.lay(put(GRAIN, { at: [0, 0], a: 0, size: long })));
  const strands = kinds.map(([start, n, short]) => ({ start, short, id: paint.motif(strand(grain, start, n, long)) }));
  const lay = ({ way: knots, wide, turn }) => blade(knots, wide, { turn }).forEach((p, i) => paint.lay(p, { wash: i ? 'deep' : 'pale' }));
  blades.filter((b) => !b.front).forEach(lay);
  for (const s of stems) {
    const st = branch(s.way, s.wide);
    paint.lay(wood(st));
    ear(paint, strands, st, s.ear, luck);
  }
  blades.filter((b) => b.front).forEach(lay);
  return paint.svg();
}

export const riceWide = () =>
  rice('wide', {
    seed: 4,
    grain: 13,
    strands: [[104, 8], [74, 9], [46, 8], [14, 7], [92, 5, true], [48, 5, true], [8, 5, true]],
    blades: [
      { way: [[26, 60], [-40, -60], [-160, -170], [-330, -206], [-590, -150]], wide: 7, turn: 0.56 },
      { way: [[26, 20], [8, -84], [-18, -166], [-60, -206], [-108, -184], [-132, -130]], wide: 7, turn: 0.62 },
      { way: [[26, 130], [-70, 40], [-210, -20], [-370, -20], [-520, 40]], wide: 7 },
    ],
    stems: [
      { way: [[26, 86], [-30, -30], [-120, -140], [-250, -186], [-370, -160], [-450, -90]], wide: [3.4, 2.4, 1.6, 0.7], ear: { from: 0.55, n: 17 } },
      { way: [[26, 60], [0, -50], [-40, -150], [-100, -198], [-160, -176], [-188, -114]], wide: [3.4, 2.4, 1.6, 0.7], ear: { from: 0.54, n: 14 } },
      { way: [[26, 128], [-50, 20], [-150, -70], [-250, -92], [-326, -46], [-356, 26]], wide: [3.4, 2.4, 1.6, 0.7], ear: { from: 0.6, n: 14 } },
      { way: [[26, 160], [-30, 90], [-100, 40], [-170, 36], [-216, 80], [-226, 130]], wide: [3.4, 2.4, 1.6, 0.7], ear: { from: 0.5, n: 11 } },
    ],
  });

export const riceSmall = () =>
  rice('small', {
    seed: 6,
    grain: 9.6,
    strands: [[104, 6], [70, 6], [36, 6], [88, 4, true], [44, 4, true], [8, 4, true]],
    blades: [
      { way: [[16, 40], [-26, -28], [-104, -76], [-190, -78], [-286, -48]], wide: 4.6, turn: 0.56 },
      { way: [[16, 92], [-14, 26], [-62, -8], [-122, -6]], wide: 4.6 },
    ],
    stems: [
      { way: [[16, 56], [-12, -8], [-56, -54], [-112, -70], [-166, -54], [-200, -20]], wide: [2.6, 1.9, 1.3, 0.6], ear: { from: 0.56, n: 11 } },
      { way: [[16, 30], [4, -20], [-16, -62], [-44, -80], [-72, -68], [-84, -40]], wide: [2.6, 1.9, 1.3, 0.6], ear: { from: 0.54, n: 9 } },
      { way: [[16, 92], [2, 46], [-22, 18], [-42, 20], [-52, 42]], wide: [2.6, 1.9, 1.3, 0.6], ear: { from: 0.48, n: 8 } },
    ],
  });
