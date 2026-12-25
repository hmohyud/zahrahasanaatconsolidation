/**
 * Circles that spread from several places, each family in a line of its own; where two of them cross, a
 * pattern comes about that neither has alone, with a bead on every crossing. For the 2016 conference,
 * which "brought together many different narratives".
 */
import { f, svg, GOLD } from '../tools.mjs';
import { apart, at, dots, ring } from './lines.mjs';

/** Where two circles [x, y, r] cross */
function crossings([ax, ay, ar], [bx, by, br]) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d >= ar + br || d <= Math.abs(ar - br)) return [];
  const a = (ar * ar - br * br + d * d) / (2 * d);
  const h = Math.sqrt(ar * ar - a * a);
  const [ux, uy] = [(bx - ax) / d, (by - ay) / d];
  return [1, -1].map((k) => [ax + ux * a - k * uy * h, ay + uy * a + k * ux * h]);
}

const flower = (centre, petals, r) =>
  Array.from({ length: petals }, (_, i) => {
    const [turn, wide] = [(360 * i) / petals - 90, 150 / petals];
    const [p, q, s, t] = [at(r * 0.28, turn, centre), at(r * 0.66, turn - wide, centre), at(r, turn, centre), at(r * 0.66, turn + wide, centre)].map((c) => c.map(f).join(' '));
    return `M${p}Q${q} ${s}Q${t} ${p}`;
  }).join('');

/**
 * A family: its middle, the space between its circles, how many there are, its kind of line [width, dashes]
 * and how many petals the flower in its middle has
 */
export function circles(ground, box, families) {
  const [light, middle] = GOLD[ground];
  const all = families.map((family, i) => ({
    ...family, id: `f${i}`, reach: family.space * family.count,
    rings: Array.from({ length: family.count }, (_, n) => [...family.centre, family.space * (n + 1)]),
  }));
  const path = (rings) => rings.map(([x, y, r]) => ring(r, [x, y])).join('');
  const pairs = all.flatMap((a, i) => all.slice(i + 1).filter((b) => apart(a.centre, b.centre) < a.reach + b.reach).map((b) => [a, b]));
  const [x0, y0, w, h] = box;
  const inside = ([x, y]) => x > x0 && x < x0 + w && y > y0 && y < y0 + h;
  return svg(
    box,
    `<defs>${all.map(({ id, centre: [x, y], reach }) => `<radialGradient id='${id}' gradientUnits='userSpaceOnUse' cx='${f(x)}' cy='${f(y)}' r='${f(reach)}'><stop offset='0' stop-color='${light}'/><stop offset='.5' stop-color='${middle}' stop-opacity='.9'/><stop offset='1' stop-color='${middle}' stop-opacity='.12'/></radialGradient><clipPath id='c${id}'><path d='${ring(reach, [x, y])}'/></clipPath>`).join('')}</defs>` +
      pairs.map(([a, b]) => `<g clip-path='url(#c${a.id})'><path clip-path='url(#c${b.id})' d='${path([...a.rings, ...b.rings])}' fill='${middle}' fill-opacity='.17' fill-rule='evenodd'/></g>`).join('') +
      `<g fill='none' stroke-linecap='round'>` +
      all.map(({ id, rings, line: [width, dash], centre, petals, space }) => `<path d='${path(rings)}' stroke='url(#${id})' stroke-width='${width}'${dash ? ` stroke-dasharray='${dash}'` : ''}/><path d='${flower(centre, petals, space * 0.78)}' stroke='${light}' fill='${light}' fill-opacity='.2'/>`).join('') +
      `<path d='${dots(pairs.flatMap(([a, b]) => a.rings.flatMap((p) => b.rings.flatMap((q) => crossings(p, q)))).filter(inside))}' stroke='${light}' stroke-width='3'/></g>`,
  );
}
