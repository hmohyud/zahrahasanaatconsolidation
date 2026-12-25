/**
 * Ornament that runs along a line: for the rings of the trunk and for the streams. Each takes the line in
 * the middle of its band and gives a list of [path, line width, dashes]. `wide` says how much room it needs.
 */
import { f, line } from '../tools.mjs';
import { RAD, along, beside, dots, path } from './lines.mjs';

/** Points given along a line and across it, set down at a spot [x, y, direction] of that line */
const on = ([x, y, turn], points) => {
  const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)];
  return points.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
};
/** Curves one after another: from the first point, and then two to bend towards and one to arrive at */
export const bent = (spot, points) => {
  const [from, ...rest] = on(spot, points).map((p) => p.map(f).join(' '));
  return `M${from}C${rest.join(' ')}`.replace(/ -/g, '-');
};
const each = (l, gap, from, draw) => along(l, gap, from).map(draw).join('');
/** A line that swings to one side of another and back within `gap`, and what is drawn in each of its bends */
const swing = (l, high, gap) => {
  const row = along(l, 3);
  return path(beside(row, (t) => high * Math.sin((2 * Math.PI * t * 3 * (row.length - 1)) / gap)), 3);
};
const inBends = (l, gap, draw) => each(l, gap / 2, gap / 4, (s, i) => draw(s, i % 2 ? 1 : -1));

export const beads = { wide: 13, draw: (l) => [[path(l, 12), 4.4, '0 9']] };
export const lozenges = {
  wide: 17,
  draw: (l) => [
    [each(l, 18, 9, (s) => line(on(s, [[-7, 0], [0, -5], [7, 0], [0, 5]]), true)), 1],
    [dots(along(l, 18)), 2.6],
  ],
};
export const vine = {
  wide: 22,
  draw: (l) => [
    [swing(l, 5.5, 44), 1.1],
    [inBends(l, 44, (s, k) => bent(s, [[-11, 0], [-8, 6 * k], [-1, 9 * k], [7, 6.5 * k], [2, 2.5 * k], [-5, k], [-11, 0]])), 0.95],
  ],
};
export const twist = {
  wide: 20,
  draw: (l) => [
    [swing(l, 6, 40) + swing(l, -6, 40), 1.1],
    [inBends(l, 40, ([x, y]) => dots([[x, y]])), 2.4],
  ],
};
export const petals = {
  wide: 25,
  draw: (l) => [[each(l, 20, 10, (s) => bent(s, [[-9, -9.5], [-9, 1], [-4, 4], [0, 9.5], [4, 4], [9, 1], [9, -9.5]]) + bent(s, [[-3.8, -9.5], [-3.8, -2], [-2, 0], [0, 3], [2, 0], [3.8, -2], [3.8, -9.5]])), 1]],
};
export const threads = { wide: 24, draw: (l) => [[[-7.5, -2.5, 2.5, 7.5].map((d) => path(beside(l, d), 14)).join(''), 0.85]] };
export const chevrons = { wide: 20, draw: (l) => [[each(l, 11, 6, (s) => line(on(s, [[-4, -7], [3, 0], [-4, 7]]))), 1.1]] };
export const scales = {
  wide: 26,
  draw: (l) => [[each(l, 9.5, 5, (s, i) => (i % 2 ? [-6.5, 6.5] : [0]).map((v) => bent(s, [[-4, v - 6.5], [8.6, v - 6.5], [8.6, v + 6.5], [-4, v + 6.5]])).join('')), 1]],
};
