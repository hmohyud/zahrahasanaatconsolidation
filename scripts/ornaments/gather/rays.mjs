/**
 * Rays of light brought together by a ball of glass filled with water, as Ibn al-Haytham worked them out
 * in Cairo for his Optics: each comes in as a line of its own kind, stays what it is on the way through,
 * and all arrive in one place, beside the words. For "What Taqreeb means" (to bring closer).
 *
 * The path of every ray is reckoned: it bends where it enters the ball and where it leaves it. The rays
 * run on to the right as far as the window goes.
 */
import { f, svg, line, ngon, GOLD } from '../tools.mjs';
import { at, sheen, dots, ring } from './lines.mjs';

const WATER = 1.333; // how much slower light is in it than in air

/** A direction after passing into another stuff. `normal` stands on the surface, against the light */
function bend([x, y], [nx, ny], ratio) {
  const c = -(x * nx + y * ny);
  const k = ratio * c - Math.sqrt(1 - ratio * ratio * (1 - c * c));
  return [ratio * x + k * nx, ratio * y + k * ny];
}

/** The kinds of lines from the middle outwards: how wide, and how they are broken */
const KINDS = [
  [1.5, ''],
  [2.1, '0 7.5'],
  [0.85, ''],
  [1.1, '14 6'],
  [0.85, ''],
  [1.8, '0 4.6'],
  [1.1, '16 5.5 0 5.5'],
];
const petal = (c, r1, r2, wide, a) => {
  const [p, q, r, s] = [at(r1, a, c), at((r1 + r2) / 2, a - wide, c), at(r2, a, c), at((r1 + r2) / 2, a + wide, c)];
  return `M${f(p[0])} ${f(p[1])}Q${f(q[0])} ${f(q[1])} ${f(r[0])} ${f(r[1])}Q${f(s[0])} ${f(s[1])} ${f(p[0])} ${f(p[1])}`;
};

/** `focus` is where the rays meet, `rise` how steeply they come down to it, `open` how much of the ball they fill */
export function rays(ground, box, { focus, rise, radius, count, open }) {
  const [ux, uy] = at(1, -rise); // where the light comes from
  const reach = (WATER * radius) / (2 * (WATER - 1)); // from the ball's middle to where the rays meet
  const c = [focus[0] + ux * reach, focus[1] + uy * reach];
  const paths = KINDS.map(() => '');
  const surface = [];
  const scale = [];
  for (let i = -(count - 1) / 2; i <= (count - 1) / 2; i++) {
    const h = (i / (count / 2)) * open * radius;
    const deep = Math.sqrt(radius * radius - h * h);
    const enter = [c[0] + ux * deep - uy * h, c[1] + uy * deep + ux * h];
    const normal = [(enter[0] - c[0]) / radius, (enter[1] - c[1]) / radius];
    const inside = bend([-ux, -uy], normal, 1 / WATER);
    const chord = -2 * (inside[0] * normal[0] + inside[1] * normal[1]) * radius;
    const leave = [enter[0] + inside[0] * chord, enter[1] + inside[1] * chord];
    paths[Math.abs(i) % KINDS.length] += line([focus, leave, enter, [enter[0] + ux * 1700, enter[1] + uy * 1700]]);
    surface.push(enter, leave);
    scale.push(line([9, 17].map((d) => [enter[0] + normal[0] * d, enter[1] + normal[1] * d])));
  }
  const arc = (r) => {
    const half = Math.asin(open) * (180 / Math.PI) + 5;
    const [a, b] = [at(r, -rise - half, c), at(r, -rise + half, c)];
    return `M${f(a[0])} ${f(a[1])}A${f(r)} ${f(r)} 0 0 1 ${f(b[0])} ${f(b[1])}`;
  };
  // the flower where they meet: eight petals, and small ones between them but where the light comes in
  const petals = (n, r1, r2, wide, from) => Array.from({ length: n }, (_, i) => petal(focus, r1, r2, wide, from - rise + 45 * i)).join('');
  return svg(
    box,
    `<defs>${sheen('g', ground, box)}</defs><g fill='none' stroke='url(#g)' stroke-linecap='round' stroke-linejoin='round'>` +
      `<path d='${ring(radius, c)}' fill='${GOLD[ground][1]}' fill-opacity='.07' stroke-width='1.7'/><path d='${ring(radius - 7, c)}' stroke-width='.8'/>` +
      `<path d='${arc(radius + 9)}${arc(radius + 17)}' stroke-width='.9'/><path d='${scale.join('')}' stroke-width='1.1'/>` +
      paths.map((d, i) => `<path d='${d}' stroke-width='${KINDS[i][0]}'${KINDS[i][1] ? ` stroke-dasharray='${KINDS[i][1]}'` : ''}/>`).join('') +
      `<path d='${dots(surface)}' stroke-width='4.2'/>` +
      `<g fill='${GOLD[ground][1]}' fill-opacity='.22'><path d='${petals(8, 8, 25, 17, 22.5)}' stroke-width='1.2'/></g><path d='${petals(7, 17, 27, 7, 45)}' stroke-width='.9'/><path d='${dots([focus])}' stroke-width='6'/><path d='${ring(32, focus)}' stroke-width='.9'/><path d='${dots(ngon(24, 37, 0, ...focus))}' stroke-width='2.4'/></g>`,
  );
}
