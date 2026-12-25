/**
 * The growth rings of a great trunk, seen from its cut end and running out at the left edge of the window:
 * wide years and narrow ones, uneven as wood is, and here and there a ring that carries the ornament of
 * its age. A thread leads from the heart out to the words, with a bead on each of those rings. For
 * "Our roots" on the page about Taqreeb.
 */
import { svg, line, GOLD } from '../tools.mjs';
import { RAD, at, sheen, dots, path, ring, behind } from './lines.mjs';
import { beads, bent, lozenges, petals, twist, vine } from './bands.mjs';

/** The years whose ring is an ornament */
const AGES = { 10: beads, 20: lozenges, 31: vine, 43: twist, 54: petals };

export function trunk(ground, box, heart, years) {
  const [x0] = box;
  const ages = Object.keys(AGES).map(Number);
  const width = (n) => AGES[n]?.wide ?? 5.4 + 2.5 * Math.sin(n * 0.83) + 1.5 * Math.sin(n * 2.1 + 1);
  // more wood on the right, and the older the tree, the deeper its folds
  const folds = (a, n) => 0.5 * Math.sin((3 * a + 40 + n) * RAD) + 0.4 * Math.sin((5 * a + 160 - n) * RAD) + 0.3 * Math.sin((8 * a + 20) * RAD);
  const share = (a, n) => 1 + 0.1 * Math.cos((a - 25) * RAD) + ((0.32 * n) / years) * folds(a, n);
  // every ring goes round from its left end, which is beyond the window's edge
  const turns = Array.from({ length: 361 }, (_, i) => 180 + i);
  const radius = turns.map(() => 7);
  const rings = [turns.map((a, i) => at(radius[i], a, heart))];
  for (let n = 1; n <= years; n++) {
    turns.forEach((a, i) => (radius[i] += width(n) * share(a, n)));
    rings.push(turns.map((a, i) => at(radius[i], a, heart)));
  }
  const inside = ([x]) => x > x0 - 12;
  const seen = (l) => l.slice(l.findIndex(inside), l.findLastIndex(inside) + 1);
  const between = (n, t) => rings[n].map(([x, y], i) => { const [p, q] = rings[n - 1][i]; return [p + (x - p) * t, q + (y - q) * t]; });
  const drawn = (l) => path(seen(l), 12);

  const [fine, strong, pores] = [[], [], []];
  for (let n = 4; n <= years; n++) {
    (AGES[n] || AGES[n + 1] || n % 8 === 5 ? strong : fine).push(drawn(rings[n]));
    if (!AGES[n] && width(n) > 7.2) pores.push(drawn(between(n, 0.45)));
  }
  const filled = ages.map((n) => drawn(rings[n]) + path(seen(rings[n - 1]).reverse(), 12).replace('M', 'L') + 'z').join('');
  const ornaments = ages.flatMap((n) => AGES[n].draw(seen(between(n, 0.5))));

  const level = 171; // where in a ring the thread crosses it: on the right, a little above the heart
  const marks = ages.map((n) => between(n, 0.5)[level]);
  const last = rings[years][level];
  const end = [last[0] + 62, last[1] + (62 * (last[1] - heart[1])) / (last[0] - heart[0])];
  const halo = marks.map((p) => ring(9.5, p)).join('');
  const flower = Array.from({ length: 8 }, (_, i) => bent([...heart, 45 * i + 13], [[7, 0], [11, -5], [16, -4], [21, 0], [16, 4], [11, 5], [7, 0]])).join('');
  return svg(
    box,
    `<defs>${sheen('g', ground, box)}</defs><g fill='none' stroke='url(#g)' stroke-linecap='round' stroke-linejoin='round'>` +
      behind(
        'b',
        halo,
        `<path d='${filled}' fill='${GOLD[ground][1]}' fill-opacity='.13' stroke='none'/>` +
          `<path d='${fine.join('')}' stroke-width='.8'/><path d='${strong.join('')}' stroke-width='1.25'/><path d='${pores.join('')}' stroke-width='1.9' stroke-dasharray='0 6.5'/>` +
          ornaments.map(([d, w, dash]) => `<path d='${d}' stroke-width='${w}'${dash ? ` stroke-dasharray='${dash}'` : ''}/>`).join('') +
          `<path d='${line([heart, end])}' stroke-width='1.1'/>`,
      ) +
      `<path d='${halo}' stroke-width='1.1'/><path d='${flower}' fill='${GOLD[ground][1]}' fill-opacity='.2'/><path d='${dots([heart, ...marks, end])}' stroke-width='9'/></g>`,
  );
}
