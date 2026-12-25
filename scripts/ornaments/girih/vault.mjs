import { bezier, f, svg } from '../tools.mjs';
import { define, put, shape } from './tools.mjs';

const [WIDE, HIGH] = [64, 58]; // a niche: from foot to foot, and from its foot to the foot of the tier above
const MIDDLE = WIDE / 2;
const steps = (n, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const along = (points, n) => steps(n).map((t) => bezier(points, t));
const mirror = (points, x = MIDDLE) => points.map(([px, py]) => [2 * x - px, py]);
/** The edge a tier stands on hangs through a little in the middle of each niche */
const edge = (x) => 20 * (x / WIDE) * (1 - x / WIDE);

/** The left half of a keel arch, from its foot up to its point */
const ARCH = [...along([[2.4, -13.5], [2.4, -31], [12, -40.4], [20.5, -46.6]], 9), ...along([[20.5, -46.6], [25.8, -50.2], [29.7, -54.4], [MIDDLE, -59]], 5).slice(1)];
/** The same, `d` further in */
function within(d) {
  const moved = ARCH.map((p, i) => {
    const [a, b] = [ARCH[Math.max(0, i - 1)], ARCH[Math.min(ARCH.length - 1, i + 1)]];
    const k = d / Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - (b[1] - a[1]) * k, p[1] + (b[0] - a[0]) * k];
  }).filter(([x]) => x < MIDDLE - 0.3);
  const [p, q] = moved.slice(-2);
  return [...moved, [MIDDLE, q[1] + ((MIDDLE - q[0]) * (q[1] - p[1])) / (q[0] - p[0])]];
}

/** A tier's niches, the brackets between them and the drops under its feet, each around the foot at 0,0 */
function parts(thin) {
  const lines = (list, style = '') => shape(`fill='none' ${style}`, list, '');
  const wash = (opacity, list) => shape(`fill-opacity='${opacity}' stroke='none'`, list);
  const down = (curve) => [[curve[0][0], edge(curve[0][0])], ...curve]; // from the edge at the foot up to the point
  const whole = (half) => [...half, ...mirror(half).reverse().slice(1)];
  const foot = steps(12, 0, WIDE).map((x) => [x, edge(x)]);
  const arch = down(within(4));
  const [x0, tip] = [arch[0][0], arch[arch.length - 1]];

  // hollowed out in four flutes that meet in the point: dark where the light from the left does not come
  const folds = steps(4, x0, WIDE - x0).map((x, i) => {
    if (i === 0) return arch;
    if (i === 4) return mirror(arch);
    return along([[x, edge(x)], [x + 0.1 * (MIDDLE - x), 0.3 * tip[1]], [MIDDLE + 0.7 * (x - MIDDLE), 0.72 * tip[1]], tip], 7);
  });
  const fluted = [0.3, 0.2, 0.1, 0.03].map((opacity, i) => wash(opacity, [[...folds[i], ...[...folds[i + 1]].reverse()]])).join('') + lines([whole(arch), foot]) + lines(folds.slice(1, 4), thin);
  // or a smaller arch within the arch
  const second = down(within(10.5));
  const jamb = [...arch, ...[...second].reverse()];
  const back = [...second, [MIDDLE, edge(MIDDLE)]];
  const nested = wash(0.2, [jamb]) + wash(0.06, [mirror(jamb)]) + wash(0.3, [back]) + wash(0.14, [mirror(back)]) + lines([whole(arch), whole(second), foot]) + lines([back.slice(-2)], thin);

  // the bracket goes up from its foot to the edge of the tier above, which throws a shadow on it
  const side = [[2.4, 0], ...ARCH];
  const above = steps(12, -MIDDLE, MIDDLE).map((x) => [x, edge(x + MIDDLE) - HIGH]);
  const shadow = [...above, ...above.slice(1, -1).reverse().map(([x, y]) => [x, y + 5.5])];
  const sides = lines([side, mirror(side, 0)]);
  const bracket = wash(0.15, [shadow]) + wash(0.11, [[[0, 0], ...side, ...above.slice(6).reverse()]]) + sides + lines([[[0, 0], above[6]]], thin);

  const neck = "<path fill='none' d='M-2.4 0V8M2.4 0V8'/>";
  const drop = `${neck}<path fill-opacity='.18' d='M-4.6 7h9.2v3h-9.2z'/><path fill-opacity='.24' d='M-3.2 10C-9 16 -6.4 24 0 33V10z'/><path fill-opacity='.06' d='M3.2 10C9 16 6.4 24 0 33V10z'/><circle cy='36' r='1.9' stroke='none'/>`;
  const [dark, light] = [-1, 1].map((k) => `<path fill-opacity='${k < 0 ? 0.26 : 0.07}' d='M${4 * k} 17C${10.5 * k} 19.5 ${13.5 * k} 25 ${13.5 * k} 31C${13.5 * k} 40 ${6 * k} 46 ${3 * k} 53H0V17z'/><path fill='none' ${thin} d='M${1.6 * k} 17C${4.4 * k} 20 ${5.2 * k} 26 ${5.2 * k} 31C${5.2 * k} 40 ${2.4 * k} 46 ${1.2 * k} 53'/>`);
  const large = `${neck}<path fill-opacity='.18' d='M-8 8h16v4h-16zM-5 53h10v3h-10z'/><path fill-opacity='.08' d='M-5 12c1.4 1.6 1.4 3.4 .8 5h8.4c-.6 -1.6 -.6 -3.4 .8 -5z'/>${dark}${light}<circle cy='60.6' r='4' fill-opacity='.14'/><circle cy='68.6' r='1.7' stroke='none'/>`;
  return { fluted, nested, bracket, drop, large, sketch: lines([foot]), sides };
}

/** Stalactite vaulting (muqarnas), as over the doors of Cairo: tiers of small niches, each standing out over the one
 *  below it. It hangs from the upper edge in points of unequal length, and is only sketched where it ends.
 *  `tiers` gives for each the runs of its feet, in halves of a niche from `right`: a niche stands between two feet,
 *  and a foot with nothing under it ends in a drop, the lowest in a large one. */
function hanging({ box, right, size = 1, tiers, sketched }) {
  const feet = tiers.map((list) => new Set(list.flatMap(([from, to = from]) => Array.from({ length: (to - from) / 2 + 1 }, (_, i) => from + 2 * i))));
  const drawing = feet.flatMap((tier, i) => [...tier].map((k) => {
    const at = [right / size - k * MIDDLE, (i + 1) * HIGH];
    if (k > sketched) return put('sides', at) + (tier.has(k - 2) ? put('sketch', at) : '');
    const isFree = ![k - 1, k + 1].some((below) => feet[i + 1]?.has(below));
    return put('bracket', at) + (tier.has(k - 2) ? put(i % 3 === 1 ? 'nested' : 'fluted', at) : '') + (isFree ? put(i > 4 ? 'large' : 'drop', at) : '');
  })).join('');
  return svg(box, define(parts(`stroke-width='${f(0.7 / size)}'`)) + `<g stroke='#000' stroke-width='${f(1.15 / size)}' transform='scale(${size})'>${drawing}</g>`);
}
export function vault() {
  return {
    'girih-vault': hanging({ box: [0, 0, 672, 600], right: 652, sketched: 16, tiers: [[[-1, 19]], [[-2, 8], [10, 14]], [[-1, 7], [11, 13]], [[-2, 6], [12]], [[-1, 5]], [[0, 4]], [[1, 3]], [[2]]] }),
    'girih-vault-small': hanging({ box: [0, 0, 390, 134], right: 378, size: 0.625, sketched: 13, tiers: [[[-1, 17]], [[-2, 4], [10]], [[3]]] }),
  };
}
