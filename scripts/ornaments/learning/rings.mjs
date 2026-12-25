/**
 * Six rings of plaited wire, linked over and under, all of one size: people of different traditions side by
 * side. Each holds a rosette from another craft. Unlike the other drawings here it stays even on all sides.
 */
import { at, line } from '../tools.mjs';
import { H, HIDE, TONE, W, around, bends, deg, dist, dots, engraving, firstOf, grains, lineOf, num, outline, pathOf, rad, range, ring, shade } from './kit.mjs';
import { plait, polygon, straps, weave } from './straps.mjs';

const R = 95; // the middle of a ring
const HALF = 7.2; // half its width
const STEP = 168; // from ring to ring
const places = [-0.5, 0.5].flatMap((row) => [-1, 0, 1].map((column) => [W / 2 + column * STEP, H / 2 + row * STEP]));
const neighbours = places.map((p) => places.filter((o) => o !== p && dist(o, p) < STEP * 1.1).map((o) => [o[0] - p[0], o[1] - p[1]]));

/* ------------------------------------------------------------------ the rings, and where one passes under another */

const wire = `<g id='r'>${ring(R - HALF)}${ring(R + HALF)}<g stroke-width='1.1'>${around('c', 26, `<path d='${plait(R, 3.7, 26, 1.3, { gap: 1.5, lines: [0], reach: 4 })}'/>`)}</g></g>`;
const crossings = weave(places.map((p) => ({ closed: true, points: range(720, (i) => at(R, i / 2, ...p)) })));
const linked = places.map((c, k) => {
  // the piece of the ring on top, painted out of this one
  const gaps = crossings.filter((x) => x.under === k).map((x) => {
    const o = places[x.on];
    const turn = deg(Math.atan2(x.p[1] - o[1], x.p[0] - o[0]));
    const [p, q] = [turn - 13, turn + 13].map((d) => at(R, d, o[0] - c[0], o[1] - c[1]).map(num).join(' '));
    return `M${p}A${R} ${R} 0 0 1 ${q}`;
  });
  return `<mask id='u${k}' maskUnits='userSpaceOnUse' x='-110' y='-110' width='220' height='220'><circle r='108' fill='#fff'/><path d='${gaps.join('')}' stroke='#000' stroke-width='${2 * HALF + 5}' stroke-linecap='butt'/></mask><use href='#r' mask='url(#u${k})'/>`;
});

/* ------------------------------------------------------------------ six rosettes of one size, light on a toned ground */

const SIZE = 62;
const GROUND = " fill='url(#a)'";
const broad = (d, w) => `<path d='${d}' stroke='#000' stroke-width='${w}'/>`; // the body of a strap, cut out of the ground

// geometry: one strap that runs from point to point, three on each time, till all ten are joined
const points = range(10, (i) => at(56, 108 * i - 90));
const star =
  ring(SIZE, 0, GROUND) + broad(lineOf(points, true), 3.6) + `<g stroke-width='1.1'>${around('s', 10, `<path d='${firstOf(straps([polygon(points)], 3.6, { gap: 0.8 }), 10).map((r) => lineOf(bends(r))).join('')}'/>`)}</g>` +
  `<path d='${line(range(20, (i) => at(i % 2 ? 13 : 25, 18 * i)), true)}'${HIDE} stroke-width='1.2'/>${ring(5.4, 0.9, TONE)}<path d='${dots(range(10, (i) => at(53, 36 * i)))}' stroke-width='3.2'/>`;
// goldsmiths' work: curled wire and grains
const heart = "<path id='v' d='M0 22C9 25 14 32 12.5 39C11 45 3.5 45 3.5 39.5C3.5 35.5 8.5 35 9 38.5'/><use href='#v' transform='scale(-1 1)'/>";
const filigree =
  ring(SIZE, 0, HIDE) + grains(56.5, 56, 2.6) + ring(51, 0.9, GROUND) + `<g stroke-width='1.2'>${around('w', 8, heart)}</g>` + ring(17.5, 0, HIDE) + grains(12.5, 14, 2.4) + ring(7.5, 0.9) + `<path d='M0 0h0' stroke-width='4.8'/>`;
// carving: eight blossoms round a ninth
const blossom =
  `<path d='M0-18.5C-5.6-26-5.6-36 0-48C5.6-36 5.6-26 0-18.5Z'/><path d='M0-31V-41' stroke-width='.8'/><g transform='rotate(22.5)'><path d='M0-16V-29C5-32 8.6-37 9.6-44C10.4-49.5 9-53.5 13-58.5C6.4-56.6 4-52 3.4-46.5C2.8-42 1.6-39 0-37C-1.6-39-2.8-42-3.4-46.5C-4-52-6.4-56.6-13-58.5C-9-53.5-10.4-49.5-9.6-44C-8.6-37-5-32 0-29'/></g>`;
const carving = ring(SIZE, 0, GROUND) + `<g${HIDE}>${around('y', 8, blossom)}</g>` + ring(15.5, 0, HIDE) + grains(11, 12, 2.2) + ring(4.4, 0, TONE);
// architecture: a ribbed shell, all the way round
const flute = "<path d='M-2.3-17.8L-7.2-55A7.4 7.4 0 0 1 7.2-55L2.3-17.8'/>";
const shell = `<g fill='url(#b)' stroke-width='1.1'>${around('f', 24, flute)}</g>` + ring(18, 0, HIDE) + ring(14, 0.9) + `<path d='${line(range(16, (i) => at(i % 2 ? 4.5 : 11, i * 22.5)), true)}'${TONE} stroke-width='.9'/>`;
// stone: a whirling rosette, every other blade sunk
const blade = (turn) => range(25, (i) => at(13 + (44 * i) / 24, turn - 90 + 62 * (i / 24) ** 1.25));
const width = 360 / 14;
const arc = (r, from, to) => range(9, (i) => at(r, from + ((to - from) * i) / 8 - 90));
const sunk = outline([blade(0), arc(57, 62, 62 + width), blade(width).reverse(), arc(13, width, 0)]);
const whirl =
  ring(SIZE) + `<g stroke-width='1.2' fill='url(#b)'>${around('x', 7, `<path d='${sunk}'/>`)}</g>` + ring(57, 0.9) + ring(13, 0, HIDE) + grains(8.6, 9, 2.3) + `<path d='M0 0h0' stroke-width='4.4'/>`;
// illumination: one line woven through itself eight times
const thread = { closed: true, points: range(1440, (i) => at(41 + 17 * Math.cos(rad(2 * i)), 0.75 * i - 90)) };
const knot = ring(SIZE, 0, GROUND) + broad(pathOf([[...thread.points, thread.points[0]]], 0.12), 4.6) + `<g stroke-width='1.1'>${around('n', 8, `<path d='${pathOf(firstOf(straps([thread], 4.6), 8))}'/>`)}</g>` + ring(17.5, 0.9, HIDE) + grains(13, 16, 2.2) + ring(6.5, 0, TONE);

/* ------------------------------------------------------------------ what lies between: grains in the rings, almonds where two overlap, buds outside */

const free = (list, from) => range(24, (i) => at(75, from + 15 * i)).filter((p) => list.every((o) => dist(p, o) > R + HALF + 4));
const seeds = (id, list) => `<g id='${id}'><path d='${dots(free(list, 0))}' stroke-width='4.2'/><path d='${dots(free(list, 7.5))}' stroke-width='2'/></g>`;
const inner = Math.sqrt((R - HALF) ** 2 - (STEP / 2) ** 2);
const outer = Math.sqrt((R + HALF) ** 2 - (STEP / 2) ** 2) + 6;
const almond = `<path id='o' d='M0 ${num(-inner)}A${R - HALF} ${R - HALF} 0 0 1 0 ${num(inner)}A${R - HALF} ${R - HALF} 0 0 1 0 ${num(-inner)}Z'${TONE} stroke='none'/>`;
const bud = `<g id='d'><path d='M0 0C-5-6-4.4-13 0-20C4.4-13 5-6 0 0ZM0-20V-27'${TONE} stroke-width='1.1'/><path d='M0-31h0' stroke-width='3.4'/></g>`;
const put = (id, x, y, turn = 0) => `<use href='#${id}' transform='translate(${num(x)} ${num(y)})${turn ? `rotate(${turn})` : ''}'/>`;
const [cx, cy] = [W / 2, H / 2];
const between =
  [-1, 0, 1].map((i) => put('o', cx + i * STEP, cy, 90)).join('') +
  [-0.5, 0.5].flatMap((i) => [put('o', cx + i * STEP, cy - STEP / 2), put('o', cx + i * STEP, cy + STEP / 2), put('t', cx + i * STEP, cy), put('d', cx + i * STEP, cy - STEP / 2 - outer), put('d', cx + i * STEP, cy + STEP / 2 + outer, 180)]).join('') +
  put('d', cx - STEP - outer, cy, -90) + put('d', cx + STEP + outer, cy, 90);

/* ------------------------------------------------------------------ */

const turned = ['', 'scale(1 1)', 'scale(-1 1)', 'scale(1-1)', 'scale(1-1)', 'scale(-1-1)'];
const fillings = [star, filigree, carving, shell, whirl, knot];
export const rings = engraving({
  sheen: [90, 0, 470, 400],
  defs: wire + almond + bud + `<g id='t'>${ring(4.6, 1.2, TONE)}${grains(9.6, 8, 2.8)}</g>` + seeds('i', neighbours[0]) + seeds('j', neighbours[1]) + shade('a', [-20, -26, 92], [[0, 0.1], [1, 0.36]]) + shade('b', [0, 0, SIZE], [[0.28, 0.4], [1, 0.05]]),
  body: between + places.map((p, k) => `<g transform='translate(${p.map(num).join(' ')})'>${linked[k]}${fillings[k]}<use href='#${k % 3 === 1 ? 'j' : 'i'}'${turned[k] ? ` transform='${turned[k]}'` : ''}/></g>`).join(''),
});
