/**
 * The courtyard's floor, running away under the film: slabs with rounded corners, and at every joint a stone
 * with four hollow sides that holds a smaller one. A slab is 1 by 1; `eye` is as high as so many slabs.
 */
import { svg, curves } from '../tools.mjs';
import { seen, segments } from './pens.mjs';

export function paving({ box, horizon, focus, eye, turn, shows }) {
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const depth = (x, z) => x * sin + z * cos;
  const see = (x, z) => [horizon[0] + (focus * (x * cos - z * sin)) / depth(x, z), horizon[1] + (focus * eye) / depth(x, z)];
  const R = 0.25; // the corner of a slab
  const stone = (i, j, k) => {
    const [tip, bend] = [R * k, R * k * (1 - 0.5523)];
    const to = (a, b, c, d) => [see(i + a * bend, j + b * bend), see(i + c * bend, j + d * bend), see(i + c * tip, j + d * tip)].flat();
    return { start: see(i + tip, j), by: [to(1, 0, 0, 1), to(0, 1, -1, 0), to(-1, 0, 0, -1), to(0, -1, 1, 0)], close: true };
  };
  const joints = [];
  const stones = { whole: [], frame: [], heart: [] };
  for (let i = -60; i <= 60; i++) {
    for (let j = 0; j <= 80; j++) {
      if (depth(i, j) < 2) continue;
      const slab = focus / depth(i, j); // how large one is here
      const [x, y] = see(i, j);
      if (!shows(x, y) || !seen([[x, y]], box, slab)) continue;
      for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (depth(i + a / 2, j + b / 2) > 2) joints.push([see(i + a * R, j + b * R), see(i + a / 2, j + b / 2)]);
      if (!seen([[x, y]], box, slab * R)) continue;
      stones.whole.push(stone(i, j, 1));
      if (slab > 55) stones.frame.push(stone(i, j, 0.68));
      stones.heart.push(stone(i, j, slab > 55 ? 0.42 : 0.6));
    }
  }
  const whole = curves(stones.whole);
  return svg(
    box,
    `<g fill='none' stroke='#000' stroke-linejoin='round'><path stroke-width='1.2' d='${segments(joints)}${whole}'/><path stroke-width='.8' d='${curves(stones.frame)}'/></g>` +
      `<path fill-opacity='.16' d='${whole}'/><path fill-opacity='.65' d='${curves(stones.heart)}'/>`,
  );
}
