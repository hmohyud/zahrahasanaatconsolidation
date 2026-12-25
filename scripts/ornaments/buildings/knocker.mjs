/**
 * A door knocker, after the bronze fittings on the doors of Cairo's mosques: a ring, twisted like the bracelets
 * of its goldsmiths, below a fluted boss, on a pierced plate where a star is woven with a circle. Behind it are
 * the boards of the door, studs with flower heads, and two straps that end in palmettes towards the words.
 */
import { at, line, curves, spin, turned } from '../tools.mjs';
import { sheet, glow, thicker, rect, cover, PAPER, tone, xy, path, moved, backwards, beadsOn } from './lib.mjs';
import { leafOn } from './leaves.mjs';

// 0,0 is the middle of the plate
/** The point r from there, `turn` degrees clockwise from the top */
const polar = (r, turn) => at(r, turn - 90);
const p = (r, turn) => xy(polar(r, turn));
/** n copies around the middle; the first needs no turn */
const copies = (n, id) => turned(n, id).replace(" transform='rotate(0)'", '');
/** A circle as a path, for beads */
const circle = (r) => `M0 ${-r}A${r} ${r} 0 1 1-.1 ${-r}`;

/* ---- the plate: an eight-pointed star woven with a circle ---- */
const STAR = 113; // from the middle to its points
const LINE = STAR * Math.cos((3 * Math.PI) / 8); // and to the middle of each of its eight lines
const RING = 83; // the circle
const h = 3.7; // half a strap
/** On line k of the star (0 is the upper one, the others follow clockwise): `along` from its middle, `out` from it */
const on = (k, along, out) => spin([along, -LINE - out], k * 45);
/** Where line j, moved `a` outwards, meets line k, moved `b` */
const meet = (j, a, k, b) => {
  const turn = ((k - j) * Math.PI) / 4;
  return on(j, (LINE + b - (LINE + a) * Math.cos(turn)) / Math.sin(turn), a);
};
/** Where line k, moved `out`, enters the circle of radius r (`way` -1), or leaves it */
const cut = (k, out, r, way) => on(k, way * Math.sqrt(r * r - (LINE + out) ** 2), out);
const strap = (left, right) => `<path d='${line([...left, ...[...right].reverse()], true)}' ${PAPER} stroke='none'/><path d='${line(left)}${line(right)}'/>`;
// Line 0 meets line -2, line -1, line 1, line 2 and the circle, then it turns, at a point of the star, into line
// 3. It goes under the first of these, over the next and so on: three straps make an eighth of the star.
const straps = [
  strap([meet(0, h, -2, -h), meet(0, h, 1, -h)], [meet(0, -h, -2, -h), meet(0, -h, 1, -h)]),
  strap([meet(0, h, 1, h), cut(0, h, RING - h, 1)], [meet(0, -h, 1, h), cut(0, -h, RING - h, 1)]),
  strap([cut(0, h, RING + h, 1), meet(0, h, 3, h), meet(3, h, 1, h)], [cut(0, -h, RING + h, 1), meet(0, -h, 3, -h), meet(3, -h, 1, h)]),
];
// The circle goes under each line where that enters it, and over it where it leaves
const hoop = (() => {
  const [inner, outer] = [RING - h, RING + h].map((r) => ({ r, from: xy(cut(0, h, r, -1)), to: xy(cut(1, -h, r, -1)) }));
  const arc = ({ r, from, to }) => `M${from}A${r} ${r} 0 0 1 ${to}`;
  return `<path d='${arc(outer)}L${inner.to}A${inner.r} ${inner.r} 0 0 0 ${inner.from}Z' ${PAPER} stroke='none'/><path d='${arc(outer)}${arc(inner)}'/>`;
})();
// between the points: a bud between two split leaves, standing on 0,0
const beside = leafOn([[[1.4, -1], [5, -12], [16, -16], [33, -23]]], 1, 0.95);
const palmette =
  `<g id='i'><path d='${curves([beside.edge])}' ${PAPER}/><path d='${curves([beside.veins[0]])}' stroke-width='.7'/></g>` +
  `<g id='p'><use href='#i'/><use href='#i' transform='scale(-1 1)'/><path d='M0 0C-6.4-9-5.6-21 0-30C5.6-21 6.4-9 0 0Z' ${PAPER}/><path d='M0-5V-21' stroke-width='.7'/></g>`;
const drop = `<path d='M0-54C-5.4-62-4.6-69 0-76C4.6-69 5.4-62 0-54Z' ${PAPER} transform='rotate(22.5)'/>`;
const eighth = `<g id='s' stroke-width='1.2'><use href='#p' y='-88'/>${drop}${straps.join('')}${hoop}</g>`;

/* ---- its border: a chain of beads, and sixteen small keel arches ---- */
const [FIELD, CHAIN, EDGE, CROWN] = [123, 126, 137, 148];
const half = [[[EDGE, 11.25], [EDGE + 9, 10.65], [EDGE + 10.6, 5.85], [CROWN, 3.375]], [[CROWN, 3.375], [CROWN + 1.4, 1.8], [CROWN + 2.8, 0.45], [CROWN + 4, 0]]]; // of an arch, in polar coordinates
const lobe = path([...moved(half, ([r, turn]) => polar(r, -turn)), ...moved(backwards(half), ([r, turn]) => polar(r, turn))]);
const crest = `<g id='o'><path d='${lobe}' ${PAPER}/><circle cy='${-EDGE - 6}' r='1.7' fill='#fff' stroke='none'/></g>`;
/** `field` fills the ground of the star */
const plate = (field) =>
  `<circle r='${EDGE + 6}' ${PAPER} stroke='none'/>${copies(16, 'o')}<circle r='${EDGE}' ${PAPER}/><circle r='${CHAIN}' stroke-width='.9'/>${beadsOn(circle((CHAIN + EDGE) / 2), 96, 3.4)}` +
  `<circle r='${FIELD}' ${field}/>${copies(8, 's')}`;

/* ---- the boss ---- */
const flute = `<path id='f' d='M${p(10.4, -11.25)}L${p(26, -11.25)}C${p(30.4, -9.675)} ${p(30.4, 9.675)} ${p(26, 11.25)}' stroke-width='1'/>`;
const boss = `<circle r='38.4' ${PAPER} stroke-width='1'/>${beadsOn(circle(34.7), 40, 2.7)}<circle r='31' ${PAPER}/>${copies(16, 'f')}<circle r='10.4' ${PAPER}/><circle r='6.6' ${tone(0.24)} stroke-width='.9'/><circle r='2' fill='#fff' stroke='none'/>`;

/* ---- the ring, hanging below the boss ---- */
const [R, THICK, DOWN] = [74, 13.6, 104]; // DOWN is how far its middle is below that of the plate
const [IN, OUT] = [R - THICK / 2, R + THICK / 2];
const twist = `<path id='t' d='${[0, 6, 12, 18, 24].map((turn) => `M${p(IN, turn)}C${p(IN + 4.4, turn + 0.4)} ${p(OUT - 4.4, turn + 6.2)} ${p(OUT, turn + 6.6)}`).join('')}' stroke-width='1'/>`;
const collar = (turn) =>
  `<g transform='rotate(${turn})'><path ${PAPER} d='M-5 ${IN - 2.6}H5V${OUT + 2.6}H-5Z'/><path d='M-1.8 ${IN - 2.6}V${OUT + 2.6}M1.8 ${IN - 2.6}V${OUT + 2.6}' stroke-width='.8'/></g>`;
const knob = `<g transform='translate(0 ${R + 1})'><circle r='16' ${PAPER}/><path d='M0-16V16M0-16C-9-9-9 9 0 16M0-16C9-9 9 9 0 16M0-16C-17-10-17 10 0 16M0-16C17-10 17 10 0 16' stroke-width='.9'/></g>`;
const below = `M${p(R, 154)}A${R} ${R} 0 0 1 ${p(R, 206)}`; // the plain part, between the collars and the knob
/** `glint` is the light on its metal */
const ring = (glint = '') =>
  `<g transform='translate(0 ${DOWN})'><circle r='${R}' stroke='#000' stroke-width='${THICK}'/>${glint}<circle r='${IN}'/><circle r='${OUT}'/>${copies(12, 't')}` +
  `<path d='${below}' stroke='#000' stroke-width='${THICK - 1.4}'/><path d='${below}' stroke-width='.8'/>${collar(-26)}${collar(26)}${knob}</g>`;

/* ---- the door ---- */
const stud = `<path id='q' d='M0-2.4C-4.6-5-4.2-9.4 0-11.6C4.2-9.4 4.6-5 0-2.4Z' ${tone()}/><g id='n'>${copies(8, 'q')}<circle r='3' ${PAPER}/></g>`;
const boards = (first, n) => Array.from({ length: n }, (_, i) => first + i * 60).map((x) => `M${x - 1.2}-162V238M${x + 1.2}-162V238`).join('');
const large = leafOn([[[3, -4], [4, -22], [12, -34], [30, -37]]], 1, 1.05);
const finial =
  `<g id='j'><path d='${curves([large.edge])}' ${tone()} stroke-width='1.2'/><path d='${curves([large.veins[0]])}' stroke-width='.7'/></g><use href='#j' transform='scale(-1 1)'/>` +
  `<path d='M0-4C-9-18-8-37 0-54C8-37 9-18 0-4Z' ${tone()} stroke-width='1.2'/><path d='M0-12V-40' stroke-width='.7'/><path d='M-9 0C-8.4-6 8.4-6 9 0Z' ${PAPER} stroke-width='1.2'/>`;
const band =
  `<g id='b'><path ${PAPER} d='M240-13H-246V13H240'/><path d='M240-9.6H-246M240 9.6H-246M-242.6-13V13' stroke-width='.8'/>` +
  `${[-210, -150, 150, 210].map((x) => `<use href='#n' x='${x}' stroke-width='1'/>`).join('')}<g transform='translate(-246 0)rotate(-90)'>${finial}</g></g>`;
const hinges = `<use href='#b' y='-98'/><use href='#b' y='98'/>`;
const struck = `<use href='#n' transform='translate(0 ${DOWN + R + 6})scale(2)' stroke-width='.6'/>`; // the stud that the ring strikes
const parts = palmette + eighth + crest + flute + twist + stud + band;

/* ---- beside a page's opening words: the boards fade away from the plate, and everything towards the sides ---- */
const BOX = [-330, -162, 560, 400];
const fading =
  `<radialGradient id='y' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='290' gradientTransform='translate(0 38)scale(1 .7)'><stop offset='.5' stop-opacity='0'/><stop offset='1'/></radialGradient>` +
  `<linearGradient id='v'><stop stop-opacity='.4'/><stop offset='.34' stop-opacity='0'/><stop offset='.88' stop-opacity='0'/><stop offset='1'/></linearGradient>`;
export default sheet(
  BOX,
  parts + fading,
  `<path d='${boards(-300, 9)}' stroke-width='.8'/>${rect(BOX, "stroke='none' fill='url(#y)'")}${hinges}${rect(BOX, "stroke='none' fill='url(#v)'")}` + struck + plate(tone(0.2)) + ring() + boss,
);

/* ---- behind a page's title: larger, cut by the edge, and there is light on the metal ---- */
const shine = glow('h', -56, -70, 230, [[0, 0.46], [1, 0.08]]) + glow('k', -52, -40, 150, [[0, 0.5], [1, 0.06]]);
const metal = struck + plate("fill='url(#h)'") + ring(`<circle r='${R}' stroke='url(#k)' stroke-width='${THICK}'/>`) + boss;
export const header = (() => {
  const box = [-548, -139, 661, 365];
  const away = cover('y', box, [[0.72, 0], [1, 1]], " x2='0' y2='1'"); // the boards fade downwards
  return sheet(
    box,
    parts + away[0] + shine,
    `<path d='${boards(-540, 11)}' stroke-width='.8'/>${away[1]}${hinges}${metal}`,
    { ground: 'dark', light: 0.8, x: [[0, 0], [0.36, 0.35], [0.56, 1]] },
  );
})();

/* ---- the same on a phone, along the foot: nearer, and one strap runs on to the left ---- */
const long =
  `<path ${PAPER} d='M0 85H-420V111H0'/><path d='M0 88.4H-420M0 107.6H-420M-416.6 85V111' stroke-width='.8'/>${[-380, -300, -220].map((x) => `<use href='#n' x='${x}' y='98'/>`).join('')}` +
  `<g transform='translate(-420 98)rotate(-90)'>${finial}</g>`;
export const small = sheet(
  [-684, -62, 812, 274],
  thicker(parts, 1.5) + shine,
  thicker(long + metal, 1.5),
  { ground: 'dark', light: 0.84, weight: 2, x: [[0.14, 0], [0.56, 1]], y: [[0, 0], [0.3, 1]] },
);
