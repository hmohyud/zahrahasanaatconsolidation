/** A small upright loom with a band of tiraz half woven, its pattern growing out of the threads. The yarn
 *  for it comes from balls and bobbins that lie to the left, farther and farther away */
import { f } from '../tools.mjs';
import { back, dots, drawing, fade, FINE, fit, glow, ground, group, LINE, mask, move, part, path, rad, range, sheet, stops, strap, use, WASH } from './shapes.mjs';
import { both, SHADE, solid, vessel } from './turned.mjs';
import { palmette } from './leaves.mjs';

const M = 426; // the middle of the loom
const half = 87; // half the cloth's width
const [left, right] = [M - half, M + half];
const n = 38; // threads
const floor = 388;
const box = [4, 8, 552, 390];
const block = (x, y, w, h, more) => path(`M${x} ${y}h${w}v${h}h${-w}z`, more);

/* ---- the cloth: rows of roundels with a palmette in each, a narrow band between them ---- */

const R = half / 3;
const p = palmette({ at: [1.5, 25], size: 31, dir: 72, bend: -100 }, { at: [1.4, 5], dir: 42, size: 44, bend: -70, fat: 1.1 }, 0.4);
const small = (shape) => move(shape, (x, y) => [x * 0.6, 17.5 - y * 0.6]);
const roundel =
  `<circle r='${R}' fill='#000' stroke-width='1.2'/><circle r='${R - 7.2}' stroke-width='.9'/><circle r='${R - 3.6}' stroke-width='2.7' stroke-dasharray='0 ${((2 * Math.PI * (R - 3.6)) / 28).toFixed(3)}'/>` +
  group({ 'stroke-width': 0.9 }, path(small(p.stem)), both(0, 'l', path(small(p.leaves), { fill: WASH })), path(small(p.heart), { fill: WASH }));
const row = (y) => range(3, (i) => use('r', `translate(${M + (i - 1) * 2 * R} ${y})`)).join('');
const band = (y) => {
  const w = half / 9;
  const zig = (s) => part(range(19, (i) => [left + w * i, y + s * (i % 2 ? 6 : -6)]));
  return path(`M${left} ${y - 9}H${right}M${left} ${y + 9}H${right}`, { w: LINE }) + path([zig(1), zig(-1)], { w: 0.9 }) + path(dots(range(17, (i) => [left + w * (i + 1), y])), { w: 2.4 });
};
const cloth = block(left, 150, 2 * half, 180, { fill: WASH, stroke: 'none' }) + band(316) + row(275) + band(234) + row(193) + path(`M${left} 150V330M${right} 150V330`);

/* ---- the threads, and the cloth showing on them before it is whole ---- */

const threads = path(range(n, (i) => `M${f(left + (2 * half * (i + 0.5)) / n)} 62V226`).join(''), { id: 't' });
const woven =
  use('t', '', { 'stroke-width': 0.95 }) +
  group({ mask: 'url(#lines)' }, use('c')) +
  group({ mask: 'url(#whole)' }, block(left, 150, 2 * half, 180, { fill: '#000', stroke: 'none' }), use('c'));

/* ---- the loom ---- */

const post = 15;
const at = half + 14; // from the middle to each post
const step = (2 * half) / n; // from thread to thread
const lying = (y, h, x0, x1) => block(x0, y, x1 - x0, h, { fill: '#000' }) + block(x0, y, x1 - x0, h, { fill: 'url(#lying)', stroke: 'none' });
/** a turned knob, its foot at 0,0 */
const knob = vessel({ x: 0, y: 0, k: 0.14, profile: [[7, 0], [9.5, 1, 9.5, 5, 7, 6], [4, 7, 4, 9, 5, 10], [11, 13, 11, 23, 5.5, 27], [3, 29, 1.6, 31, 0.0001, 38]] });
const bud = solid('k', knob.half(0.0001, 3.999), 0);
const knobArt = bud.art + path([1, 2, 3].map((t) => knob.ring(t)), { w: FINE }) + sheet([-11, -39, 22, 41], { fill: 'url(#shade)', 'clip-path': 'url(#k)' });
const x = M + at; // the right post
/** the end of a beam, coming out of the post */
const end = (y) => {
  const q = (u, v) => [x + post / 2 + u, y + v];
  return path([part([q(0, -5.5), q(4, -5.5), q(4, 5.5), q(0, 5.5)]), part([q(4, -3.5), [...q(7, -9), ...q(16, -7.5), ...q(16.5, 0)], [...q(16, 7.5), ...q(7, 9), ...q(4, 3.5)]])], { fill: '#000', w: LINE });
};
const posts = both(
  M,
  'p',
  path([part([[x - 17, floor], [x - 17, 381], [x - 17, 374, x - 9, 374, x - 7.5, 364], [x + 7.5, 364], [x + 9, 374, x + 17, 374, x + 17, 381], [x + 17, floor]], true)], { fill: '#000' }) +
    block(x - post / 2, 50, post, 316, { fill: '#000' }) +
    path(`M${x - 4} 96V318M${x + 4} 96V318`, { w: FINE }) +
    `<path d='M${x} 101V316' stroke-width='2.6' stroke-dasharray='0 7.6'/>` +
    block(x - 10, 45, 20, 6, { fill: '#000' }) +
    use('b', `translate(${x} 45)scale(.92)`) + end(73) + end(338),
);
const rail = path([part([[left - 8, 358], [right + 8, 358], [right + 8, 381], [right - 14, 381, right - 22, 369, right - 44, 369], [M + 24, 369, M + 10, 370, M, 363], [M - 10, 370, M - 24, 369, left + 44, 369], [left + 22, 369, left + 14, 381, left - 8, 381]], true)], { fill: WASH });
const wound = lying(62, 22, left - 8, right + 8) + use('t', '', { 'stroke-width': 0.8, 'clip-path': 'url(#top)' });
// the comb that beats the weft down, and the rod that lifts each second thread
const comb =
  path(range(n + 1, (i) => `M${f(left + step * i)} 156v10`).join(''), { w: 0.9 }) +
  path([part([[left - 5, 157], [left - 5, 149], [left + 40, 149, M - 14, 147, M, 141], [M + 14, 147, right - 40, 149, right + 5, 149], [right + 5, 157]], true)], { fill: WASH, w: LINE });
const rod = path(`M${f(left + step * 1.5)} 122.5H${right}`, { w: 4.4, 'stroke-dasharray': `0 ${(2 * step).toFixed(3)}` }) + strap([part([[left - 34, 116], [right + 34, 116]])], 6.5);
const shaded = [M - at, M + at].map((c) => block(c - post / 2, 50, post, 316, { fill: 'url(#shade)', stroke: 'none' })).join('');
const roll = lying(326, 24, left - 8, right + 8) + path(`M${left} 326V350M${right} 326V350`, { w: LINE }) + path(`M${left + 6} 337.5H${right}`, { w: 2.6, 'stroke-dasharray': '0 6' });
const loom = rail + wound + comb + roll + posts + shaded + rod;

/* ---- the yarn ---- */

/** A ball of yarn: wound three ways, each time over what was there. The rings lie on a sphere, around an axis. */
const B = 26;
const rings = ([ax, ay, az], wide, count) => {
  const long = Math.hypot(ax, ay, az);
  const a = [ax / long, ay / long, az / long];
  const s = Math.hypot(a[0], a[1]);
  const u = [(-a[2] * a[0]) / s, (-a[2] * a[1]) / s, s]; // square to the axis, towards the eye
  const v = [a[1] / s, -a[0] / s, 0];
  return range(count, (i) => {
    const w = rad(wide * ((2 * i) / (count - 1) - 1));
    const to = Math.acos(Math.max(-1, Math.min(1, (-Math.tan(w) * a[2]) / u[2])));
    const on = (t) => [0, 1].map((j) => B * (Math.sin(w) * a[j] + Math.cos(w) * (u[j] * Math.cos(t) + v[j] * Math.sin(t))));
    return fit(on, -to, to, 2);
  });
};
const winding = (list) => path([{ start: list[0].start, by: [...list[0].by, back(list.at(-1)).start, ...back(list.at(-1)).by], close: true }], { fill: '#000', stroke: 'none' }) + path(list, { w: 0.8 });
const ball = `<circle r='${B}' fill='#000'/>` + winding(rings([0.5, 0.8, 0.45], 52, 12)) + winding(rings([-0.75, 0.6, 0.5], 24, 7)) + winding(rings([0.12, -0.95, 0.62], 13, 5)) + `<circle r='${B}' fill='url(#round)'/>`;
/** A bobbin lying on the table, full of yarn */
const bobbin =
  path([part([[0, -1.4], [22, -2, 40, -1.6, 62, 0], [40, 1.6, 22, 2, 0, 1.4]], true)], { fill: '#000', w: LINE }) + "<circle cx='-2' r='3.4' fill='#000' stroke-width='1.1'/>" +
  path([part([[12, 0], [15, -5, 24, -8, 31, -8], [38, -8, 46, -4, 50, 0], [46, 4, 38, 8, 31, 8], [24, 8, 15, 5, 12, 0]], true)], { fill: WASH }) +
  path(range(9, (i) => part([[16.5 + i * 3.4, -2 - 5.2 * Math.sin(rad(20 + i * 17.5))], [17 + i * 3.4, 0, 18 + i * 3.4, 3, 19.5 + i * 3.4, 1.6 + 5 * Math.sin(rad(28 + i * 16.5))]])), { w: 0.65 });
/** where each lies, how large it is, how turned, and where its yarn leaves it */
const yarn = [
  ['y', 268, floor - 26, 1, 0, [-6, -25]],
  ['h', 170, 381, 1, -5, [40, -6]],
  ['y', 128, floor - 18, 0.68, 60, [8, -24]],
  ['h', 48, 382, 0.8, 6, [36, -6]],
  ['y', 22, floor - 11, 0.42, 150, [6, -24]],
];
const lie = yarn.map(([id, x, y, k, turn]) => use(id, `translate(${x} ${y})${turn ? `rotate(${turn})` : ''}${k === 1 ? '' : `scale(${k})`}`)).join('');
const wefts = path(
  yarn.map(([, x, y, k, , [dx, dy]], i) => {
    const [tx, ty] = [x + dx * k, y + dy * k];
    const from = [left, 212 - i * 6];
    const reach = left - tx;
    return part([from, [left - reach * 0.4, from[1] + 4 - i * 3, tx + reach * 0.08, ty - 84 - i * 8, tx, ty]]);
  }),
  { w: 0.95 },
);

export default drawing(box, ground(floor, 60, 552).art + woven + loom + wefts + lie, {
  thin: [240, 0.45],
  defs:
    SHADE + `<linearGradient id='lying' x2='0' y2='1'>${stops([[0, 0.08], [0.3, 0], [0.6, 0.06], [1, 0.26]])}</linearGradient>` +
    ground(floor, 60, 552).defs + threads + group({ id: 'r' }, roundel) + group({ id: 'c' }, cloth) + bud.defs + group({ id: 'b' }, knobArt) +
    fade('g1', [0, 196], [0, 228], [[0, 0], [1, 1]]) + fade('g2', [0, 166], [0, 214], [[0, 0.08], [1, 1]]) +
    `<clipPath id='top'><path d='M${left} 62H${right}V84H${left}z'/></clipPath>` + glow('round', [-7, -9], 36, [[0.2, 0], [1, 0.34]]) + group({ id: 'y' }, ball) + group({ id: 'h' }, bobbin) +
    mask('whole', box, sheet(box, { fill: 'url(#g1)' })) + mask('lines', box, use('t', '', { fill: 'none', stroke: 'url(#g2)', 'stroke-width': 2.4 })),
});
