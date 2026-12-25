/**
 * A cypress between flowering plants, as weavers, potters and carvers of the Islamic world have long drawn it:
 * one clear outline, filled with a pattern. Its root runs under the ground as a wave, to the left, and sends up
 * smaller and smaller plants towards the words, the last of them a sprout.
 */
import { f, curves, turned } from '../tools.mjs';
import { sheet, thicker, PAPER, tone, placed, xy, path, moved, mirror, backwards, fit, ruler, beadsOn } from './lib.mjs';
import { leafOn } from './leaves.mjs';

const AXIS = 428; // of the cypress
const GROUND = 344;

/* ---- the cypress: rows of leaves, each a small keel arch ---- */
const TALL = 296;
const WIDE = 46; // half of it
const right = [[[4, 0], [28, -5], [WIDE, -40], [WIDE, -90]], [[WIDE, -90], [WIDE, -158], [14, -212], [0, -TALL]]]; // its right side, from the foot up
const edge = ruler(right, 200);
const shape = `${path([...moved(right, mirror), ...backwards(right)])}Z`;
// the same outline further out, ending in a finer point, and a chain of beads between the two
const GAP = 6.4;
const rim = fit((s) => edge.put(s, -GAP), 1, edge.total * 0.9, 4);
const end = rim[3][3];
rim.push([end, [end[0] * 0.62, end[1] - 16], [end[0] * 0.2, -TALL - 10], [0, -TALL - 27]]);
const chain = fit((s) => edge.put(s, -GAP / 2), 4, edge.total * 0.97, 4);
const beads = [chain, moved(chain, mirror)].map((side) => beadsOn(path(side), 47, 2.1)).join('');

const row = (id, xs, fill, veins = true) => {
  const each = (d) => xs.map((x) => placed(d, x, -9 * (x / 50) ** 2)).join(''); // a row hangs a little in the middle
  return (
    `<g id='${id}'><path d='${each('M-10 0C-10.6-11-7.4-17.5-4-23.5C-2.4-26.4-.8-28.6 0-32C.8-28.6 2.4-26.4 4-23.5C7.4-17.5 10.6-11 10 0')}' ${fill}/>` +
    `${veins ? `<path d='${each('M0 0V-24M0-8C-3-11-4.4-14-4.6-17.5M0-8C3-11 4.4-14 4.6-17.5')}' stroke-width='.75'/>` : ''}</g>`
  );
};
/** Half its width, this high above the foot */
const widthAt = (high) => {
  let [lo, hi] = [0, edge.total];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (-edge.put(m)[1] < high) lo = m;
    else hi = m;
  }
  return edge.put(lo)[0];
};
const rows = []; // the lower ones come last, over the upper ones
for (let up = -13, i = 0; up < TALL - 32; i++) {
  const k = 0.6 + (0.36 * widthAt(Math.max(0, up + 14))) / WIDE;
  rows.unshift(`<use href='#${i % 2 ? 'b' : 'a'}' transform='translate(0 ${f(-up)})scale(${k.toFixed(2)})'/>`);
  up += 17.6 * k;
}
/** `size` as large as beside the words, on the ground at x; a `plain` one has a single outline */
const cypress = (x = AXIS, size = 1, plain = false) =>
  `<g transform='translate(${x} ${f(GROUND - 15 * size)})${size === 1 ? '' : `scale(${size})`}'><path d='M-4.4 0V15M4.4 0V15'/><path d='M-1.4 0V15M1.6 0V15' stroke-width='.8'/><path d='${shape}' ${PAPER}/>` +
  `<g clip-path='url(#c)' stroke-width='1.1'>${rows.join('')}</g><path d='${shape}' stroke-width='1.1'/>${plain ? '' : `<path d='${path(rim)}${path(moved(rim, mirror))}'/>${beads}`}</g>`;

/* ---- the plants ---- */
const drawn = (leaf) => `<path d='${curves([leaf.edge])}' ${tone()}/><path d='${curves([leaf.veins[0]])}' stroke-width='.7'/>`;
// flowers, standing on 0,0: F a lily, B a bud, R a rosette
const flowers =
  `<g id='q'>${drawn(leafOn([[[0.8, -1], [2.4, -12], [7, -20], [18.5, -24]]], 1, 0.86))}</g>` +
  `<g id='F'><path d='M1 0C6-6.6 12.6-6.4 17 1.6C11 .4 6 4.6 1 0ZM-1 0C-6-6.6-12.6-6.4-17 1.6C-11 .4-6 4.6-1 0Z' ${PAPER}/><use href='#q'/><use href='#q' transform='scale(-1 1)'/><path d='M0 0C-6-9-5.6-20 0-31C5.6-20 6-9 0 0Z' ${tone()}/><path d='M0-5V-20' stroke-width='.7'/><circle r='3' ${PAPER}/></g>` +
  `<g id='B'><path d='M0 0C-6.4-7-5.8-17 0-26C5.8-17 6.4-7 0 0Z' ${tone()}/><path d='M0-5V-17' stroke-width='.7'/><path d='M0 1C-6-1-9-7-8.6-14C-5-11-1.6-7 0 1ZM0 1C6-1 9-7 8.6-14C5-11 1.6-7 0 1Z' ${PAPER}/></g>` +
  `<path id='o' d='M0-3.4C-5-6.6-5-11.8 0-15C5-11.8 5-6.6 0-3.4Z' ${tone()}/><g id='R'>${turned(8, 'o')}<circle r='3.6' ${PAPER}/><circle r='1.2' fill='#fff' stroke='none'/></g>`;
/** A flower at the end of a stem */
const head = (id, stem, size) => {
  const { total, find } = ruler(stem);
  const { p, d } = find(total);
  return `<use href='#${id}' transform='translate(${p.map(f).join(' ')})rotate(${f((Math.atan2(d[0], -d[1]) * 180) / Math.PI)})scale(${size})'/>`;
};
/** A plant `high` above its root, leaning to the left (`lean` -1) or the right: a stem with two leaves at its
 *  foot and a smaller `pair` further up, a flower, and a `bud` of that size on a branch */
function plant(x, high, flower, size, { lean = -1, bud = 0, pair = true } = {}) {
  const grown = (curve) => moved(curve, ([a, b]) => [lean * a * high, -b * high]); // its curves are drawn 1 high
  const stem = grown([[[0, 0], [-0.06, 0.3], [0, 0.62], [0.16, 0.8]], [[0.16, 0.8], [0.22, 0.87], [0.25, 0.93], [0.26, 1]]]);
  const twig = grown([[[-0.012, 0.36], [-0.06, 0.52], [-0.14, 0.62], [-0.17, 0.8]]]);
  const upper = [leafOn(grown([[[0.012, 0.47], [0.05, 0.6], [0.14, 0.66], [0.27, 0.6]]]), -lean, 0.7), leafOn(grown([[[0.05, 0.62], [0.03, 0.72], [-0.02, 0.8], [-0.12, 0.8]]]), lean, 0.7)];
  const lower = [leafOn(grown([[[0, 0.01], [-0.05, 0.2], [-0.13, 0.38], [-0.34, 0.3]]]), lean, 0.62), leafOn(grown([[[0, 0.01], [0.04, 0.26], [0.16, 0.5], [0.46, 0.4]]]), -lean, 0.62)];
  return (
    `<g transform='translate(${x} ${GROUND + 6})'>${bud ? `<path d='${path(twig)}' stroke-width='1.1'/>${head('B', twig, bud)}` : ''}` +
    `${[...(pair ? upper : []), ...lower].map(drawn).join('')}<path d='${path(stem)}' stroke-width='1.3'/>` +
    `${flower ? head(flower, stem, size) : `<circle cx='${f(stem[1][3][0])}' cy='${f(-high)}' r='1.8' fill='#fff' stroke='none'/>`}</g>`
  );
}

/* ---- the root: a wave with a plant on every crest; a curl fills every hollow and ends in a bead ---- */
const CREST = GROUND + 8;
const wave = (points) =>
  points.slice(1).map((b, i) => {
    const a = points[i];
    const reach = (b[0] - a[0]) * 0.46;
    return [a, [a[0] + reach, a[1]], [b[0] - reach, b[1]], b];
  });
const TRUNK = 4.4; // half of it
/** Where the root turns: a hollow as [x, y], a crest by its x alone */
const turns = (...list) => list.map((at) => (typeof at === 'number' ? [at, CREST] : at));
/** It leaves the root at a turn, goes on to the left (`way` -1) or the right and winds up (`up` 1) or down */
const curl = ([x, y], size, up, way = -1) =>
  fit((t) => {
    const r = size * Math.exp(-0.2 * t);
    return [x + way * r * Math.sin(t), y - up * (size - r * Math.cos(t))];
  }, 0, 2.35 * Math.PI, 5);
/** The root of the cypress: its turns to the left and to the right, a hollow first, and how large the curls on
 *  the left are */
function root(left, right, sizes) {
  const roots = [
    [[[AXIS - TRUNK, GROUND], [AXIS - TRUNK, GROUND + 26], [404, 384], left[0]], ...wave(left)],
    [[[AXIS + TRUNK, GROUND], [AXIS + TRUNK, GROUND + 26], [452, 382], right[0]], ...wave(right)],
  ];
  const curls = [...sizes.map((size, i) => curl(left[i], size, i % 2 ? -1 : 1)), curl(right[0], 14, 1, 1)];
  return (
    `<path d='${roots.map((r) => path(r)).join('')}' stroke-width='1.3'/><path d='${curls.map((c) => path(c)).join('')}M${AXIS} ${GROUND + 1}V${GROUND + 34}' stroke-width='1.1'/>` +
    `<path d='${curls.map((c) => `M${xy(c[4][3])}h0`).join('')}M${AXIS} ${GROUND + 37}h0' stroke-width='3.4' stroke-linecap='round'/>`
  );
}
const ground = (from, to) => `<path d='M${from} ${GROUND}H${AXIS - TRUNK}M${AXIS + TRUNK} ${GROUND}H${to}' stroke-width='.8'/>`;

const outline = `<clipPath id='c'><path d='${shape}'/></clipPath>`;

/* ---- beside a page's opening words ---- */
export default sheet(
  [0, 0, 560, 400],
  row('a', [-40, -20, 0, 20, 40], tone(0.18)) + row('b', [-50, -30, -10, 10, 30, 50], PAPER) + outline + flowers,
  ground(0, 560) +
    root(turns([366, 384], 306, [252, 378], 206, [167, 373], 134, [106, 368], 82, [60, 363], [40, CREST + 1], [24, 359]), turns([478, 382], 520, [556, 374]), [15.5, 12.5, 12.5, 10, 10, 7.8, 7.6, 5.8, 5.2]) +
    plant(520, 100, 'B', 0.9, { lean: 1 }) + cypress() + plant(306, 160, 'F', 1.1, { bud: 0.8 }) + plant(206, 112, 'R', 0.95) + plant(134, 70, 'B', 0.7, { pair: false }) + plant(82, 36, '', 1, { pair: false }),
  { x: [[0, 0], [0.12, 0.5], [0.34, 1], [0.9, 1], [1, 0]] },
);

/* ---- behind a page's title: a second cypress at the edge, and a longer root, under the words ---- */
const under = turns(
  [372, 384], 314, [264, 380], 220, [181, 376], 147, [115, 372], 86, [59, 368], 34, [11, 365], -10, [-30, 363], -48,
  [-66, 361], -82, [-98, 360], -112, [-127, 359], -141, [-155, 358], -168, [-182, 357],
);
const away = turns([478, 382], 520, [566, 378], 600); // to the right
const sprout = (x, high) => plant(x, high, '', 1, { pair: false });
const meadow =
  plant(314, 178, 'F', 1.16, { bud: 0.86 }) + plant(220, 126, 'R', 1.02) + plant(147, 86, 'B', 0.8) + plant(86, 58, 'B', 0.58, { pair: false }) +
  sprout(34, 42) + sprout(-10, 32) + sprout(-48, 25) + sprout(-82, 19) + sprout(-112, 15) + sprout(-141, 12);
export const header = sheet(
  [-184, -28, 760, 420],
  row('a', [-40, -20, 0, 20, 40], tone(0.3)) + row('b', [-50, -30, -10, 10, 30, 50], PAPER) + outline + flowers,
  ground(-184, 576) + root(under, away, [15.5, 13, 13, 11, 11, 9, 8.8, 7.2, 7, 5.6, 5.4, 4.4, 4.2]) + cypress(522, 0.7) + cypress(AXIS, 1.06) + meadow,
  { ground: 'dark', light: 0.74, weight: 1.5, x: [[0, 0], [0.24, 0.55], [0.5, 1]] },
);

/* ---- the same on a phone, along the foot: thicker lines, and the leaves of the cypress plain ---- */
export const small = sheet(
  [-475, 46, 1051, 345],
  thicker(row('a', [-40, -20, 0, 20, 40], tone(0.34), false) + row('b', [-50, -30, -10, 10, 30, 50], PAPER, false) + flowers, 1.9) + outline,
  thicker(ground(-184, 576) + root(under, away, [15.5, 13, 13, 11, 11, 9]) + cypress(516, 0.58, true) + cypress(AXIS, 0.88, true) + meadow, 1.9),
  { ground: 'dark', light: 0.86, weight: 2.7, x: [[0.26, 0], [0.62, 1]] },
);
