/**
 * One grain, and the seven ears it grew into, a hundred beads in each: goldsmiths' work, with granulation
 * for the rice and drawn wire for the straw. It stands on the foot of its section and bows in from the
 * right; some grains have already fallen, towards the words.
 */
import { f } from '../tools.mjs';
import { between, clamp, cut, ease, joined, lines, shapes, shoot, trace, WASH } from './tools.mjs';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const short = (n) => f(n).replace(/^(-?)0\./, '$1.');
const DEG = 180 / Math.PI;
/** An angle between -180 and 180 */
const turnTo = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/* A strand hangs from the ear's stem and holds ten grains, five on either side. It is drawn once for each
   of these bends, in degrees, and every ear is made of the same few. */
const BENDS = [0, 18, 36, 56, 78];
const STRAND = 100;
function strand(bend) {
  const steps = 60;
  const turn = (v) => (bend / DEG) * v;
  const way = [[0, 0]];
  for (const i of range(steps)) {
    const a = turn((i + 0.5) / steps);
    way.push([way[i][0] + (STRAND / steps) * Math.cos(a), way[i][1] + (STRAND / steps) * Math.sin(a)]);
  }
  const at = (v) => {
    const i = clamp(Math.floor(v * steps), 0, steps - 1);
    return [0, 1].map((n) => between(way[i][n], way[i + 1][n], v * steps - i));
  };
  const tenth = (n) => Math.round(n * 10) / 10;
  let [px, py] = [0, 0];
  const grains = range(10)
    .map((g) => {
      const v = 0.17 + (g * 0.83) / 9.2;
      const out = g === 9 ? 0 : g % 2 ? 1 : -1;
      const [x, y] = at(v);
      const lean = turn(v) + out * 0.3;
      const [dx, dy] = [tenth(Math.cos(lean) * 4.8), tenth(Math.sin(lean) * 4.8)];
      const [sx, sy] = [tenth(x - Math.sin(turn(v)) * out * 3 - dx / 2), tenth(y + Math.cos(turn(v)) * out * 3 - dy / 2)];
      const d = `m${short(sx - px)} ${short(sy - py)}l${short(dx)} ${short(dy)}`;
      [px, py] = [sx + dx, sy + dy];
      return d;
    })
    .join('')
    .replace(/^m/, 'M')
    .replace(/ -/g, '-');
  const drawn = (colour, width) => `<path d='${grains}' stroke='${colour}' stroke-width='${width}'/>`;
  return drawn('#000', 8.6) + lines([trace(at, 0, 0.94, 2)], 1) + drawn('#fff', 5.8) + drawn(WASH, 3.5);
}

/** An ear on the end of a stem: ten strands, taking turns to leave it on either side */
function ear(stem, long, k) {
  const from = stem.length - long;
  const reach = STRAND * k;
  const angle = (s) => Math.atan2(stem.run(s)[1], stem.run(s)[0]) * DEG;
  const strands = range(10).map((i) => {
    const side = i % 2 ? 1 : -1;
    const last = i === 9;
    const s = last ? stem.length - reach * 0.55 : from + (long - reach * 0.72) * (i / 9) ** 0.97;
    const here = angle(s);
    const there = angle(Math.min(stem.length, s + reach));
    // one side hangs free and turns towards the ground; the other lies along the stem
    const down = turnTo(90 - there);
    const free = side * down > 0;
    const leave = last ? 0 : side * (free ? 24 : 13);
    const bend = turnTo(there + (last ? 0 : free ? down * 0.34 : side * -4) - here - leave);
    const off = BENDS.map((b) => Math.abs(b - Math.abs(bend)));
    const [x, y] = stem.beside(s);
    return `<use href='#s${off.indexOf(Math.min(...off))}' transform='translate(${f(x)} ${f(y)})rotate(${Math.round(here + leave)})scale(${short(k)}${bend < 0 ? ` -${short(k)}` : ''})'/>`;
  });
  const rib = (to, n) => lines([trace((s) => stem.beside(s), from - 6, to, n)], 1.1);
  return rib(stem.length - reach * 0.5, 4) + strands.reverse().join('') + rib(from + reach * 0.16, 1);
}

/** Straw: two edges drawing together, with rings where it has joints */
function straw(stem, long, k, joints, line) {
  const end = stem.length - long;
  const half = (s) => k * between(3, 0.3, ease(0, end, s));
  const body = joined(trace((s) => stem.beside(s, half(s)), 0, end, 5), trace((s) => stem.beside(end - s, -half(end - s)), 0, end, 5));
  const rings = joints.flatMap((j) => [-3, 0, 3].map((o) => trace((t) => stem.beside(j * end + (o + 1.6 * (1 - t * t)) * k, t * (half(j * end) + 1.7 * k)), -1, 1, 1)));
  return shapes([body], line, WASH, 6 * k) + lines(rings, line * 0.85);
}

/** A blade: narrow where it leaves the straw, a long fine tip, and fluted along its length like a carved leaf */
function blade(points, wide, line) {
  const rib = shoot(...points);
  const n = rib.length;
  const half = (s) => (wide / 2) * between(0.22, 1, ease(0, 0.3, s / n)) * (1 - ease(0.25, 1.02, s / n)) ** 0.8;
  const edge = (side) => (s) => rib.beside(s, side * half(s));
  const outline = joined(trace(edge(1), 0, n, 8), trace((s) => edge(-1)(n - s), 0, n, 8));
  const flute = (o, a, b) => trace((s) => rib.beside(s, o * half(s)), n * a, n * b, 5);
  return shapes([outline], line) + lines([flute(0, 0, 0.98)], line * 0.75) + lines([flute(0.52, 0.12, 0.76), flute(-0.52, 0.12, 0.7)], line * 0.7, '#8a8a8a');
}

/** A grain by itself */
function grain() {
  const husk = (side) => (t) => [-Math.cos(t) * 11, side * Math.max(0, Math.sin(t)) ** 1.2 * 5];
  const outline = joined(trace(husk(1), 0, Math.PI, 3), trace((t) => husk(-1)(Math.PI - t), 0, Math.PI, 3));
  return shapes([outline], 1.2) + lines([trace((t) => [between(-8, 8.5, t), 1.8 * Math.sin(Math.PI * t)], 0, 1, 1)], 0.9);
}

/** The grain it all came from: half in the ground, its husk open where the straw rises */
function seed([x, y], k) {
  const rib = (o) => (t) => [x + o * 30 * k * Math.sin((Math.PI / 2) * clamp(1 - t) ** 0.7), y - 46 * k * clamp(t) ** 0.9 + 3];
  const outline = joined(trace(rib(-1), 0, 0.93, 4), trace((t) => rib(1)(0.93 - t), 0, 0.93, 4));
  const ring = range(7).map((i) => [x + (i - 3) * 6.1 * k, y - (47 - 0.6 * (i - 3) ** 2) * k]);
  return (
    shapes([outline], 1.3, WASH, 7) +
    lines([-0.62, -0.3, 0, 0.3, 0.62].map((o) => trace(rib(o), 0, 0.9, 3)), 0.9) +
    ring.map(([cx, cy]) => `<circle cx='${f(cx)}' cy='${f(cy)}' r='${short(2.8 * k)}' fill='${WASH}' stroke='#fff' stroke-width='1.1'/>`).join('')
  );
}

/** `plan`: each stem from the root to its tip, back to front, with the length and the size of its ear */
function plant({ box: [w, h], root, size, plan, blades, fallen }) {
  const line = between(0.8, 1.2, (size - 0.5) * 2);
  const stems = plan.map(([to, long, k], i) => [shoot([root + (i - (plan.length - 1) / 2) * 1.6 * size, h - 44 * size], ...to), long, k]);
  return cut(
    [0, 0, w, h],
    blades.map(([points, wide]) => blade(points, wide, line)).join('') +
      stems.map(([stem, long, k], i) => ear(stem, long, k) + straw(stem, long, k, i % 2 ? [0.3, 0.62] : [0.42, 0.74], line)).join('') +
      seed([root, h], size) +
      fallen.map(([x, y, turn]) => `<use href='#g' transform='translate(${x} ${y})rotate(${turn})${size < 1 ? `scale(${size})` : ''}'/>`).join(''),
    BENDS.map((bend, i) => `<g id='s${i}' fill='none'>${strand(bend)}</g>`).join('') + `<g id='g'>${grain()}</g>`,
  );
}

/** Beside the words and over them, on a wide screen */
export const ears = () =>
  plant({
    box: [880, 774],
    root: 652,
    size: 1,
    plan: [
      [[[664, 380], [716, 130], [905, 322]], 236, 0.98],
      [[[642, 330], [540, 20], [330, 286]], 262, 1],
      [[[628, 250], [450, -76], [92, 190]], 344, 1.22],
      [[[668, 500], [770, 330], [828, 590]], 214, 0.94],
      [[[632, 380], [490, 90], [240, 402]], 304, 1.12],
      [[[650, 430], [590, 200], [446, 470]], 244, 1],
      [[[654, 560], [560, 310], [322, 606]], 268, 1.08],
    ],
    blades: [
      [[[656, 700], [676, 420], [720, 90], [940, -40]], 30],
      [[[660, 706], [710, 440], [800, 250], [960, 262]], 26],
      [[[660, 716], [690, 640], [742, 612], [834, 668]], 17],
      [[[648, 710], [600, 560], [430, 520], [196, 724]], 22],
    ],
    fallen: [[796, 758, -12], [404, 752, 8], [318, 761, -14], [244, 748, 24], [160, 762, -4], [92, 756, 16], [18, 763, -10]],
  });

/** Along the foot of the section, on a phone */
export const earsLow = () =>
  plant({
    box: [420, 236],
    root: 338,
    size: 0.62,
    plan: [
      [[[344, 120], [366, 20], [446, 92]], 112, 0.5],
      [[[334, 100], [300, -16], [150, 92]], 146, 0.56],
      [[[330, 84], [226, -44], [34, 98]], 188, 0.65],
      [[[340, 110], [342, 2], [272, 66]], 88, 0.46],
      [[[340, 150], [372, 90], [398, 180]], 98, 0.5],
      [[[332, 120], [272, 26], [112, 168]], 158, 0.6],
      [[[336, 150], [306, 70], [220, 172]], 122, 0.54],
    ],
    blades: [
      [[[340, 206], [346, 110], [366, 20], [440, -10]], 17],
      [[[336, 208], [310, 150], [210, 140], [92, 222]], 13],
    ],
    fallen: [[258, 226, 10], [206, 229, -12], [160, 224, 20], [66, 229, -8], [22, 226, 14]],
  });
