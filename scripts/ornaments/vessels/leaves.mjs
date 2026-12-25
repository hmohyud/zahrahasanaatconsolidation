/**
 * Leaves for the vessels: the palmette of lustre bowls and jars, the cut half-palmette of rock crystal, and
 * the leaves of living stems, which find their own places on them.
 */
import { bezier, f, LEAF } from '../tools.mjs';
import { bow, chain, curveOf, FINE, lerp, measure, part, path, rad, range, use, WASH, warp } from './shapes.mjs';

/** A palmette 64 wide and 86 high under its keel arch, y upwards, its foot at 0,0: a leaf between two
 *  half-palmettes (laid out by `leaf`), two smaller ones at its foot (by `low`). Of the leaves and their
 *  veins only the right-hand ones: the left is their mirror image. */
export function palmette(leaf, low, off) {
  const laid = (steps, on, close) => warp([part(steps, close)], bow({ fat: 0.95, ...on }), off);
  return {
    arch: [part([[-32, 0], [-32, 34], [-32, 58, -13, 64, 0, 84], [13, 64, 32, 58, 32, 34], [32, 0]])],
    leaves: [...laid(LEAF.edge, leaf, true), ...laid(LEAF.bud, low, true)],
    veins: LEAF.veins.flatMap((v) => laid(v, leaf)),
    heart: [part([[0, 24], [-7.5, 34, -7, 47, 0, 64], [7, 47, 7.5, 34, 0, 24]], true)],
    rib: [part([[0, 32], [0, 50]])],
    stem: [part([[0, 0], [0, 24]])],
  };
}

/* ---- rock crystal: broad half-palmettes with a drilled rib, lying along the x axis, foot at 0, tip at 1 ---- */

const CUT = part([[0, 0], [-0.03, 0.08, 0.01, 0.19, 0.11, 0.2], [0.19, 0.205, 0.245, 0.17, 0.25, 0.115], [0.27, 0.235, 0.34, 0.305, 0.43, 0.29], [0.51, 0.275, 0.545, 0.22, 0.535, 0.155], [0.575, 0.255, 0.645, 0.285, 0.715, 0.255], [0.775, 0.225, 0.79, 0.18, 0.775, 0.13], [0.83, 0.19, 0.93, 0.17, 1, 0.03], [0.9, 0.08, 0.8, 0.055, 0.7, 0.01], [0.5, -0.07, 0.22, -0.07, 0, 0]], true);
const CUT_LINE = part([[0.07, 0.02], [0.24, -0.028, 0.48, -0.022, 0.67, 0.05], [0.75, 0.08, 0.83, 0.1, 0.9, 0.092]]);
// in each lobe a drilled eye, and the cut that leads to it
const CUT_EYES = [[[0.1, 0.105], [0.09, 0.14, 0.12, 0.165, 0.15, 0.145]], [[0.36, 0.1], [0.4, 0.14, 0.45, 0.19, 0.42, 0.235]], [[0.62, 0.15], [0.66, 0.165, 0.7, 0.19, 0.69, 0.215]]].map((q) => part(q));
const CUT_RIB = chain([[0.08, 0.075], [0.24, 0.025, 0.46, 0.035, 0.6, 0.09], [0.63, 0.102, 0.67, 0.112, 0.7, 0.116]]);
/** One such leaf laid out by `on`, with n beads along its rib */
export function cutLeaf(on, n) {
  const m = bow(on);
  const { length, to } = measure(CUT_RIB, 0, CUT_RIB.end);
  return { edge: warp([CUT], m), line: warp([CUT_LINE], m), eyes: warp(CUT_EYES, m), beads: range(n, (i) => m(...CUT_RIB(to((length * i) / (n - 1))))) };
}

/* ---- living stems ---- */

/** Leaves on a stalk, lying along the x axis: a long one, one half in shadow, its veins engraved */
const breadth = (x) => 0.155 * Math.sin(Math.PI * Math.max(0, (x - 0.13) / 0.87) ** 0.85);
export const LONG = {
  edge: part([[0, 0], [0.06, 0.006, 0.1, 0.008, 0.15, 0.012], [0.23, 0.13, 0.42, 0.2, 0.6, 0.155], [0.78, 0.11, 0.9, 0.045, 1, 0], [0.9, -0.05, 0.77, -0.125, 0.58, -0.145], [0.4, -0.165, 0.24, -0.115, 0.15, -0.012], [0.1, -0.008, 0.06, -0.006, 0, 0]], true),
  dark: part([[0.15, 0], [0.24, -0.115, 0.4, -0.165, 0.58, -0.145], [0.77, -0.125, 0.9, -0.05, 1, 0], [0.7, 0.004, 0.4, -0.004, 0.15, 0]], true),
  veins: [part([[0.12, 0], [0.4, -0.004, 0.7, 0.004, 0.94, 0]]), ...[1, -1].flatMap((s) => range(4, (i) => 0.27 + i * 0.145).map((x) => part([[x, 0], [x + 0.04, s * breadth(x + 0.04) * 0.45, x + 0.08, s * breadth(x + 0.1) * 0.7, x + 0.13, s * breadth(x + 0.13) * 0.8]])))],
};
/** and a small plain one */
export const PLAIN = {
  edge: part([[0, 0], [0.12, 0.02, 0.18, 0.15, 0.42, 0.17], [0.68, 0.19, 0.84, 0.1, 1, 0], [0.82, 0.01, 0.7, -0.07, 0.48, -0.08], [0.26, -0.09, 0.14, -0.02, 0, 0]], true),
  veins: [part([[0.2, 0.025], [0.42, 0.06, 0.62, 0.07, 0.8, 0.03]])],
};
/** A leaf to set along stems by its id, curling over with its lobes on the outside */
export const leaf = (id, { edge, dark, veins }, size, bend, w) => {
  const m = bow({ size, bend, side: -1 });
  return { id, size, outline: warp([edge], m), art: `<g id='${id}'>${path(warp([edge], m, 0.2), { w, fill: WASH })}${dark ? path(warp([dark], m, 0.2), { fill: '#3a3a3a', stroke: 'none' }) : ''}${path(warp(veins, m, 0.25), { w: dark ? 0.65 : FINE })}</g>` };
};

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const within = (p, polygon) =>
  polygon.reduce((inside, a, i) => {
    const b = polygon.at(i - 1);
    return a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0] ? !inside : inside;
  }, false);
const points = ({ start, by }) => {
  let from = start;
  return by.flatMap((q) => {
    const c = curveOf(from, q);
    from = c[3];
    return range(5, (i) => bezier(c, (i + 1) / 5));
  });
};
/**
 * Dresses stems with leaves: turn by turn on either side, each as large as the room beside it allows and
 * none touching another leaf, a stem or anything `solid` (a list of polygons).
 *   stems   { name: chain }    leaves  { id: { size, outline } } as `leaf` gives them    room  [x0, y0, x1, y1]
 */
export function garden({ stems, leaves, solid, room, gap }) {
  const lines = Object.entries(stems).map(([name, fn]) => ({ name, fn, ...measure(fn, 0, fn.end, 600) }));
  const stemPoints = lines.flatMap(({ name, fn, length, to }) => range(Math.floor(length / 2.5) + 1, (i) => ({ name, l: i * 2.5, p: fn(to(i * 2.5)) })));
  const taken = [...solid];
  const set = [];
  const laid = ({ id, x, y, turn, k, side }) => {
    const [c, s] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
    return leaves[id].points.map(([u, v]) => [x + k * (c * u - s * v * side), y + k * (s * u + c * v * side)]);
  };
  for (const l of Object.values(leaves)) l.points ??= points(l.outline[0]);
  const fits = (polygon, name, l, foot, stalk) =>
    polygon.every(
      (p) =>
        p[0] > room[0] && p[1] > room[1] && p[0] < room[2] && p[1] < room[3] &&
        !stemPoints.some((s) => distance(p, s.p) < gap && distance(p, foot) >= stalk && !(s.name === name && Math.abs(s.l - l) < stalk * 0.6)) &&
        !taken.some((q) => within(p, q) || q.some((e) => distance(p, e) < gap * 0.8)),
    ) && !taken.some((q) => q.some((e) => within(e, polygon)));
  return {
    /** From one length along a stem to another, a leaf `every` so far; from `big` to `end` in size, none under
     *  `least`, opening from the stem by one of the angles in `open` */
    dress(name, { from, to, every, first = 1, big, end, ids, open = [34, 26, 44, 18, 56], least = 18 }) {
      const line = lines.find((q) => q.name === name);
      const last = to ?? line.length - 8;
      let turn = 0;
      for (let l = from; l <= last; l += lerp(every, every * Math.sqrt(end / big), (l - from) / Math.max(1, last - from)), turn++) {
        const side = turn % 2 ? -first : first;
        const want = lerp(big, end, (l - from) / Math.max(1, last - from));
        const t = line.to(l);
        const [x, y] = line.fn(t);
        let best;
        const enough = () => best && best.size > want * 0.85;
        for (const id of [ids[turn % ids.length], ...ids]) {
          for (const angle of open) {
            if (enough()) break;
            for (let size = want; size >= least && !(best && size <= best.size * 1.12); size *= 0.9) {
              const one = { id, x, y, turn: line.fn.heading(t) + side * angle, k: size / leaves[id].size, side, size };
              const polygon = laid(one);
              if (!fits(polygon, name, l, [x, y], Math.max(9, size * 0.2))) continue;
              best = { ...one, polygon };
              break;
            }
          }
        }
        if (!best) continue;
        set.push(best);
        taken.push(best.polygon.filter((p) => distance(p, [x, y]) > 5));
      }
      return this;
    },
    art: () => {
      const n = (v) => v.toFixed(2).replace(/^(-?)0\./, '$1.').replace(/(\.\d)0$/, '$1');
      return set.map(({ id, x, y, turn, k, side }) => use(id, `translate(${Math.round(x)} ${Math.round(y)})rotate(${Math.round(turn)})scale(${n(k)}${side < 0 ? ` ${n(-k)}` : ''})`)).join('');
    },
  };
}
/** Something at the end of a stem, turned by `turn` from upright, or from the stem's own way with `along` */
export const atEnd = (fn, id, size, turn = 0, along = false) => {
  const [x, y] = fn(fn.end);
  return use(id, `translate(${f(x)} ${f(y)})rotate(${f(turn + (along ? fn.heading(fn.end) + 90 : 0))})scale(${size})`);
};
/** A stem that leaves another one at t, `reach` far along it before it goes its own way */
export const branch = (from, t, reach, ...steps) => {
  const p = from(t);
  const a = rad(from.heading(t));
  return chain([p, [p[0] + Math.cos(a) * reach, p[1] + Math.sin(a) * reach, ...steps[0]], ...steps.slice(1)]);
};
