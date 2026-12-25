/**
 * What is left of a carpet page, such as those that open the great manuscripts: rings threaded through their neighbours
 * and through a small ring at every meeting, and a flower in each. It is whole in its corner. Further in the grounds are
 * lost first, then the straps; a few flowers have come loose, lose their petals and drift on towards the words.
 */
import { arc, page, palmette, petal, polar, range, weave, wreath } from './kit.mjs';
import { f, svg } from '../tools.mjs';

const L = 150; // from ring to ring
const [BIG, SMALL] = [0.62 * L, 0.236 * L];
const [WIDE, NARROW] = [3.8, 2.9]; // half the width of their straps

/**
 * One to stand beside the words, and a low one to lie over them.
 * `reach`: how far the page goes on from its corner, to the side and down; `bow`: 2 along an ellipse, 1 along a straight line
 * `grounds`, `straps`: the patches in which these still show, [from the right, from the top, radius]
 * `flowers`: the loose ones, [x, y, size, which one, turned by, strength]
 * `petals`: [x, y, looking where, length]; `grains`, of gold: [x, y, width]
 */
const TALL = {
  size: [840, 640], reach: [620, 500], bow: 2,
  grounds: [[0, 0, 430], [280, 60, 190], [80, 330, 180]],
  straps: [[0, 0, 640], [510, 50, 220], [150, 480, 190], [410, 290, 180]],
  flowers: [[224, 360, 0.74, 2, 10, 0.95], [140, 330, 0.55, 0, 28, 0.9], [104, 236, 0.42, 3, 0, 0.85], [40, 262, 0.31, 2, 20, 0.8], [172, 116, 0.4, 3, 40, 0.85]],
  petals: [[186, 268, -160, 19], [74, 312, 150, 16], [62, 186, -52, 17], [112, 158, -120, 15], [24, 190, -100, 14], [46, 126, -70, 14], [82, 104, -150, 12], [18, 96, -40, 11], [176, 430, 130, 16]],
  grains: [[278, 424, 5], [240, 240, 5], [104, 388, 3.6], [152, 204, 4], [24, 322, 3.2], [128, 72, 3.4], [48, 70, 2.6], [84, 146, 2.6]],
};
const LOW = {
  size: [760, 340], reach: [560, 300], bow: 1.35,
  grounds: [[0, 0, 300], [260, 10, 170]],
  straps: [[0, 0, 340], [210, 20, 270], [420, 20, 200], [90, 200, 130]],
  flowers: [[244, 214, 0.62, 2, 10, 0.95], [150, 172, 0.48, 0, 28, 0.9], [92, 96, 0.38, 3, 0, 0.85], [404, 268, 0.44, 3, 30, 0.8], [34, 136, 0.28, 2, 20, 0.8]],
  petals: [[196, 232, 160, 17], [120, 36, -160, 15], [44, 52, -130, 14], [80, 184, 170, 14], [330, 288, 140, 15], [20, 88, -100, 11], [270, 262, 200, 14], [470, 306, 150, 14]],
  grains: [[186, 116, 5], [300, 248, 4], [130, 226, 3.6], [60, 22, 3], [28, 196, 3], [370, 312, 3.4], [214, 280, 3]],
};

const big = (x, y) => [x * L, y * L, BIG];
const small = (x, y) => [(x + 0.5) * L, (y + 0.5) * L, SMALL];

/** The field around a point: as far as one sees from it, inside some rings and outside others */
function field(at, inside, outside) {
  return range(180).map((i) => {
    const u = polar(1, i * 2);
    const far = [...inside.map((ring) => [ring, 1]), ...outside.map((ring) => [ring, -1])].flatMap(([[x, y, r], side]) => {
      const c = [x - at[0], y - at[1]];
      const edge = r - side * ((r === BIG ? WIDE : NARROW) + 2.4);
      const near = c[0] * u[0] + c[1] * u[1];
      const rest = edge ** 2 - (c[0] * u[1] - c[1] * u[0]) ** 2;
      return rest < 0 || (side < 0 && near < 0) ? [] : [near + side * Math.sqrt(rest)];
    });
    return polar(Math.min(...far), i * 2, at);
  });
}

const eye = (p, r) => {
  p.stroke([arc([0, 0], r)], 'line', 1, '', false);
  p.beads([[0, 0]], 5);
};
/** The flowers that take turns in the rings. The rings leave them more room at 45 degrees than straight up and across */
const FLOWERS = [
  // eight kite-shaped petals, long and short
  (p) => {
    p.leaf([...wreath(4, 45, 13, { long: 50, wide: 20, foot: 1.5, tip: 0.95 }), ...wreath(4, 0, 13, { long: 37, wide: 15, foot: 1.5, tip: 0.95 })], { strength: 0.55 });
    p.leaf(wreath(8, 22.5, 2, { long: 11, wide: 5.4, foot: 1.2, tip: 0.7 }), { away: 0, tone: 'deep', strength: 0.85 });
  },
  // four palmettes, and drops between them
  (p) => {
    p.leaf([45, 135, 225, 315].flatMap((to) => palmette({ from: polar(15, to), to, n: 5, long: 46, wide: 12, open: 86, drop: 0.46, curl: 70 })), { strength: 0.55 });
    p.leaf(wreath(4, 0, 20, { long: 28, wide: 9, foot: 1.2, tip: 1 }), { away: 0, tone: 'deep', strength: 0.75 });
    eye(p, 10);
  },
  // two rows of round petals
  (p) => {
    p.leaf(wreath(8, 22.5, 24, { long: 31, wide: 23, foot: 0.8, tip: 0.5 }), { strength: 0.5 });
    p.leaf(wreath(8, 0, 7, { long: 24, wide: 12, foot: 1, tip: 0.6 }), { away: 0, tone: 'deep', strength: 0.8 });
    p.beads([[0, 0]], 5.5);
  },
  // eight petals that whirl
  (p) => {
    p.leaf(wreath(8, 0, 15, { long: 46, wide: 17, bend: 74, foot: 0.9, tip: 0.9 }), { strength: 0.55 });
    p.leaf(wreath(8, -14, 11, { long: 17, wide: 5.4, bend: 40, foot: 1, tip: 0.8 }), { away: 0, tone: 'deep', strength: 0.85 });
    eye(p, 8);
  },
  // a strap that winds three times round the middle
  (p) => {
    const knot = weave([{ pts: range(480).map((i) => polar(35 + 15 * Math.cos((i * Math.PI) / 30), i * 2.25 + 22.5)), close: true, half: 3.3 }], { gap: 1, beads: 0.6 });
    p.stroke(knot.middles.flat(), 'leaf', 3.6, ` stroke-opacity='.8'`);
    p.stroke(knot.edges.flat(), 'line', 0.8);
    p.leaf(wreath(8, 0, 3, { long: 14, wide: 6, foot: 1.2, tip: 0.7 }), { away: 0, tone: 'deep', strength: 0.85 });
  },
];

export function carpet(ground, of = TALL) {
  const [W, H] = of.size;
  const [grounds, straps, loose] = range(3).map(() => page(ground));

  // one ring and one small one are drawn, and repeated; those around them only show where the straps pass over and under
  const around = range(16).map((i) => [(i % 4) - 1, Math.floor(i / 4) - 1]);
  const rings = [big(0, 0), small(0, 0), ...around.flatMap(([x, y]) => (x || y ? [big(x, y), small(x, y)] : []))];
  const { edges, middles } = weave(rings.map(([x, y, r]) => ({ pts: arc([x, y], r), close: true, half: r === BIG ? WIDE : NARROW })), { gap: 1.8, beads: 0.4 });
  straps.stroke([...edges[0], ...edges[1]], 'line', 1);
  straps.chain(middles[0], 5.4, 2.3);

  // the grounds: around the flower, between two rings, and in the small ring
  grounds.panel([field([0, 0], [big(0, 0)], [big(1, 0), big(-1, 0), big(0, 1), big(0, -1), small(0, 0), small(-1, 0), small(0, -1), small(-1, -1)])], 0.26, 0.6);
  for (const [x, y] of [[1, 0], [0, 1]]) {
    const at = [(x * L) / 2, (y * L) / 2];
    grounds.fill([field(at, [big(0, 0), big(x, y)], [small(0, 0), small(-y, -x)])], 'leaf', 0.28);
    grounds.leaf([90 * x, 90 * x + 180].map((to) => petal({ from: polar(3.5, to, at), to, long: 29, wide: 11, foot: 1.1, tip: 1 })), { away: 0, tone: 'deep', strength: 0.8 });
    grounds.beads([at], 3.4);
  }
  const middle = [L / 2, L / 2];
  grounds.panel([field(middle, [small(0, 0)], [big(0, 0), big(1, 0), big(0, 1), big(1, 1)])], 0.4, 0.6);
  grounds.beads([middle], 4);
  grounds.beads([45, 135, 225, 315].map((a) => polar(24.5, a, middle)), 4.4);

  const flowers = FLOWERS.map((draw, i) => {
    const p = page(ground);
    draw(p);
    return p.draw(`f${i}`);
  });
  loose.leaf(of.petals.map(([x, y, to, long]) => petal({ from: [x, y], to, long, wide: long * 0.44, bend: 24, foot: 1, tip: 0.6 })), { away: 0, strength: 0.75 });
  of.grains.forEach(([x, y, wide]) => loose.beads([[x, y]], wide, 'leaf'));

  // the net lies aslant. How far each ring is from the corner says what is left of it, and a little chance besides
  const first = [W - 92, 66];
  const step = L / Math.SQRT2;
  const cells = range(169).map((i) => [(i % 13) - 6, Math.floor(i / 13) - 6]).flatMap(([x, y]) => {
    const [u, v] = [first[0] + (x - y) * step, first[1] + (x + y) * step];
    const chance = ((Math.abs(Math.sin(x * 12.99 + y * 78.23)) * 437.5) % 1) - 0.5;
    const far = (Math.abs((W - u) / of.reach[0]) ** of.bow + Math.abs(v / of.reach[1]) ** of.bow) ** (1 / of.bow) + 0.16 * chance;
    return u < W + L && v > -L ? [{ x, y, far, flower: (((2 * x + y) % 5) + 5) % 5 }] : [];
  });
  const net = (within, id, look = () => '') => cells.filter((c) => c.far < within).map((c) => `<use href='#${id(c)}' x='${c.x * L}' y='${c.y * L}'${look(c)}/>`).join('');
  const aslant = (inside) => `<g transform='translate(${first.join(' ')})rotate(45)'>${inside}</g>`;

  const mask = (id, patches) => `<mask id='${id}' maskUnits='userSpaceOnUse' x='0' y='0' width='${W}' height='${H}'>${patches.map(([x, y, r]) => `<circle cx='${W - x}' cy='${y}' r='${r}' fill='url(#l)'/>`).join('')}</mask>`;
  const defs = [
    `<radialGradient id='l'><stop offset='.45' stop-color='#fff'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient>`,
    mask('m', of.grounds), mask('n', of.straps), grounds.draw('g'), straps.draw('s'), ...flowers,
  ].join('');
  return svg([0, 0, W, H], [
    `<defs>${defs}</defs>`,
    `<g mask='url(#m)'>${aslant(net(0.75, () => 'g'))}</g>`,
    `<g mask='url(#n)'>${aslant(net(1.15, () => 's'))}</g>`,
    aslant(net(0.92, (c) => `f${c.flower}`, (c) => (c.far > 0.6 ? ` opacity='${f(1 - (c.far - 0.6) * 1.2)}'` : ''))),
    ...of.flowers.map(([x, y, k, flower, turn, strength]) => `<use href='#f${flower}' transform='translate(${x} ${y})scale(${k})rotate(${turn})' opacity='${strength}'/>`),
    loose.draw(),
  ].join(''));
}
export const carpetLow = (ground) => carpet(ground, LOW);
