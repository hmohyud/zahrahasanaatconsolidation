/** Half a medallion rising from the edge of the window: half-palmettes in a ground of points, a ring of circles
 *  threaded through each other, sixteen keeled lobes over sixteen more, and rays that stretch towards the words */
import { arc, bent, bough, clear, page, palmette, petal, polar, range, weave, wing, within } from './kit.mjs';
import { f, svg } from '../tools.mjs';

const both = (draw) => [1, -1].flatMap(draw);
const flip = (pts, side) => (side > 0 ? pts : pts.map(([x, y]) => [x, -y]));
/** A group drawn once along the line that points right, turned to n places; those the window cuts off are left out */
const turned = (id, n, from = 0) =>
  range(n)
    .map((i) => from + (360 * i) / n)
    .filter((a) => Math.cos((a * Math.PI) / 180) < 0.25)
    .map((a) => `<use href='#${id}' transform='rotate(${f(a)})'/>`)
    .join('');

export function medallion(ground) {
  // The field: eight trees, each two half-palmettes around a bud, and a drop hanging between it and the next
  const field = page(ground);
  const leaves = both((s) => [wing({ spine: flip(bough({ from: [54, 4], to: 14, long: 92, bend: -6, flick: 74, steps: 60 }), s), lobes: 5, deep: 0.2, tip: 0.36, side: -s })]);
  const bud = petal({ from: [66, 0], to: 0, long: 74, wide: 12, foot: 1.6, tip: 0.9 });
  const drop = (s) => petal({ from: polar(147, s * 22.5), to: 180 + s * 22.5, long: 30, wide: 11, foot: 0.8, tip: 0.7 });
  leaves.forEach((petals) => field.wing(petals, { strength: 0.6 }));
  field.leaf([bud], { strength: 0.6 });
  field.leaf([drop(1)], { strength: 0.45 });
  const eighth = [...arc([0, 0], 146, -22.5, 22.5), ...arc([0, 0], 50, 22.5, -22.5)];
  const dots = range(16).flatMap((i) => {
    const r = 52 + i * 6;
    const n = Math.round((r * Math.PI) / 4 / 6.6);
    return range(n).map((k) => polar(r, ((k + (i % 2 ? 0.25 : 0.75)) / n) * 45 - 22.5));
  });
  field.beads(clear(dots, eighth, [...leaves.flat(), bud, drop(1), drop(-1)], 4.6), 1.3, 'deep');

  // The ring: one circle of thirty-two, through its neighbours, a seed in each
  const circle = (i) => ({ pts: arc(polar(187, (360 * i) / 32), 24.5), close: true, half: 2.2 });
  const { edges, middles } = weave([circle(-1), circle(0), circle(1)], { gap: 1.2 });
  const ring = page(ground);
  ring.stroke(middles[1], 'wash', 3.6, ` stroke-opacity='.35'`);
  ring.stroke(edges[1], 'line', 0.9);
  ring.leaf([petal({ from: [177, 0], to: 0, long: 20, wide: 9, tip: 0.8 })], { away: 0, strength: 0.75 });

  // A lobe with its palmette, and the point of the one behind it
  const step = 360 / 16;
  const keel = (r0, r1, turn = 0) => {
    // from the cusp over a round shoulder to a drawn-out point: the way round, then the way out
    const way = bent([1, 0], [[1.03, 0.42], [0.95, 0.78], [0.6, 0.87]], [[0.38, 0.92], [0.13, 0.91], [0, 1]]);
    const side = (s) => way.map(([u, v]) => polar(r0 + (r1 - r0) * v, turn + (s * u * step) / 2));
    return [...side(-1), ...side(1).reverse().slice(1)];
  };
  const lobe = page(ground);
  lobe.fill([[...keel(238, 302), ...arc([0, 0], 224, step / 2, -step / 2)]], 'wash', 0.18);
  lobe.stroke([keel(238, 302)], 'line', 1.3);
  lobe.stroke([keel(244, 308)], 'line', 0.7);
  lobe.leaf(palmette({ from: [233, 0], to: 0, n: 7, long: 54, wide: 11, open: 78, drop: 0.52, curl: 44, foot: 0.12 }), { strength: 0.62 });
  const other = page(ground);
  const front = both((s) => [[...keel(247, 311, (s * step) / 2), [0, 0]]]);
  const whole = keel(244, 322);
  const behind = whole.filter((q) => !front.some((l) => within(q, l)));
  const valley = [...front[0], ...front[1]].filter((q) => q[0] > 1 && within(q, [...whole, [0, 0]])).sort((a, b) => b[1] - a[1]);
  other.fill([[...behind, ...valley]], 'wash', 0.12);
  other.stroke([behind], 'line', 1);
  other.leaf([petal({ from: [276, 0], to: 0, long: 30, wide: 9, foot: 1.1, tip: 1 })], { away: 0, strength: 0.62 });

  // The rays: a flower on a stem from each point, beads from each cusp, longest towards the words
  const flower = page(ground);
  flower.leaf([petal({ from: [2, 0], to: 0, long: 27, wide: 7.5, foot: 1, tip: 1 })], { away: 1.6, wide: 0.8, strength: 0.7 });
  flower.leaf(both((s) => [petal({ from: [0, 0], to: s * 40, long: 15, wide: 5, bend: s * 56 })]), { away: 0, tone: 'deep', strength: 0.6 });
  const rays = page(ground);
  const flowers = range(9).map((i) => {
    const a = 90 + i * step;
    const reach = 1 + 0.5 * Math.max(0, -Math.cos((a * Math.PI) / 180)) ** 3;
    const r = 308 + 18 * reach;
    const end = r + 30 + 14 * reach;
    rays.stroke([[polar(309, a), polar(r, a)], [polar(r + 30, a), polar(end, a)]], 'line', 0.9);
    [[4, 3], [11, 1.8]].forEach(([d, wide]) => rays.beads([polar(end + d, a)], wide));
    const b = a + step / 2;
    rays.stroke([[polar(323, b), polar(326 + 10 * reach, b)]], 'line', 0.9);
    [[5, 3.4], [12.5, 2.2], [18.5, 1.4]].forEach(([d, wide]) => rays.beads([polar(326 + 10 * reach + d, b)], wide));
    return `<use href='#w' transform='rotate(${f(a)})translate(${f(r)})'/>`;
  });

  const rings = page(ground);
  rings.fill([arc([0, 0], 150)], 'wash', 0.14);
  for (const [r, bead, n] of [[40, 2.4, 32], [155, 2.6, 128], [219, 2.6, 176]]) {
    rings.stroke([arc([0, 0], r - 4), arc([0, 0], r + 4)], 'line', 1, '', false);
    rings.beads(range(n).map((i) => polar(r, (360 * i) / n)), bead);
  }
  rings.leaf(range(8).map((i) => petal({ from: polar(6, i * 45), to: i * 45, long: 26, wide: 13, tip: 0.8 })), { away: 0, strength: 0.7 });
  return svg(
    [-400, -400, 400, 800],
    `<defs>${field.draw('f')}${ring.draw('r')}${other.draw('o')}${lobe.draw('l')}${flower.draw('w')}</defs>${rings.draw()}${turned('f', 8)}${turned('r', 32)}${turned('o', 16, step / 2)}${turned('l', 16)}${rays.draw()}${flowers.join('')}`,
  );
}

/** The end of the long ray, that reaches the words: it looks left. The style sheet draws the line up to it */
export function finial(ground) {
  const p = page(ground);
  p.leaf(palmette({ from: [80, 0], to: 180, n: 7, long: 46, wide: 10, open: 112, drop: 0.5, curl: 84 }), { strength: 0.6 });
  p.stroke([[[85.5, 0], [92, 0]]], 'line', 1.3);
  [[96, 5], [26, 3], [18, 2.3], [11, 1.7], [5, 1.2]].forEach(([x, wide]) => p.beads([[x, 0]], wide));
  return svg([0, -40, 100, 80], p.draw());
}
