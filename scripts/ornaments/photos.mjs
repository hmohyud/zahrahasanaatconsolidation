/**
 * A photo seen through a keel arch (lib/looks.mjs: FRAMES; styles/looks/photos.css): the opening, a mask for
 * the photo, and the line around it, a mask for the gold. Low for a broad photo, high for a tall one.
 */
import { f, svg } from './tools.mjs';

/** Half an arch over an opening 400 wide, from the springing up over the shoulder to the point:
 *  x from the middle, y from the point down */
const ARCHES = {
  low: [
    [[200, 72], [200, 44], [187, 30], [160, 24]],
    [[160, 24], [112, 13], [34, 13], [0, 0]],
  ],
  high: [
    [[200, 150], [200, 96], [180, 64], [138, 44]],
    [[138, 44], [92, 23], [32, 22], [0, 0]],
  ],
};
/** The arch from its left foot over the point to its right one */
const over = (half, x0, y0) => {
  const p = (side, [x, y]) => `${f(x0 + side * x)} ${f(y0 + y)}`;
  const up = half.map(([, b, c, d]) => `C${p(-1, b)} ${p(-1, c)} ${p(-1, d)}`);
  const down = [...half].reverse().map(([a, b, c]) => `C${p(1, c)} ${p(1, b)} ${p(1, a)}`);
  return `M${p(-1, half[0][0])}${up.join('')}${down.join('')}`;
};
/** The same half arch, `d` further out all along */
const wider = (half, d) =>
  half.map(([a, b, c, e], i) => {
    const out = ([x, y], [u, v]) => [(-(v - y) / Math.hypot(u - x, v - y)) * d, ((u - x) / Math.hypot(u - x, v - y)) * d];
    const [n, m] = [out(a, b), out(c, e)];
    const slope = (e[1] - c[1]) / (e[0] - c[0]);
    const A = [a[0] + n[0], a[1] + n[1]];
    const E = i ? [0, e[1] - d * Math.hypot(1, slope)] : [e[0] + m[0], e[1] + m[1]];
    const k = Math.hypot(E[0] - A[0], E[1] - A[1]) / Math.hypot(e[0] - a[0], e[1] - a[1]);
    return [A, [A[0] + (b[0] - a[0]) * k, A[1] + (b[1] - a[1]) * k], [E[0] - (e[0] - c[0]) * k, E[1] - (e[1] - c[1]) * k], E];
  });

const opening = (half) => svg([0, 0, 400, half[0][0][1]], `<path d='${over(half, 200, 0)}Z'/>`);
/** Ten away from the opening on every side, so 420 wide; the line keeps its weight at every size */
const line = (half) => svg([0, 0, 420, 10 + half[0][0][1]], `<path d='${over(wider(half, 9), 210, 10)}' fill='none' stroke='#000' stroke-width='1.2' vector-effect='non-scaling-stroke'/>`);

export const variables = {
  'orn-window-low': opening(ARCHES.low),
  'orn-window-high': opening(ARCHES.high),
  'orn-window-low-line': line(ARCHES.low),
  'orn-window-high-line': line(ARCHES.high),
};
