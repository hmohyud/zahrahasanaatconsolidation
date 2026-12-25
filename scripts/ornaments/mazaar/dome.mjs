/**
 * A ribbed dome over a ring of windows, seen by someone who stands under it, a little to one side, and
 * looks up: every ring is a circle, but each has a centre of its own. After the dome of Sayyida Ruqayya
 * in Cairo, 1133. The dome is 1 wide from its axis to its wall and springs at height 0.
 */
import { f, svg, beads, chords } from '../tools.mjs';
import { arch, between, pair, round, seen, smooth, straight } from './pens.mjs';

export function dome({ box, eye, height, scale, zenith }) {
  const N = 24;
  const turn = Math.PI / N;
  const see = (r, a, z) => [zenith[0] + (scale * (r * Math.cos(a) - eye[0])) / (z + height), zenith[1] + (scale * (r * Math.sin(a) - eye[1])) / (z + height)];
  const ring = (r, z, extra = '') => {
    const [x, y] = see(0, 0, z);
    return `<circle cx='${f(x)}' cy='${f(y)}' r='${f((scale * r) / (z + height))}'${extra}/>`;
  };
  /** The same ring as a row of beads */
  const dots = (z, count) => ring(1, z, ` stroke-width='4.2' stroke-dasharray='0 ${((2 * Math.PI * scale) / (z + height) / count).toFixed(3)}'`);
  // the profile: a pointed arch. t runs from the springing, 0, to the crown, 1
  const c = 0.16;
  const top = Math.acos(c / (1 + c));
  const shell = (t) => [(1 + c) * Math.cos(t * top) - c, (1 + c) * Math.sin(t * top)];
  // across one flute, u from -1 to 1, the wall gives way
  const flute = (k, u, t, give = 0.055) => {
    const [r, z] = shell(t);
    return see(r * (1 - give * u * u), (2 * k + 1 + u) * turn, z);
  };
  const lines = [];
  const fine = [];
  const shade = [];
  const light = [];
  const add = (list, points, d) => seen(points, box) && list.push(d);
  for (let k = 0; k < N; k++) {
    const groove = between(0, 0.87, 6).map((t) => flute(k, -1, t));
    add(lines, groove, smooth(groove));
    const foot = between(-1, 1, 4).map((u) => flute(k, u, 0));
    const head = between(-1, 1, 4).map((u) => flute(k, u, 0.85, 0.14));
    add(lines, foot, smooth(foot));
    add(lines, head, smooth(head));
    // a lancet in each flute, one half of it in shade
    const side = (s) => between(0, 1, 5).map((q) => flute(k, s * 0.7 * (1 - q ** 2.4), 0.045 + q * 0.62));
    const [left, right] = [side(-1), side(1)];
    const base = between(-0.7, 0.7, 2).map((u) => flute(k, u, 0.045));
    add(fine, left, smooth(left) + smooth(right) + smooth(base));
    const middle = between(0.045, 0.665, 4).map((t) => flute(k, 0, t));
    add(shade, left, smooth([...left, ...middle.reverse().slice(1)]) + 'z');

    // a window under each flute
    const wall = (u, z) => see(1, (2 * k + 1 + u) * turn, z);
    const window = [wall(-0.66, -0.6), wall(0.66, -0.6), wall(-0.66, -0.41), wall(0.66, -0.41), wall(0, -0.18)];
    const opening = `${arch((x, z) => wall(0.46 * x, z), -0.58, -0.42, -0.235)}z`;
    add(lines, window, arch((x, z) => wall(0.66 * x, z), -0.6, -0.41, -0.18));
    add(fine, window, opening);
    add(light, window, opening);
    // the pierced stucco in it: rounds of glass
    const glass = [-0.545, -0.487, -0.429, -0.371].flatMap((z) => [[-0.21, z], [0.21, z]]).concat([[0, -0.302]]);
    for (const [u, z] of glass) add(fine, window, round(wall(u, z), (scale * 0.0175) / (z + height)));
    // a slender column between it and the next
    const column = [wall(-1.08, -0.6), wall(-1.08, -0.24), wall(-0.92, -0.24), wall(-0.92, -0.6)];
    add(fine, column, straight(column.slice(0, 2)) + straight(column.slice(2)));
    add(lines, column, straight([wall(-1.18, -0.2), wall(-1.08, -0.24), wall(-0.92, -0.24), wall(-0.82, -0.2)]));
  }
  const crown = see(0, 0, shell(1)[1]);
  const size = scale / (shell(1)[1] + height);
  const circle = (r) => `<circle r='${f(size * r)}'/>`;
  return svg(
    box,
    `<g fill='none' stroke='#000' stroke-linejoin='round'>` +
      `<path stroke-width='1.3' d='${lines.join('')}'/><path stroke-width='.8' d='${fine.join('')}'/>` +
      `<g stroke-width='1.3'>${ring(1.02, -0.03)}${ring(1, -0.155)}${ring(1, -0.6)}${ring(1, -0.7)}</g>` +
      `<g stroke-width='.8'>${ring(1.02, -0.045)}${ring(1, -0.62)}</g>` +
      `<g stroke-linecap='round'>${dots(-0.1, N * 4)}${dots(-0.66, N * 6)}</g>` +
      `<g transform='translate(${pair(crown)})'><g stroke-width='1.2'>${circle(0.205)}${circle(0.115)}</g><g stroke-width='.8'>${circle(0.188)}<path d='${chords(12, 5, size * 0.11)}'/></g>${beads(size * 0.151, N, 4.2)}<circle r='${f(size * 0.028)}' fill='#000'/></g></g>` +
      `<path fill-opacity='.13' d='${shade.join('')}'/><path fill-opacity='.2' d='${light.join('')}'/>`,
  );
}
