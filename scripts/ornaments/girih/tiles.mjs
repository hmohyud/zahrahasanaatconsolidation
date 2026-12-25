import { at, beads, chords, f, ngon, svg } from '../tools.mjs';
import { inset, plait } from '../girih.mjs';
import { define, dot, put, shape } from './tools.mjs';

/** A wall of star and cross tiles going up from the foot. `stacks` says how many stars stand in each upright
 *  row, counted from the edge; `next` are the places marked out for the coming ones, `later` a point for those
 *  after them (each: row, height). `coming` is a tile on its way up, `waiting` one that leans on the ground line. */
function wall([, , w, h], size, { stacks, next, later, coming, waiting, ground }) {
  const r = size / 2;
  const k = r / 49;
  const dent = Math.SQRT1_2 / Math.cos(Math.PI / 8); // the inner corners of a star of two squares
  const star = (R, c) => Array.from({ length: 16 }, (_, i) => at(i % 2 ? R * dent : R, i * 22.5, ...(c || [])));
  const gap = [0, 1, 2, 3].flatMap((q) => [0, 1, 2, 3].map((i) => at(i % 2 ? r * dent : r, 180 - 90 * q + 22.5 * i, ...at(r * Math.SQRT2, 45 - 90 * q)))); // between four stars
  const joint = 1.8;
  const fine = "stroke-width='.8'";
  const petals = Array.from({ length: 8 }, (_, i) => [[10, 0], [23, -14], [41, 0], [23, 14]].map(([R, turn]) => at(R * k, i * 45 + turn)));
  const square = (turn) => [0, 1, 2, 3, 4].map((i) => at(33 * k, 90 * i + turn));
  const tile = (points, wash) => shape(`fill-opacity='${wash}'`, [inset(points, joint)]);
  const parts = {
    rays: tile(star(r), 0.12) + shape(`fill='none' ${fine}`, [inset(star(r), 6.5 * k)]) + `<path ${fine} d='${chords(8, 3, 26 * k, 22.5)}'/><circle r='${f(3 * k)}' stroke='none'/>`,
    ring: tile(star(r), 0) + shape(`fill-opacity='.26' ${fine}`, [inset(star(r), 7 * k)]) + `<g fill='none' ${fine}><circle r='${f(16 * k)}'/><circle r='${f(5 * k)}'/>${beads(11 * k, k < 1 ? 12 : 16, f(2.4 * k))}</g>`,
    petals: tile(star(r), 0) + shape(`fill-opacity='.08' ${fine}`, petals) + `<circle r='${f(6.5 * k)}' fill-opacity='.26' ${fine}/>`,
    knot: tile(star(r), 0.05) + shape("stroke='none' fill-opacity='.2'", [ngon(8, 17.5 * k, 22.5)]) + shape(`fill='none' ${fine}`, plait([square(0), square(45)], 5 * k), '') + `<circle r='${f(7 * k)}' fill='none' ${fine}/><circle r='${f(2.4 * k)}' stroke='none'/>`,
    cross: tile(gap, 0.06) + shape(`fill='none' ${fine}`, [inset(gap, 7.5 * k)]) + shape(`fill-opacity='.26' ${fine}`, [ngon(4, 9 * k)]),
    foot: tile(gap.filter(([, y]) => y < 0.01), 0.06),
  };
  const place = ([i, j]) => [w - 14 * k - i * size, h - r - 1 - j * size];
  const laid = ([i, j]) => j >= 0 && j < (i < 0 ? h / size : stacks[i] || 0);
  const between = ([i, j]) => [place([i, j])[0] - r, place([i, j])[1] - r];
  const all = stacks.flatMap((_, i) => Array.from({ length: Math.ceil(h / size) + 1 }, (_, j) => [i, j]));
  const crosses = [...all, ...all.filter(([i]) => !i).map(([, j]) => [-1, j])].filter(([i, j]) => [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].filter(laid).length > 2);
  const kinds = ['rays', 'petals', 'ring', 'knot'];
  return svg([0, 0, w, h], define(parts) +
    "<g stroke='#000' stroke-width='1.25'>" +
    all.filter(laid).map(([i, j]) => put(kinds[(i + 2 * j) % 4], place([i, j]))).join('') +
    crosses.map((c) => put('cross', between(c))).join('') +
    stacks.map((_, i) => i - 1).filter((i) => laid([i, 0]) && laid([i + 1, 0])).map((i) => put('foot', [between([i, 0])[0], h - 1])).join('') +
    put(...coming) + put(...waiting) + '</g>' +
    shape("fill='none' stroke='#000' stroke-dasharray='.1 3.6' stroke-linecap='round'", next.map((c) => star(r - joint, place(c)))) +
    later.map((c) => dot(place(c), 1.7)).join('') +
    `<path d='M${ground} ${h - 0.6}H${w}' stroke='#000' stroke-width='1.2'/><circle cx='${ground - 5}' cy='${h - 3}' r='2.6'/>`);
}
export function tiles() {
  return {
    'girih-tiles': wall([0, 0, 672, 600], 98, {
      stacks: [5, 5, 4, 3, 1, 1],
      next: [[1, 5], [2, 4], [3, 3], [4, 1]],
      later: [[2, 5], [3, 4], [4, 3], [5, 1]],
      coming: ['petals', [226, 366], -17],
      waiting: ['knot', [74, 554.6], 22.5],
      ground: 40,
    }),
    'girih-tiles-small': wall([0, 0, 390, 128], 58, {
      stacks: [2, 2, 1, 1],
      next: [[2, 1]],
      later: [[5, 0]],
      coming: ['petals', [211, 33], -17],
      waiting: ['knot', [147, 101.2], 22.5],
      ground: 30,
    }),
  };
}
