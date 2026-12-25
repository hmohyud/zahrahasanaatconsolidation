/**
 * Stories of learning. A book lies open on its folding stand of carved wood; its leaves rise as if the wind
 * turned them, and some have flown off towards the words.
 */
import { bezier } from '../../tools.mjs';
import { between, ease, rad, range, shown } from '../../relics/tools.mjs';
import { BARE, lines, PALE, patch, SHADE, sheet, SMALL, view, WIDE } from './tools.mjs';

/* ------------------------------------------------------------------ paper */

/** A leaf of paper, from u0 to u1 and from v0 to v1 of its own measure. It sets out through `from`, `lie` degrees up from the
 *  x axis, and p further on it has turned `bend(p)` degrees more; it rolls round a line `skew` degrees off the z axis, so that one
 *  corner lifts first. Where it shows its back it is in the shade. Broken lines within a frame stand for the writing. With a
 *  `point` it is the flap of a binding, with its medallion. */
function leaf(eye, { from = [0, 0, 0], lie = 0, u: [u0, u1], v: [v0, v1], point = 0, skew = 0, bend, rows = 9, dash = '9 2 14 2 6 2 11 2' }) {
  const [t, s, N] = [rad(lie), rad(skew), 60];
  // the directions it rolls in, the line it rolls round, and what stands upright on both where it sets out
  const roll = [Math.cos(s) * Math.cos(t), Math.cos(s) * Math.sin(t), Math.sin(s)];
  const round = [-Math.sin(s) * Math.cos(t), -Math.sin(s) * Math.sin(t), Math.cos(s)];
  const upright = [-Math.sin(t), Math.cos(t), 0];
  const p = ([u, v]) => u * Math.cos(s) + v * Math.sin(s);
  const corners = [[u0, v0], [u1, v0], ...(point ? [[u1 + point, (v0 + v1) / 2]] : []), [u1, v1], [u0, v1]];
  const [least, most] = [Math.min(...corners.map(p)), Math.max(...corners.map(p))];
  const step = (most - least) / N;
  const came = [[0, 0]]; // how far it has come, forwards and upwards, at least + i steps
  for (let i = 0; i < N; i++) {
    const turn = rad(bend(least + (i + 0.5) * step));
    came.push([came[i][0] + Math.cos(turn) * step, came[i][1] + Math.sin(turn) * step]);
  }
  const at = (q) => {
    const k = Math.min(N - 1e-6, Math.max(0, (q - least) / step));
    return [0, 1].map((j) => between(came[Math.floor(k)][j], came[Math.floor(k) + 1][j], k % 1));
  };
  const [x0, y0] = at(0);
  const space = (c) => {
    const [[x, y], z] = [at(p(c)), c[1] * Math.cos(s) - c[0] * Math.sin(s)];
    return [0, 1, 2].map((i) => from[i] + (x - x0) * roll[i] + (y - y0) * upright[i] + z * round[i]);
  };
  const put = (c) => eye.put(...space(c));
  const face = (q) => eye.near(...[0, 1, 2].map((i) => Math.cos(rad(bend(q))) * upright[i] - Math.sin(rad(bend(q))) * roll[i])) > 0;

  // the stretches of it between the places where it turns its other side to us, the farthest first
  const parts = [];
  for (let i = 0; i < N; i++) {
    const [start, up] = [least + i * step, face(least + (i + 0.5) * step)];
    if (parts.length && parts[parts.length - 1].up === up) parts[parts.length - 1].end = start + step;
    else parts.push({ up, start, end: start + step });
  }
  const depth = ({ start, end }) => eye.near(...space([((start + end) / 2) * Math.cos(s), ((start + end) / 2) * Math.sin(s)]));
  const cut = (points, inside) =>
    points.flatMap((c, i) => {
      const next = points[(i + 1) % points.length];
      const [d, e] = [inside(c), inside(next)];
      return [...(d >= 0 ? [c] : []), ...(d * e < 0 ? [[0, 1].map((j) => between(c[j], next[j], d / (d - e)))] : [])];
    });
  const fine = (points) => points.flatMap((c, i) => (i ? range(14).slice(1).map((k) => [0, 1].map((j) => between(points[i - 1][j], c[j], k))) : [c]));

  const [mu, mv] = [(u1 - u0) * 0.15, (v1 - v0) * 0.12];
  const margin = point ? corners.map(([u, v]) => [between((u0 + u1) / 2, u, 0.82), v * 0.86]) : [[u0 + mu, v0 + mv], [u1 - mu, v0 + mv], [u1 - mu, v1 - mv], [u0 + mu, v1 - mv]];
  const text = rows ? range(rows - 1, v0 + mv * 1.75, v1 - mv * 1.75).map((v) => fine([[u0 + mu * 1.4, v], [u1 - mu * 1.4, v]])) : [];
  // a pointed oval, and a small pendant above and below it
  const medallion = () => [[0, 0.17], [-0.25, 0.045], [0.25, 0.045]].map(([v, long]) => patch([1, -1].flatMap((side) => range(12, -1, 1).slice(1).map((q) => put([u1 * 0.84 + side * long * 0.46 * (1 - q * q) ** 0.8, v + side * q * long]))), SHADE, 0.8, 0.1)).join('');
  return parts
    .sort((m, n) => depth(m) - depth(n))
    .map(({ up, start, end }) => {
      const part = cut(cut(corners, (c) => p(c) - start + 1e-9), (c) => end + 1e-9 - p(c));
      const seen = (list) => list.flatMap((l) => shown(l, (c) => p(c) > start - 1e-6 && p(c) < end + 1e-6)).map((l) => l.map(put));
      return (
        patch(fine([...part, part[0]]).map(put), up ? PALE : SHADE, 1.1, 0.12, 24) +
        lines(seen([fine([...margin, margin[0]])]), 0.6, 0.15, 24) +
        lines(seen(text), 1.1, 0.2).replace('/>', ` stroke-dasharray='${dash}' stroke-linecap='butt'/>`)
      );
    })
    .concat(point ? medallion() : [])
    .join('');
}

/* ------------------------------------------------------------------ the stand and the book */

const RISE = 0.68; // how steeply the two boards of the stand rise, radians
const [dx, dy] = [Math.cos(RISE), Math.sin(RISE)];

/** The stand, its legs `L` long */
function lectern({ put }, L) {
  const [W, T] = [0.68, 0.055]; // half its depth, how thick its boards are
  const leg = (side) => (u, v, w = 0) => put(side * (u * dx + w * dy), -u * dy + w * dx, v);
  const rest = (side) => (u, v, w = 0) => put(side * (u * dx - w * dy), u * dy + w * dx, v);
  // the opening between the two feet: a keel arch, k times as large
  const arch = (k) => {
    const half = [[[L, 0.42], [L - 0.2, 0.43], [L - 0.3, 0.4], [L - 0.38, 0.27]], [[L - 0.38, 0.27], [L - 0.44, 0.16], [L - 0.5, 0.08], [L - 0.6, 0]]].flatMap((b) => range(8).map((t) => bezier(b, t))).map(([u, v]) => [L - (L - u) * k, v * k]);
    return [...half, ...half.slice(0, -1).reverse().map(([u, v]) => [u, -v])];
  };
  const round = (on, u, r, n = 28) => range(n, 0, 2 * Math.PI).map((a) => on(u + r * Math.cos(a), r * Math.sin(a)));
  const star = (on, u, r) => range(16, 0, 2 * Math.PI).slice(0, -1).map((a, i) => on(u + (i % 2 ? r * 0.72 : r) * Math.cos(a), (i % 2 ? r * 0.72 : r) * Math.sin(a)));
  const board = (side) => {
    const on = leg(side);
    const face = [[0, -W], [L, -W], ...arch(1).map(([u, v]) => [u, -v]), [L, W], [0, W]];
    return (
      patch(face.map(([u, v]) => on(u, v)), side > 0 ? PALE : SHADE, 1.2, 0.15, 18) +
      (side < 0 ? '' : lines([arch(1.13).filter(([u]) => u <= L).map(([u, v]) => on(u, v)), [on(0.07, -W + 0.06), on(L - 0.03, -W + 0.06)], [on(0.07, W - 0.06), on(L - 0.03, W - 0.06)], round(on, 0.27, 0.205), round(on, 0.27, 0.07)], 0.8, 0.2, 24) + patch(star(on, 0.27, 0.165), BARE, 1))
    );
  };
  // the ends of the boards, seen from the front: a flat X
  const end = (side) => patch([leg(side)(L, W), leg(side)(0, W), rest(-side)(0, W), rest(-side)(1.08, W), rest(-side)(1.08, W, -T), leg(side)(L, W, -T)], SHADE, 1.1, 0.15, 30);
  return board(-1) + board(1) + end(1) + end(-1);
}

/** The stand with the book on it, its hinge at `at`; and leaves that have come off, [where, how large, turned how, rolled how] */
function scene(at, size, loose, { legs = 1.14, flap = true, rows, dash } = {}) {
  const eye = view({ at, size, yaw: -0.36, pitch: 0.6 });
  const rest = (180 * RISE) / Math.PI;
  const page = (lie, skew, bend) => leaf(eye, { from: [0, 0.04, 0], lie, u: [0, 1], v: [-0.6, 0.6], skew, bend, rows, dash });
  return (
    lectern(eye, legs) +
    // the flap of the binding, that is laid over the edge of a closed book
    (flap ? leaf(eye, { from: [-1.02 * dx, 1.02 * dy, 0], lie: 180 - rest, u: [0, 0.24], v: [-0.62, 0.62], point: 0.26, bend: (p) => 62 * ease(-0.05, 0.4, p), rows: 0 }) : '') +
    page(rest + 16, 0, (p) => -16 * ease(0, 0.4, p)) +
    page(180 - rest - 14, 0, (p) => 14 * ease(0, 0.4, p)) +
    page(118, 10, (p) => 52 * ease(0.1, 1, p)) +
    page(98, 14, (p) => 96 * ease(0.12, 1.05, p)) +
    page(76, 18, (p) => 70 * ease(0.1, 1, p)) +
    loose.map(([to, large, [yaw, pitch, roll], [skew, a, b], n]) => leaf(view({ at: to, size: large, yaw, pitch, roll }), { u: [-0.36, 0.36], v: [-0.5, 0.5], skew, bend: (p) => a * p + b * p * p, rows: n, dash })).join('')
  );
}

const onWide = () =>
  sheet(
    WIDE,
    scene([540, 262], 134, [
      [[362, 98], 112, [-0.5, 0.9, 0.42], [30, 130, 60], 8],
      [[246, 50], 84, [0.6, 1, -0.3], [-30, -190, 60], 8],
      [[152, 84], 60, [-0.7, 0.7, 0.9], [20, 180, 0], 7],
      [[62, 44], 42, [0.4, 0.9, 0.2], [40, 140, 80], 6],
    ]),
    { fade: [20, 330, 0.5] },
  );

/** On a phone: the stand half out of the window, and three leaves above the heading that follows */
const onSmall = () =>
  sheet(
    SMALL,
    scene([282, 97], 74, [
      [[168, 52], 60, [-0.5, 0.9, 0.42], [30, 130, 60], 5],
      [[102, 34], 44, [0.6, 1, -0.3], [-30, -190, 60], 5],
      [[47, 55], 31, [-0.7, 0.7, 0.9], [20, 180, 0], 4],
    ], { legs: 0.84, flap: false, rows: 6, dash: '6 1.6 9 1.6 4 1.6' }),
    { weight: 1.1, fade: [20, 160, 0.55] },
  );

export const wide = onWide();
export const small = onSmall();
