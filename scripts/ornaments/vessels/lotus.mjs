/** A lotus open on still water, a palmette on the petal nearest to us as in Fatimid borders. Its bud, its
 *  leaf and its seed pod stand to the left of it, farther and farther away */
import { bow, chain, drawing, ellipse, fade, FINE, fit, glow, group, LINE, move, part, path, rad, range, smooth, strap, use, WASH, warp } from './shapes.mjs';
import { both } from './turned.mjs';
import { palmette } from './leaves.mjs';

const [X, W] = [368, 322]; // the flower's axis, the water line

/* ---- petals: along the x axis, 1 long and 2 broad, drawn out to a point ---- */

const OUTLINE = part([[0, 0.2], [0.1, 0.55, 0.28, 1, 0.52, 1], [0.76, 1, 0.9, 0.16, 1, 0], [0.9, -0.16, 0.76, -1, 0.52, -1], [0.28, -1, 0.1, -0.55, 0, -0.2]], true);
/** its upper part alone, for petals that stand behind others */
const UPPER = part([[0.24, -0.84], [0.32, -0.95, 0.41, -1, 0.52, -1], [0.76, -1, 0.9, -0.16, 1, 0], [0.9, 0.16, 0.76, 1, 0.52, 1], [0.41, 1, 0.32, 0.95, 0.24, 0.84]]);
/** engraved lines that spread from its foot and close again, each second one shorter */
const groove = (v, from, to) => fit(chain([[0.1, v * 0.42], [0.2, v * 0.78, 0.34, v * 0.96, 0.52, v * 0.96], [0.72, v * 0.96, 0.84, v * 0.3, 0.95, v * 0.1]]), from, to, from ? 1 : 2);
const petal = ({ at = [0, 0], dir, size, bend = 0, fat, lines = 5, fill, behind = false }) => {
  const m = bow({ at, dir, size, bend, fat });
  const grooves = range(lines, (i) => (2 * (i + 1)) / (lines + 1) - 1).map((v, i) => groove(v, behind ? 0.7 : 0, i % 2 === (lines >> 1) % 2 ? 1.62 - Math.abs(v) * 0.3 : 1.2 - Math.abs(v) * 0.2));
  return path(warp([behind ? UPPER : OUTLINE], m, 0.2), { fill }) + path(warp(grooves, m, 0.3), { w: 0.65 });
};
let n = 0;
const pair = (o) => both(X, `q${n++}`, petal(o));
const row = (id, list) => list.map(([dir, size, bend, fat, dx = 0, dy = 0]) => pair({ at: [X + dx, W + dy], dir, size, bend, fat, fill: `url(#${id})`, behind: id !== 'a' })).join('');
/** the petal nearest to us, whole, k large */
const front = (k) => {
  const at = (x, y) => [X + x * k, W - 62 + (y + 62) * k];
  return move([part([[0, 12], [22, -2, 45, -28, 45, -66], [45, -112, 8, -128, 0, -166], [-8, -128, -45, -112, -45, -66], [-45, -28, -22, -2, 0, 12]], true)], at);
};
const leaf = palmette({ at: [1.5, 25], size: 30, dir: 72, bend: -92 }, { at: [1.4, 5], dir: 42, size: 40, bend: -70, fat: 1.1 }, 0.3);
const inside = (shape) => move(shape, (x, y) => [X + x * 1.18, W - 10 - y * 1.62]);

const flower =
  petal({ at: [X, W], dir: -90, size: 262, fat: 0.17, fill: 'url(#c)', behind: true }) +
  row('c', [[-70, 252, 4, 0.17, 5], [-51, 230, 2, 0.17, 8], [-33, 204, -4, 0.165, 10]]) +
  row('b', [[-14, 180, -22, 0.17, 10, 2], [-38, 186, -6, 0.19, 8], [-59, 200, 4, 0.2, 6], [-80, 212, 6, 0.2, 3]]) +
  row('a', [[1, 182, -42, 0.17, 1, 5], [-20, 157, -20, 0.2, 1, 5], [-45, 158, 0, 0.215, 1, 5]]) +
  path(front(1), { fill: 'url(#a)' }) + path(front(0.87), { fill: '#000', w: FINE }) +
  path(inside(leaf.stem), { w: LINE }) + both(X, 'l', path(inside(leaf.leaves), { w: LINE, fill: WASH }) + path(inside(leaf.veins), { w: 0.65 })) + path(inside(leaf.heart), { w: LINE, fill: WASH }) + path(inside(leaf.rib), { w: 0.65 });

/* ---- what stands beside it: each drawn with its foot at 0,0 ---- */

// two petals, one upright, one leaning over to the right, each used many times
const upright = petal({ dir: -90, size: 88, fat: 0.18, fill: 'url(#e)' });
const leaning = petal({ dir: -64, size: 80, bend: -26, fat: 0.19, lines: 3, fill: 'url(#e)' });
const lean = (turn, size) => ['', 'scale(-1 1)'].map((flip) => use('g', `${flip}rotate(${turn})scale(${size})`)).join('');
const opening = use('k') + lean(4, 1.06) + lean(16, 0.96) + lean(0, 0.8) + lean(26, 0.72) + use('k', 'scale(.62)');
const bud = lean(-4, 0.92) + use('k', 'scale(.78)') + lean(22, 0.5);
/** its seeds lie in a cup with a flat lid */
const pod =
  path([part([[-21, -34], [-20, -20, -8, -14, -4, 0], [4, 0], [8, -14, 20, -20, 21, -34]], true)], { fill: 'url(#e)' }) +
  path([0.32, -0.32, 0.72, -0.72].map((s) => part([[s * 4, -3], [s * 8, -14, s * 20, -20, s * 21, -29]])), { w: 0.65 }) +
  path([ellipse(0, -34, 21, 6.4)], { fill: WASH }) +
  path([[0, 0], ...range(6, (i) => [Math.cos(rad(60 * i + 12)) * 13, Math.sin(rad(60 * i + 12)) * 3.7])].map(([x, y]) => ellipse(x, y - 34, 2.6, 1.1)), { w: 0.8, fill: '#000' });

/** A round leaf, its rim in waves, its ribs running out from the middle; with `cup` it stands on a stem and
 *  shows its underside, with `notch` it floats, cut open at that angle */
const pad = ({ x, y, rx, ry, waves = 7, amp = 0.05, ribs = 13, cup = 0, notch }) => {
  const on = (deg, r = 1) => {
    const t = rad(deg);
    const w = 1 + amp * Math.sin(t * waves + 0.6);
    return [x + rx * r * w * Math.cos(t), y + ry * r * (w * Math.sin(t) + amp * 2.2 * Math.cos(t * waves + 1.4))];
  };
  const rim = smooth(notch === undefined ? range(181, (i) => on(2 * i)) : range(171, (i) => on(notch + 10 + 2 * i)), waves * 2);
  if (notch !== undefined) rim.by.push([x, y]);
  const free = (deg) => notch === undefined || Math.abs(((deg - notch + 540) % 360) - 180) > 16;
  const veins = range(ribs, (i) => (360 * (i + 0.5)) / ribs).filter(free).map((a) => part([on(a, 0.1), on(a, a % 2 < 1 ? 0.88 : 0.76)]));
  const below = (u, v) => [x + rx * u, y + cup * v];
  const under = part([below(-0.99, 0), [...below(-0.8, 0.75), ...below(-0.3, 1), ...below(0, 1)], [...below(0.3, 1), ...below(0.8, 0.75), ...below(0.99, 0)]], true);
  const folds = range(9, (i) => i - 4).map((i) => part([below(i * 0.023, 1), [...below(i * 0.13, 0.92), ...below(i * 0.19, 0.7), ...below(i * 0.215, 0.32)]]));
  return (cup ? path([under], { fill: '#404040' }) + path(folds, { w: 0.65 }) : '') + path([{ ...rim, close: true }], { fill: WASH }) + path(veins, { w: 0.65 });
};

const K = 0.13; // everything lying on the water is seen at this slant
const stem = (p, w = 3.8) => strap([part(p)], w, { line: 1 });
const put = (id, x, y, turn, k) => use(id, `translate(${x} ${y})rotate(${turn})scale(${k})`);
const water = range(6, (i) => ellipse(X - i * 22, W + 9 + i * 2, 178 + i * 48, (178 + i * 48) * K));
const eddy = (x, y, r) => path([ellipse(x, y, r, r * K), ellipse(x, y, r * 1.9, r * 1.9 * K)], { w: FINE });
const beside =
  eddy(176, W - 6, 9) + stem([[176, W - 6], [168, 270, 206, 210, 190, 146]]) + put('o', 190, 148, -14, 1) +
  eddy(146, W + 16, 9) + stem([[146, W + 16], [154, 300, 112, 276, 116, 246]]) + pad({ x: 116, y: 222, rx: 53, ry: 14, cup: 26 }) +
  eddy(60, W + 6, 7) + stem([[60, W + 6], [64, 280, 34, 262, 38, 222]], 3.4) + put('u', 38, 224, -12, 0.86) +
  eddy(28, W + 22, 6) + stem([[28, W + 22], [30, 330, 22, 316, 22, 300]], 3) + put('s', 22, 301, -6, 0.7);
const pads = pad({ x: 206, y: W + 44, rx: 58, ry: 58 * K, waves: 5, amp: 0.02, ribs: 9, notch: 205 }) + pad({ x: 98, y: W + 40, rx: 40, ry: 40 * K, waves: 5, amp: 0.02, ribs: 7, notch: 320 });

export default drawing([2, 14, 556, 388], path(water, { stroke: 'url(#w)', w: LINE, 'stroke-dasharray': '230 7 40 9 130 6' }) + pads + beside + flower, {
  thin: [240, 0.45],
  defs:
    glow('c', [X, W], 262, [[0.5, 0.36], [0.72, 0.16], [1, 0.06]], 'solid') +
    glow('b', [X, W], 212, [[0.42, 0.34], [0.7, 0.14], [1, 0.05]], 'solid') +
    glow('a', [X, W], 180, [[0.1, 0.34], [0.55, 0.14], [1, 0.04]], 'solid') +
    glow('e', [0, 0], 88, [[0.1, 0.36], [0.6, 0.16], [1, 0.06]], 'solid') +
    fade('w', [0, 0], [560, 0], [[0, 0], [0.4, 0.8], [0.86, 0.9], [0.99, 0]]) +
    group({ id: 'k' }, upright) + group({ id: 'g' }, leaning) +
    group({ id: 'o' }, opening) + group({ id: 'u' }, bud) + group({ id: 's' }, pod),
});
