/**
 * For the smaller pieces of a page: styles/looks/pieces.css says where each one stands.
 *
 * On the covers of videos without a picture, the play button in the middle:
 *   cover-lotus     an open lotus from above, in a ring of palmettes
 *   cover-binding   a roundel on a strap from edge to edge, gold-tooled like the cover of a book
 *   cover-petals    petals lying over each other, hanging from above like a canopy
 *
 *   orn-strand      a lozenge between grains of gold,
 *   orn-twist       two threads twisted, that come to rest in one line, and
 *   orn-twig        two olive twigs: the three dividers
 *   orn-mark        the mark of a list, and orn-mark-open for a list inside another
 */
import { f, GOLD, gold, svg, beads, bezier, curves, turned, tint } from './tools.mjs';

/* ------------------------------------------------------------------ shapes */

/* A shape is a line of curves, given as its points and handles, or a closed one. It is drawn upright:
   x across, y up from its foot. */
const shape = ([start, ...rest], close) => ({ start, by: Array.from({ length: rest.length / 3 }, (_, i) => rest.slice(3 * i, 3 * i + 3).flat()), close });
/** Every point of these shapes, and every handle, put somewhere else */
const through = (put, list) => list.map(({ start, by, close }) => ({ start: put(...start), by: by.map((q) => [0, 2, 4].flatMap((i) => put(q[i], q[i + 1]))), close }));
const moved = (dx, list) => through((x, y) => [x + dx, y], list);
const both = (list) => list.flatMap((s) => [s, ...through((x, y) => [-x, y], [s])]);
/** Closed from its left half, which runs from the top down */
const whole = (half) => shape([...half, ...half.map(([x, y]) => [-x, y]).reverse().slice(1)], true);

const upright = (list) => curves(through((x, y) => [x, -y], list));
/** Laid along a circle of radius r around 0 0, its foot towards the middle */
const around = (r, list) => curves(through((x, y) => [r * Math.exp(y / r) * Math.sin(x / r), -r * Math.exp(y / r) * Math.cos(x / r)], list));

const turn = ([x, y], deg) => {
  const t = (deg * Math.PI) / 180;
  return [x * Math.cos(t) + y * Math.sin(t), y * Math.cos(t) - x * Math.sin(t)];
};
/** A round-ended lobe from a foot, turned to one side, and bent further to it */
const lobe = ([x, y], deg, long, wide, bend = 0) =>
  through(
    (a, b) => turn([a + bend * (b / long) ** 2, b], deg).map((v, i) => v + [x, y][i]),
    [shape([[0, 0], [-wide * 0.35, long * 0.45], [-wide * 1.3, long], [0, long], [wide * 1.3, long], [wide * 0.35, long * 0.45], [0, 0]], true)],
  )[0];

/* ------------------------------------------------------------------ the covers of videos */

const FINE = `stroke-width='1' stroke-opacity='.65'`;

function lotus() {
  const r = 372;
  const n = 16;
  const w = (Math.PI * r) / n; // half a palmette's width
  // each palmette stands in a loop of stem that swells to its shoulder; a bud grows where two loops meet
  const loop = both([
    shape([[-w, 0], [-w + 15, 18], [-w + 2, 38], [-w + 8, 60], [-w + 18, 94], [-15, 82], [0, 114], [-13, 91], [-w + 29, 100], [-w + 16, 60], [-w + 9, 38], [-w + 22, 18], [-w, 0]], true),
  ]);
  const palmette = [lobe([0, 20], 0, 66, 11), ...both([lobe([0, 20], 26, 62, 10.6, 2), lobe([1, 19], 51, 54, 10, 4), lobe([2, 17], 76, 44, 8.6, 6)])];
  const veins = [lobe([0, 42], 0, 36, 4.6), ...both([lobe([10, 39], 27, 34, 4.4, 1), lobe([17, 32], 53, 28, 4, 2)])];
  const curls = both([shape([[0, 20], [-5, 9], [-16, 4], [-26, 6], [-35, 8], [-34, 19], [-26, 18], [-21, 17], [-22, 11], [-26, 12]])]);
  const bud = moved(w, [whole([[0, 109], [-13, 92], [-13, 76], [0, 68]]), ...both([shape([[-2, 68], [-13, 70], [-24, 82], [-27, 97], [-17, 95], [-11, 90], [-9.4, 84]])])]);
  const stalk = moved(w, [shape([[0, 4], [0, 25], [0, 46], [0, 66]]), shape([[0, 76], [0, 82], [0, 88], [0, 94]])]);

  // the flower: eight pointed petals side by side, and the tips of eight more behind them
  const petal = (foot, wide, belly, tip) => whole([[0, tip], [-wide * 0.26, tip - 26], [-wide, belly + 30], [-wide, belly], [-wide, belly - 22], [-wide * 0.62, foot + 4], [0, foot]]);
  const from = bezier([[-46, 120], [-46, 150], [-12, 156], [0, 182]], 0.36);
  const behind = shape([from, ...[[16, 172], [6, 180], [0, 198], [-6, 180], [-16, 172]].map((p) => turn(p, -22.5)), turn([-from[0], from[1]], -45)]);
  return svg(
    [-520, -520, 1040, 1040],
    `<defs>${gold('g', 'dark')}` +
      `<g id='p'><path d='${around(r, [...palmette, ...bud])}' ${tint('dark')}/><path d='${around(r, loop)}' ${tint('dark', 0.3)}/><path d='${around(r, [...stalk, ...curls])}'/><path d='${around(r, veins)}' ${FINE}/></g>` +
      `<g id='q'><path d='${upright([petal(74, 46, 120, 182)])}' ${tint('dark', 0.08)}/><path d='${upright([petal(88, 34, 122, 166)])}M0-96V-146' ${FINE}/><path d='${upright([behind])}'/></g></defs>` +
      `<g fill='none' stroke='url(#g)' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'>${turned(n, 'p')}${turned(8, 'q')}` +
      `<g stroke='${GOLD.dark[1]}'><circle r='357'/><circle r='366'/><circle r='507'/><circle r='516'/></g><g stroke='${GOLD.dark[0]}'>${beads(348, 128, 3.4)}</g></g>`,
  );
}

/** Two lines with beads between them, the inside filled with the small tools of a bookbinder: bars laid across each other */
function binding() {
  // the edge, drawn k further in: from the top of the roundel, along its lobes and the strap, and back below
  const edge = (k) => {
    const lobed = (x, y) => [-x * (1 - k / 165), y * (1 - k / 165)];
    const arm = 57 - k;
    const upper = [
      lobed(0, 172), lobed(32, 172), lobed(56, 160), lobed(57, 139),
      lobed(88, 166), lobed(166, 88), [k * 0.2 - 139, arm],
      [-300, arm], [-500, arm], [-700, arm],
      [-700, arm], [-700, 0], [-700, 0],
    ];
    return upright([whole([...upper, ...upper.map(([x, y]) => [x, -y]).reverse().slice(1)])]);
  };
  const ring = 'M88 0A88 88 0 1 0-88 0A88 88 0 1 0 88 0Z';
  return svg(
    [-512, -240, 1024, 480],
    `<defs>${gold('g', 'dark')}<pattern id='t' width='28' height='28' patternUnits='userSpaceOnUse' patternTransform='rotate(45)' stroke-linecap='round'>` +
      `<path d='M4 2V12M10 2V12M18 16V26M24 16V26M16 4H26M16 10H26M2 18H12M2 24H12' stroke='${GOLD.dark[1]}' stroke-width='1.3'/>` +
      `<path d='M0 0h0M14 0h0M28 0h0M0 14h0M14 14h0M28 14h0M0 28h0M14 28h0M28 28h0' stroke='${GOLD.dark[0]}' stroke-width='3'/></pattern></defs>` +
      `<g fill='none' stroke='url(#g)' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'><path d='${edge(16)}${ring}' fill='url(#t)' fill-rule='evenodd' stroke='none' opacity='.6'/>` +
      `<path d='${edge(0)}'/><path d='${edge(16)}'/><path d='${edge(8)}' stroke-width='3' stroke-dasharray='0 9'/><path d='${ring}'/><circle r='80'/></g>`,
  );
}

/* Petals over each other: the upper edge of each is the lower edge of the two that lie over it */
const [R, STEP] = [44, 50];
const under = (k) => [[-R * k, 0], [-R * k, -0.52 * STEP * k], [-0.42 * R * k, -0.74 * STEP * k], [0, -STEP * k]];
const over = (k) => [[0, STEP * k], [0, 0.48 * STEP * k], [-0.58 * R * k, 0.26 * STEP * k], [-R * k, 0]];
const EVEN = `vector-effect='non-scaling-stroke'`;   // as fine at any size
/** `rest` says how many rows still follow below the petal in this row at x: the last ones thin out */
function petals(ground, [x0, y0, w, h], rest) {
  const bud = through((x, y) => [x, 24 - y], [lobe([0, 0], 0, 44, 6.4), ...both([lobe([0, 1], 30, 33, 5.6, 3)])]);
  const all = [];
  for (let row = 0; row * STEP < h; row++)
    for (let x = (Math.floor(x0 / R / 2) * 2 + (row % 2)) * R; x < x0 + w + R; x += 2 * R) {
      const more = rest(x, row);
      const o = Math.min(1, 0.2 + more * 0.3);
      if (more >= 0) all.push(`<use href='#${more < 1 ? 'c' : 'a'}' x='${f(x)}' y='${f(row * STEP + y0)}'${o < 1 ? ` opacity='${o.toFixed(2)}'` : ''}/>`);
    }
  return svg(
    [x0, y0, w, h],
    `<defs><path id='c' d='${upright(both([shape(under(1))]))}' ${EVEN}/>` +
      `<g id='a'><path d='${upright([whole([...over(0.8), ...under(0.8).slice(1)])])}' ${tint(ground, 0.1)} ${FINE} ${EVEN}/><path d='${upright(bud)}' ${tint(ground, 0.22)} stroke-width='1' ${EVEN}/><use href='#c'/></g></defs>` +
      `<g fill='none' stroke='${GOLD[ground][1]}' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'>${all.join('')}</g>`,
  );
}

/* ------------------------------------------------------------------ dividers, and the marks of lists */

/** A small divider, 120 wide and 22 high, in its own gold */
const divider = (ground, body, ends = '') =>
  svg([-60, -11, 120, 22], `<defs>${ends || gold('g', ground)}</defs><g fill='none' stroke='url(#g)' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'>${body}</g>`, 120, 22);

const LOZENGE = `<path d='M0-3.8L3 0 0 3.8-3 0Z' fill='url(#g)' stroke='none'/>`;

/** The grains grow finer, and closer, towards both ends */
const strand = (ground) => {
  const half = Array.from({ length: 8 }, (_, i) => `<circle cx='${f(9 + 7.6 * i - 0.32 * i * i)}' r='${(2 * 0.82 ** i).toFixed(2)}'/>`).join('');
  return divider(ground, `<g id='h' fill='url(#g)' stroke='none'>${half}</g><use href='#h' transform='scale(-1 1)'/>${LOZENGE}`);
};

/** Two threads around each other, in five loops. One is drawn, broken where it passes under; the other is the same turned round */
function twist(ground) {
  const [LOOP, GAP] = [8, 2.1]; // half a loop, and half the break in the lower thread
  const heights = [3, 5.2, 6.8, 5.2, 3];
  const points = [[-60, 0, 0], [-40, 0, 0], ...heights.flatMap((h, i) => [[-32 + 16 * i, i % 2 ? h : -h, 0], [-24 + 16 * i, 0, i === 4 ? 0 : ((i % 2 ? -1 : 1) * (h + heights[i + 1])) / 3.4]])];
  const parts = points.slice(1).map(([x, y, up], i) => {
    const [px, py, pup] = points[i];
    const h = (x - px) * (x - px > LOOP ? 0.33 : 0.36);
    return [[px, py], [px + h, py + pup], [x - h, y - up], [x, y]];
  });
  const long = parts.map((p) => Array.from({ length: 24 }, (_, i) => Math.hypot(...[0, 1].map((k) => bezier(p, (i + 1) / 24)[k] - bezier(p, i / 24)[k]))).reduce((a, b) => a + b));
  const to = (n) => long.slice(0, n).reduce((a, b) => a + b, 0);
  const under = [3, 7, 11].map(to); // along the thread, as far as the second, fourth and last crossing
  const breaks = [under[0] - GAP, 2 * GAP, under[1] - under[0] - 2 * GAP, 2 * GAP, under[2] - under[1] - 3 * GAP, 99];
  const [light, middle, deep] = GOLD[ground];
  const stops = [[0, middle, 0], [0.2, middle], [0.38, light], [0.5, deep], [0.62, light], [0.8, middle], [1, middle, 0]];
  return divider(
    ground,
    `<path id='t' stroke-linecap='butt' stroke-width='1.3' stroke-dasharray='${breaks.map((n) => n.toFixed(1)).join(' ')}' d='${curves([{ start: parts[0][0], by: parts.map(([, ...q]) => q.flat()) }])}'/><use href='#t' transform='rotate(180)'/>`,
    `<linearGradient id='g' gradientUnits='userSpaceOnUse' x1='-60' x2='60'>${stops.map(([at, c, o]) => `<stop offset='${at}' stop-color='${c}'${o === 0 ? " stop-opacity='0'" : ''}/>`).join('')}</linearGradient>`,
  );
}

/** Olive twigs, to the right and to the left: every other leaf shows its pale side, and there are two olives to each */
function twig(ground) {
  const stem = [[6, 0], [22, -5], [38, 5], [54, 0]];
  const leaf = (t, side, long, wide) => {
    const [[x, y], [x1, y1]] = [bezier(stem, t), bezier(stem, t + 0.01)];
    const a = Math.atan2(y1 - y, x1 - x) + side * 0.62;
    const at = (u, v) => [x + long * u * Math.cos(a) - v * Math.sin(a), y + long * u * Math.sin(a) + v * Math.cos(a)];
    const bend = -side * 1.3; // its tip turns back along the stem
    return { start: at(0, 0), by: [[...at(0.3, -wide), ...at(0.7, -wide + bend / 2), ...at(1, bend)], [...at(0.7, wide + bend / 2), ...at(0.3, wide), ...at(0, 0)]], close: true };
  };
  const leaves = [[0.1, -1, 13, 2.9], [0.24, 1, 13, 2.9], [0.42, -1, 12, 2.7], [0.57, 1, 11, 2.5], [0.74, -1, 10, 2.2], [0.86, 1, 8, 1.9], [0.99, 0, 7, 1.6]].map((l) => leaf(...l));
  const half =
    `<path d='${curves([{ start: stem[0], by: [stem.slice(1).flat()] }])}' stroke-width='1'/>` +
    `<path d='${curves(leaves.filter((_, i) => i % 2 === 0))}' fill='url(#g)' stroke='none'/><path d='${curves(leaves.filter((_, i) => i % 2))}' ${tint(ground, 0.18)} stroke-width='.9'/>` +
    `<path d='M13.7-1.4l-1 3.6M37.7 1l1.6-3.6' stroke-width='.8'/><path d='M12.4 3.6h0M39.8-3.6h0' stroke-width='3.6'/>`;
  return divider(ground, `<g id='h'>${half}</g><use href='#h' transform='scale(-1 1)'/>${LOZENGE}`);
}
const mark = (paint) => svg([0, 0, 8, 10], `<path d='M4 .8L7.2 5 4 9.2.8 5Z' ${paint}/>`, 8, 10);

export const variables = {
  'orn-strand': strand('ivory'),
  'orn-strand-dark': strand('dark'),
  'orn-twist': twist('ivory'),
  'orn-twist-dark': twist('dark'),
  'orn-twig': twig('ivory'),
  'orn-twig-dark': twig('dark'),
  'orn-mark': mark(`fill='#b8923c'`),
  'orn-mark-open': mark(`fill='none' stroke='#b8923c'`),
};
export const files = {
  'cover-lotus': lotus(),
  'cover-binding': binding(),
  'cover-petals': petals('dark', [-640, -300, 1280, 600], (x, row) => 1.7 + 7.2 * (Math.abs(x) / 640) ** 1.7 - row),
};
