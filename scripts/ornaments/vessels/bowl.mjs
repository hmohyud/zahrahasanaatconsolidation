/** A footed lustre bowl, palmettes under arches around its inside, and ears of wheat leaning out of it */
import { bow, chain, dots, drawing, EDGE, ellipse, fade, FINE, fit, ground, group, lerp, LINE, measure, mirror, part, path, place, range, sheet, strap, use, warp, WASH, move } from './shapes.mjs';
import { beading, both, rib, SHADE, shade, solid, vessel } from './turned.mjs';
import { palmette } from './leaves.mjs';

const [X, Y, k, R] = [394, 238, 0.42, 150];
const outside = vessel({ x: X, y: Y, k, profile: [[R, 0], [R - 1, -34, 112, -68, 48, -84], [44, -88], [40, -100, 50, -108, 60, -116], [61, -124]] });
const inside = vessel({ x: X, y: Y, k, profile: [[R - 7, -1], [R - 9, -28, 110, -58, 56, -66], [0, -67]] });

/* ---- the inside: a ring of beads, ten palmettes on a washed ground, a flower in the well ---- */

const wall = measure(inside.p, 0, 1);
const well = wall.length;
const ringAt = (l) => {
  const [r, z] = inside.p(wall.to(l));
  return [ellipse(X, Y - inside.c * z, r, r * k)];
};
const N = 10;
const [foot, tip] = [well - 6, 17]; // the palmettes stand between these lengths down the wall
const onWall = (i) => (x, y) => inside.put(180 - ((i + x / 64) * 360) / N, wall.to(lerp(foot, tip, y / 86)));
const right = [0, 1, 2]; // from the back one to the right, as far as the rim lets us see; the left is their mirror image
const around = (shape) => right.flatMap((i) => warp(shape, onWall(i), 0.25));
const pairs = (shape) => right.flatMap((i) => warp(i ? [...shape, ...mirror(shape)] : shape, onWall(i), 0.25)); // the one at the back is halved itself
const unit = palmette({ at: [1.5, 26], size: 32, dir: 78, bend: -118, fat: 1 }, { at: [1.4, 3], dir: 30, size: 40, bend: 42, fat: 1.1 }, 0.3);
const rimBeads = range(76, (i) => inside.free(...inside.p(wall.to(7.5)), (360 * (i + 0.5)) / 76)).filter(([, y]) => y < Y + (R - 9) * k - 2);
const lustre = group(
  { 'clip-path': 'url(#in)', 'stroke-width': LINE },
  path(dots(rimBeads), { w: 2.8 }),
  path(ringAt(14.5), { fill: WASH }),
  both(X, 'l', path(around(unit.arch), { fill: '#000', w: 1.2 }) + path(around(unit.stem)) + group({ fill: WASH, 'stroke-width': 1 }, path(pairs(unit.leaves)), path(pairs(unit.veins), { fill: 'none', w: 0.7 }), path(around(unit.heart))) + path(around(unit.rib), { w: 0.7 }) + path(dots(right.map((i) => onWall(i + 0.5)(0, 73))), { w: 2.8 })),
  path(ringAt(foot), { fill: '#000' }),
  path(ringAt(well)),
  `<g transform='translate(${X} ${Math.round(Y + inside.c * 67)})scale(1 ${k})'><path id='p' fill='${WASH}' d='M0-15C-8-20-11-33 0-45C11-33 8-20 0-15z'/>${range(9, (i) => use('p', `rotate(${36 * (i + 1)})`)).join('')}<circle r='9'/></g>`,
  sheet([X - R, Y - R * k, R, 2 * R * k], { fill: 'url(#deep)' }),
);

/* ---- the outside: flutes under a scalloped line, each as far down as it is seen ---- */

const seenTo = (angle) => {
  let [low, high] = [0.02, 0.995];
  for (let i = 0; i < 40; i++) {
    const m = (low + high) / 2;
    if (outside.edge(m) > angle) low = m;
    else high = m;
  }
  return low;
};
const step = 11;
const flutes = range(7, (i) => (i + 0.5) * step).map((a) => rib(outside, a, 0.2, seenTo(a), 2));
const scallops = range(8, (i) => i * step).map((a) => fit((u) => outside.put(a - (step / 2) * Math.cos(u), 0.2 - 0.075 * Math.sin(u)), 0, Math.PI, 2));
const side = outside.outline(0.0001, 1, 6);
const belly = solid('b', { start: side.start, by: [...side.by, [X, side.by.at(-1).at(-1)], [X, Y]], close: true }, X);
const stand = outside.outline(1, 4, 2);
const base = [X, stand.by.at(-1).at(-1) + 61 * k];
const stem = solid('f', { start: [X, stand.start[1]], by: [stand.start, ...stand.by, { arc: [61, 61 * k, 0, 1, ...base] }], close: true }, X);
const bowl =
  stem.art + path([outside.ring(2.94), outside.ring(3)], { w: LINE }) + path(beading(outside, 45.5, -99, 19, 74), { w: 2.4 }) + shade('f', X, 61, Y + 70, base[1]) +
  belly.art + both(X, 'u', path([...flutes, ...scallops], { w: 1 })) + path([outside.ring(0.075)], { w: 1 }) + shade('b', X, R, Y, Y + 101) +
  path([ellipse(X, Y, R + 0.7, R * k + 0.7)], { fill: '#000', w: EDGE }) + lustre + path([ellipse(X, Y, R - 7, (R - 7) * k)], { w: LINE });

/* ---- the wheat ---- */

const GRAIN = [part([[0, 0], [0.18, -0.52, 0.7, -0.5, 1, 0], [0.72, 0.3, 0.2, 0.34, 0, 0]], true), part([[0.12, -0.02], [0.4, -0.2, 0.7, -0.16, 0.92, -0.02]])];
/** An ear along the x axis, 100 long and bending a little: grains in pairs from its foot, a beard to each */
function ear(bend, pairs = 8) {
  const along = bow({ size: 100, bend });
  const on = (v, turn, l, w) => {
    const [x, y] = along(v, 0);
    return place({ x, y, turn, kx: l, ky: w });
  };
  const grains = [move(GRAIN, on(pairs / (pairs + 0.6), bend, 16, 6.6))];
  const beards = [];
  for (let i = pairs - 1; i >= 0; i--) {
    for (const s of [1, -1]) {
      const v = (i + (s > 0 ? 0.5 : 0)) / (pairs + 0.6);
      const turn = bend * v + s * lerp(29, 15, v);
      const l = lerp(23, 16, v) * (i ? 1 : 0.85);
      const to = on(v, turn, l, s * l * 0.44);
      const hair = bow({ at: to(1, 0), dir: turn - s * 6, size: lerp(66, 52, v), bend: bend * 0.25 - s * 8 });
      grains.push(move(GRAIN, to));
      beards.push(part([to(1, 0), [...hair(0.35, 0), ...hair(0.7, 0), ...hair(1, 0)]]));
    }
  }
  return path(beards, { stroke: 'url(#hair)', w: FINE }) + group({ fill: WASH, 'stroke-width': 1 }, ...grains.map((g) => path(g)));
}
/** A stalk and its ear, `size` large; `more` over 1 bends the ear further */
const stalk = (steps, size, more = 1) => {
  const [x1, y1, x, y] = steps.at(-1).slice(2);
  return strap([part(steps)], 3.4, { line: 1 }) + use('e', `translate(${x} ${y})rotate(${((Math.atan2(y - y1, x - x1) * 180) / Math.PI).toFixed(1)})scale(${size} ${(size * more).toFixed(2)})`);
};
/** A blade: long and narrow, broadest a third of the way up, with its middle line */
const blade = (steps, w) => {
  const fn = chain(steps);
  const rim = (s) => (v) => {
    const [x, y] = fn(v * fn.end);
    const [dx, dy] = fn.slope(v * fn.end);
    const half = (s * w * 1.25 * Math.min(1, 0.35 + v * 2.2) * (1 - v) ** 0.75) / Math.hypot(dx, dy);
    return [x - dy * half, y + dx * half];
  };
  const [up, down] = [fit(rim(1), 0.001, 0.999, 7), fit(rim(-1), 0.999, 0.001, 7)];
  return path([{ start: up.start, by: [...up.by, down.start, ...down.by], close: true }], { fill: WASH, w: LINE }) + path([fit(fn, 0.02, fn.end * 0.9, 4)], { w: FINE });
};
const wheat =
  blade([[404, 246], [392, 186, 402, 128, 440, 96], [468, 73, 506, 72, 540, 92]], 6.2) +
  blade([[396, 246], [374, 196, 366, 142, 382, 92], [388, 73, 398, 56, 412, 40]], 5) +
  stalk([[424, 270], [384, 216, 334, 156, 314, 116]], 0.86) +
  stalk([[436, 262], [366, 208, 296, 84, 222, 66]], 0.95, 1.3) +
  stalk([[456, 268], [354, 218, 240, 106, 146, 112]], 1) +
  stalk([[464, 258], [364, 230, 256, 168, 172, 190]], 0.94, 1.3) +
  stalk([[448, 276], [372, 240, 298, 204, 244, 226]], 0.84, 1.6);

const table = ground(383, 176, 556);
export default drawing([0, 6, 560, 392], table.art + bowl + wheat, {
  thin: [240, 0.5],
  defs: SHADE + table.defs + stem.defs + belly.defs + `<clipPath id='in'>${path([ellipse(X, Y, R - 7, (R - 7) * k)])}</clipPath>` + fade('deep', [X - R, 0], [X, 0], [[0, 0.22], [1, 0]]) + fade('hair', [40, 0], [158, 0], [[0, 1], [0.4, 0.8], [1, 0]]) + group({ id: 'e' }, ear(-32)),
});
