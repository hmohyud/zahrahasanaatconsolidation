/**
 * Interlacing arches: each springs from one column, passes the next and comes down on the one after it, as in
 * the arcades of prayer halls and palaces from Cordoba to Palermo, here with the keel arches, the beads and the
 * palmettes of Fatimid Cairo. Two tiers, cut by the right edge and stepping down to the left, where the next
 * arch is only beads.
 */
import { f, curves } from '../tools.mjs';
import { sheet, PAPER, tone, path, moved, mirror, ruler, keelHalf, arch, beadsOn } from './lib.mjs';
import { leaf } from './leaves.mjs';

const BAY = 114; // from column to column
const BAND = 15.5; // how wide an arch is
const w = BAY - BAND / 2 - 1; // half an arch, to the middle of its band: it spans two bays
const h = w * 1.12;
const GROUND = 391;
const LOWER = 301; // where the lower tier springs
const UPPER = LOWER - h - 47;
const column = (k) => 488 - k * BAY; // counted from the right

/* ---- an arch in two limbs, right and left, so that one can pass over its neighbour and the other under ---- */
const limb = (side, out = 0) => path(side < 0 ? moved(keelHalf(w, h, out), mirror) : keelHalf(w, h, out));
const beads = (side) => beadsOn(limb(side), 28, 3.2);
const band = (id, side) =>
  `<g id='${id}'><path d='${limb(side)}' stroke='#000' stroke-width='${BAND}'/><path d='${limb(side, BAND / 2)}${limb(side, -BAND / 2)}'/>` +
  `<path d='${limb(side, BAND / 2 - 3.2)}${limb(side, 3.2 - BAND / 2)}' stroke-width='.8'/>${beads(side)}</g>`;
const onlyBeads =
  `<linearGradient id='q' gradientUnits='userSpaceOnUse' x1='${f(-w)}' x2='${f(w * 0.2)}'><stop stop-color='#fff' stop-opacity='.05'/><stop offset='1' stop-color='#fff'/></linearGradient>` +
  `<g id='d'>${beads(-1)}${beads(1)}</g>`;

/* ---- the columns ---- */
const capital =
  `<g id='k'><path ${PAPER} d='M-18.5 0V5H18.5V0ZM-17 5C-16.6 14-7.8 15-7 25H7C7.8 15 16.6 14 17 5M-8.4 25H8.4V29H-8.4Z'/>` +
  `<path stroke-width='1' d='M0 24C-6 18.5-5.6 12 0 7.6C5.6 12 6 18.5 0 24M-4 23C-5 16.4-8.4 13.6-13.2 11.4C-14.8 10.6-14.8 8.6-13.2 8.2M4 23C5 16.4 8.4 13.6 13.2 11.4C14.8 10.6 14.8 8.6 13.2 8.2M0 24V15'/></g>`;
const base = `<g id='f'><path ${PAPER} d='M-8.4-11C-8-14-6.8-15-6.2-18H6.2C6.8-15 8-14 8.4-11M-11-5.5C-13.4-6.6-13.4-9.9-11-11H11C13.4-9.9 13.4-6.6 11-5.5ZM-13.4 0V-5.5H13.4V0Z'/></g>`;
const shaft = (id, top, foot) => `<g id='${id}'><path ${PAPER} d='M-5.7 ${top}L-6.3 ${foot}H6.3L5.7 ${top}'/><path d='M2.2 ${top}L2.5 ${foot}' stroke-width='.8'/></g>`;

/* ---- the palmette in the field above a capital: its leaves follow the arches on either side ---- */
const beside = ruler(moved(keelHalf(w, h, BAND / 2 + 4.4), ([x, y]) => [BAY - x, y]));
const { edge, veins } = leaf((s, off) => beside.put(s, off * 0.78), 52, 58, 1);
const palmette =
  `<g id='l'><path d='M0-30V-60'/><g id='h'><path d='${curves([edge])}' ${tone()}/><path d='${curves(veins)}' stroke-width='.8'/></g><use href='#h' transform='scale(-1 1)'/>` +
  `<path d='M0-58C-8.4-71-7.2-88 0-101C7.2-88 8.4-71 0-58Z' ${tone()}/><path d='M0-62V-86' stroke-width='.8'/><circle cy='-28' r='2' fill='#fff' stroke='none'/><circle cy='-56' r='3.6' ${PAPER}/></g>`;

/* ---- a tier: columns 0 to `last`, and an arch over each but the last, which carries one foot only ---- */
const use = (id, x, y, more = '') => `<use href='#${id}' x='${f(x)}' y='${f(y)}'${more}/>`;
function tier(last, y, stands, foot) {
  const columns = Array.from({ length: last + 1 }, (_, k) => k);
  const arches = [-1, ...columns.slice(0, -1)];
  const each = (list, id) => list.map((k) => use(id, column(k), y)).join('');
  return (
    use('d', column(last), y, " stroke='url(#q)'") +
    columns.map((k) => use(stands, column(k), y) + use('f', column(k), foot)).join('') +
    each(arches.slice(1), 'l') + each(arches, 'R') + each(arches, 'L') + each(columns, 'k')
  );
}

const parts = onlyBeads + band('L', -1) + band('R', 1) + capital + base + shaft('s', 29, GROUND - LOWER - 16) + shaft('t', 28, 32) + palmette;

/* ---- beside a page's opening words ---- */
export default sheet(
  [0, 0, 560, 400],
  parts,
  tier(2, UPPER, 't', LOWER - h) + tier(4, LOWER, 's', GROUND) + `<path d='M0 ${GROUND}H560'/><path d='M0 ${GROUND + 5}H560' stroke-width='.8'/>`,
  { x: [[0, 0], [0.12, 0.45], [0.36, 1], [0.91, 1], [1, 0]] },
);

/* ---- behind a page's title: a third tier, and every one steps back by two columns; there is light behind them ---- */
/** The openings of a tier whose arches spring at y, down to `foot` */
const openings = (last, y, foot) => Array.from({ length: last + 1 }, (_, k) => arch(w, h, 0, { cx: column(k - 1), cy: y, leg: foot, close: true })).join('');
const light = `<linearGradient id='w' gradientUnits='userSpaceOnUse' y1='-30' x2='0' y2='${GROUND}'><stop stop-color='#fff' stop-opacity='.04'/><stop offset='1' stop-color='#fff' stop-opacity='.36'/></linearGradient>`;
export const header = sheet(
  [-308, -58, 844, 467],
  parts + light,
  `<path d='${openings(2, UPPER, LOWER)}${openings(4, LOWER, GROUND)}' fill='url(#w)' stroke='none'/>` + tier(0, UPPER - h - 47, 't', UPPER - h) + tier(2, UPPER, 't', LOWER - h) + tier(4, LOWER, 's', GROUND) + `<path d='M-308 ${GROUND}H536'/><path d='M-308 ${GROUND + 5}H536' stroke-width='.9'/>`,
  { ground: 'dark', light: 0.94, weight: 1.6, x: [[0, 0], [0.24, 0.4], [0.5, 1]], y: [[0, 0], [0.16, 1]] },
);

/* ---- the same on a phone, along the foot: two tiers, without the finest lines ---- */
export const small = (() => {
  const plain = (id, side) => `<g id='${id}'><path d='${limb(side)}' stroke='#000' stroke-width='19'/><path d='${limb(side, 8.6)}${limb(side, -8.6)}'/>${beadsOn(limb(side), 19, 5.6)}</g>`;
  const top = `<path id='k' ${PAPER} d='M-19 0V6H19V0ZM-15 6C-14 16-8 18-7 29H7C8 18 14 16 15 6Z'/>`;
  const foot = `<path id='f' ${PAPER} d='M-13 0V-7H13V0ZM-9-7L-7-18H7L9-7'/>`;
  const post = (id, to) => `<path id='${id}' ${PAPER} d='M-6 29V${to}H6V29'/>`;
  const fan = `<g id='l'><path d='M0-30V-60'/><path id='h' d='${curves([edge])}' ${tone(0.3)}/><use href='#h' transform='scale(-1 1)'/><path d='M0-58C-8.4-71-7.2-88 0-101C7.2-88 8.4-71 0-58Z' ${tone(0.3)}/></g>`;
  return sheet(
    [-506, 1, 1046, 394],
    onlyBeads + plain('L', -1) + plain('R', 1) + top + foot + post('s', GROUND - LOWER - 16) + post('t', 32) + fan + light,
    `<path d='${openings(2, UPPER, LOWER)}${openings(5, LOWER, GROUND)}' fill='url(#w)' stroke='none'/>` + tier(2, UPPER, 't', LOWER - h) + tier(5, LOWER, 's', GROUND) + `<path d='M-506 ${GROUND}H540'/>`,
    { ground: 'dark', light: 0.9, weight: 2.7, x: [[0, 0], [0.5, 1]] },
  );
})();
