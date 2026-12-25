/**
 * A star medal of goldsmiths' work: one strap woven into eight points, curled wire and grains in them, a
 * fluted boss. It hangs from a bar on a chain of beads that comes in from the left, drops hanging from it.
 */
import { at, bezier } from '../tools.mjs';
import { HIDE, TONE, around, bends, dots, engraving, firstOf, grains, lineOf, num, range, ring, shade } from './kit.mjs';
import { polygon, straps } from './straps.mjs';

const [X, Y] = [380, 250]; // the middle of the medal
const TIP = 121; // from there to the end of a point, along the middle of the strap
const WIDE = 9; // the strap

/* ------------------------------------------------------------------ the medal: an eighth of it, repeated */

const corners = range(8, (i) => at(TIP, -90 + 135 * i));
const strand = [polygon(corners, 160)];
const lines = (w, more) => firstOf(straps(strand, w, { reach: 2.6, ...more }), 8).map((r) => lineOf(bends(r))).join('');
const curl = "<path id='c' d='M0 5C8 8 12.5 14 11 20.5C9.7 26 3 26 3 21C3 17.4 7.6 17 8 20'/><use href='#c' transform='scale(-1 1)'/>";
const leaf = "<path id='l' d='M0-76C4.6-77.6 7.4-81.4 8.4-86C9.4-91.4 10.4-95.4 15.6-99.4C9.6-99.4 5.8-96.2 4.4-91'/><use href='#l' transform='scale(-1 1)'/>";
const eighth =
  `<path d='${lines(WIDE, { gap: 1.2 })}'/><path d='${lines(WIDE, { gap: 1.8, lines: [0] })}' stroke-width='2.2' stroke-dasharray='0 5'/>` +
  `<g transform='translate(0-50)scale(1-1)' stroke-width='1.2'>${curl}</g><path d='${dots([[-3.6, -79.5], [3.6, -79.5], [0, -85.6], [0, -92], [0, -98.4]])}' stroke-width='2.8'/>` +
  // between two points: a small palmette
  `<g transform='rotate(22.5)'><path d='M0-73V-79M0-79C-5-86-5-94 0-105C5-94 5-86 0-79Z'${TONE}/><g stroke-width='1.2'>${leaf}</g><path d='${dots([[0, -110.6]])}' stroke-width='3.2'/></g>`;
const globe = `<circle cy='-139' r='4.8' fill='url(#n)'/>`;
const medal =
  `<path d='${lineOf(corners, true)}' fill='url(#a)' stroke='#000' stroke-width='${WIDE}' stroke-linejoin='miter'/>` +
  around('s', 8, eighth) + around('b', 8, `${globe}<path d='${dots([[0, -147.4]])}' stroke-width='3.2'/>`) +
  ring(39.4, 0, HIDE) + grains(35.2, 40, 2.4) + ring(31, 0.9) +
  `<g fill='url(#e)' stroke-width='1.2'>${around('f', 16, `<path d='M-2-10L-5.3-26.5A5.4 5.4 0 0 1 5.3-26.5L2-10'/>`)}</g>` + ring(10) + grains(6, 8, 2.1) + `<path d='M0 0h0' stroke-width='3.4'/>`;

/* ------------------------------------------------------------------ the chain, and what hangs from it */

const BAR = 78;
const left = [[X - 54, BAR - 3], [X - 170, BAR + 16], [118, 58], [-14, 8]];
const right = [[X + 54, BAR - 3], [X + 104, BAR + 1], [X + 152, 30], [574, -14]];
const STEP = 10.5; // from bead to bead, with a seed between them
const chain = [left, right].map(([a, ...rest]) => {
  const d = `d='M${a.join(' ')}C${rest.map((p) => p.join(' ')).join(' ')}'`;
  return `<path ${d} stroke-width='.8'/><path ${d} stroke-width='4.4' stroke-dasharray='0 ${STEP}'/><path ${d} stroke-width='2.2' stroke-dasharray='0 ${STEP}' stroke-dashoffset='${STEP / 2}'/>`;
}).join('');
const drop =
  `<g id='d'><path d='M0 0C3 9 12 15 12 25A12 12 0 0 1-12 25C-12 15-3 9 0 0Z' fill='url(#h)'/><path d='M0 9C2 14.5 7.6 18.6 7.6 25A7.6 7.6 0 0 1-7.6 25C-7.6 18.6-2 14.5 0 9Z' stroke-width='.9'/><path d='M0 25h0M0 42h0' stroke-width='4.2'/></g>`;
// [how far along the chain, how far down, how large]: each unlike its neighbour, the longest where the room is highest
const drops = [[0.1, 26, 0.5], [0.23, 44, 0.66], [0.37, 70, 0.95], [0.51, 48, 0.72], [0.65, 35, 0.58], [0.785, 25, 0.48], [0.9, 18, 0.42]].map(([t, long, k]) => {
  const eye = 4 * k + 1.6;
  return (
    `<g transform='translate(${bezier(left, t).map(num).join(' ')})'><circle r='${num(eye)}' stroke-width='1.2'${HIDE}/><path d='M0 0h0' stroke-width='${num(3 * k + 0.6)}'/>` +
    `<path d='M0 ${num(eye)}V${long}' stroke-width='.8'/><path d='M0 ${num(eye + 4.4)}V${long - 4}' stroke-width='2.6' stroke-dasharray='0 6.4'/><use href='#d' transform='translate(0 ${long})scale(${num(k)})'/></g>`
  );
}).join('');
const bar =
  `<path d='M-42-6.5H42V6.5H-42Z' fill='url(#i)'/><path d='M-38.5-3.4H38.5V3.4H-38.5Z' stroke-width='.8'/><path d='M-33 0H33' stroke-width='3' stroke-dasharray='0 6.6'/>` +
  `<path id='j' d='M42 0C46-6 52-6.5 54-3C52-3 50.5-1.6 50.5 0C50.5 1.6 52 3 54 3C52 6.5 46 6 42 0Z' stroke-width='1.1'/><use href='#j' transform='scale(-1 1)'/>` +
  `<path d='M-4.4 6.5V8A4.4 4.4 0 0 0 4.4 8V6.5'/><circle cy='26.4' r='4.4'${HIDE}/><path d='M4.7 13.6A6 6 0 1 1-2.6 12'/>`;

/* ------------------------------------------------------------------ */

export const star = engraving({
  sheen: [170, 0, 440, 400],
  fades: [['x', [0, 1], [0.2, 0]], ['y', [0, 1], [0.12, 0]]],
  defs:
    drop + shade('a', [0, 0, TIP], [[0.3, 0.36], [1, 0.12]]) + shade('e', [0, 0, 32], [[0.3, 0.42], [1, 0.05]]) + // the ground of the star, the boss
    shade('n', [0, -139, 5], [[0.1, 0], [1, 0.45]]) + shade('h', [-12, 0, 12, 0], [[0, 0.05], [1, 0.36]]) + shade('i', [0, -6, 0, 6], [[0, 0.06], [1, 0.32]]),
  body: `${chain}${drops}<g transform='translate(${X} ${Y})'>${medal}</g><g transform='translate(${X} ${BAR})'>${bar}</g>`,
});
