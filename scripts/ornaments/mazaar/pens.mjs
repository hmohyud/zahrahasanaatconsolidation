/** What the drawings of this group share: smooth and straight lines, small shapes, the keel arch */
import { f } from '../tools.mjs';

const n = (v) => f(v).replace(/^(-?)0\./, '$1.');
export const pair = ([x, y]) => `${n(x)} ${n(y)}`.replace(' -', '-');

/** A smooth line through points (Catmull and Rom), each step written from the one before */
export function smooth(points, closed = false) {
  const at = (i) => (closed ? points[(i + points.length) % points.length] : points[Math.min(Math.max(i, 0), points.length - 1)]);
  let [x, y] = points[0].map((v) => +f(v));
  let d = `M${pair([x, y])}`;
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const near = (p) => pair([p[0] - x, p[1] - y]);
    const to = c.map((v) => +f(v));
    d += `c${near([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${near([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${near(to)}`;
    [x, y] = to;
  }
  return (d + (closed ? 'z' : '')).replace(/ -/g, '-');
}
/** Goes on from where a path ends */
export const onward = (d) => d.replace(/^M[^cl]*/, '');
export const straight = (points, closed = false) => `M${points.map(pair).join('L')}${closed ? 'z' : ''}`;
/** Many short straight lines as one path */
export function segments(lines) {
  let [x, y] = [0, 0];
  return lines
    .map(([a, b]) => {
      const d = `m${pair([a[0] - x, a[1] - y])}l${pair([b[0] - a[0], b[1] - a[1]])}`;
      [x, y] = [a[0] + +f(b[0] - a[0]), a[1] + +f(b[1] - a[1])];
      return d;
    })
    .join('')
    .replace(/^m/, 'M');
}
/** A disc. Its two halves are exactly as wide as its radius says, or they would bulge */
export const round = ([x, y], r) => {
  const wide = +(2 * r).toFixed(1);
  const half = `a${wide / 2} ${wide / 2} 0 1 0`;
  return `M${pair([x - r, y])}${half} ${wide} 0${half} ${-wide} 0`;
};
export const between = (from, to, steps) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
/** Is any of it in the picture? */
export const seen = (points, [x, y, w, h], margin = 6) => points.some(([a, b]) => a > x - margin && a < x + w + margin && b > y - margin && b < y + h + margin);

/** Half a keel arch, the arch of Fatimid Cairo: from its springing (1, 0) to its point (0, 1) */
const KEEL = [[1, 0], [0.985, 0.19], [0.92, 0.37], [0.79, 0.53], [0.58, 0.67], [0.3, 0.83], [0, 1]];
/** A keel-arched opening on any surface: `at(x, y)` says where a point of it is seen, x from -1 to 1 */
export function arch(at, sill, spring, point) {
  const half = (s) => KEEL.map(([x, y]) => at(s * x, spring + y * (point - spring)));
  return straight([at(-1, sill), at(-1, spring)]) + onward(smooth(half(-1))) + onward(smooth(half(1).reverse())) + `L${pair(at(1, sill))}`;
}
