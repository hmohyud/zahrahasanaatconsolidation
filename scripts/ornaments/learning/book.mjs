/**
 * An illuminated manuscript on its folding stand, seen a little from above. Its pages carry a medallion,
 * corner pieces and a pearled frame; out of the fold their vine goes on, up and over to the words.
 */
import { at, bezier } from '../tools.mjs';
import { HIDE, Pen, TONE, camera, clamp, dots, engraving, fit, lengthOf, lerp, lineOf, mirrored, mix, num, num2, outline, pathOf, rad, range, resample, sample, shade } from './kit.mjs';
import { bloom, coil, growth, joint, onCoil, place, stemOf, tapering } from './leaves.mjs';

const FOLD = 386; // where the fold is; the left half is the right one turned over
const eye = camera({ up: 42, far: 1500, to: [0, 238] });

/* ------------------------------------------------------------------ an open page */

const [PAGE, HIGH] = [168, 214]; // its width along the paper, and its height
const NEAR = HIGH / 2;
const top = [[0, 4], [16, 40], [60, 46], [138, 96]]; // how the last page lies, from the fold outwards
const under = [[0, -8], [12, 2], [60, 28], [141, 78]]; // and the first, on the cover
const lying = resample(range(201, (i) => bezier(top, i / 200)), 201);
/** a point of the flat page, `a` from the fold and `b` from the foot, where it lies in the open book */
const page = (a, b) => {
  const u = (a / PAGE) * 200;
  const i = clamp(Math.floor(u), 0, 199);
  return eye([...mix(lying[i], lying[i + 1], u - i), NEAR - (b / HIGH) * 2 * NEAR]);
};

/* the frame */
const [LEFT, FOOT, RIGHT, HEAD] = [13, 13, 143, 201];
const sides = (d) => {
  const c = [[LEFT + d, FOOT + d], [RIGHT - d, FOOT + d], [RIGHT - d, HEAD - d], [LEFT + d, HEAD - d]];
  return c.map((p, i) => range(25, (j) => page(...mix(p, c[(i + 1) % 4], j / 24))));
};
const frame = (d) => outline(sides(d), 0.1);
/* a chain of long beads and grains between its rules */
const chain = [[0, 2], [1, 3]].map((pair) => {
  const four = sides(8.5);
  const step = lengthOf(four[pair[0]]) / Math.round(lengthOf(four[pair[0]]) / 9.6);
  const d = pathOf(pair.map((i) => four[i]), 0.1);
  return `<path d='${d}' stroke-width='2.6' stroke-dasharray='3 ${num2(step - 3)}'/><path d='${d}' stroke-width='1.8' stroke-dasharray='0 ${num2(step)}' stroke-dashoffset='${num2(-1.5 - step / 2)}'/>`;
}).join('');

/* the field: a medallion with two pendants, a quarter of another in each corner */
const EDGE = 18;
const [wide, high] = [(RIGHT - LEFT) / 2 - EDGE, (HEAD - FOOT) / 2 - EDGE];
const [midA, midB] = [(LEFT + RIGHT) / 2, (FOOT + HEAD) / 2];
const put = ([x, y]) => page(midA + x, midB + y);
const circle = (r, c = [0, 0]) => new Pen().through(range(61, (i) => put(at(r, i * 6, ...c))), { tol: 0.1, close: true }).d;
/** half circles standing on a circle, side by side */
const lobes = (r, from, n, step, c, more = []) => {
  const pen = new Pen();
  range(n, (i) => {
    const way = from + step * (i + 0.5);
    const mid = at(r * Math.cos(rad(step / 2)), way, ...c);
    const arc = range(17, (j) => put(at(r * Math.sin(rad(step / 2)), way - 90 + (180 * j) / 16, ...mid)));
    if (!i) pen.M(arc[0]);
    for (const [, p, q, e] of fit(arc, 0.16)) pen.C(p, q, e);
  });
  for (const p of more) pen.L(put(p));
  return pen.Z().d;
};
const petal = (r0, r1, w, turn, c = [0, 0]) => {
  const edge = (s) => range(9, (i) => {
    const [x, y] = bezier([[r0, 0], [lerp(r0, r1, 0.3), s * w], [lerp(r0, r1, 0.65), s * w], [r1, 0]], i / 8);
    return put(at(Math.hypot(x, y), turn + (Math.atan2(y, x) * 180) / Math.PI, ...c));
  });
  return outline([edge(1), edge(-1).reverse()], 0.12);
};
const R = 31.5; // the medallion, without its lobes
const squares = [0, 45].map((t) => lineOf(range(4, (i) => put(at(R - 4.5, t + 90 * i))), true)).join('');
const flower = range(8, (i) => petal(3.4, 15.4, 3.5, 22.5 + 45 * i)).join('');
const corners = [[-1, -1, 0], [1, -1, 90], [1, 1, 180], [-1, 1, 270]].map(([x, y, turn]) => {
  const c = [x * wide, y * high];
  return [lobes(27, turn, 4, 22.5, c, [c]), [[45, 24, 4.4], [18, 19.5, 3], [72, 19.5, 3]].map(([t, r, w]) => petal(5, r, w, turn + t, c)).join('')];
});
const pendants = [1, -1].map((s) => petal(0, 21, 6.6, 90 * s, [0, s * (R + 12)])).join('');
const pearls = dots([1, -1].flatMap((s) => [put([0, s * (R + 9.4)]), put([0, s * (R + 36)])]));
/* a small roundel in the outer margin */
const aside = [RIGHT + 10.6 - midA, 0];
const tip = pathOf([1, -1].map((s) => range(9, (i) => { const [x, y] = bezier([[6, -2.8 * s], [7.6, -3.3 * s], [9, -1.6 * s], [10.6, 0]], i / 8); return put([aside[0] + x, y]); })), 0.1);

const illumination =
  `<path d='${circle(6.6, aside)}'${TONE} stroke-width='1.1'/><path d='${circle(2.8, aside)}${tip}' stroke-width='.9'/>` +
  `<path d='${frame(0)}${frame(EDGE)}'/><path d='${frame(3.4)}${frame(13.6)}' stroke-width='.9'/>${chain}` +
  `<g${TONE} stroke-width='1.2'><path d='${corners.map((c) => c[0]).join('')}'/><path d='${lobes(R, 0, 16, 22.5, [0, 0])}'/></g>` +
  `<g stroke-width='.9'><path d='${corners.map((c) => c[1]).join('')}'/><path d='${pendants}'${TONE}/><path d='${pearls}' stroke-width='2.4'/><path d='${circle(R - 4.5)}${squares}'${HIDE}/><path d='${flower}'${TONE}/></g>`;

/* ------------------------------------------------------------------ the book, and the stand under it */

const across = (curve, z) => range(41, (i) => eye([...bezier(curve, i / 40), z]));
const between = (k) => top.map((p, i) => mix(p, under[i], k));
const [far, front, last] = [across(top, -NEAR), across(top, NEAR), across(under, NEAR)];
const end = (row) => row[row.length - 1];
const leaf = outline([far, [end(far), end(front)], [...front].reverse(), [front[0], far[0]]]);
const fore = outline([front, [end(front), end(last)], [...last].reverse(), [last[0], front[0]]]);
const half =
  `<path d='${fore}' fill='url(#t)'/><path d='${pathOf([0.28, 0.52, 0.76].map((k) => across(between(k), NEAR)), 0.1)}' stroke-width='.8'/>` +
  `<path d='${leaf}' fill='url(#s)'/>${illumination}`;

/* two boards that cross under the book, a keel arch cut out between the feet of each */
const [LEG, DEEP, THICK, TOE] = [148, 103, 8, 27];
const slope = [Math.cos(rad(33)), Math.sin(rad(33))];
const board = (down, z, up = 0) => eye([down * slope[0] + up * slope[1], -19 - down * slope[1] + up * slope[0], z]);
const arch = (d) => {
  const [w, h] = [DEEP - TOE + d, 104 + d];
  return sample([[LEG, w], [LEG - 22, w, LEG - 44, w - 5, LEG - 60, w * 0.62], [LEG - 74, w * 0.33, LEG - h + 14, w * 0.12, LEG - h, 0]], 20);
};
const onBoard = (rows) => rows.map(([l, z]) => board(l, z));
const face = outline([
  onBoard([[0, DEEP], [LEG, DEEP]]), onBoard([[LEG, DEEP], [LEG, DEEP - TOE]]), onBoard(arch(0)), onBoard(arch(0).reverse().map(([l, z]) => [l, -z])),
  onBoard([[LEG, TOE - DEEP], [LEG, -DEEP]]), onBoard([[LEG, -DEEP], [0, -DEEP]]), onBoard([[0, -DEEP], [0, DEEP]]),
], 0.1);
const leg =
  `<path d='${face}' fill='url(#u)'/><path d='${lineOf([board(0, DEEP), board(LEG, DEEP), board(LEG, DEEP, -THICK), board(0, DEEP, -THICK)], true)}'${TONE}/>` +
  `<path d='${pathOf([onBoard([[0, DEEP - 7], [LEG - 7, DEEP - 7]]), onBoard([[LEG - 7, DEEP - 7], [LEG - 7, DEEP - TOE + 7]]), onBoard(arch(7).filter(([l]) => l <= LEG - 7))], 0.1)}' stroke-width='.9'/>` +
  `<path d='${lineOf([board(4, DEEP, -THICK / 2), board(LEG - 3, DEEP, -THICK / 2)])}' stroke-width='2.2' stroke-dasharray='0 5.4'/>`;
const joined = board(0, DEEP, -THICK / 2)[1];
const stud = `<g transform='translate(${FOLD} ${num(joined)})'><ellipse rx='9.4' ry='7.2'${HIDE}/><ellipse rx='6.6' ry='5'${TONE} stroke-width='.9'/><path d='M0 0h0' stroke-width='3'/></g>`;

/* ------------------------------------------------------------------ the vine: one coil, repeated smaller and turned over */

const LINE = 1.2;
const BIG = 55;
const wound = coil([0, 0], BIG, 0, -1, 1);
const stem = tapering(wound, 1.7, lengthOf(wound) * 0.7);
const grown = growth(wound, onCoil(wound, BIG, -1, [[0.02, 1, 'outer', 0.92], [0.05, -1, 'tendril', 0.6], [0.16, -1, 'two', 0.6], [0.2, 1, 'bud', 0.6], [0.44, 1, 'two', 0.78], [0.47, -1, 'tendril', 0.5], [0.61, -1, 'two', 0.62], [0.7, 1, 'two', 0.6]]), stem.half);
const spray = `<path d='${stem.path}${grown.lines}'/><path d='${grown.leaves}${bloom(wound, 0.66)}'${TONE}/>`;
const sprays = [[[313, 66], 1, 1], [[176, 108], 0.91, -0.91], [[84, 84], 0.655, 0.655], [[444, 84], -0.545, 0.545]]; // where, how large and which way round
const [c1, c2, c3, c0] = sprays.map(([c, kx, ky]) => wound.map(([x, y]) => [c[0] + x * kx, c[1] + y * ky]));
const coils = sprays.map(([c, kx, ky], i) => (i ? `<use href='#k' transform='translate(${c.join(' ')})scale(${num2(kx)} ${num2(ky)})' stroke-width='${num2(LINE / Math.abs(kx))}'/>` : `<g transform='translate(${c.join(' ')})'><g id='k'>${spray}</g></g>`)).join('');
/** the stem that leads to a coil, from one half width to another */
const lead = (points, w0, w1, items = []) => {
  const L = lengthOf(points);
  const g = growth(points, items, (s) => lerp(w0, w1, clamp(s / L, 0, 1)));
  return `<path d='${stemOf(points, (s) => lerp(w0, w1, s / L))}${g.lines}'/>${g.leaves && `<path d='${g.leaves}'${TONE}/>`}`;
};
const first = joint({ p: [FOLD, eye([0, 4, -NEAR])[1]], t: [0, -1] }, place(c1, 0));
const tail = joint(place(c3, 28), { p: [52, 272], t: [0.62, 1] }, 0.36);
const thin = tapering(tail, 0.9, 60);
const late = growth(tail, [[36, 1, 'two', 30], [50, -1, 'tendril', 26], [88, -1, 'two', 26], [100, 1, 'tendril', 22], [140, 1, 'two', 21]], thin.half);
const vine =
  lead(joint(place(first, 12), place(c0, 0), 0.45), 1.2, 0.93) + lead(first, 2.2, 1.7, [[32, 1, 'two', 40], [62, -1, 'bud', 34]]) +
  lead(joint(place(c1, 24), place(c2, 0)), 1.5, 1.55, [[32, -1, 'tendril', 40]]) + lead(joint(place(c2, 30), place(c3, 0)), 1.2, 1.11) +
  `<path d='${thin.path}${late.lines}'/><path d='${late.leaves}${bloom(tail, 0.46, { small: true })}'${TONE}/>` + coils;

/* ------------------------------------------------------------------ */

const ground = `<g stroke='url(#l)'><path d='M60 326H560M60 396H560' stroke-width='1.2'/><path d='M60 330H560' stroke-width='.8'/></g>`;
export const book = engraving({
  sheen: [170, 0, 440, 400],
  fades: [['x', [0, 0.45], [0.3, 0]]],
  defs:
    shade('s', [0, 0, 74, 0], [[0, 0.34], [0.4, 0.12], [1, 0]]) + shade('t', [0, 0, 150, 0], [[0, 0.3], [1, 0.04]]) +
    shade('u', [...board(0, DEEP), ...board(LEG, DEEP)], [[0, 0.34], [1, 0.04]]) + shade('l', [60, 0, 560, 0], [[0, 0], [0.45, 0.9], [0.85, 0.9], [1, 0]]),
  body: `${ground}<g stroke-width='${LINE}'>${vine}</g><g transform='translate(${FOLD} 0)'>${mirrored('b', leg)}</g>${stud}<g transform='translate(${FOLD} 0)'>${mirrored('p', half)}</g>`,
});
