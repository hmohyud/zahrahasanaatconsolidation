/**
 * Stories of sight. The drawing of seeing as the Book of Optics has it, which Ibn al-Haytham wrote in Fatimid Cairo: the coats of
 * the eye cut open with rule and compasses, and from each point of the thing that is seen one straight line to the middle of
 * the eye. What it sees is an iris, on the line between the bands; its hollow nerve leads off over the edge.
 */
import { bezier, f, line } from '../../tools.mjs';
import { rad, range } from '../../relics/tools.mjs';
import { BARE, laid, lines, PALE, patch, path, pose, SHADE, shape, sheet, SMALL, ticks, way, WIDE } from './tools.mjs';

const dots = (list, r) => path(list.map(([x, y]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 0 .1Z`).join(''), "fill='#fff' stroke='none'");
/** A place on a circle round [c, 0], u to the front and v upwards */
const on = (c, r, deg) => [c + r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];

/** The eye cut open: 100 from its middle to its outer side, u towards what it looks at and v upwards. Its three coats run on round
 *  the hollow nerve, which leaves it at the angle OUT, a little below its axis, and goes on through `nerve`, `thick` broad. */
const OUT = 203;
function eye(put, size, nerve, thick, grain) {
  const tube = way(put(...on(0, 66, OUT)), put(...on(0, 108, OUT)), ...nerve);
  // where two coats meet: a circle, from `front` round the upper (1) or the lower side (-1), then along the nerve, `h` from its middle
  const seam = (k, front, r, h) => {
    const open = (Math.asin((h * thick) / size / r) * 180) / Math.PI + 7;
    const ring = range(50, k * front, (k > 0 ? 0 : -360) + OUT - k * open).map((d) => put(...on(0, r, d)));
    const start = Math.sqrt(r * r - ((h * thick) / size) ** 2) * size - 57 * size;
    const side = tube.side(start, tube.run, -k * h * thick);
    const [p, q, m, n] = [ring[ring.length - 2], ring[ring.length - 1], side[0], side[1]];
    const step = Math.hypot(m[0] - q[0], m[1] - q[1]) * 0.6;
    const go = ([x0, y0], [x1, y1]) => [((x1 - x0) * step) / Math.hypot(x1 - x0, y1 - y0), ((y1 - y0) * step) / Math.hypot(x1 - x0, y1 - y0)];
    const [t, u] = [go(p, q), go(m, n)];
    const bend = range(8).slice(1, -1).map((w) => bezier([q, [q[0] + t[0], q[1] + t[1]], [m[0] - u[0], m[1] - u[1]], m], w));
    return [...ring, ...bend, ...side];
  };
  const both = (draw) => draw(1, PALE) + draw(-1, SHADE);
  const coat = (outer, inner) => both((k, fill) => patch([...seam(k, ...outer), ...seam(k, ...inner).reverse()], fill, 1.1, 0.12, 30));
  const pearls = lines([1, -1].map((k) => seam(k, 28, 94, 0.41)), f(3 * grain * size), 0.2).replace('/>', ` stroke-dasharray='0 ${f(6.6 * grain * size)}'/>`);
  const net = lines([1, -1].map((k) => range(40, k * 47, (k > 0 ? 0 : -360) + OUT - k * 11).map((d) => put(...on(0, 76, d)))), f(7 * size), 0.2).replace('/>', ` stroke-linecap='butt' stroke-dasharray='.7 ${f(3.1 * grain * grain * size)}'/>`);
  // the horn-like coat in front, a part of a smaller circle; behind it the iris round its opening, and the lens on its threads
  const horn = patch([...range(30, -53.9, 53.9).map((d) => put(...on(62, 50, d))), ...range(30, 69, -69).map((d) => put(...on(62, 44, d)))], PALE, 1.1, 0.12, 30);
  const iris = both((k, fill) => shape([laid((u, v) => put(u, k * v), [[76.2, 44], [84, 38, 86, 28, 85.5, 19], [84, 16.5, 81.5, 16.5, 80.5, 19], [79, 28, 76, 34, 69.3, 40]], true)], fill, 1));
  const lens = [...range(20, -47, 47).map((d) => put(...on(28, 38, d))), ...range(20, 118, 242).map((d) => put(...on(68.5, 31.5, d)))];
  const threads = ticks([1, -1].flatMap((k) => range(5).map((t) => [put(50 + 6 * t, k * 28), put(57 + 11 * t, k * (52 - 12 * t))])), 0.6);
  return coat([23.8, 100, 0.5], [27.8, 88, 0.33]) + coat([30, 88, 0.33], [30, 80, 0.2]) + coat([46, 80, 0.2], [46, 72, 0.12]) + pearls + net + horn + iris + threads + patch(lens, '#fff', 0.8, 0.12, 40);
}

/** An iris as the album painters of the Mughals stood it on the page, `put` laying it out: u to the right, v down, 0 0 where the petals join */
function flower(put, fine) {
  const petal = (fill, ...by) => shape([laid(put, by, true)], fill, 1.1);
  const veins = (...list) => (fine ? shape(list.map((by) => laid(put, by)), 'none', 0.6) : '');
  return (
    // the leaves behind, the stem with a bud, the leaves in front
    petal(SHADE, [-10, 173], [-16, 140, -34, 108, -62, 84], [-44, 112, -28, 140, -2, 173]) + petal(PALE, [2, 173], [12, 140, 26, 108, 46, 76], [40, 110, 28, 142, 14, 173]) +
    petal(PALE, [-5, 128], [-14, 116, -28, 108, -31, 92], [-34, 80, -31, 66, -26, 58], [-20, 68, -18, 82, -20, 92], [-14, 102, -4, 112, 0, 124]) + veins([[-26, 60], [-30, 72, -28, 84, -22, 96]]) +
    petal(PALE, [-2.4, 60], [-3, 100, -4, 140, -5, 173], [-3, 173, -1, 173, 1, 173], [2, 140, 3, 100, 2.8, 60]) +
    petal(PALE, [-6, 173], [-8, 150, -16, 126, -30, 108], [-12, 120, 2, 146, 4, 173]) + petal(SHADE, [6, 173], [14, 150, 36, 128, 66, 124], [44, 134, 26, 152, 18, 173]) +
    // the sheath and the ovary
    petal(SHADE, [-1, 96], [-10, 84, -9, 66, -3, 50], [2, 60, 5, 80, -1, 96]) + petal(PALE, [0, 96], [-3, 80, 1, 64, 5, 48], [11, 64, 10, 84, 0, 96]) +
    // three petals that stand, three that fall
    petal(SHADE, [-5, -2], [-14, -18, -27, -30, -23, -48], [-19, -61, -8, -65, 1, -71], [9, -65, 20, -60, 22, -47], [25, -30, 13, -17, 5, -2]) + veins([[-4, -30], [-7, -42, -6, -52, -1, -62]], [[5, -30], [9, -41, 8, -50, 4, -60]]) +
    petal(PALE, [-3, 0], [-12, -10, -35, -16, -39, -34], [-42, -51, -31, -63, -13, -65], [-20, -56, -16, -46, -12, -36], [-9, -24, -4, -12, -2, 0]) + veins([[-8, -12], [-22, -24, -30, -38, -24, -54]], [[-6, -14], [-14, -26, -20, -38, -19, -52]]) +
    petal(PALE, [3, 0], [12, -8, 33, -14, 39, -30], [44, -47, 34, -61, 16, -66], [22, -55, 18, -44, 13, -34], [9, -22, 5, -12, 2, 0]) + veins([[8, -11], [22, -21, 31, -36, 26, -53]], [[6, -13], [15, -25, 21, -38, 21, -51]]) +
    petal(PALE, [-3, -2], [-16, -15, -37, -17, -49, -4], [-59, 7, -60, 25, -53, 40], [-46, 36, -38, 30, -34, 20], [-28, 8, -14, 6, -3, 4]) + veins([[-12, -4], [-30, -9, -46, 2, -51, 28]], [[-14, 0], [-28, -3, -40, 6, -46, 26]]) +
    petal(SHADE, [3, -2], [17, -13, 39, -13, 50, 0], [59, 12, 58, 29, 50, 43], [43, 38, 37, 31, 33, 21], [27, 9, 14, 7, 3, 4]) + veins([[13, -3], [30, -7, 46, 5, 49, 31]], [[14, 1], [28, -1, 39, 8, 44, 28]]) +
    petal(PALE, [-6, -5], [-9, 6, -26, 13, -26, 32], [-25, 46, -11, 53, 1, 59], [12, 53, 26, 46, 25, 31], [25, 13, 9, 6, 6, -5]) + veins([[-6, 12], [-16, 22, -17, 34, -10, 46]], [[6, 12], [16, 22, 17, 34, 11, 46]], [[-3, 28], [-6, 36, -5, 44, -2, 51]], [[3, 28], [6, 36, 6, 44, 3, 51]]) +
    petal('#fff', [-3, -6], [-5, 6, -3, 17, 0, 25], [3, 17, 5, 6, 3, -6])
  );
}

/** The eye at `at` looking `turn` degrees upwards to the left, at the flower: at the points `seen` of it, told from its top down */
function seeing({ at, size, turn, nerve, thick, stand, seen, fine }) {
  const points = seen.map((p) => stand(...p));
  // each line from its point to the middle and on to the net behind: bare where it crosses the solid gold of the lens
  const aim = points.map(([x, y]) => { const l = Math.hypot(x - at[0], y - at[1]); return [(x - at[0]) / l, (y - at[1]) / l]; });
  const place = (i, r) => [0, 1].map((j) => at[j] + aim[i][j] * r * size);
  const each = (from, to) => points.map((p, i) => [from === null ? p : place(i, from), place(i, to)]);
  return (
    path(`${line([at, ...points])}Z${line([at, ...points.map((p, i) => place(i, -72))])}Z`, "fill='#181818' stroke='none'") + flower(stand, fine) + eye(pose({ at, turn: 180 + turn, size }), size, nerve, thick, fine ? 1 : 1.35) +
    ticks([...each(null, 65), ...each(37, -72)], 0.8) + ticks(each(64, 38), 0.8, `stroke='${BARE}'`) + dots([at, ...points, ...each(0, -72).map(([, p]) => p)], fine ? 1.8 : 1.2)
  );
}

export const wide = sheet(
  WIDE,
  seeing({ at: [482, 172], size: 1.2, turn: 6, nerve: [[626, 250], [668, 264]], thick: 42, stand: pose({ at: [150, 106], size: 0.73 }), seen: [[1, -71], [40, -36], [54, 8], [50, 43], [46, 76], [66, 124]], fine: true }),
  { fade: [80, 330, 0.6] },
);
/** On a phone the same two, closer to each other: the flower stands on the line there too */
export const small = sheet(
  SMALL,
  seeing({ at: [234, 80], size: 0.57, turn: 4, nerve: [[302, 114], [322, 121]], thick: 20, stand: pose({ at: [62, 42], size: 0.358 }), seen: [[1, -71], [54, 8], [50, 43], [66, 124]] }),
  { weight: 1, fade: [30, 170, 0.65] },
);
