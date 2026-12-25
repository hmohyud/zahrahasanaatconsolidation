/**
 * The split leaf of these drawings: a half-palmette, as carved in the wood and stucco of Fatimid Cairo, with
 * two lobes on its back and a long tip. It lies along a stem and bends with it.
 */
import { bezier } from '../tools.mjs';
import { fit, ruler } from './lib.mjs';

// along the stem from 0 to 1, and how far it rises from it
const EDGE = [[0, 0], [0.05, 0.1, 0.13, 0.19, 0.25, 0.2], [0.33, 0.205, 0.38, 0.17, 0.37, 0.11], [0.42, 0.22, 0.52, 0.31, 0.64, 0.28], [0.71, 0.262, 0.74, 0.21, 0.72, 0.155], [0.78, 0.225, 0.9, 0.225, 1, 0.1], [0.88, 0.125, 0.74, 0.085, 0.62, 0.035], [0.42, -0.045, 0.2, -0.03, 0, 0]];
const VEINS = [
  [[0.05, 0.03], [0.3, 0.03, 0.55, 0.06, 0.84, 0.135]],
  [[0.12, 0.045], [0.18, 0.075, 0.23, 0.11, 0.26, 0.155]],
  [[0.36, 0.05], [0.46, 0.085, 0.56, 0.15, 0.61, 0.225]],
];

/** A leaf `size` long, from length `s` of a stem on, to its left (`side` 1) or its right (-1), as its edge and
 *  its veins (the first runs from foot to tip), for `curves` in ../tools.mjs. `put` is the stem's: see ruler. */
export function leaf(put, s, size, side) {
  const lay = ([start, ...by], close) => {
    const on = ([x, y]) => put(s + x * size, side * y * size);
    let from = start;
    // each curve is bent as a whole, not point by point: what is smooth on the leaf stays smooth on the stem
    const bent = by.map(([a, b, c, d, x, y]) => {
      const segment = [from, [a, b], [c, d], [x, y]];
      from = [x, y];
      return fit((t) => on(bezier(segment, t)), 0, 1, 1)[0].slice(1).flat();
    });
    return { start: on(start), by: bent, close };
  };
  return { edge: lay(EDGE, true), veins: VEINS.map((v) => lay(v, false)) };
}
/** A leaf as long as its stem, `fat` times as high */
export function leafOn(stem, side = 1, fat = 1) {
  const { put, total } = ruler(stem);
  return leaf((s, off) => put(s, off * fat), 0, total, side);
}
