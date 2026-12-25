/** An albarello, the jar of the old pharmacies: a cloth tied over its mouth, a scroll with palmettes around
 *  it, and chamomile growing beside it */
import { at as onCircle, LEAF } from '../tools.mjs';
import { bow, chain, dots, drawing, EDGE, FINE, fit, ground, group, lerp, LINE, mirror, mirrored, mix, move, part, path, place, rad, range, smooth, strap, WASH, warp } from './shapes.mjs';
import { beading, belt, both, collar, SHADE, shade, solid, vessel } from './turned.mjs';
import { atEnd, branch, garden, palmette } from './leaves.mjs';

const [X, Y, k] = [428, 374, 0.15];
const jar = vessel({
  x: X, y: Y, k,
  profile: [[60, 0], [60, 8], [60, 18, 80, 20, 83, 36], [77, 78, 72, 100, 72, 134], [72, 168, 77, 192, 83, 232], [82, 246, 64, 250, 57, 258]],
});
const at = (z) => jar.at(z, 2, 4);
const ring = (z) => jar.ring(at(z));

/* ---- the broad band: a running scroll, in each of its hollows a palmette, upright and hanging in turn ---- */

const [low, high] = [80, 188];
const [r, h] = [40, (high - low) / 2 - 6]; // half the width and height of a hollow
const upturned = (shape) => move(shape, (x, y) => [x, -y]);
/** Onto the wall, from x around the jar in hollow i, and y down from the middle of the band; a leaf that would be cut by the outline is left out */
const lay = (shape, i, whole) => {
  const reach = 74 * rad(90) - 1.5;
  const seen = shape.filter((p) => [p.start, ...p.by.map((q) => q.slice(-2))][whole ? 'every' : 'some'](([x]) => Math.abs(x + i * 2 * r) < reach));
  return warp(seen, (x, y) => jar.put(Math.max(-90, Math.min(90, ((i * 2 * r + x) / 74) * (180 / Math.PI))), at((low + high) / 2 - y)), 0.25);
};
const scroll = [-1, 0, 1].flatMap((i) => {
  const stem = part([[-r, 0], [-r, -h * 0.55, -r * 0.55, -h, 0, -h], [r * 0.55, -h, r, -h * 0.55, r, 0]]);
  const back = fit((t) => [Math.cos(t) * lerp(r, h, t / 2.4), Math.sin(t) * h * (1 - 0.03 * t)], 0, rad(118), 3);
  return lay(i ? upturned([stem, back]) : [stem, back], i);
});
const curls = [-1, 0, 1].flatMap((i) => {
  const pair = [{ at: [30, -34], dir: 8 }, { at: [34, 27], dir: 89 }].flatMap((on) => move([part(LEAF.bud, true)], bow({ ...on, size: 26, bend: -70, side: -1, fat: 1.2 })));
  return lay(i ? upturned(pair) : pair, i, true);
});
// the palmettes: the right half of the one in front and the whole of its neighbour, then their mirror image
const p = palmette({ at: [1.5, 25], size: 33, dir: 72, bend: -100 }, { at: [1.4, 5], dir: 42, size: 46, bend: -70, fat: 1.1 }, 0.4);
const placed = (shape, whole, i) => lay(move(shape, (x, y) => [x * 1.08, (i ? -1 : 1) * (h - 2 - y * 1.21)]), i, whole);
const alone = (shape) => [0, 1].flatMap((i) => placed(shape, false, i));
const paired = (shape) => [...placed(shape, true, 0), ...placed([...shape, ...mirror(shape)], true, 1)];
/** A row of tongues to the right of the middle, from one height to another, their round ends there */
const tongues = (from, to) =>
  range(8, (i) => move([part([[-0.4, 0], [-0.4, 0.55], [-0.4, 1.12, 0.4, 1.12, 0.4, 0.55], [0.4, 0]])], (u, v) => jar.put((i + u) * 10.6, at(lerp(from, to, v))))[0]);
const body = solid('v', jar.half(0.0001, 5), X);
const jarArt =
  body.art +
  group(
    { 'clip-path': 'url(#v)', 'stroke-width': LINE },
    path(belt(jar, at(low), at(high)), { fill: WASH, stroke: 'none' }),
    strap(scroll, 4.4, { id: 's' }),
    path(curls, { fill: '#000' }),
    both(X, 'm', path(alone(p.stem), { w: EDGE }) + group({ fill: '#000' }, path(paired(p.leaves)), path(paired(p.veins), { fill: 'none', w: FINE }), path(alone(p.heart))) + path(alone(p.rib), { w: FINE }) + path([...tongues(53, 71), ...tongues(222, 197)], { w: 1 })),
  ) +
  path([jar.ring(1), jar.ring(2), ...[43, 53, low - 4, low, high, high + 4].map(ring)], { w: LINE }) + path(beading(jar, jar.p(at(48))[0], 48, 21), { w: 3 }) +
  shade('v', X, 83, Y - 258, Y + 9);

/* ---- the cloth: tight over the mouth, gathered by a cord, its hem in folds ---- */

const N = 12; // folds around it
const neck = (a) => jar.free(57, 262, a);
const mouth = (a) => jar.free(67, 291, a);
const hem = (a) => jar.free(84.5 + 2.6 * Math.cos(N * rad(a)), 225 - 4 * Math.cos(N * rad(a)), a);
const fallen = smooth(range(200, (i) => hem((94 * i) / 199)), 13);
const top = mouth(90)[1];
const cover = solid(
  'c',
  { start: fallen.start, by: [...fallen.by, [X + 88, Y - 243, X + 70, Y - 253, ...neck(90)], [X + 58, Y - 270, X + 64, Y - 276, ...mouth(90)], { arc: [67, 15, 0, 0, X, top - 15] }], close: true },
  X,
);
const folds = range(6, (i) => (i * 180) / N); // from the front to the right: on a fold, between two, and so on
const pleats = folds.map((a, i) => {
  const [p, q] = [neck(a), hem(a)];
  return part([p, [lerp(p[0], q[0], 0.2), lerp(p[1], q[1], 0.45), lerp(p[0], q[0], 0.7), lerp(p[1], q[1], 0.6), ...mix(p, q, i % 2 ? 0.96 : 0.6)]]);
});
const gathers = folds.map((a, i) => {
  const [p, q] = [neck(a), mouth(a)];
  return part([p, [lerp(p[0], q[0], 0.35), p[1] - 7, lerp(p[0], q[0], 0.9), lerp(p[1], q[1], 0.6), ...mix(p, q, i % 2 ? 0.92 : 0.6)]]);
});
const creases = [22, 54].map((a) => part([mouth(a), [lerp(X, mouth(a)[0], 0.86), top + 2, lerp(X, mouth(a)[0], 0.75), top - 3, lerp(X, mouth(a)[0], 0.62), top - 6]]));
const twist = range(21, (i) => -82 + i * 8).map((a) => part([jar.free(58.5, 260.4, a), jar.free(58.5, 263.6, a + 4)]));
const cloth =
  cover.art + both(X, 'i', path([...pleats, ...gathers, ...creases], { w: 0.9 })) + path([jar.ringAt(67, 291)]) + shade('c', X, 88, top - 15, Y - 190) +
  path(collar(jar, 58.5, 258.8, 265.2), { fill: '#000', w: LINE }) + path(twist, { w: 0.9 });

/* ---- chamomile ---- */

// its flower from the side and a little above, 50 across: seven petals, and seven more
const petal = [part([[7, -1.6], [13, -3.4, 21, -5, 25.5, -3.4], [27, -2.2, 26.4, -1, 25.6, 0], [26.6, 1.2, 26.8, 2.4, 25.2, 3.6], [20, 5, 13, 3.2, 7, 1.6]], true)];
const petals = range(7, (i) => ((i + 0.5) * 180) / 7 - 90).flatMap((a) =>
  move(petal, (x, y) => {
    const [u, v] = place({ turn: a })(x, y);
    return [u, v * 0.52 + 5.5 * ((x - 7) / 19) ** 2];
  }),
);
const flower = `<g id='h'>${path(petals, { id: 'j', fill: WASH, w: LINE })}${mirrored('j')}<path d='M-8.6 .6C-8.6-8 8.6-8 8.6 .6C8.6 5.4-8.6 5.4-8.6 .6z' fill='#000' stroke-width='1.2'/>${path(dots([[-5.4, 0], [-2, 1.6], [2, 1.6], [5.4, 0], [-3.6, -2.6], [0, -1.6], [3.6, -2.6], [0, -4.6]]), { w: 1.9 })}</g>`;
const bud = `<g id='b'><path d='M0 9C-6 8-7 2-5-3C-4-8-2-11 0-13C2-11 4-8 5-3C7 2 6 8 0 9z' fill='${WASH}' stroke-width='1.1'/><path d='M-5.6 1C-3 3 3 3 5.6 1M-2.4 2C-2.6-4-1.6-8 0-12M2.4 2C2.6-4 1.6-8 0-12' stroke-width='.8'/></g>`;
// its leaf: threads that divide again, on a stalk
const middle = (t) => [56 * t, -8 * Math.sin(t * 2.2)];
const thread = (on) => part([on(0, 0), [...on(0.33, 0), ...on(0.67, 0), ...on(1, 0)]]);
const frond = [fit(middle, 0, 1, 2)];
for (let i = 0; i < 9; i++) {
  const s = i % 2 ? 1 : -1;
  const size = 20 * Math.sin(Math.PI * (0.22 + i * 0.075));
  const on = bow({ at: middle(0.27 + i * 0.073), dir: s * 48 - 8, size, bend: -s * 34 });
  frond.push(thread(on));
  for (const [u, w, m] of [[0.36, 1, 0.42], [0.62, -1, 0.34]]) {
    if (size * m > 5) frond.push(thread(bow({ at: on(u, 0), dir: s * 48 - 8 - s * 34 * u + s * w * 34, size: size * m, bend: -s * w * 30 })));
  }
}
const around = move([part([[0, 0], [0.2, -0.03], [0.3, -0.24], [0.5, -0.4], [0.8, -0.42], [1.02, -0.2], [0.9, 0.06], [0.7, 0.13], [0.45, 0.15], [0.3, 0.08], [0.18, -0.02], [0, 0]], true)], (x, y) => [56 * x, 56 * y]);

const main = chain([[378, 366], [340, 332, 300, 292, 284, 244], [266, 190, 276, 134, 238, 74]]);
const second = branch(main, 0.62, 34, [250, 262, 206, 246], [160, 229, 134, 190, 96, 164]);
const stems = {
  main,
  second,
  third: branch(second, 0.9, 26, [160, 262, 122, 270], [98, 275, 74, 272, 52, 258]),
  short: branch(main, 1.12, 30, [316, 170, 316, 118]),
  low: branch(main, 0.34, 22, [296, 330, 262, 338], [230, 345, 200, 342, 172, 326]),
  behind: chain([[440, 300], [480, 220, 516, 176, 526, 104]]),
};
const ends = { main: ['h', 1.4, 16], second: ['h', 1.12, 40], short: ['h', 0.86, 4], third: ['b', 1, 0], low: ['b', 0.86, 0], behind: ['b', 0.9, 0] };
const disc = ([x, y], wide) => range(16, (i) => onCircle(wide, i * 22.5, x, y));
const sides = [[60, 0], [83, 36], [73, 100], [73, 160], [91, 226], [84, 250], [58, 262], [67, 296]];
const plant = garden({
  stems,
  leaves: { l: { size: 56, outline: around } },
  solid: [[...sides.map(([x, z]) => [X - x, Y - z]), ...[...sides].reverse().map(([x, z]) => [X + x, Y - z])], ...Object.entries(ends).map(([name, [id, size]]) => disc(stems[name](stems[name].end), (id === 'h' ? 25 : 9) * size))],
  room: [10, 10, 556, 396],
  gap: 2.6,
});
const open = [44, 34, 56, 26];
plant
  .dress('main', { from: 74, every: 34, first: -1, big: 58, end: 40, ids: ['l'], open, least: 24 })
  .dress('second', { from: 34, every: 34, big: 52, end: 34, ids: ['l'], open, least: 22 })
  .dress('third', { from: 28, every: 28, first: -1, big: 40, end: 26, ids: ['l'], open, least: 20 })
  .dress('short', { from: 30, every: 28, big: 34, end: 26, ids: ['l'], open, least: 20 })
  .dress('low', { from: 40, every: 30, first: -1, big: 42, end: 28, ids: ['l'], open, least: 20 })
  .dress('behind', { from: 150, every: 26, big: 32, end: 26, ids: ['l'], open });
const drawn = (fn) => fit(fn, 0, fn.end, fn.end * 2);
const chamomile =
  plant.art() + path([stems.second, stems.third, stems.short, stems.low, stems.behind].map(drawn)) + strap([drawn(main)], 3.6) +
  Object.entries(ends).map(([name, [id, size, lean]]) => atEnd(stems[name], id, size, lean, true)).join('');

const shelf = ground(389, 90, 550);
export default drawing([24, 22, 528, 376], shelf.art + chamomile + jarArt + cloth, {
  thin: [240, 0.5],
  defs: SHADE + shelf.defs + body.defs + cover.defs + flower + bud + path(frond, { id: 'l', w: 1.1 }),
});
