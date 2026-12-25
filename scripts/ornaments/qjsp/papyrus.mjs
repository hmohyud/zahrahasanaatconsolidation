/**
 * About QJSP, beside the mission: papyrus, on which Egypt learned to write. One weave, tight in the lower corner of
 * the window and looser the further it goes: its upright strips are stems, which rise and open; the others run
 * on along the ground as fine lines, as far as the words.
 */
import { f, svg } from '../tools.mjs';
import { away, beside, bough, clamp, cubic, dice, go, inside, mix, path, range, seen, way } from './lines.mjs';

/** Rays that burst from a cup of pointed leaves and sink by their own weight. Near its end each one bears a grain, and parts into threads */
function umbel({ at, to, size, rays, open = 104, seed }) {
  const chance = dice(seed);
  const sink = (deg) => 50 * Math.cos((deg * Math.PI) / 180);
  const all = range(rays).map((i) => {
    const u = ((i + 0.5) / rays) * 2 - 1;
    const deg = to + open * u + 1.6 * chance();
    const line = bough({ from: at, to: deg, long: size * (0.76 - 0.08 * u * u + 0.035 * chance()), bend: sink(deg) * 0.7 });
    const end = way(line, 1);
    const threads = [-1, 0, 1].map((side) => {
      const turn = end + side * (15 + 4 * chance());
      return bough({ from: line(1), to: turn, long: size * (0.27 - 0.03 * Math.abs(side) + 0.03 * chance()), bend: sink(turn) * 0.5 });
    });
    return { line, threads, from: [0.08, 0.44, 0.24][i % 3] };
  });
  const cup = [0, -30, 30, -62, 62].map((turn) => {
    const long = size * (0.27 - Math.abs(turn) / 800);
    const lean = (turn * open) / 104;
    const [tip, wide] = [go(at, to + lean, long), long * 0.17];
    const side = (k) => cubic(go(at, to, -size * 0.02), go(go(at, to + lean * 0.6, long * 0.3), to + lean + 90, k * wide), go(go(at, to + lean, long * 0.6), to + lean + 90, k * wide), tip);
    return { sides: [side(1), side(-1)], shape: [...range(9).map((i) => side(1)(i / 8)), ...range(9).map((i) => side(-1)(1 - i / 8))] };
  });
  return { all, cup, size, shape: [at, ...all.map(({ threads }) => threads[1](0.9))] };
}

function papyrus({ box: [w, h], stems, posts, strips, fade }) {
  // what grows: the one named first stands in front
  const plants = stems.map(({ foot, rise, top, lean, size, rays, open, seed, thick = 3.4 }) => {
    const long = away([foot, h], top);
    const line = cubic([foot, h + 12], go([foot, h + 12], rise, long * 0.4), go(top, lean, -long * 0.36), top);
    return { line, half: (t) => mix(thick, thick * 0.48, t), head: umbel({ at: top, to: lean, size, rays, open, seed }) };
  });
  for (const [foot, top] of posts) plants.push({ line: cubic([foot, h + 12], [foot, h - 30], [foot - 2, top + 30], [foot - 4, top]), half: () => 4 });
  const lanes = strips.map(({ y, end, thick = 4.4, fibres = 0.5 }) => {
    const long = w - end[0];
    return { line: cubic([w + 12, y], [w - long * 0.4, y], [end[0] + long * 0.45, end[1]], end), half: (t) => thick * (1 - clamp((t - 0.3) / 0.45) ** 1.5), fibres };
  });

  // a stem goes over one strip and under the next; the next stem the other way round
  const covers = (band, p, gap) => {
    let [best, at] = [Infinity, 0];
    for (const i of range(121)) {
      const d = away(band.line(i / 120), p);
      if (d < best) [best, at] = [d, i / 120];
    }
    return best < band.half(at) + gap;
  };
  const over = (i, j) => (i + j) % 2 === 0;
  const byFoot = plants.map((_, i) => i).sort((a, b) => plants[b].line(0)[0] - plants[a].line(0)[0]);
  const place = plants.map((_, i) => byFoot.indexOf(i));
  const front = (i) => plants.slice(0, i).flatMap(({ head }) => (head ? [head.shape] : []));
  const hidesStem = (i) => (p) => p[1] > h + 6 || front(i).some((s) => inside(p, s)) || lanes.some((lane, j) => !over(place[i], j) && covers(lane, p, 1.7));
  const hidesLane = (j) => (p) => p[0] > w + 6 || plants.some((plant, i) => over(place[i], j) && covers(plant, p, 1.7));

  const [edges, fine, rays, threads, grains] = [[], [], [], [], [[], []]];
  plants.forEach(({ line, half, head }, i) => {
    const hidden = hidesStem(i);
    edges.push([beside(line, half), hidden], [beside(line, (t) => -half(t)), hidden]);
    fine.push([beside(line, (t) => half(t) * 0.3), hidden]);
    if (!head) return edges.push([cubic(beside(line, half)(1), line(1), line(1), beside(line, (t) => -half(t))(1)), hidden]);
    const cups = head.cup.map(({ shape }) => shape);
    const behind = (p) => front(i).some((s) => inside(p, s));
    head.cup.forEach(({ sides }, k) => sides.forEach((side) => edges.push([side, (p) => behind(p) || cups.slice(0, k).some((s) => inside(p, s)), { least: 0.1 }])));
    for (const ray of head.all) {
      rays.push([ray.line, (p) => behind(p) || cups.some((s) => inside(p, s)), { from: ray.from, least: 0.08 }]);
      for (const thread of ray.threads) threads.push([thread, behind, { from: 0.16, least: 0.25 }]);
      if (!behind(ray.line(1))) grains[+(head.size > 60)].push(ray.line(1));
    }
  });
  lanes.forEach(({ line, half, fibres }, j) => {
    const hidden = hidesLane(j);
    edges.push(...[-1, 1].map((side) => [beside(line, (t) => side * half(t)), (p, t) => hidden(p) || half(t) < 0.3, { least: 0.004 }]));
    for (const [k, to] of [[-0.36, fibres], [0.32, fibres * 0.8]]) fine.push([beside(line, (t) => k * half(t)), hidden, { to, least: 0.004 }]);
  });
  const tails = lanes.flatMap(({ line, half }, j) =>
    seen(line, (p, t) => half(t) >= 0.5 || hidesLane(j)(p)).map(([a, b]) => {
      const edge = (side) => range(13).map((i) => beside(line, (t) => side * 0.62 * (1 - t) ** 0.7 * 1.6)(mix(a, b, i / 12)));
      return [...edge(1), ...edge(-1).reverse()];
    }),
  );
  const washes = [...plants, ...lanes].map(({ line, half }) => [...range(25).map((i) => beside(line, half)(i / 24)), ...range(25).map((i) => beside(line, (t) => -half(t))(1 - i / 24))]);
  const flat = (shape, digits) => `M${shape.map((p) => p.map((v) => +v.toFixed(digits)).join(' ')).join('L')}Z`;
  return svg(
    [0, 0, w, h],
    `<defs><linearGradient id='f' gradientUnits='userSpaceOnUse' x1='${f(fade[0])}' x2='${f(fade[1])}' y1='0' y2='0'><stop stop-opacity='0'/><stop offset='1'/></linearGradient></defs>` +
      `<g fill='none' stroke='url(#f)' stroke-linecap='round'>${path(edges, "stroke-width='1.15'")}${path(fine, "stroke-width='.7' stroke-opacity='.7'")}${path(rays, "stroke-width='.85'")}${path(threads, "stroke-width='.6' stroke-opacity='.8'")}${grains.map((list, i) => `<path stroke-width='${i ? 2.7 : 2}' d='${list.map((p) => `M${p.map(f).join(' ')}h0`).join('')}'/>`).join('')}</g>` +
      `<g fill='url(#f)'><path d='${tails.map((s) => flat(s, 1)).join('')}'/><path fill-opacity='.1' d='${washes.map((s) => flat(s, 0)).join('')}'/></g>`,
  );
}

/** Beside the words on a wide screen: 700 by 480, its lower right corner in the corner of the window */
export const wide = () =>
  papyrus({
    box: [700, 480],
    fade: [0, 210],
    stems: [
      { foot: 618, rise: -90, top: [597, 334], lean: -104, size: 46, rays: 19, seed: 11, thick: 3 },
      { foot: 420, rise: -128, top: [170, 384], lean: -186, size: 42, rays: 15, seed: 8, thick: 2.8 },
      { foot: 516, rise: -108, top: [290, 306], lean: -168, size: 76, rays: 27, seed: 21 },
      { foot: 592, rise: -91, top: [440, 226], lean: -140, size: 110, rays: 41, seed: 31, thick: 3.7 },
      { foot: 656, rise: -89, top: [628, 178], lean: -101, size: 150, rays: 57, seed: 7, thick: 4 },
      { foot: 689, rise: -90, top: [682, 318], lean: -88, size: 58, rays: 13, open: 17, seed: 15, thick: 3 },
    ],
    posts: [[673, 350], [640, 352], [570, 421], [552, 384], [533, 400]],
    strips: [
      { y: 473, end: [-20, 471], fibres: 0.5 },
      { y: 460, end: [84, 461] },
      { y: 446, end: [150, 452], fibres: 0.42 },
      { y: 430, end: [236, 441] },
      { y: 412, end: [318, 427], fibres: 0.4 },
      { y: 391, end: [404, 409] },
      { y: 366, end: [486, 386], fibres: 0.4 },
    ],
  });

/** On a phone, under the words: 390 by 200 */
export const low = () =>
  papyrus({
    box: [390, 200],
    fade: [0, 110],
    stems: [
      { foot: 326, rise: -90, top: [311, 128], lean: -103, size: 28, rays: 13, seed: 11, thick: 2.4 },
      { foot: 238, rise: -112, top: [120, 124], lean: -170, size: 42, rays: 17, seed: 8, thick: 2.4 },
      { foot: 296, rise: -94, top: [212, 90], lean: -142, size: 62, rays: 25, seed: 21, thick: 2.7 },
      { foot: 352, rise: -89, top: [334, 80], lean: -101, size: 76, rays: 33, seed: 7, thick: 3 },
      { foot: 380, rise: -90, top: [376, 124], lean: -88, size: 34, rays: 11, open: 17, seed: 15, thick: 2.4 },
    ],
    posts: [[366, 136], [340, 136], [310, 154], [280, 168], [262, 172]],
    strips: [
      { y: 194, end: [4, 193], thick: 3.4, fibres: 0.45 },
      { y: 184, end: [58, 185], thick: 3.4 },
      { y: 173, end: [104, 177], thick: 3.4, fibres: 0.4 },
      { y: 161, end: [158, 168], thick: 3.4 },
      { y: 147, end: [214, 157], thick: 3.4, fibres: 0.4 },
    ],
  });
