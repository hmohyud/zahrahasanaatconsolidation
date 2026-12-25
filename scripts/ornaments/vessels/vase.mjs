/** A vase, linked rings around it, and a bough in full flower reaching far out of it; what has fallen lies
 *  at its foot */
import { at as onCircle } from '../tools.mjs';
import { chain, d, dots, drawing, ellipse, FINE, fit, glow, ground, group, lerp, LINE, mirrored, part, path, place, rad, range, strap, use, WASH, warp } from './shapes.mjs';
import { beading, belt, both, SHADE, shade, solid, vessel } from './turned.mjs';
import { atEnd, branch, garden, leaf, LONG, PLAIN } from './leaves.mjs';

const [X, Y, k] = [398, 376, 0.2];
const vase = vessel({ x: X, y: Y, k, profile: [[33, 0], [34, 6], [30, 9, 21, 12, 21, 20], [44, 26, 63, 44, 63, 72], [63, 98, 40, 106, 26, 116], [20, 122, 20, 134, 25, 141], [28, 147, 35, 151, 41, 152]] });
const steps = [6, 20, 72, 116, 141, 152];
const at = (z) => { const i = steps.findIndex((top) => z < top); return vase.at(z, i, i + 1); };
const ring = (z) => vase.ring(at(z));
const mouth = Y - vase.c * 152;

/* ---- the vase: two straps linked into rings around the belly, a rosette in each ---- */

const [low, high] = [48, 95];
const middle = (low + high) / 2;
const wave = (a) => (Math.cos(rad(4.5 * a)) - 0.1 * Math.cos(rad(13.5 * a))) / 0.9;
const strand = (s, from, to, n) => fit((a) => vase.put(a, at(middle + s * 19 * wave(a))), from, to, n);
const straps = [1, -1].map((s) => strand(s, -100, 100, 10));
const first = chain([straps[0].start, ...straps[0].by]);
const rings = range(5, (i) => i * 40 - 100).map((a) => ({ start: strand(1, a, a + 40, 2).start, by: [...strand(1, a, a + 40, 2).by, ...strand(-1, a + 40, a, 2).by], close: true }));
const rosette = (a) => {
  const [inner, outer] = [5.2, 12.8];
  const q = (i, r) => onCircle(r, i * 45);
  return warp([{ start: q(-0.5, inner), by: range(8, (i) => [...q(i - 0.62, outer), ...q(i + 0.62, outer), ...q(i + 0.5, inner)]), close: true }], (u, v) => vase.put(a + u * 0.95, at(middle + v)), 0.2)[0];
};
const lobe = (a) => warp([part([[-0.42, 0], [-0.42, 0.3, -0.44, 0.45, -0.42, 0.62], [-0.36, 1.12, 0.36, 1.12, 0.42, 0.62], [0.44, 0.45, 0.42, 0.3, 0.42, 0]])], (u, v) => vase.put(a + 21 * u, at(lerp(21, 43, v))), 0.35)[0];
const body = solid('v', vase.half(0.0001, 5.35), X);
const vaseArt =
  body.art +
  group(
    { 'clip-path': 'url(#v)' },
    path(belt(vase, at(low), at(high), 9), { fill: WASH, stroke: 'none' }),
    path(rings, { fill: '#000', stroke: 'none' }),
    strap([straps[0]], 4.2, { id: 's1' }),
    strap([straps[1]], 4.2, { id: 's2' }),
    group({ 'stroke-linecap': 'butt' }, strap([2, 6].map((t) => fit(first, t - 0.25, t + 0.25, 2)), 4.2)), // over and under, in turn
    both(X, 'o', path([0, 40].map(rosette), { fill: WASH, w: LINE }) + path(dots([0, 40].map((a) => vase.put(a, at(middle)))), { w: 3.6 }) + path([0, 21, 42, 63].map(lobe), { w: 1 })),
    path(belt(vase, at(114), at(139)), { fill: 'url(#shade)', stroke: 'none' }),
  ) +
  path([vase.ring(1), vase.ring(1.98), ...[low, high, 98.5, 114, 121, 139].map(ring)], { w: LINE }) + path(beading(vase, vase.p(at(117.5))[0], 117.5, 13), { w: 2.6 }) +
  shade('v', X, 63, Y - 114, Y + 7) +
  path([part([[X - 41, mouth], { arc: [41, 41 * k, 0, 0, X + 41, mouth] }])]);

/* ---- its flowers ---- */

/** A petal standing up from a flower's foot: `waves` along its end, engraved lines running up into it, its
 *  upper part curling over to the side */
const petal = ({ turn = 0, long, wide, waves = 3, curl = 0, lines = 3 }) => {
  const foot = 0.2;
  const on = (u, v) => {
    const s = Math.max(0, v);
    const a = rad(curl) * s * s;
    const [x, y] = [Math.sin(a / 1.6) * s * 0.62, s * (1 - (1 - Math.cos(a / 1.6)) * 0.62)];
    return place({ y: -12, turn })(x * long + Math.cos(a) * u * wide, -(y * long - Math.sin(a) * u * wide));
  };
  const end = (u) => 0.82 + 0.18 * Math.sqrt(Math.max(0, 1 - u * u));
  const hem = range(waves, (i) => {
    const [p, q] = [-1 + (2 * i) / waves, -1 + (2 * (i + 1)) / waves];
    const w = (q - p) * 0.12;
    return [...on(p + w, end(p + w) + 0.1), ...on(q - w, end(q - w) + 0.1), ...on(q, end(q) - (i < waves - 1 ? 0.015 : 0))];
  });
  const grooves = range(lines, (i) => (2 * (i + 1)) / (lines + 1) - 1).map((u, i) => {
    const l = 0.86 - (i % 2 ? 0.26 : 0.08) - Math.abs(u) * 0.1;
    return part([on(u * foot * 1.2, 0.16), [...on(u * 0.36, 0.34), ...on(u * 0.86, l - 0.22), ...on(u * 0.88, l)]]);
  });
  return (
    path([{ start: on(-foot, 0), by: [[...on(-foot * 1.5, 0.22), ...on(-1.04, 0.42), ...on(-1, end(1))], ...hem, [...on(1.04, 0.42), ...on(foot * 1.5, 0.22), ...on(foot, 0)]], close: true }], { fill: 'url(#petal)' }) +
    path(grooves, { w: 0.65 })
  );
};
const pair = (id, o) => both(0, id, petal(o));
/** The same petal and its mirror image again, turned inwards by `turn` and smaller */
const again = (id, turn, size) => ['', 'scale(-1 1)'].map((flip) => use(id, `${flip}rotate(${turn} 0 -12)scale(${size})`)).join('');
const calyx =
  path([part([[0, 1], [-5, -1, -7.6, -6, -7.6, -11], [-9, -16, -12, -19, -16, -21], [-10, -22, -6, -19, -3.4, -14], [-2.6, -18, -1.6, -21, 0, -24], [1.6, -21, 2.6, -18, 3.4, -14], [6, -19, 10, -22, 16, -21], [12, -19, 9, -16, 7.6, -11], [7.6, -6, 5, -1, 0, 1]], true)], { fill: '#000' }) +
  path([part([[-7.4, -9.6], [-4, -7, 4, -7, 7.4, -9.6]])], { w: FINE });
const threads = range(9, (i) => ({ a: rad((i - 4) * 7.4), r: 37 - Math.abs(i - 4) * 0.8 - (i % 2 ? 6 : 0) }));
const tip = (a, r) => [Math.sin(a) * r, -12 - Math.cos(a) * r];
const heart = path(threads.map(({ a, r }) => part([tip(a * 0.4, 12), tip(a, r - 2)])), { w: 0.7 }) + path(dots(threads.map(({ a, r }) => tip(a, r))), { w: 3 });
const open =
  `<g id='f0'>${petal({ long: 53, wide: 14 })}</g>` + pair('f1', { turn: 30, long: 53, wide: 14, curl: 10, lines: 5 }) + pair('f2', { turn: 62, long: 47, wide: 13, curl: 36 }) +
  heart + pair('f3', { turn: 41, long: 35, wide: 11, curl: 26 }) + pair('f4', { turn: 12, long: 29, wide: 9, waves: 2, curl: 8 }) + `<g id='calyx'>${calyx}</g>`;
const opening = use('f0', 'scale(.8)') + again('f1', -14, 0.8) + again('f3', -20, 0.95) + use('f4') + mirrored('f4') + use('calyx');
const bud = `<path d='M0 0C-7-3-8-11-4-17C-3-20-1-22 0-25C1-22 3-20 4-17C8-11 7-3 0 0z' fill='${WASH}'/><path d='M0 1C-9 1-11-6-9-12C-6-10-1-7 0-1C1-7 6-10 9-12C11-6 9 1 0 1z' fill='#000'/>`;

/* ---- the bough ---- */

const foot = mouth + 5.9;
const main = chain([[X - 12, foot], [X - 16, 184, 348, 150, 296, 142], [242, 134, 214, 158, 166, 156], [122, 154, 100, 122, 44, 126]]);
const small = chain([[X + 9, foot], [X + 18, 188, 446, 168, 476, 172], [508, 176, 526, 164, 526, 136]]);
const stems = {
  main,
  small,
  middle: chain([[X - 2, foot], [X + 7, 178, X + 2, 142, X - 21, 94]]),
  upper: branch(main, 0.62, 30, [286, 110, 252, 100], [226, 92, 206, 82, 200, 66]),
  hanging: branch(main, 1.3, 26, [222, 182, 216, 206]),
  far: branch(main, 2.12, 18, [114, 168, 104, 190]),
  side: branch(small, 0.8, 24, [500, 184, 494, 214]),
};
const ends = { middle: ['open', 1.02, -14], upper: ['open', 0.82, -26], hanging: ['opening', 0.78, 186], small: ['opening', 0.7, 8], main: ['bud', 0.95, -84], far: ['bud', 0.85, 192], side: ['bud', 0.85, 172] };
const room = { open: [35, 38], opening: [32, 26], bud: [13, 11] }; // each flower's middle above its foot, and its reach
const disc = ([x, y], r) => range(16, (i) => onCircle(r, i * 22.5, x, y));
const kinds = { l: leaf('l', LONG, 66, 30, 1.2), n: leaf('n', LONG, 54, -16, 1.2), s: leaf('s', PLAIN, 36, 40, 1.2) };
const plant = garden({
  stems,
  leaves: kinds,
  solid: [
    ...Object.entries(ends).map(([name, [id, size, turn]]) => { const [x, y] = stems[name](stems[name].end); const [h, r] = room[id]; return disc([x + Math.sin(rad(turn)) * h * size, y - Math.cos(rad(turn)) * h * size], r * size); }),
    [[X - 43, mouth - 9], [X + 43, mouth - 9], [X + 43, mouth + 9], [X + 64, mouth + 60], [X + 64, Y], [X - 64, Y], [X - 64, mouth + 60], [X - 43, mouth + 9]],
  ],
  room: [6, 4, 554, 380],
  gap: 3,
});
plant
  .dress('main', { from: 46, every: 26, first: -1, big: 66, end: 30, ids: ['l', 'n'] })
  .dress('upper', { from: 26, every: 24, big: 50, end: 34, ids: ['l', 'n'], least: 26 })
  .dress('middle', { from: 50, every: 26, big: 52, end: 36, ids: ['l', 'n'], to: 130 })
  .dress('small', { from: 44, every: 25, first: -1, big: 54, end: 30, ids: ['l', 'n'], least: 26 })
  .dress('hanging', { from: 18, every: 20, big: 30, end: 22, ids: ['s'] })
  .dress('far', { from: 14, every: 18, first: -1, big: 24, end: 18, ids: ['s'], least: 14 })
  .dress('side', { from: 14, every: 18, first: -1, big: 26, end: 20, ids: ['s'], least: 14 });
const stalks = (names, w) => strap(names.map((name) => fit(stems[name], 0, stems[name].end, stems[name].end * 2)), w, { line: 1, id: `w${names[0]}` });
const bough = plant.art() + stalks(['hanging', 'far', 'side'], 3) + stalks(['upper', 'middle', 'small'], 3.4) + stalks(['main'], 4) + Object.entries(ends).map(([name, [id, size, turn]]) => atEnd(stems[name], id, size, turn)).join('');

// petals lying on the table: where, how turned, how large
const fallen = [[268, 376, 62, 0.74], [214, 369, -96, 0.64], [146, 378, 38, 0.56], [92, 371, 128, 0.42]].map(([x, y, turn, size]) => use('f1', `translate(${x} ${y})scale(1 .6)rotate(${turn})scale(${size})translate(-14 35)`)).join('');
const table = ground(388, 60, 552);
export default drawing([4, 4, 554, 392], table.art + path([ellipse(X, mouth, 41, 41 * k)], { fill: WASH }) + group({ 'stroke-width': 1.2 }, fallen, bough) + vaseArt, {
  thin: [240, 0.45],
  defs:
    SHADE + table.defs + body.defs + glow('petal', [0, -10], 54, [[0.1, 0.35], [0.5, 0.16], [1, 0.07]], 'solid') +
    Object.values(kinds).map((q) => q.art).join('') +
    group({ id: 'open' }, open) + group({ id: 'opening' }, opening) + group({ id: 'bud' }, bud),
});
