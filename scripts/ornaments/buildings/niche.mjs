/**
 * A flat niche with a ribbed hood between twisted columns, and a lower one on either side, as in the shrine of
 * Sayyida Ruqayya in Cairo (1133). In it hangs a lamp on three chains, as carved on the front of al-Aqmar (1125).
 */
import { f, line, curves } from '../tools.mjs';
import { sheet, glow, PAPER, tone, placed, moved, ruler, KEEL, keelHalf, arch, shell, beadsOn } from './lib.mjs';
import { leaf, leafOn } from './leaves.mjs';

const FLOOR = 384;
const SPRING = 150;
const w = 64; // half the width of the niche, which stands around x = 0
const h = w * KEEL;

/* ---- a column, standing on 0,0 ---- */
const TALL = FLOOR - SPRING;
const twist = `<pattern id='t' width='13' height='9' patternUnits='userSpaceOnUse' x='-6.5'><path d='M0 8.5C4.6 8.5 8.4 .5 13 .5' stroke='#fff' stroke-width='.9' fill='none'/></pattern>`;
const shaft = `M-6.5-22V${33 - TALL}H6.5V-22`;
const column =
  `<g id='c'><path ${PAPER} d='${shaft}'/><path d='${shaft}' fill='url(#t)'/>` +
  `<path ${PAPER} d='M-12.4 0V-6H12.4V0M-10.4-6C-13-7.2-13-11-10.4-12.2H10.4C13-11 13-7.2 10.4-6ZM-9.4-12.2C-9-17-8.2-18.4-7.6-22H7.6C8.2-18.4 9-17 9.4-12.2'/>` +
  `<path ${PAPER} d='${placed('M-8 33H8V29.6H-8ZM-6.6 29.6C-7.2 20-11.6 18-12 9H12C11.6 18 7.2 20 6.6 29.6ZM-13.6 9V4.4H13.6V9ZM-11.4 4.4V0H11.4V4.4', 0, -TALL)}'/>` +
  `<path stroke-width='.9' d='${placed('M0 28C-4.8 23-4.6 16 0 11.4C4.6 16 4.8 23 0 28M-3.4 27.6C-4.2 21-6.6 18-9.8 14.6M3.4 27.6C4.2 21 6.6 18 9.8 14.6', 0, -TALL)}'/></g>`;
const columns = [-1, 1].map((side) => `<use href='#c' x='${side * (w + 10.6)}' y='${FLOOR}'/>`).join('');

/* ---- the hood, and the recess below it ---- */
const LAMP = 238; // the rim of the lamp
const HUB = 12;
const { ribs, caps } = shell(w - 4.6, h - 5.4, HUB, 15);
const at = { cy: SPRING };
const recess = `<path d='M${-w} ${SPRING + 5}H${w}V${FLOOR}H${-w}Z' fill='url(#r)' stroke='none'/>`;
const hood =
  `<path d='${arch(w + 19, h + 21.6, 0, { ...at, close: true })}' ${PAPER} stroke='none'/><path d='${arch(w, h, 0, { ...at, leg: FLOOR })}${arch(w, h, 19, at)}'/>` +
  `<path d='${arch(w, h, 3.6, at)}${arch(w, h, 15.4, at)}' stroke-width='.9'/>${beadsOn(arch(w, h, 9.5, at), 50, 3)}` +
  `<g transform='translate(0 ${SPRING})'><path d='${ribs}' stroke-width='1'/><path d='${caps}' stroke-width='1.2'/><path d='${caps}' transform='scale(.93)' stroke-width='.8'/>` +
  `<path d='M${-w} 0H${w}M${-w} 5H${w}'/><path d='M${-HUB} 0A${HUB} ${HUB} 0 0 1 ${HUB} 0' ${tone(0.2)}/></g>`;

/* ---- the lamp: beaded chains, a flaring neck, a round body on a foot ---- */
const chain = (x0, y0, x1, y1, n) => `<path d='M${x0} ${y0}L${x1} ${y1}' stroke-width='.7'/>${beadsOn(`M${x0} ${y0}L${x1} ${y1}`, n, 2.5)}`;
const link = (x, y, r) => `<circle cx='${x}' cy='${y}' r='${r}' ${PAPER}/>`;
const VESSEL = 'M-33 0C-29 12-19.6 16-16 27H16C19.6 16 29 12 33 0ZM-16 27C-43 37-42 73-12 83H12C42 73 43 37 16 27ZM-8.6 83C-8.6 88-13 90-16.4 96H16.4C13 90 8.6 88 8.6 83ZM-34 0H34V3.8H-34Z';
/** `k` times as large as beside the words, its rim at `rim`; `glass` and `lit` fill it, and its windows */
function lamp(rim, k, glass, lit) {
  const hung = (d) => placed(d, 0, rim, k);
  const windows = [[-26.4, 4.2], [-14.2, 5.8], [0, 6.8], [14.2, 5.8], [26.4, 4.2]].map(([cx, r]) => arch(r * k, r * k * KEEL, 0, { cx: cx * k, cy: rim + 53.6 * k, leg: rim + 64.6 * k })).join('');
  return (
    `<path d='M0 ${SPRING - 1}V${SPRING + 6}' stroke='#000' stroke-width='6'/>${chain(0, SPRING - 1, 0, 172, 6)}${[[-30, 15], [30, 15], [0, 13]].map(([x, n]) => chain(0, 177, x * k, rim - 6, n)).join('')}` +
    `${link(0, 176, 4)}${[-31, 31, 0].map((x) => link(x * k, rim - 3, 3)).join('')}` +
    `<path ${glass} d='${hung(VESSEL)}'/>` +
    `<path d='${hung('M-17 23.6H17M-20 30.6H20M-30 41.6H30M-33.4 64.6H33.4M-14.4 92.6H14.4')}' stroke-width='.9'/>${beadsOn(hung('M-27 36.2H27'), 11, 2.6)}` +
    `<path d='${windows}' ${lit} stroke-width='.9'/>` +
    `<path d='${hung('M-24 64.6C-23 73-15 78-8.4 83M24 64.6C23 73 15 78 8.4 83M-9 64.6C-9 73-5.6 79-2.8 83M9 64.6C9 73 5.6 79 2.8 83')}' stroke-width='.9'/>` +
    `<path d='${hung('M0 21.6C-5.4 17-5.2 11.6 0 6.6C5.2 11.6 5.4 17 0 21.6ZM-6 21.6C-8.6 16-12.4 11.4-23.4 7C-19.4 14.4-13.6 19.8-6 21.6ZM6 21.6C8.6 16 12.4 11.4 23.4 7C19.4 14.4 13.6 19.8 6 21.6Z')}' ${lit} stroke-width='.9'/>`
  );
}

/* ---- the frame: two strands plaited between fillets, a star in each corner (the right half) ---- */
const [IN, OUT, TOP] = [99, 117, 14]; // its edges, from the middle, and its top
const WIDE = OUT - IN;
const WAVE = 19.8;
const strand = (sign, overAtEven) => {
  const runs = [[]];
  for (let x = -1; x <= WAVE + 1; x += 0.5) {
    const k = Math.round(x / (WAVE / 2)); // the strands cross at every half wave
    const under = (k % 2 === 0) !== overAtEven;
    if (under && Math.abs(x - (k * WAVE) / 2) < 1.7) runs.push([]);
    else runs[runs.length - 1].push([x, WIDE / 2 + sign * 4.7 * Math.sin((2 * Math.PI * x) / WAVE)]);
  }
  return runs.filter((run) => run.length > 1).map((run) => line(run.filter((_, i) => i % 3 === 0 || i === run.length - 1))).join('');
};
const plait =
  `<g id='y'><path d='${strand(1, true)}${strand(-1, false)}' stroke='#fff' stroke-width='1.2' fill='none'/><path d='M${WAVE / 4} ${WIDE / 2}h0M${(WAVE * 3) / 4} ${WIDE / 2}h0' stroke='#fff' stroke-width='2.4' stroke-linecap='round'/></g>` +
  [['b', `translate(${-WAVE / 4} ${TOP})`], ['d', `translate(${OUT} ${TOP + WIDE - WAVE / 4})rotate(90)`]]
    .map(([id, place]) => `<pattern id='${id}' width='${WAVE}' height='${WIDE}' patternUnits='userSpaceOnUse' patternTransform='${place}'><use href='#y'/></pattern>`)
    .join('');
const [starX, starY] = [IN + WIDE / 2, TOP + WIDE / 2];
const frame =
  `<g id='e'><rect x='0' y='${TOP}' width='${IN}' height='${WIDE}' fill='url(#b)' stroke='none'/><rect x='${IN}' y='${TOP + WIDE}' width='${WIDE}' height='${FLOOR - TOP - WIDE}' fill='url(#d)' stroke='none'/>` +
  `<path d='M0 ${TOP}H${OUT}V${FLOOR}M0 ${TOP + WIDE}H${IN}V${FLOOR}'/><path d='M${IN} ${TOP + WIDE}V${TOP}M${IN} ${TOP + WIDE}H${OUT}' stroke-width='.9'/>` +
  `<path d='${placed('M0-7L2.1-5H5V-2.1L7 0L5 2.1V5H2.1L0 7L-2.1 5H-5V2.1L-7 0L-5-2.1V-5H-2.1Z', starX, starY)}' ${tone(0.2)} stroke-width='.9'/><circle cx='${starX}' cy='${starY}' r='1.6' fill='#fff' stroke='none'/></g>`;

/* ---- the spandrel: a palmette towards the corner of the frame, and a leaf along the arch either way ---- */
const outside = ruler(moved(keelHalf(w, h, 23.6), ([x, y]) => [x, y + SPRING]));
const FROM = 73; // where the palmette stands on it
const along = [[FROM + 4, 55, -1], [FROM - 4, -56, 1]].map((a) => leaf((s, off) => outside.put(s, off * 0.86), ...a));
const [px, py] = outside.put(FROM);
const petal = leafOn([[[0.6, -2], [3, -16], [9, -26], [23, -31]]], 1, 0.8);
const spandrel =
  `<g id='s'><path d='${curves(along.map((l) => l.edge))}' ${tone()} stroke-width='1.1'/><path d='${curves(along.map((l) => l.veins[0]))}' stroke-width='.7'/>` +
  `<g transform='translate(${f(px)} ${f(py)})rotate(42)scale(.9)'><g id='i'><path d='${curves([petal.edge])}' ${tone()} stroke-width='1.1'/><path d='${curves([petal.veins[0]])}' stroke-width='.7'/></g><use href='#i' transform='scale(-1 1)'/>` +
  `<path d='M0-3C-7-14-6-30 0-46C6-30 7-14 0-3Z' ${tone()} stroke-width='1.1'/><path d='M0-9V-32' stroke-width='.7'/><circle r='3.2' ${PAPER} stroke-width='1.1'/></g></g>`;

/* ---- the lower niches, under a moulding that runs out to the edge ---- */
const LOW = 252; // their springing
const lower = (() => {
  const w = 34;
  const h = w * KEEL;
  const tall = FLOOR - LOW;
  const { ribs, caps } = shell(w - 3.4, h - 4, 7, 9);
  const small = (side) =>
    `<g transform='translate(${side * (w + 6.4)} ${tall})'><path ${PAPER} d='M-4-12V${18 - tall}H4V-12M-7.6 0V-4.4H7.6V0M-6.4-4.4C-8-5.4-8-7.6-6.4-8.6H6.4C8-7.6 8-5.4 6.4-4.4ZM-5.8-8.6L-4.6-12H4.6L5.8-8.6` +
    `${placed('M-4.6 18C-5 11-7 10-7.4 4H7.4C7 10 5 11 4.6 18ZM-8.4 4V0H8.4V4Z', 0, -tall)}' stroke-width='1'/></g>`;
  return (
    `<path d='M${-w} 4H${w}V${tall}H${-w}Z' fill='url(#j)' stroke='none'/><path d='${arch(w, h, 0, { leg: tall })}${arch(w, h, 11)}'/><path d='${arch(w, h, 3)}M${-w} 0H${w}M${-w} 4H${w}' stroke-width='.9'/>` +
    `<path d='${ribs}${caps}M-7 0A7 7 0 0 1 7 0M${5 - w} ${tall}V9H${w - 5}V${tall}' stroke-width='.9'/>${small(-1)}${small(1)}`
  );
})();
const moulding = (from, to, n) => {
  const across = (y) => `M${from} ${y}H${to}`;
  return `<path d='${across(176)}${across(196)}'/><path d='${across(179)}${across(193)}' stroke-width='.8'/><path d='${across(186)}' pathLength='${n}' stroke='#fff' stroke-width='3' stroke-linecap='round' stroke-dasharray='0 1' stroke-dashoffset='-.5'/>`;
};
const shade = `<linearGradient id='j' x2='0' y2='1'><stop stop-color='#fff' stop-opacity='.24'/><stop offset='1' stop-color='#fff' stop-opacity='.04'/></linearGradient>`;

const mirrored = (id) => `<use href='#${id}' transform='scale(-1 1)'/>`;
/* ---- beside a page's opening words: the lamp takes the shade away around it ---- */
export default sheet(
  [-280, 0, 560, 400],
  twist + column + glow('r', 0, LAMP + 46, 136, [['.3', 0], [1, '.26']]) + shade + plait,
  `<g id='l'>${moulding(OUT, 280, 40)}<g transform='translate(182 ${LOW})'>${lower}</g></g>` + mirrored('l') + spandrel + mirrored('s') + recess + hood + lamp(LAMP, 1, PAPER, tone(0.24)) + columns + frame + mirrored('e') + `<path d='M-280 ${FLOOR}H280'/><path d='M-280 ${FLOOR + 4.6}H280' stroke-width='.9'/>`,
  { x: [[0, 0], [0.24, 1], [0.76, 1], [1, 0]] },
);

/* ---- behind a page's title: the lamps burn, and there is one in each of the lower niches ---- */
export const header = (() => {
  const little = `<path d='M0 4V20L-12 46M0 20L12 46M0 20V46' stroke-width='.9'/><path d='${placed(VESSEL, 0, 48, 0.42)}' ${tone(0.5)} stroke-width='1.1'/>`;
  const niches = [-374, -278, -182, 182, 278].map((x) => `<use href='#l' x='${x}' y='${LOW}'/>`).join('');
  return sheet(
    [-500, 0, 760, 420],
    twist + column + plait + `<g id='l'>${lower}${little}</g>` +
      glow('r', 0, 292, 150, [[0, 0.62], [0.3, 0.4], [1, 0.02]]) + glow('j', 0, 68, 84, [[0, 0.5], [1, 0.02]]) + glow('p', 0, FLOOR, 124, [[0, 0.42], [1, 0]]),
    `${moulding(OUT, 260, 35)}${moulding(-500, -OUT, 94)}${niches}` + spandrel + mirrored('s') + recess + hood + lamp(230, 1.22, tone(0.36), tone(0.9)) + columns + frame + mirrored('e') +
      `<path d='M${-w} ${FLOOR}H${w}L126 420H-126Z' fill='url(#p)' stroke='none'/><path d='M-500 ${FLOOR}H260'/><path d='M-500 ${FLOOR + 4.6}H260' stroke-width='.9'/>`,
    { ground: 'dark', light: 0.68, x: [[0, 0], [0.2, 0.3], [0.42, 1]] },
  );
})();

/* ---- the same on a phone, along the foot: plain mouldings and columns ---- */
export const small = (() => {
  const [floor, spring, low] = [344, 152, 232]; // and where the lower arches spring
  const hung = (from, rim, k) => `<path d='M0 ${from}V${f(rim - 36 * k)}L${f(-31 * k)} ${rim}M0 ${f(rim - 36 * k)}L${f(31 * k)} ${rim}' stroke-width='1.8'/><path d='${placed(VESSEL, 0, rim, k)}' ${tone(0.66)} stroke-width='2.2'/>`;
  const column = (x, r, y) => `M${x - r} ${floor}V${floor - 9}H${x + r}V${floor}M${x - r * 0.6} ${floor - 9}V${y + 12}H${x + r * 0.6}V${floor - 9}M${x - r} ${y + 12}V${y}H${x + r}V${y + 12}Z`;
  const { ribs, caps } = shell(w - 6, h - 7, 13, 9);
  const tall = { cy: spring, leg: floor, close: true };
  const flat = { cy: low, leg: floor, close: true };
  const great =
    `<path ${PAPER} d='M-108 12H108V${floor}H-108Z'/><path d='M-92 ${floor}V28H92V${floor}' stroke-width='1.8'/>${beadsOn(`M-100 ${floor}V20H100V${floor}`, 66, 5)}` +
    `<path d='${arch(w, h, 13, { cy: spring })}'/><path d='${arch(w, h, 0, tall)}' fill='url(#r)'/><path d='M${-w} ${spring}H${w}'/>` +
    `<g transform='translate(0 ${spring})'><path d='${ribs}${caps}M-13 0A13 13 0 0 1 13 0' stroke-width='2'/></g>${hung(spring, 214, 1.04)}<path ${PAPER} d='${column(-w - 7, 9, spring)}${column(w + 7, 9, spring)}' stroke-width='2.2'/>`;
  const lower = `<path d='${arch(34, 34 * KEEL, 10, { cy: low })}' stroke-width='2.2'/><path d='${arch(34, 34 * KEEL, 0, flat)}' fill='url(#j)' stroke-width='2.2'/>${hung(low - 38, 268, 0.5)}<path ${PAPER} d='${column(-39, 7, low)}${column(39, 7, low)}' stroke-width='2'/>`;
  return sheet(
    [-730, 0, 980, 368],
    glow('r', 0, 262, 150, [[0, 0.66], [0.3, 0.4], [1, 0.04]]) + glow('j', 0, 292, 84, [[0, 0.56], [1, 0.03]]) + `<g id='l'>${lower}</g>`,
    `<path d='M-730 160H250M-730 178H250' stroke-width='2'/>${beadsOn('M-730 169H250', 82, 5)}${[-684, -578, -472, -366, -260, -154, 154, 260].map((x) => `<use href='#l' x='${x}'/>`).join('')}${great}<path d='M-730 ${floor}H250'/>`,
    { ground: 'dark', light: 0.75, weight: 2.6, x: [[0, 0], [0.55, 1]] },
  );
})();
