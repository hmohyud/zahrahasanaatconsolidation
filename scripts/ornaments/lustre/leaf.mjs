/**
 * The half-palmette, the leaf that runs through all the arts of Fatimid Cairo: a long bend in front, and
 * lobes along its back that lean more and more towards the tip.
 */
import { bezier } from '../tools.mjs';
import { mix, steps, RAD, pointAt } from './curves.mjs';

export const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
export const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const curved = (n, ...points) => steps(n).map((t) => bezier(points, t));

/**
 * The leaf that stands on `rib`, a line from its foot to its tip. `back(s)` is how far it reaches out behind
 * the rib, `side` 1 to the right of the way the rib runs. Gives lines: `lobes` from notch to notch, `end` from
 * the last notch into the tip, `veins` from every notch and `ridges` from every lobe's top down into the rib.
 */
export function halfPalmette(rib, { lobes: n, back, side = 1, from = 0.05, to = 0.83, crowd = 1.3, lean = [6, 58], sweep = 0.17 }) {
  const notches = steps(n).map((t) => {
    const s = mix(from, to, 1 - (1 - t) ** crowd);
    const { p, d } = pointAt(rib, s, -side * back(s));
    const [c, k] = [Math.cos(mix(...lean, s ** 1.3) * RAD), Math.sin(mix(...lean, s ** 1.3) * RAD)];
    const out = [-side * d[1], side * d[0]];
    return { p, s, out: [c * out[0] + k * d[0], c * out[1] + k * d[1]], on: [c * d[0] - k * out[0], c * d[1] - k * out[1]] };
  });
  const inwards = (p, out, on, s, bow) => {
    const foot = pointAt(rib, Math.max(0, s));
    const l = far(p, foot.p);
    return curved(32, p, add(add(p, out, -l * bow), on, -l * 0.04), add(foot.p, foot.d, l * 0.45), foot.p);
  };
  const lobes = notches.slice(1).map((b, i) => {
    const a = notches[i];
    const w = far(a.p, b.p);
    return curved(48, a.p, add(add(a.p, a.out, w * 0.58), a.on, w * 0.1), add(add(b.p, b.out, w * 0.72), b.on, w * 0.14), b.p);
  });
  const last = notches[n];
  const tip = pointAt(rib, 1);
  const l = far(last.p, tip.p);
  return {
    lobes,
    end: curved(48, last.p, add(add(last.p, last.out, l * 0.3), last.on, l * 0.05), add(tip.p, tip.d, -l * 0.42), tip.p),
    veins: notches.map(({ p, out, on, s }) => inwards(p, out, on, s - sweep, 0.42)),
    ridges: lobes.map((line, i) => {
      const { d } = pointAt(line, TOP / 48);
      return inwards(line[TOP], [side * -d[1], side * d[0]], d, (notches[i].s + notches[i + 1].s) / 2 - sweep * 0.9, 0.4);
    }),
    /** where the last vein joins the rib, as a point in the rib's row */
    last: Math.round(Math.max(0, last.s - sweep) * (rib.length - 1)),
  };
}
/** Where, in a lobe's row of points, its ridge meets the edge */
export const TOP = 26;
/** The whole leaf as one closed line */
export const outline = (rib, { lobes, end, veins }) => [[...veins[0]].reverse(), ...lobes, end, [...rib].reverse()];
