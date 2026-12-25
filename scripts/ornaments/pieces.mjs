/**
 * For the smaller pieces of a page: styles/looks/pieces.css says where each one stands.
 *
 *   cover-light     the cover of a film without a photo: a lantern throws its light into the dark, as the first films were shown
 *
 *   orn-strand      a lozenge between grains of gold,
 *   orn-twist       two threads twisted, that come to rest in one line, and
 *   orn-twig        two olive twigs: the three dividers
 *   orn-mark        the mark of a list, and orn-mark-open for a list inside another
 */
import { rosette } from './girih.mjs';
import { at, f, GOLD, gold, svg, beads, bezier, curves, line, turned, tint } from './tools.mjs';

/* ------------------------------------------------------------------ the cover of a film */

/**
 * A pierced lantern, cut by the edge of the dark room it stands in. From every opening a beam goes out, and between the
 * beams the light falls in rows of stars and grains, fainter the farther they are. The play button in the middle keeps
 * its room, on a phone and in a low wide cover, and so does a title at the foot. A film as wide as 16 to 9 ends at 720;
 * the beams go on until they have faded, for one that is higher.
 */
function light() {
  const [bright, middle, deep] = GOLD.dark;
  const [W, FOOT, H, FAR] = [1280, 720, 1240, 1080];
  const [y0, r0, n] = [236, 306, 24]; // where it hangs on the edge, its size, and its openings
  const isFree = ([x, y]) => x > 0 && x < W && y > 6 && Math.abs(y - FOOT) > 6 && Math.hypot(x - 640, y - 360) > 138 && Math.hypot(x - 768, y - 360) > 96 && (y < 590 || y > FOOT || Math.abs(x - 680) > 330);
  const reach = (deg) => FAR * (0.3 + 0.7 * Math.max(0, Math.cos(((deg - 11) * Math.PI) / 180)) ** 2.4);

  const rows = [];
  for (let r = r0 + 34, i = 0; r < FAR; r *= 1.115, i++) {
    const points = Array.from({ length: 2 * n }, (_, k) => (180 / n) * (k + (i % 2) / 2)).filter((deg) => r < reach(deg) && isFree(at(r, deg, 0, y0)));
    const size = f(3.4 * (r / r0) ** 0.55);
    const faint = Math.max(0.12, 1 - 1.05 * ((r - r0) / (FAR - r0)) ** 0.62);
    rows.push(`<g opacity='${f(faint)}'>${points.map((deg) => `<use href='#${i % 3 ? 'n' : 's'}' transform='translate(${at(r, deg, 0, y0).map(f).join(' ')})rotate(${f(deg)})scale(${size})'/>`).join('')}</g>`);
  }
  const beams = Array.from({ length: n }, (_, k) => (360 / n) * k)
    .filter((deg) => Math.cos((deg * Math.PI) / 180) > -0.01)
    .map((deg) => line([at(r0, deg - 1.6), at(FAR, deg - 2.9), at(FAR, deg + 2.9), at(r0, deg + 1.6)], true));
  const star = Array.from({ length: 16 }, (_, i) => at(i % 2 ? 1 : 1.75, 22.5 * i).map((v) => v.toFixed(2)).join(' ')).join('L');
  /** An opening like a drop, its point outwards */
  const hole = (from, to, wide) => {
    const [a, b] = [0.2, 0.55].map((t) => f(from + (to - from) * t));
    return `M${from} 0C${a}-${wide} ${b}-${wide} ${to} 0C${b} ${wide} ${a} ${wide} ${from} 0Z`;
  };
  const ramp = (id, where, stops) => `<${where} gradientUnits='userSpaceOnUse' id='${id}'>${stops.map(([t, c, o = 1]) => `<stop offset='${+t.toFixed(3)}' stop-color='${c}'${o < 1 ? ` stop-opacity='${o}'` : ''}/>`).join('')}</${where.split(' ')[0]}>`;
  return svg(
    [0, 0, W, H],
    `<defs>${gold('g', 'dark')}${ramp('o', "linearGradient x1='222' x2='292'", [[0, deep], [1, bright]])}${ramp('b', "radialGradient cx='0' cy='0' r='1000'", [[r0 / 1000, bright, 0.22], [0.6, bright, 0.06], [1, bright, 0]])}` +
      `<path id='s' d='M${star}Z' fill='${bright}'/><path id='n' d='M-2 0Q0-1 2 0Q0 1-2 0Z' fill='${bright}'/><path id='p' d='${hole(222, 278, 19)}'/><path id='q' d='${hole(280, 296, 5)}'/></defs>` +
      `<path d='${beams.join('')}' fill='url(#b)' transform='translate(0 ${y0})'/>${rows.join('')}` +
      `<g transform='translate(0 ${y0})' fill='none' stroke='url(#g)' stroke-width='1.8' stroke-linejoin='round'><circle r='${r0}' fill='#000' fill-opacity='.3' stroke-width='3'/><circle r='${r0 - 6}'/>` +
      `<g fill='url(#o)' stroke='none'>${turned(n, 'p')}${turned(n, 'q', 180 / n)}</g><circle r='214'/><circle r='200'/><g stroke='${bright}'>${beads(207, 96, 4.6)}</g>` +
      `<g fill='${middle}'>${rosette({ n: 12, r: 122, rim: 190, width: 11, line: 2 }).replaceAll('#000', middle)}</g></g>`,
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
export const files = { 'cover-light': light() };
