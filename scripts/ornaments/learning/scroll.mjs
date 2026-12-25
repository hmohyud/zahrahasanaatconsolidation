/**
 * A scroll opened towards the words: next to its roll the illuminated head-piece, from whose tip a vine
 * runs down the sheet. A reed pen lies where the last line ends; what it has still to draw is dotted.
 * Drawn with parallel lines of sight, so that everything equal stays equal and can be repeated.
 */
import { at, bezier, line, starsIn } from '../tools.mjs';
import { HIDE, Pen, TONE, camera, clamp, deg, dots, ellipse, engraving, lengthOf, lerp, lineOf, mix, num, outline, pathOf, pearled, rad, range, sample, shade } from './kit.mjs';
import { bloom, coil, growth, joint, onCoil, place, tapering } from './leaves.mjs';
import { straps } from './straps.mjs';

const eye = camera({ up: 45, turn: 29, zoom: 1.2, to: [288, 226] });
const { toEye } = eye;
/** the way from one point to another */
const from = (p, q) => q.map((v, i) => v - p[i]);
const shift = (p, [x, y]) => [p[0] + x, p[1] + y];
const xy = ([x, y]) => `x='${num(x)}' y='${num(y)}'`;

/* ------------------------------------------------------------------ the sheet: `a` from the roll to the left, `b` across it, towards the reader */

const START = 170; // where it leaves the roll
const HALF = 84; // half its width
const [FLAT, BEND, CURL] = [350, 31, 1.95]; // it lies flat, then its end curls up
const LONG = FLAT + BEND * CURL;
const sheet = ([a, b]) => {
  const t = Math.max(0, a - FLAT) / BEND;
  return eye([START - Math.min(a, FLAT) - BEND * Math.sin(t), BEND * (1 - Math.cos(t)), b]);
};
const upturned = (b) => range(41, (i) => sheet([lerp(FLAT, LONG, i / 40), b]));
const box = (a0, a1, b) => [[a0, -b], [a1, -b], [a1, b], [a0, b]].map(sheet);
const curl = [upturned(-HALF), [sheet([LONG, -HALF]), sheet([LONG, HALF])], upturned(HALF).reverse()];
const paper = outline([[sheet([0, -HALF]), sheet([FLAT, -HALF])], ...curl, [sheet([FLAT, HALF]), sheet([0, HALF])]]);

/* ------------------------------------------------------------------ the head-piece: eight-pointed stars in a pearled frame */

const STAR = 34.6; // from star to star
const [A0, A1, B] = [54, 54 + 2 * STAR + 22, 1.5 * STAR + 11];
const O = sheet([(A0 + A1) / 2, 0]);
const step = [[1, 0], [0, 1]].map((v) => from(O, sheet([(A0 + A1) / 2 + v[0], v[1]])));
const onSheet = ([x, y]) => [step[0][0] * x + step[1][0] * y, step[0][1] * x + step[1][1] * y]; // seen from the middle of the field
const star = (n, r, turn, x, y, angle) => lineOf(starsIn(range(n, (i) => at(r, turn + (360 * i) / n, x, y)), angle).flatMap(([p, q]) => [p, q]).map(onSheet), true);
const copy = (id, i, j) => `<use href='#${id}' ${xy(onSheet([i * STAR, j * STAR]))}/>`;
const field =
  `<g clip-path='url(#c)'><g id='t'><path id='s' d='${star(8, STAR / 2 / Math.cos(rad(22.5)), 22.5, 0, 0, 62)}${star(4, STAR / (2 + Math.SQRT2), 0, STAR / 2, STAR / 2, 62)}'/>${copy('s', -1, 0)}${copy('s', 1, 0)}</g>${copy('t', 0, -1)}${copy('t', 0, 1)}${copy('t', 0, -2)}</g>` +
  `<path d='${star(8, 8.6, 0, 0, 0, 58)}'${HIDE}/><path d='${dots([[0, 0], [0, 1], [0, -1]].map(([i, j]) => onSheet([i * STAR, j * STAR])))}' stroke-width='3'/>`;
const pearls = box(A0 + 4, A1 - 4, B - 4);
const headpiece =
  `<path d='${lineOf(box(A0, A1, B), true)}'/>${pearled(pearls.map((p, i) => [p, pearls[(i + 1) % 4]]), 4.8, 2.1)}<path d='${lineOf(box(A0 + 8, A1 - 8, B - 8), true)}' stroke-width='.9'/>` +
  `<path d='${lineOf(box(A0 + 11, A1 - 11, B - 11), true)}'${TONE}/><g stroke-width='.9' transform='translate(${O.map(num).join(' ')})'>${field}</g>`;

/* its crown: a keel arch that points down the sheet, five petals in it, fine finials beside it */
const TIP = A1 + 48;
const crown = (k) => {
  const half = sample([[0, -36], [19, -36, 28, -23, 35, -11], [38.5, -5.5, 43, -2, 48, 0]], 24).map(([x, y]) => [A1 + x * k, y * k]);
  return pathOf([half.map(sheet), half.map(([a, b]) => sheet([a, -b]))]);
};
const petal = (turn, long, w) => {
  const edge = (s) => range(13, (i) => { const [x, y] = bezier([[7, 0], [lerp(7, long, 0.3), s * w], [lerp(7, long, 0.65), s * w], [long, 0]], i / 12); return sheet(at(Math.hypot(x, y), turn + deg(Math.atan2(y, x)), A1 + 4)); });
  return outline([edge(1), edge(-1).reverse()]);
};
const finials = [[43, 19], [51, 14], [59, 9]].flatMap(([b, long]) => [[b, long], [-b, long]]);
const arch =
  `<path d='${crown(1)}'/><path d='${crown(0.85)}${finials.map(([b, long]) => lineOf([sheet([A1, b]), sheet([A1 + long - 4, b])])).join('')}' stroke-width='.9'/>` +
  `<path d='${petal(0, 34, 5.4)}${[-64, -32, 32, 64].map((t) => petal(t, Math.abs(t) > 40 ? 23 : 27, 4.6)).join('')}'${TONE} stroke-width='1.1'/><path d='${dots(finials.map(([b, long]) => sheet([A1 + long, b])))}' stroke-width='3'/>`;

/* ------------------------------------------------------------------ the vine, each coil smaller than the last */

const [big, small] = [39, 33];
const c1 = coil([TIP + 44, 28], big, -90, 1, 1.02);
const c2 = coil([TIP + 112, -25], small, 90, -1, 1.02);
const NIB = [TIP + 156, 8];
const grow = (lead, wound, r, way, width, until, size) => {
  const points = [...lead, ...wound.slice(1)];
  const stem = tapering(points, width, until, sheet);
  const g = growth(points, onCoil(wound, r, way, [[0.15, 1, 'two', 0.9], [0.2, -1, 'tendril', 0.5], [0.37, 1, 'two', 0.84], [0.6, 1, 'two', 0.72]], lengthOf(lead)), stem.half, { map: sheet });
  return `<path d='${stem.path}${g.lines}'/><path d='${g.leaves}${bloom(points, size, { map: sheet })}'${TONE}/>`;
};
const lastLine = joint(place(c2, 3), { p: NIB, t: [0.75, 0.66] }, 0.44);
const thin = tapering(lastLine, 0.8, 26, sheet);
const late = growth(lastLine, [[11, -1, 'tendril', 18], [22, 1, 'two', 21]], thin.half, { map: sheet });
const vine =
  grow(joint({ p: [TIP, 0], t: [1, 0] }, place(c1, 0), 0.42), c1, big, 1, 1.7, 200, 0.46) + grow(joint(place(c1, 3), place(c2, 0), 0.42), c2, small, -1, 1.3, 140, 0.39) +
  `<path d='${thin.path}${late.lines}'/><path d='${late.leaves}'${TONE}/><path d='${dots([sheet([TIP + 1.5, 0])])}' stroke-width='5'/>`;
/* what the pen has still to draw */
const next = coil([TIP + 186, 27], 25, -90, 1, 0.9);
const dotted = `<path d='${pathOf([[...joint({ p: NIB, t: [0.75, 0.4] }, place(next, 0), 0.4), ...next.slice(1)].map(sheet)])}' stroke-width='1.3' stroke-dasharray='0 4.4' stroke-opacity='.8'/>`;

/* ------------------------------------------------------------------ the borders: a plait, then grains that grow smaller; the near one repeats the far one */

const MID = 9.5 - HALF;
const [WAVE, WAVES] = [24, 6];
const END = 6 + WAVE * WAVES;
const origin = sheet([5, MID]);
const strand = (k) => ({ points: range(145, (i) => from(origin, sheet([5 + (i / 48 - 1) * WAVE, MID + 3 * Math.sin((i / 24 + k) * Math.PI)]))) });
const wave = from(origin, sheet([5 + WAVE, MID]));
const plait = pathOf(straps([strand(0), strand(1)], 1.2, { gap: 1.2, lines: [0], reach: 4 }).filter((r) => { const t = r[r.length >> 1][0] / wave[0]; return t > 0.12 && t < 1.12; }));
const cap = pathOf([sample([[0, -5], [END, -5], [END + 7, -5, END + 9, -1.2, END + 15, 0], [END + 9, 1.2, END + 7, 5, END, 5], [0, 5]], 14).map(([a, b]) => sheet([a, MID + b]))]);
const run = [];
for (let a = END + 21, i = 0; a < LONG - 3; i++) {
  const k = clamp(1 - i / 32, 0.36, 1);
  run.push([sheet([a, MID]), Math.round(5 * k) / 2]);
  a += 5 + 3.2 * (1 - k);
}
const seeds = [2.5, 2, 1.5, 1].map((w) => [w, run.filter((r) => r[1] === w)]).filter(([, r]) => r.length).map(([w, r]) => `<path d='${dots(r.map(([p]) => p))}' stroke-width='${w}'/>`).join('');
const waves = (href, n) => `<use href='#${href}' ${xy(wave.map((v) => v * n))}/>`;
const border =
  `<g id='e'><path d='${cap}' stroke-width='.9'/><g stroke-width='1.1'><g id='w'><path id='v' d='${plait}' transform='translate(${origin.map(num).join(' ')})'/>${waves('v', 1)}${waves('v', 2)}</g>${waves('w', 3)}</g>${seeds}</g>` +
  `<use href='#e' ${xy(from(sheet([0, MID]), sheet([0, -MID])))}/>`;

/* ------------------------------------------------------------------ the roll: bands of grains at its ends, a woven diaper about its middle */

const R = 28;
const end = eye.circle([0, 0, 1], R);
const graze = deg(Math.atan2(-toEye[0], toEye[1])); // where the lines of sight graze it
const skin = (turn, z, r = R) => eye([START + r * Math.cos(rad(turn)), R + r * Math.sin(rad(turn)), z]);
const [low, high] = [graze, graze + 180];
const tube = new Pen().M(skin(high, -HALF)).L(skin(high, HALF)).A(end, skin(low, HALF), 0).L(skin(low, -HALF)).A(end, skin(high, -HALF), 0).Z().d;
const rules = [HALF - 5, HALF - 14, 18, 14.5, -14.5, -18, 14 - HALF, 5 - HALF].reduce((pen, z) => pen.M(skin(low, z)).A(end, skin(high, z), 0), new Pen()).d;
const [BELT, LOZENGE] = [15, 24]; // half the width of the diaper; how far round one lozenge goes
const threads = range(12).flatMap((i) => [1, -1].map((k) => range(33, (j) => [low + LOZENGE * (i - 2 + j / 16), k * BELT * (j / 16 - 1)]).filter(([t]) => t > low + 0.5 && t < high - 0.5))).filter((r) => r.length > 3);
const knots = range(8).flatMap((i) => [[i, 7.5], [i, -7.5], [i + 0.5, 0]]).map(([i, z]) => [low + LOZENGE * i, z]).filter(([t]) => t > low + 8 && t < high - 8);
const collar = range(13, (i) => skin(low + 7 + (166 * i) / 12, HALF - 9.5));
const spool = range(241, (i) => skin(-90 + 360 * 4.25 * (i / 240), HALF, lerp(R, 7, (i / 240) ** 0.92)));
const roll =
  `<path d='${tube}' fill='url(#r)'/><path d='${rules}${pathOf(threads.map((r) => r.map(([t, z]) => skin(t, z))), 0.1)}' stroke-width='.9'/><path d='${dots(knots.map(([t, z]) => skin(t, z)))}' stroke-width='2'/>` +
  `<path id='p' d='${dots(collar)}' stroke-width='2.2'/><use href='#p' ${xy(from(skin(0, HALF - 9.5), skin(0, 9.5 - HALF)))}/>${ellipse(eye([START, R, HALF]), end, TONE)}<path d='${pathOf([spool], 0.1)}' stroke-width='.9'/>`;

/* ------------------------------------------------------------------ the inkwell: a brass drum with a moulded foot and rim, keel arches round it */

const [INK, SIZE] = [[92, -156], 1.18];
const [RIM, WAIST, FOOT] = [39, 36, 40];
const spot = (r, turn, y) => eye([INK[0] + r * SIZE * Math.cos(rad(turn)), y * SIZE, INK[1] + r * SIZE * Math.sin(rad(turn))]);
const level = (r) => eye.circle([0, 1, 0], r * SIZE);
const top = (r, y, more) => ellipse(eye([INK[0], y * SIZE, INK[1]]), level(r), more);
const [left, right] = [180, 0].map((t) => t - 29); // its two edges, as the eye sees them
const front = (r, y) => new Pen().M(spot(r, left, y)).A(level(r), spot(r, right, y), 0).d;
const wall = (r, y0, y1, fill = HIDE) => `<path d='${new Pen().M(spot(r, left, y1)).L(spot(r, left, y0)).A(level(r), spot(r, right, y0), 0).L(spot(r, right, y1)).d}'${fill}/>`;
const bay = 360 / 22;
const arcade = range(11, (i) => {
  const q = (t, y) => spot(WAIST, right + (i + t) * bay, y);
  return new Pen().M(q(0.13, 13)).L(q(0.13, 25)).C(q(0.13, 32), q(0.38, 33), q(0.5, 38)).C(q(0.62, 33), q(0.87, 32), q(0.87, 25)).L(q(0.87, 13)).d;
}).join('');
const flutes = range(16, (i) => lineOf([spot(20.5, 22.5 * i, 51), spot(26.5, 22.5 * i, 51)])).join('');
const inkwell =
  wall(FOOT, 0, 5) + top(FOOT, 5, HIDE) + wall(WAIST, 5, 47, " fill='url(#i)'") + `<path d='${arcade}' stroke-width='1'/><path d='${front(WAIST, 10.5)}${front(WAIST, 41.5)}' stroke-width='.9'/>` +
  wall(RIM, 47, 51) + top(RIM, 51, " fill='url(#h)'") + `<g stroke-width='.9'>${top(34.5, 51, '')}${top(29, 51, '')}<path d='${flutes}'/></g>` +
  wall(16.5, 51, 58) + top(16.5, 58, HIDE) + top(12.5, 58, " fill='#6a6a6a' stroke-width='1'");

/* ------------------------------------------------------------------ the reed pen */

const way = [0.78, 0, 0.626]; // from its nib to its other end
const [LENGTH, THIN] = [192, 4.4];
const nib = [START - NIB[0], 0, NIB[1]];
const crosswise = [way[2], 0, -way[0]]; // across it
const seen = deg(Math.atan2(toEye[1], toEye[0] * crosswise[0] + toEye[2] * crosswise[2]));
const reed = (s, turn, r = THIN) => eye([nib[0] + way[0] * s + crosswise[0] * r * Math.cos(rad(turn)), THIN + r * Math.sin(rad(turn)), nib[2] + way[2] * s + crosswise[2] * r * Math.cos(rad(turn))]);
const hoop = eye.circle(way, THIN);
const [one, other] = [seen - 90, seen + 90];
const CUT = 46; // from here on it is cut to a point, slit and shaped slantwise, and bends down to the paper
const axis = (s) => mix(reed(s, one), reed(s, other), 0.5);
const middle = (s) => { const k = clamp(s / CUT, 0, 1); return mix(shift(eye(nib), from(reed(0, 0), reed(s, 0))), axis(s), k * k * (3 - 2 * k)); };
const side = from(axis(CUT), reed(CUT, one));
const flat = (s, k) => shift(middle(s), side.map((v) => v * k));
const breadth = (s) => 0.34 + 0.33 * (1 - Math.cos(Math.PI * clamp((s - 11) / 27, 0, 1)));
const edge = (k) => range(47, (i) => { const s = lerp(k > 0 ? 0 : 2.8, CUT, i / 46); return flat(s, k * breadth(s)); });
const hollow = sample([[19, 0], [23, 0.62, 30, 0.72, 38, 0.7], [46, 0.68, 54, 0.4, 54, 0], [54, -0.4, 46, -0.68, 38, -0.7], [30, -0.72, 23, -0.62, 19, 0]], 12).map(([s, k]) => flat(s, k));
const bands = [66, 69.4, LENGTH - 48, LENGTH - 44.6, LENGTH - 12, LENGTH - 8.6].reduce((pen, s) => pen.M(reed(s, one)).A(hoop, reed(s, other)), new Pen()).d;
const twist = range(8, (i) => range(13, (j) => reed(LENGTH - 44.6 + (28.1 * i) / 7 + (j / 12) * 4.5, lerp(one, other, j / 12))));
const body = outline([edge(1), [flat(CUT, 1), reed(LENGTH, one)], [reed(LENGTH, one), reed(LENGTH, other)], [reed(LENGTH, other), flat(CUT, -1)], edge(-1).reverse()]);
const tail = eye([nib[0] + way[0] * LENGTH, THIN, nib[2] + way[2] * LENGTH]);
const pen =
  `<path d='${body}' fill='url(#q)'/><path d='${outline([hollow])}'${TONE} stroke-width='.9'/><path d='${lineOf([flat(9, 0), flat(19, 0)])}${bands}${pathOf(twist)}' stroke-width='.9'/>` +
  `${ellipse(tail, hoop, TONE)}${ellipse(tail, eye.circle(way, THIN / 2), " stroke-width='.9'")}`;

/* ------------------------------------------------------------------ */

/** from one line across the sheet to another, square to them as they are seen */
const square = (a0, a1) => {
  const [p, q, r] = [sheet([a0, 0]), sheet([a1, 0]), sheet([a0, 1])];
  const [x, y] = [p[1] - r[1], r[0] - p[0]];
  const k = ((q[0] - p[0]) * x + (q[1] - p[1]) * y) / (x * x + y * y);
  return [...p, p[0] + x * k, p[1] + y * k];
};
export const scroll = engraving({
  sheen: [150, 0, 420, 400],
  fades: [['x', [0, 0.6], [0.32, 0]]],
  defs:
    `<clipPath id='c'><path d='${line([[-1, -1.5], [1, -1.5], [1, 1.5], [-1, 1.5]].map(([x, y]) => onSheet([x * STAR, y * STAR])), true)}'/></clipPath>` +
    shade('r', [...skin(high, 0), ...skin(low, 0)], [[0, 0.1], [0.3, 0], [0.55, 0.06], [1, 0.36]]) + // the roll turns away from the light
    shade('d', square(8, 80), [[0, 0.3], [1, 0]]) + // the sheet, where it goes under it
    shade('b', square(FLAT, LONG), [[0, 0], [1, 0.24]], { over: true }) + // and where it curls up
    shade('i', [...spot(WAIST, left, 25), ...spot(WAIST, right, 25)], [[0, 0.16], [0.3, 0.02], [1, 0.42]]) +
    shade('h', [...spot(RIM, left, 51), ...spot(RIM, right, 51)], [[0, 0.08], [1, 0.3]]) +
    shade('q', [...axis(100), ...reed(100, one)], [[0, 0], [1, 0.34]]),
  body: `${inkwell}<path d='${paper}' fill='url(#d)'/><path d='${outline(curl)}' fill='url(#b)' stroke='none'/>${border}${headpiece}${arch}${dotted}<g stroke-width='1.1'>${vine}</g>${roll}${pen}`,
});
