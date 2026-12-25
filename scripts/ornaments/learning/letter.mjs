/**
 * A folded letter, lying aslant: a woven border along its flap, two coils of vine in it, a rosette for a
 * seal. The cord that holds it runs out from the seal, over the table and up to the words.
 */
import { at, beads } from '../tools.mjs';
import { HIDE, Pen, TONE, dots, engraving, lengthOf, lineOf, mirrored, num, outline, pathOf, pearled, range, sample, shade, strip } from './kit.mjs';
import { bloom, coil, growth, onCoil, tapering } from './leaves.mjs';
import { straps } from './straps.mjs';

const [MIDDLE, TILT] = [[371, 190], -11];
const [w, h] = [164, 106]; // half the letter
const TIP = 46; // how far down its flap reaches
const SEAL = TIP - 9;
const box = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]];
const rect = (a, b) => lineOf(box(a, b), true);

/* ------------------------------------------------------------------ the letter, and a second sheet under it */

const shell = (() => {
  // a quarter of a ribbed shell, for the lower corners
  const rays = range(7, (i) => 15 * i);
  const edge = new Pen().M(at(8, 0)).L(at(25, 0));
  for (const a of rays.slice(1)) edge.Q(at(31.5, a - 7.5), at(25, a));
  return `<path d='${edge.L(at(8, 90)).A([8, 8, 0], at(8, 0), 0).Z().d}'${TONE}/><path d='${rays.slice(1, -1).map((a) => lineOf([at(8, a), at(25, a)])).join('')}'/>`;
})();
const rim = box(w - 9.4, h - 9.4);
const sheet =
  `<g transform='rotate(5.6)'><path d='${rect(w - 3, h - 2)}'${TONE}/><path d='${rect(w - 7, h - 6)}' stroke-width='.8'/></g>` +
  `<path d='M${3 - w} ${h}V${h + 3.4}H${w + 3}V${4 - h}H${w}'${HIDE}/><path d='${rect(w, h)}'${HIDE}/><g stroke-width='.9'><path d='${rect(w - 4.5, h - 4.5)}'/><path d='${rect(w - 14.3, h - 14.3)}' fill='url(#b)'/></g>${pearled(rim.map((p, i) => [p, rim[(i + 1) % 4]]), 5.6, 2.4)}` +
  mirrored('q', `<g stroke-width='1.1' transform='translate(${14.3 - w} ${h - 14.3})scale(1-1)'>${shell}</g>`);

/* ------------------------------------------------------------------ the flap: a keel arch, hanging */

const side = sample([[w, -h], [w - 3, 58 - h, w - 46, 98 - h, w - 104, 124 - h], [36, TIP - 18, 12, TIP - 9, 0, TIP]], 80);
const edge = strip(side);
/** the same line, `d` further in, as far as it lies on the right half of the flap */
const inside = (d) => range(161, (i) => edge((edge.L * i) / 160, -d)).filter(([x, y]) => x >= -0.01 && y > -h);
const field = (row) => outline([[[0, -h], [row[0][0], -h]], [[row[0][0], -h], row[0]], row, [row[row.length - 1], [0, -h]]]);

const [BAND, WAVE] = [15, 21];
const waves = Math.floor((edge.L - 24) / WAVE);
const strand = (s) => ({ points: range(waves * 60 + 1, (i) => edge(5 + (WAVE * i) / 60, s * 3.7 * Math.sin((i * Math.PI) / 30) - BAND / 2)) });
const plait = pathOf(straps([strand(1), strand(-1)], 1.3, { gap: 1.4, lines: [0], reach: 4 }));
const eyes = dots(range(waves * 2, (i) => edge(5 + ((i + 0.5) * WAVE) / 2, -BAND / 2)));

const COIL = 43;
const stalk = sample([[1.6, 8], [1.6, -26, 18, -80, 53.7, -89.5]], 40);
const wound = coil([70.8, -50], COIL, 246.6, 1, 1.12, 0.175);
const branch = [...stalk, ...wound.slice(1)];
const stem = tapering(branch, 1.4, lengthOf(branch) * 0.78);
const grown = growth(branch, [
  [26, -1, 'two', 30], [58, 1, 'two', 30], [66, -1, 'tendril', 34],
  ...onCoil(wound, COIL, 1, [[0.04, -1, 'tendril', 0.6], [0.12, 1, 'outer', 0.84], [0.27, -1, 'two', 0.66], [0.33, 1, 'tendril', 0.4], [0.52, -1, 'two', 0.5], [0.68, 1, 'two', 0.64], [0.76, -1, 'tendril', 0.36]], lengthOf(stalk)),
], stem.half);
const bud = `<path d='M-4.4-2H4.4M-4.4-5H4.4'/><g transform='translate(0-52)'><path d='M0 0C-7-9-7-22 0-37C7-22 7-9 0 0Z'${TONE}/><path d='M0-8V-24' stroke-width='.8'/></g>`;
const flap =
  mirrored('h', `<g stroke='none'><path d='${field(side)}'${TONE}/><path d='${field(inside(BAND))}' fill='url(#c)'/></g>`) +
  `<path d='M0 ${1 - h}V8' stroke='url(#c)' stroke-width='2'/>` + // the seam between its halves
  mirrored('f', `<path d='M0-${h}H${w}'/><path d='${pathOf([side])}'/><path d='${pathOf([inside(BAND)])}${plait}' stroke-width='1.1'/><path d='${pathOf([inside(BAND + 4)])}' stroke-width='.8'/><path d='${eyes}' stroke-width='2.4'/><g stroke-width='1.1'><path d='${stem.path}${grown.lines}'/><path d='${grown.leaves}${bloom(branch, 0.45)}'${TONE}/></g>`) +
  `<g stroke-width='1.1'>${bud}</g>`;

/* ------------------------------------------------------------------ the cord, twisted, and its tassel */

const rope = (points) => {
  const along = strip(points);
  const turns = range(Math.floor((along.L - 3.6) / 5.2) + 1, (i) => 2.6 + 5.2 * i).map((s) => lineOf([along(s - 1.7, 1.9), along(s + 1.7, -1.9)]));
  const d = pathOf([points], 0.1);
  return `<g stroke-linecap='butt'><path d='${d}' stroke-width='6.4'/><path d='${d}' stroke='#000' stroke-width='4'/></g><path d='${turns.join('')}' stroke-width='1'/>`;
};
const onTable = ([x, y]) => { const a = (TILT * Math.PI) / 180; return [MIDDLE[0] + x * Math.cos(a) - y * Math.sin(a), MIDDLE[1] + x * Math.sin(a) + y * Math.cos(a)]; };
const start = onTable([-4, SEAL + 16]);
const loose = sample([start, [start[0] - 10, start[1] + 84, 262, 392, 178, 366], [104, 343, 134, 246, 104, 186], [92, 162, 76, 150, 56, 146]], 60);
const [last, before] = [loose[loose.length - 1], loose[loose.length - 4]];
const threads = range(9, (i) => i - 4).map((x) => new Pen().M([x * 0.8, -11]).C([x * 1.2, -22], [x * 1.5, -32], [x * 2.5, Math.abs(x) * 0.9 - 46]).d).join('');
const tassel =
  `<g transform='translate(${last.map(num).join(' ')})rotate(${num((Math.atan2(last[1] - before[1], last[0] - before[0]) * 180) / Math.PI + 90)})scale(1.12)' stroke-width='.9'><path d='${threads}'/>` +
  `<g${TONE} stroke-width='1.2'><path d='M-4.6-4C-6.6-8-5.4-13-3.6-15H3.6C5.4-13 6.6-8 4.6-4Z'/><circle cy='-1' r='4.2'/></g><path d='M-4.8-10.6H4.8'/></g>`;

/* ------------------------------------------------------------------ the seal */

const lobes = range(16, (i) => at(27, 22.5 * (i + 1))).reduce((pen, p) => pen.A([5.6, 5.6, 0], p), new Pen().M(at(27, 0))).Z().d;
const petals = range(7, (i) => `<use href='#p' transform='rotate(${45 * (i + 1)})'/>`).join('');
const seal =
  `<g transform='translate(0 ${SEAL})'><path d='${lobes}' fill='url(#s)'/><circle r='24.5' stroke-width='.9'/>${beads(20.6, 28, 2.4)}<circle r='16.8' stroke-width='1.1'${HIDE}/>` +
  `<path id='p' d='M0-3.6C-4.4-8-4-12 0-15.4C4-12 4.4-8 0-3.6Z'${TONE} stroke-width='1.1'/>${petals}<circle r='4.4' stroke-width='1.1'${HIDE}/><path d='M0 0h0' stroke-width='2.6'/></g>`;

/* ------------------------------------------------------------------ */

const lying = (body) => `<g transform='translate(${MIDDLE.join(' ')})rotate(${TILT})'>${body}</g>`;
export const letter = engraving({
  sheen: [170, 0, 440, 400],
  fades: [['x', [0, 0.5], [0.3, 0]]],
  defs:
    shade('b', [0, -50, 0, h - 14], [[0, 0.36], [1, 0.02]]) + // the letter, deeper towards the flap that lies on it
    shade('c', [0, -h, 0, TIP], [[0, 0], [0.35, 0], [1, 0.2]]) + shade('s', [0, 0, 27], [[0.6, 0.06], [1, 0.36]]),
  body: lying(sheet + flap + rope(sample([[-w, SEAL], [w, SEAL]], 2))) + rope(loose) + tassel + lying(seal),
});
