/**
 * The cotton plant, for the ending of the stories of sewing: its leaves, its closed boll among toothed bracts,
 * and the open one, whose fibres are drawn out and turned into a thread.
 */
import { bezier, f } from '../../tools.mjs';
import { between, ease, range } from '../../relics/tools.mjs';
import { laid, limb, lines, PALE, patch, pose, SHADE, shape, ticks, way } from './tools.mjs';

const O = [0, 0];
const WHITE = '#0e0e0e'; // cotton: as good as the bare page, but it hides what is behind it

/* ------------------------------------------------------------------ the leaf */

// half its edge, from the stalk round the low lobe, the side lobe and the middle one: [from, by, by, to] each
const [T0, S1, T1, S2, T2] = [[-0.1, 0.5], [0.13, 0.37], [0.55, 0.68], [0.47, 0.27], [1.03, 0]];
const LOW = [[O, [-0.05, 0.03], [-0.19, 0.02], [-0.245, 0.14]], [[-0.245, 0.14], [-0.3, 0.27], [-0.22, 0.42], T0]];
const LOW_IN = [[T0, [0, 0.52], [0.09, 0.46], S1]];
const SIDE = [[S1, [0.13, 0.52], [0.33, 0.66], T1]];
const SIDE_IN = [[T1, [0.62, 0.54], [0.57, 0.38], S2]];
const MIDDLE = [[S2, [0.58, 0.34], [0.84, 0.23], T2]];
const flip = ([u, v]) => [u, -v];
const back = (edge) => [...edge].reverse().map((s) => [...s].reverse());
const other = (edge) => edge.map((s) => s.map(flip));
const run = (...edges) => {
  const all = edges.flat();
  return [all[0][0], ...all.map(([, b, c, d]) => [...b, ...c, ...d])];
};
const rib = ([u, v], bow = 0) => [O, [u * 0.33 - v * bow, v * 0.33 + u * bow, u * 0.68 - v * bow, v * 0.68 + u * bow, u, v]];
/** Two small ribs that leave the rib to `tip` at a share k of its length, `reach` long */
const twigs = (tip, bow, k, reach) => {
  const [p0, c] = rib(tip, bow);
  const b = [p0, c.slice(0, 2), c.slice(2, 4), c.slice(4)];
  const [p, q] = [bezier(b, k), bezier(b, k + 0.02)];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [x, y] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  return [1, -1].map((s) => {
    const to = (m, n) => [p[0] + reach * (x * m - s * y * n), p[1] + reach * (y * m + s * x * n)];
    return [p, to(0.36, 0.42), to(0.8, 0.62)];
  });
};
/** A leaf of the cotton: three lobes and two low ones, the same half of each in the shade */
export function leaf(where, few) {
  const put = pose(where);
  const half = [LOW, LOW_IN, SIDE, SIDE_IN, MIDDLE];
  const round = run(...half, ...[...half].reverse().map((e) => other(back(e))));
  const dark = (tip, bow, edge) => {
    const e = run(edge);
    return laid(put, [O, rib(tip, bow)[1], ...e.slice(1), [...e[e.length - 1].slice(4), ...O, ...O]], true);
  };
  const small = [[T2, 0, 0.3, 0.27], [T2, 0, 0.52, 0.23], ...(few ? [] : [[T2, 0, 0.72, 0.15], [T0, 0, 0.45, 0.14], [flip(T0), 0, 0.45, 0.14], [T1, 0.03, 0.66, 0.15], [flip(T1), -0.03, 0.66, 0.15]]), [T1, 0.03, 0.4, 0.22], [flip(T1), -0.03, 0.4, 0.22]];
  return (
    shape([laid(put, round, true)], PALE) +
    shape([dark(T2, 0, other(back(MIDDLE))), dark(T1, 0.03, SIDE_IN), dark(T0, 0, LOW_IN), dark(flip(T1), -0.03, other(back(SIDE))), dark(flip(T0), 0, other(back(LOW)))], SHADE, 0) +
    shape([rib(T2), rib(T1, 0.03), rib(flip(T1), -0.03), rib(T0), rib(flip(T0))].map((r) => laid(put, r)), '', 0.9) +
    ticks(small.flatMap((s) => twigs(...s)).map((r) => r.map((p) => put(...p))), 0.65)
  );
}

/* ------------------------------------------------------------------ bracts and bolls */

/** The leaves round a boll: heart-shaped, their edge cut into teeth that dry and curl. One is drawn, 40 long, as `BRACT`;
 *  `bract` shows it where it is wanted. */
export const BRACT = (() => {
  const put = pose({ at: [0, 0], size: 40 });
  const tips = range(6, -1, 1).map((k) => {
    const [a, r] = [k * 1.152, 1.2 - 0.42 * k * k];
    return [r * Math.cos(a) + 0.02, r * Math.sin(a) * 0.88 + k * 0.08];
  });
  const [first, last] = [tips[0], tips[6]];
  const teeth = tips.slice(1).map((n, i) => {
    const t = tips[i];
    const d = [(t[0] + n[0]) * 0.355, (t[1] + n[1]) * 0.4];
    const bow = 0.05 * Math.sign(t[1] + n[1]);
    return [[between(t[0], d[0], 0.4) - 0.03, between(t[1], d[1], 0.4) + bow, d[0] + 0.05, d[1] - 0.045, ...d], [d[0] + 0.05, d[1] + 0.045, between(n[0], d[0], 0.4) - 0.03, between(n[1], d[1], 0.4) + bow, ...n]];
  });
  const up = [[-0.08, -0.05, -0.2, -0.12, -0.16, -0.3], [-0.13, -0.42, first[0] - 0.16, first[1] + 0.06, ...first]];
  const home = [[last[0] - 0.16, last[1] - 0.06, -0.13, 0.42, -0.16, 0.3], [-0.2, 0.12, -0.08, 0.05, 0, 0]];
  const veins = tips.map((t) => [O, [t[0] * 0.5, t[1] * 0.3], [t[0] * 0.9, t[1] * 0.9]].map((p) => put(...p)));
  const art = shape([laid(put, [O, ...up, ...teeth.flat(), ...home], true)], PALE, 1.1) + shape([laid(put, [O, [0.4, 0, 0.8, 0, ...tips[3]], ...teeth.slice(3).flat(), ...home], true)], SHADE, 0) + ticks(veins, 0.7);
  return `<defs><g id='b'>${art}</g></defs>`;
})();
export const bract = ({ at, turn, size, wide = 1 }) => `<use href='#b' transform='translate(${at.map(f).join(' ')})rotate(${f(turn)})scale(${+(size / 40).toFixed(2)} ${+((size * wide) / 40).toFixed(2)})'/>`;

/** A closed boll: an egg with a sharp tip, in four parts */
export function boll(where) {
  const put = pose(where);
  const low = [[0.74, 0.48, 0.92, 0.22, 1.14, 0], [0.24, 0.56, 0.02, 0.34, 0, 0]];
  return (
    shape([laid(put, [O, [0.02, 0.34, 0.24, 0.56, 0.5, 0.52], low[0], [0.92, -0.22, 0.74, -0.48, 0.5, -0.52], [0.24, -0.56, 0.02, -0.34, 0, 0]], true)], PALE) +
    shape([laid(put, [O, [0.3, 0.22, 0.78, 0.2, 1.14, 0], [0.92, 0.22, 0.74, 0.48, 0.5, 0.52], low[1]], true)], SHADE, 0.7) +
    shape([laid(put, [O, [0.3, -0.2, 0.78, -0.24, 1.14, 0]])], '', 0.7)
  );
}

/** A lock of cotton: rounds of unequal size along its edge, some running on inwards in a curl, as clouds are drawn,
 *  and a few `more` curls inside, [how far out, where round it, size, which way] each */
function lock({ c, a, b, turn, rounds, from, curls, more = [] }) {
  const t = (turn * Math.PI) / 180;
  const put = (r, phi) => [c[0] + r * (a * Math.cos(phi) * Math.cos(t) - b * Math.sin(phi) * Math.sin(t)), c[1] + r * (a * Math.cos(phi) * Math.sin(t) + b * Math.sin(phi) * Math.cos(t))];
  const total = rounds.reduce((s, r) => s + r, 0);
  let sum = 0;
  const at = [from, ...rounds.map((r) => from + ((sum += r) / total) * 2 * Math.PI)];
  const inside = [];
  const edge = at.slice(1).map((phi, i) => {
    const wide = phi - at[i];
    const [c1, c2, e] = [put(1 + wide * 0.34, at[i] + wide * 0.06), put(1 + wide * 0.34, phi - wide * 0.06), put(1, phi)];
    const [x, y] = [e[0] - c2[0], e[1] - c2[1]].map((d) => (d * a * wide * curls[i % curls.length]) / Math.hypot(e[0] - c2[0], e[1] - c2[1]));
    const q = (m, n) => [e[0] + x * m - y * n, e[1] + y * m + x * n];
    if (x || y) inside.push({ start: e, by: [[...q(0.42, 0.04), ...q(0.86, 0.3), ...q(0.9, 0.72)], [...q(0.92, 1), ...q(0.62, 1.16), ...q(0.42, 0.98)]] });
    return [...c1, ...c2, ...e];
  });
  for (const [r, phi, size, way] of more) {
    const e = put(r, phi);
    const q = (m, n) => [e[0] + a * size * (Math.cos(phi) * m - Math.sin(phi) * n * way), e[1] + a * size * (Math.sin(phi) * m + Math.cos(phi) * n * way)];
    inside.push({ start: q(-0.5, -1), by: [[...q(0.3, -1.1), ...q(0.75, -0.5), ...q(0.7, 0.1)], [...q(0.66, 0.6), ...q(0.1, 0.8), ...q(-0.1, 0.4)], [...q(-0.2, 0.1), ...q(0.1, -0.1), ...q(0.24, 0.1)]] });
  }
  return shape([{ start: put(1, from), by: edge, close: true }], WHITE, 1.1) + shape(inside, '', 0.75);
}

/** The fibres drawn out of the boll, and turned faster and faster till they are a thread. `radius(d)`: how far
 *  they stand off the way w there; n of them go round */
function spinning(w, radius, n) {
  const L = w.run;
  const ds = range(170, 0, L);
  let turn = 0;
  const turns = ds.map((d, i) => (turn += i && (Math.tan(0.6 * ease(L * 0.45, L * 0.85, d)) / radius(d)) * (d - ds[i - 1])));
  const strands = range(n - 1, 0, 2 * Math.PI * (1 - 1 / n)).flatMap((phi, j) => {
    const out = [[]];
    ds.forEach((d, i) => {
      const a = phi + turns[i];
      if (d > [0, 0.1, 0.03, 0.16, 0.06][j % 5] * L && radius(d) > 1.9 && Math.sin(a) > 0.02) out[out.length - 1].push(w.on(d, radius(d) * Math.cos(a)).p);
      else if (out[out.length - 1].length) out.push([]);
    });
    return out.filter((l) => l.length > 2);
  });
  const thin = ds.find((d) => radius(d) <= 2.2);
  return patch([...w.side(0, L, radius), ...w.side(L, 0, (d) => -radius(d))], WHITE, 1.1) + lines(strands, 0.65, 0.3) + patch(limb(w, thin, L, (d) => 2 * radius(d)), '#fff', 0);
}

/** The open boll, r from its middle to its side, hanging from [x, y] and leaning by `tilt`; `to`: where its fibres
 *  have become a thread, and the place before that, both in its own measure. `end` and `on`: where the thread goes on */
export function open([x, y], r, tilt, to, n = 17) {
  const t = (tilt * Math.PI) / 180;
  const l = (u, v) => [x + r * (u * Math.cos(t) - v * Math.sin(t)), y + r * (u * Math.sin(t) + v * Math.cos(t))];
  const w = way(l(0.06, 0.3), l(0.05, 0.85), l(-0.02, 1.35), ...to.map((p) => l(...p)));
  const radius = (d) => {
    const k = d / w.run;
    return r * (k < 0.26 ? between(0.4, 0.5, Math.sin((k / 0.52) * Math.PI)) : between(0.5, 0.028, ease(0.26, 0.86, k) ** 0.66));
  };
  const husk = (s, tip, foot) => {
    const put = (u, v) => l(u * s, v);
    return (
      shape([laid(put, [[0.06, 0.1], [0.4, 0.02, tip[0] - 0.36, tip[1] + 0.12, ...tip], [tip[0] - 0.14, tip[1] + 0.3, foot[0] + 0.36, foot[1] - 0.04, ...foot], [0.16, 0.4, 0.08, 0.24, 0.06, 0.1]], true)], SHADE, 1.1) +
      shape([laid(put, [[0.12, 0.16], [0.42, 0.24, tip[0] - 0.36, tip[1] + 0.24, ...tip]])], '', 0.7)
    );
  };
  const puff = (c, a, b, rounds, from, curls, more) => lock({ c: l(...c), a: r * a, b: r * b, turn: tilt, rounds, from, curls, more });
  const art =
    bract({ at: l(0.02, 0.04), turn: 20 + tilt, size: r * 0.8, wide: 0.7 }) +
    puff([0.86, 0.66], 0.62, 0.56, [1.1, 0.9, 1.5, 0.9, 1.4, 1, 1.2], -1.7, [0.42, 0, 0.36, 0.4, 0.3, 0], [[0.36, 0.3, 0.22, 1]]) +
    puff([-0.74, 0.8], 0.72, 0.66, [1.4, 1, 1.6, 0.8, 1.3, 1, 1.5, 0.9], 0.6, [0.4, 0.3, 0.38, 0, 0.34, 0.3], [[0.42, 2.7, 0.24, 1], [0.3, 1.2, 0.2, -1]]) +
    puff([0.52, 1.2], 0.5, 0.46, [1.3, 1, 1.4, 1, 1.2], -0.6, [0.4, 0, 0.36]) +
    husk(1, [1.3, -0.02], [0.34, 0.46]) +
    husk(-1, [1.2, 0.1], [0.3, 0.52]) +
    spinning(w, radius, n) +
    bract({ at: l(0, 0), turn: 96 + tilt, size: r * 0.7 });
  return { art, end: w.on(w.run - 4).p, on: w.on(w.run).p };
}
