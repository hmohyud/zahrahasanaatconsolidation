/**
 * A shamsa, the sunburst that opens an illuminated manuscript, risen in the right part of the room and cut by
 * its edge. Its rays end in buds and reach as far as the room lets them: far towards the words, short below.
 */
import { at, ngon } from '../tools.mjs';
import { HIDE, Pen, TONE, W, around, bends, dots, engraving, firstOf, grains, lineOf, num, rad, range, ring, shade } from './kit.mjs';
import { braid, polygon, straps } from './straps.mjs';

const [X, Y] = [428, 222];
const N = 16; // lobes round its edge
const TILT = 8; // so that no ray points straight at the words

/* ------------------------------------------------------------------ the medallion, from the middle outwards */

const squares = range(4, (i) => ngon(4, 61, -90 + 22.5 * i));
const woven = firstOf(straps(squares.map((s) => polygon(s)), 3, { gap: 0.9 }), 8).map((r) => lineOf(bends(r))).join('');
const petal = 'M0-12C-6.5-18-8-28 0-39C8-28 6.5-18 0-12Z';
const heart =
  ring(64, 0, " fill='url(#a)'") + `<path d='${squares.map((s) => lineOf(s, true)).join('')}' stroke='#000' stroke-width='3'/><g stroke-width='1'>${around('o', 8, `<path d='${woven}'/>`)}</g>` +
  around('e', 8, `<path d='${petal}'${HIDE}/><path d='M0-19V-29' stroke-width='.8'/>`) + ring(12, 0.9, HIDE) + grains(7.6, 10, 2.2) + ring(3);

const band = ring(102, 0, HIDE) + ring(98, 0.9, " fill='#363636'") + braid('p', 85.5, 7.2, N, 4.4) + ring(73, 0.9, HIDE) + grains(68.5, 72, 2.4);

/** a lobe of the edge, from cusp to cusp: round shoulders that run up to a point, like a keel arch */
const lobe = (r0, r1, pen = new Pen()) => {
  const half = 180 / N;
  const [left, right] = [-1, 1].map((s) => {
    const [cusp, shoulder, tip] = [at(r0, s * half - 90), at(r0 + (r1 - r0) * 0.6, s * half * 0.6 - 90), at(r1, -90)];
    const [out, way] = [at(1, s * half - 90), at(1, s > 0 ? half * 0.6 - 148 : -32 - half * 0.6)];
    const from = (p, [x, y], k) => [p[0] + x * k, p[1] + y * k];
    return [cusp, from(cusp, out, 8), from(shoulder, way, -7), shoulder, from(shoulder, way, 5), [s * 1.2, 6 - r1], tip];
  });
  const back = [...right].reverse();
  return (pen.d ? pen.L(left[0]) : pen.M(left[0])).C(...left.slice(1, 4)).C(...left.slice(4)).C(...back.slice(1, 4)).C(...back.slice(4));
};
// the field of a lobe reaches a little under its neighbour, so that no seam shows between them
const field = lobe(128.5, 148, new Pen().M([0, 0])).L(at(124, 12.5 - 90)).Z().d;
const palmette = "<path id='h' d='M0-1C6-2 12-5.5 14-12C15.5-17 14.5-21 18.5-25.5C12.5-24 8.5-20 7.5-14.5C6.7-10 4-6.5 0-5.5'/><use href='#h' transform='scale(-1 1)'/><path d='M0-6C-5.5-13-5.5-22 0-33C5.5-22 5.5-13 0-6Z'/><path d='M0-11V-22' stroke-width='.8'/>";
const edge =
  `<g stroke='none' fill='url(#r)'>${around('f', N, `<path d='${field}'/>`)}</g>` + around('l', N, `<path d='${lobe(134, 154).d}'/><path d='${lobe(128.5, 148).d}' stroke-width='.8'/>`) +
  around('q', N, `<g transform='translate(0-103)'${HIDE}>${palmette}</g>`) + around('k', N, `<path d='M0-104V-114' stroke-width='1'/><path d='${dots([[0, -121], [-4.4, -116.4], [4.4, -116.4]])}' stroke-width='2.8'/>`, { from: 180 / N });

/* ------------------------------------------------------------------ the rays */

/** how far a ray may go, by its direction */
const room = (d) => {
  const [x, y] = [Math.cos(rad(d)), Math.sin(rad(d))];
  return (Math.abs(x / (x < 0 ? 412 : 250)) ** 2.1 + Math.abs(y / (y < 0 ? 214 : 178)) ** 2.1) ** (-1 / 2.1) - 154;
};
const [lines, tips, buds] = [new Pen(), [], []];
const put = (id, r, d, k = 1) => buds.push(`<use href='#${id}' transform='rotate(${num(d + 90)})translate(0 ${num(-r)})${k === 1 ? '' : `scale(${num(k)})`}'/>`);
range(4 * N, (i) => {
  const d = (90 / N) * i - 90 + TILT;
  if (X + 165 * Math.cos(rad(d)) > W + 8) return; // beyond the edge
  const long = 154 + Math.max(i % 2 ? 8 : 14, room(d) * [1, 0.34, 0.66, 0.34][i % 4]);
  const start = [154, 156, 134, 156][i % 4]; // from the tip of a lobe, or from between two
  const end = long - [29 * (long > 214 ? 0.9 : 0.7), 3.5, 12, 3.5][i % 4];
  lines.line([at(start, d), at(end, d)]);
  if (i % 2) tips.push(at(long, d));
  else put(i % 4 ? 'c' : 'b', end, d, i % 4 ? 1 : long > 214 ? 0.9 : 0.7);
  if (i % 4 === 0 && long > 264) put('c', 154 + (long - 154) * 0.42, d);
});
const bud =
  `<g id='b'${TONE}><path d='M0-2C-6-9-5.6-18 0-29C5.6-18 6-9 0-2Z'/><path id='j' d='M0 0C5 0 8.6-3 9.2-8C9.6-11.5 9-14.5 11.5-18.5C6.6-16.5 5.2-13 4.8-9C4.4-5.5 2.8-3 0-2'/><use href='#j' transform='scale(-1 1)'/><path d='M0-8V-20' stroke-width='.8'/></g>` +
  `<path id='c' d='M0 0C-3.6-3.6-2.8-8 0-12C2.8-8 3.6-3.6 0 0Z'${TONE}/>`;

/* ------------------------------------------------------------------ */

export const sun = engraving({
  sheen: [230, 0, 480, 400],
  fades: [['x', [0, 0.45], [0.3, 0], [0.84, 0], [0.93, 0.45], [1, 1]]],
  defs: bud + shade('a', [0, 0, 64], [[0.2, 0.36], [1, 0.12]]) + shade('r', [0, 0, 148], [[0.69, 0.3], [1, 0.1]]),
  body: `<g transform='translate(${X} ${Y})'><g stroke-width='1'><path d='${lines.d}'/>${buds.join('')}</g><path d='${dots(tips)}' stroke-width='3.6'/><g transform='rotate(${TILT})'>${edge}${band}${heart}</g></g>`,
});
