/**
 * Rosettes of strapwork, as in carved wood and engraved brass: a star whose points open into a ring of petals. Beside
 * opening words the strap round the great one runs on round others, each smaller and plainer than the one before,
 * down to a few loose grains.
 */
import { at } from '../tools.mjs';
import { HIDE, TONE, add, around, bends, deg, dist, engraving, firstOf, grains, lineOf, mirrored, mix, mul, num, num2, rad, range, ring, shade, sub, unit } from './kit.mjs';
import { polygon, straps } from './straps.mjs';

/* ------------------------------------------------------------------ the pattern, for any number of petals */

/** Straps run from a point outside round the side of a petal, turn inwards between two others and come out round the
 *  next but one. `star`, `petal`, `point`: how far from the middle the star, the petals and the straps reach. */
function rosetteOf(n, star, petal, point) {
  const step = 360 / n;
  const axis = (i) => step * i - 90; // of petal i
  const half = star * Math.sin(rad(step / 2)); // half the width of a petal; its sides are parallel
  const [px, py] = at(point, step / 2);
  const shoulder = petal - (half * (px - petal)) / py; // where its sides end
  const notch = half / Math.sin(rad(step)); // where the straps turn, near the middle
  const corner = (i, side) => at(Math.hypot(shoulder, half), axis(i) + side * deg(Math.atan2(half, shoulder)));
  const strands = n % 3 ? 1 : 3;
  return {
    n,
    strands: range(strands, (k) => polygon(range(n / strands, (j) => k + 3 * j).flatMap((i) => [at(point, axis(i + 0.5)), corner(i + 1, 1), at(notch, axis(i + 2)), corner(i + 3, -1)]), 60)),
    petal: lineOf([at(notch, axis(0)), at(star, axis(0.5)), corner(0, 1), at(petal, axis(0)), corner(0, -1), at(star, axis(-0.5))], true),
  };
}
/** the edges of its straps at one petal; `lines` as in straps() */
const edges = ({ n, strands }, wide, lines = [wide / 2, -wide / 2]) => firstOf(straps(strands, wide, { gap: 1, reach: 5, lines }), n).map((r) => lineOf(bends(r))).join('');

const FIELD = 150; // all are drawn on a field as large as this
const tones = shade('a', [0, 0, FIELD], [[0.2, 0.42], [0.45, 0.3], [0.8, 0.24], [1, 0.36]]) + shade('b', [0, 0, 112], [[0.35, 0.16], [1, 0.08]]);
/** the toned field and the lighter petals on it */
const grounds = ({ n, petal }) => ring(FIELD, 0, " fill='url(#a)'") + around(`p${n}`, n, `<path d='${petal}' fill='url(#b)' stroke='none'/>`);

/* ------------------------------------------------------------------ the great one: twelve petals, carved */

const WIDE = 5.6;
const twelve = rosetteOf(12, 64, 112, 140);
const inPetal =
  mirrored('l', "<path d='M0-46C6-50.5 10.3-57 10.5-66C10.6-71 9.2-75 10.8-82C5.8-79.5 4-74 3.9-68C3.7-62 2.8-57.5 0-54.5'/>") +
  "<path d='M0-68C-5-76-5-90 0-103.5C5-90 5-76 0-68Z'/><path d='M0-76V-90' stroke-width='.8'/>";
const between =
  "<path d='M0-81V-101'/>" +
  mirrored('n', "<path d='M0-103C3-103 6-105 9-107.6C11.6-109.8 14.4-110.8 17.6-110.4C15-114.4 10.6-115.6 7.4-112.4C5.4-110.4 3-108.2 0-107.6'/>") +
  "<path d='M0-109.5C-3.6-115-3.6-121.5 0-130C3.6-121.5 3.6-115 0-109.5Z'/>";
const atRim =
  mirrored('t', "<path d='M0-121C6-122.5 11-127 14.6-132.6C17.5-137 21-139.6 25.6-140.6C20.5-145 13-143.5 9.5-138.5C7-134.5 4-130 0-128'/>") +
  "<path d='M0-128.5C-3.4-133-3.4-138.5 0-145.5C3.4-138.5 3.4-133 0-128.5Z'/>";
/** `pen`: the weight of its lines */
const great = (pen) =>
  grounds(twelve) +
  `<path d='${twelve.strands.map((s) => lineOf(s.corners, true)).join('')}' stroke='#000' stroke-width='${WIDE}' stroke-linejoin='miter'/>` +
  `<g stroke-width='${pen}'>${around('e', 12, `<path d='${edges(twelve, WIDE)}'/>`)}<g${HIDE}>${around('c', 12, `${inPetal}${atRim}<g transform='rotate(15)'>${between}</g>`)}</g></g>` +
  ring(26, pen, HIDE) + grains(21.5, 24, 2.6) + `<g stroke-width='${num(pen * 0.8)}'>${ring(17)}${around('o', 12, "<path d='M0-6C-2-9-2-11.5 0-15C2-11.5 2-9 0-6Z'/>")}</g>` + ring(3.6, pen, TONE);

/* ------------------------------------------------------------------ the plainer ones, and the strap that binds them */

/** a rosette whose straps are single cords */
const corded = (shape, pen) => grounds(shape) + ring(FIELD, pen * 0.8) + `<g stroke-width='${num(pen)}'>${around(`q${shape.n}`, shape.n, `<path d='${edges(shape, pen * 1.4, [0])}'/>`)}</g>`;

/** One strap round a row of discs, crossing itself between each two, on top by turns. A disc: its middle x y, the
 *  radius to the middle of the strap, the width of the strap and the weight of its lines. */
function binding(discs) {
  const last = discs.length - 1;
  const links = discs.slice(1).map((next, i) => ({ far: dist(discs[i], next), way: deg(Math.atan2(next[1] - discs[i][1], next[0] - discs[i][0])) }));
  const turn = (i) => (i % 2 ? 1 : -1); // it runs round every other disc the other way
  const weight = (i, d) => `<path d='${d}' stroke-width='${discs[i][4]}'/>`;
  // of its two edges, what lies outside on one disc lies inside on the next
  const sides = [1, -1].map((side) => {
    const radius = discs.map(([, , r, w], i) => r - (side * turn(i) * w) / 2);
    const on = (i, a) => at(radius[i], a, discs[i][0], discs[i][1]);
    /** the direction in which it leaves disc i for the next, on the way out (1) or back (-1) */
    const leaves = (i, out) => links[i].way - out * turn(i) * deg(Math.acos((radius[i] + radius[i + 1]) / links[i].far));
    const arrives = (i, out) => leaves(i - 1, out) + 180;
    const arc = (i, from, to) => {
      const run = ((((to - from) * turn(i)) % 360) + 360) % 360;
      return `M${on(i, from).map(num).join(' ')}A${num(radius[i])} ${num(radius[i])} 0 ${run > 180 ? 1 : 0} ${turn(i) > 0 ? 1 : 0} ${on(i, to).map(num).join(' ')}`;
    };
    return {
      round: (i) => (i === 0 ? arc(0, leaves(0, -1), leaves(0, 1)) : i === last ? arc(i, arrives(i, 1), arrives(i, -1)) : arc(i, arrives(i, 1), leaves(i, 1)) + arc(i, leaves(i, -1), arrives(i, -1))),
      across: (i, out) => [on(i, leaves(i, out)), on(i + 1, arrives(i + 1, out))],
    };
  });
  const crossing = (i) => {
    const [under, over] = [turn(i), -turn(i)].map((out) => sides.map((s) => s.across(i, out)));
    // the one on top hides the other, with a little room on both sides
    const [l, r] = over.map(([p, q]) => [mix(p, q, 0.12), mix(p, q, 0.88)]);
    const room = [0, 1].map((k) => mul(unit(sub(l[k], r[k])), 1.2 + discs[i][4]));
    const gap = lineOf([add(l[0], room[0]), add(l[1], room[1]), sub(r[1], room[1]), sub(r[0], room[0])], true);
    return weight(i, under.map((e) => lineOf(e)).join('')) + `<path d='${gap}' stroke='none'${HIDE}/>` + weight(i, over.map((e) => lineOf(e)).join(''));
  };
  return discs.map((_, i) => weight(i, sides.map((s) => s.round(i)).join(''))).join('') + links.map((_, i) => crossing(i)).join('');
}

/** The row curls up, each disc half as large as the one before. For each: r, the strap's width, its lines' weight */
const discs = [];
for (const [r, w, pen] of [[156, 7, 1.4], [76, 5, 1.3], [38, 3.8, 1.1], [19, 2.8, 1], [9.5, 2, 0.9], [4.6, 0, 0.9]]) {
  const [x, y, r0, w0] = discs.at(-1) ?? [];
  discs.push([...(r0 ? at((r0 + r) * 1.036 + (w0 - w) / 2, 110 + 45 * discs.length, x, y) : [394, 197]), r, w, pen]);
}
/** drawn on the field, `size` large, in a disc */
const inDisc = (i, size, body, turned) => `<g transform='translate(${discs[i].slice(0, 2).map(num).join(' ')})${turned ? `rotate(${turned})` : ''}scale(${num2(size / FIELD)})'>${body}</g>`;
/** On both sides of a crossing, midway between the two discs, grains run out, each smaller than the last */
const trails = [0, 1].flatMap((i) => {
  const [a, b] = [discs[i], discs[i + 1]];
  const [cx, cy] = mix(a, b, a[2] / (a[2] + b[2]));
  const way = deg(Math.atan2(b[1] - a[1], b[0] - a[0]));
  return [90, -90].flatMap((side) => range(4, (k) => {
    const far = b[3] + b[2] * (0.42 + 0.13 * k);
    const [x, y] = at((far * far * (1 / b[2] - 1 / a[2])) / 4, way, ...at(far, way + side, cx, cy));
    return [x, y, (1.9 - 0.35 * k) * Math.sqrt(b[2] / 76)];
  }));
});
/** and beyond the last disc */
const loose = [[8.5, 1.5], [15.5, 1.1], [21, 0.8]].map(([far, r], k) => [...at(far, 20 + 14 * k, ...discs.at(-1)), r]);

export const rosette = engraving({
  sheen: [60, 0, 560, 400],
  defs: tones,
  body:
    binding(discs) +
    `<g fill='#fff' stroke='none'>${[...trails, ...loose].map(([x, y, r]) => `<circle cx='${num(x)}' cy='${num(y)}' r='${num2(r)}'/>`).join('')}</g>` +
    inDisc(0, 140.3, great(1.3) + ring(FIELD) + grains(156.5, 120, 3.2), 15) +
    inDisc(1, 64, corded(rosetteOf(10, 66, 114, 140), 3.4) + ring(26, 2.6, HIDE) + around('h', 10, "<path d='M0-7C-4.5-12-4.5-17 0-22C4.5-17 4.5-12 0-7Z' stroke-width='2'/>") + grains(161.5, 60, 5.4)) +
    inDisc(2, 30, corded(rosetteOf(8, 64, 108, 138), 5.6), 22.5) +
    inDisc(3, 13.5, ring(FIELD, 9) + around('w', 8, "<path d='M0-24C-30-60-30-84 0-122C30-84 30-60 0-24Z' stroke-width='9'/>")) +
    inDisc(4, 4, ring(FIELD, 36)),
});
