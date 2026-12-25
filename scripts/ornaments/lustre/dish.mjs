/**
 * A great bowl in the potters' workshop, while it is being painted: for behind a page's title. The well is finished,
 * and every band in its upper part. Further down the scroll is only drawn in ink, and then there is only the pencil:
 * the wave that the stem will follow, and the lines that divide the rim. The patterns are those of ./bowl.mjs.
 */
import { f } from '../tools.mjs';
import { sheet, thicker, PAPER } from '../buildings/lib.mjs';
import { steps, go, flow, shapes, ribbon, taper } from './curves.mjs';
import { wave, crossing, petal } from './bowl.mjs';
import { grey, ring, dot } from './paint.mjs';

// Angles are in degrees, clockwise from the right: 180 is the left of the bowl, 270 the top
const xy = (deg, r) => go([0, 0], deg, r).map(f).join(' ');
const arc = (r, from, to) => `M${xy(from, r)}A${f(r)} ${f(r)} 0 0 1 ${xy(to, r)}`;
/** A drawing made for the left of the bowl, at each of the angles */
const turned = (id, body, angles) => `<defs><g id='${id}'>${body}</g></defs>${angles.map((a) => `<use href='#${id}'${a === 180 ? '' : ` transform='rotate(${f(a - 180)})'`}/>`).join('')}`;
const every = (step, from, to, first = 180) => steps(200, -100, 100).map((i) => first + i * step).filter((a) => a > from && a <= to);
/** Laid on with a brush, from `to` down to about `from`: each stroke stops where it likes */
function brushed(r, wide, from, to, v, strokes) {
  const w = wide / strokes;
  const ends = [0.4, 2.1, -0.7, 1.2, -1.5, 0.9, -0.2, 1.7, -1.1];
  const d = steps(strokes - 1, 0, strokes - 1).map((i) => arc(r - wide / 2 + w * (i + 0.5), from + ends[i % ends.length], to)).join('');
  return `<path d='${d}' stroke='${grey(v)}' stroke-width='${f(w + 0.7)}' stroke-linecap='round'/>`;
}

/** `from` and `to`: what is seen of it. `gold`, `ink`: as far as each has been taken */
function dish(from, to, { gold, ink }, bold = 1) {
  const w = (v) => f(v * bold);
  const PENCIL = `stroke-width='${w(1.1)}' stroke-dasharray='${bold > 1 ? '9 7' : '7 5'}' stroke-opacity='.75'`;
  const { n, r, high, stem, leaves } = wave();
  const step = 360 / n;
  const [bare, drawn, planned] = [[gold, to + step], [ink, gold], [from - step, ink]];
  // each leaf by the angle of its middle
  const [first, second] = [197, 215]; // of the two in the wave that begins at the left
  const at = (middle, [a, b]) => every(step, a, b, middle).map((m) => 180 + m - middle);
  const leaf = ({ edge, veins }) => `<path d='${shapes([edge])}' ${PAPER} stroke-width='${w(1.8)}'/><path d='${shapes(veins.map((v) => taper(v, [1.9 * bold, 0.6 * bold])))}' fill='${grey(0.8)}' stroke='none'/>`;
  const inked = ({ edge, veins }) => `<path d='${shapes([edge])}' ${PAPER} stroke-width='${w(1.4)}'/><path d='${flow(veins)}' stroke-width='${w(0.9)}'/>`;
  const pencilled = ({ plan }) => `<path d='${flow(plan)}' ${PENCIL}/>`;
  const scroll =
    brushed(r, high, gold - 9, to, 0.4, 9) +
    turned('w', `<path d='${flow([stem])}' ${PENCIL}/>`, every(step, from - step, gold - step)) +
    leaves.map((l, i) => turned(`p${i}`, pencilled(l), at([first, second][i], planned)) + turned(`i${i}`, inked(l), at([first, second][i], drawn))).join('') +
    turned('s', `<path d='${shapes([ribbon(stem, 7)])}' ${PAPER} stroke-width='${w(1.4)}'/>`, every(step, gold - step, to)) +
    leaves.map((l, i) => turned(`g${i}`, leaf(l), at([first, second][i], bare))).join('');
  // the rim: half-discs and pearls
  const lip = "M-588-16.5A16.5 16.5 0 0 1-588 16.5Z";
  const rim =
    turned('l', `<path d='${lip}' fill='${grey(0.62)}' stroke='none'/>${dot([-581, 0], 3.2, 0)}`, every(3.6, gold + 3, to)) +
    turned('k', `<path d='${lip}' stroke-width='${w(1.2)}'/>`, every(3.6, gold - 8, gold + 3)) +
    brushed(540, 22, gold - 1, to, 0.46, 2) +
    turned('q', dot([-540, 0], 7.6, 0) + dot([-540, 0], 2.8, 1), every(3.6, gold - 0.5, to)) +
    turned('o', `<circle cx='-540' r='7.6' stroke-width='${w(1.1)}'/>`, every(3.6, gold - 11, gold - 0.5));
  const divisions = `<path d='${every(18, from, gold - 4).map((a) => `M${xy(a, 352)}L${xy(a, 626)}`).join('')}${every(3.6, from, gold - 8).map((a) => `M${xy(a, 571)}L${xy(a, 588)}`).join('')}' ${PENCIL}/>`;
  const rings = [[597, 3], [590.5, 1.1], [559, 1.1], [554, 1.9], [526, 1.9], [398, 1.9], [393, 1.1], [357, 1.1], [352, 1.9]].map(([q, v]) => `<circle r='${q}' stroke-width='${w(v)}'/>`).join('');
  const plait = turned('c', thicker(crossing(), 1.4 * bold), every(360 / 32, ink - 9, to + 14));
  const { behind, front } = petal();
  const well = turned('d', thicker(behind, 1.3 * bold), every(36, 80, 280, 198)) + turned('t', thicker(front, 1.3 * bold), every(36, 80, 280)) + ring(122, 1.9) + ring(117, 1.1) + ring(104, 16, 0.4) + ring(92, 1.4);
  return divisions + scroll + rim + rings + plait + well;
}
/** The clay under the paint: a shade darker than the ground */
const clay = (drawing) => drawing.replace(/<\/defs>(?!.*<\/defs>)/, "$&<circle r='597' fill='#113c31' fill-opacity='.75'/>");

const finished = (box, drawn, light) => clay(sheet(box, '', drawn, { ground: 'dark', light, weight: 1.6 }).replace('#9d7c33', '#b48c3c'));

/** From the right edge, with the middle of the bowl there: as high as the band or higher */
export const header = finished([-626, -335, 626, 548], dish(150, 236, { gold: 191, ink: 172 }), 0.7);
/** For a phone: its rim rises out of the foot of the band */
export const small = finished([-520, -614, 660, 267], dish(212, 290, { gold: 258, ink: 240 }, 1.6), 0.8);
