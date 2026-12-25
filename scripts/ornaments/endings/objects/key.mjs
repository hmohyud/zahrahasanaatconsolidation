/**
 * Stories of doors that opened. A forged key, two interlaced squares pierced in the ring of its bow, stands at the lock of a door that
 * comes in aslant from the edge; from the key hangs a cord with its tassel.
 */
import { bezier, f } from '../../tools.mjs';
import { rad, range } from '../../relics/tools.mjs';
import { BARE, lines, PALE, patch, path, polar, pose, SHADE, shape, sheet, SMALL, ticks, view, WIDE } from './tools.mjs';

const curve = (...parts) => parts.flatMap((b, i) => range(10).slice(i ? 1 : 0).map((t) => bezier(b, t)));

/** The bow: a flat round plate, the middle of it at [BOW, 0], cut open so that a ring is left and in it two squares, one turned on the other,
 *  round an opening like a flower. Each strap of the squares is 2 `half` broad and runs `from` the middle of the plate. */
const BOW = 324;
function bow(put, fine) {
  const [outer, inner, from, half] = [66, 53, 36.5, 3.25];
  const at = (r, deg) => put(...polar([BOW, 0], r, deg));
  const arc = (r, a, b, n = 40) => range(n, a, b).map((d) => at(r, d));
  const eight = (draw) => range(8, 0, 360).slice(1).map(draw).join('');
  // the holes: between the ring and the squares, in the eight points, and in the middle
  const [tip, base] = [Math.SQRT2 * (from - half), from + half];
  const edge = (Math.acos(base / inner) * 180) / Math.PI;
  const rim = eight((d) => patch([...arc(inner, d + 45 - edge, d + edge, 10), at(base / Math.cos(rad(22.5)), d + 22.5)], BARE, 1, 0.1, 30));
  const points = eight((d) => patch([[tip, 0], [base, tip - base], [base, base - tip]].map(([u, v]) => at(Math.hypot(u, v), d + (Math.atan2(v, u) * 180) / Math.PI)), BARE, 0.9, 0.1, 5));
  const middle = patch(range(96, 0, 360).slice(1).map((d) => at(26.5 + 8.5 * Math.abs(Math.sin(rad(d * 4))) ** 0.55, d)), BARE, 1, 0.15, 30);
  // the plate runs in a curve into the collar of the shank
  const neck = (k) => { const [u, v] = polar([BOW, 0], outer, 158); return range(8).map((t) => put(...bezier([[252, k * 8], [257, k * 8.5], [260, k * 15], [u, k * v]], t))); };
  return (
    patch([...neck(1), ...arc(outer, 158, -158, 80), ...neck(-1).reverse()], PALE, 1.3, 0.12, 30) + patch([...neck(1), ...arc(outer, 158, 0), at(0, 0)], SHADE, 0) +
    (fine ? lines([arc(62, 0, 360, 80)], 0.6) : '') + rim + points + middle
  );
}

/** The key, told of from its tip on, u along it and v to its lower side */
function key(put, fine) {
  // the bar: [how far from the tip, half as thick]; a collar is a step, a knob is round
  const collar = (u, w, r) => [[u, r], [u + w, r]];
  const knob = (u, w, r0, r) => range(8).map((t) => [u + w * t, r0 + (r - r0) * Math.sin(Math.PI * t) ** 0.7]);
  const bar = [[0, 2.6], [20, 3.4], [20, 5.5], [74, 5.5], ...collar(76, 6, 9), [84, 5.5], ...collar(86, 3.5, 7.5), [90, 5.4], [204, 6.6], ...collar(204, 4, 10), ...knob(209, 24, 6.5, 13), ...collar(234, 4, 10), [239, 6], [247, 7], ...collar(247, 5, 12)];
  const side = (k) => bar.map(([u, r]) => put(u, k * r));
  // the wards: three teeth, a slit above two of them, and a hole of eight points
  const bit = [[26, 4], [26, 58], [37, 58], [37, 46], [43, 46], [43, 58], [55, 58], [55, 46], [61, 46], [61, 58], [71, 58], [71, 4]].map((p) => put(...p));
  const eye = range(16, 0, 360).slice(1).map((a, i) => put(...polar([48.5, 26], i % 2 ? 10 : 6.6, a)));
  return (
    patch(bit, PALE, 1.2) + patch(eye, BARE, 0.9) + ticks([[put(32, 10), put(32, 38)], [put(65, 10), put(65, 38)]], 0.8) +
    bow(put, fine) +
    patch([...side(1), ...side(-1).reverse()], PALE, 1.2) + patch([...side(1), ...[...bar].reverse().map(([u]) => put(u, 0))], SHADE, 0)
  );
}

/** The door leaf with its frame and studs, and on it the plate of the lock, in the door's own measure: z along it, y up */
function door(put, [z0, z1, y0, y1], size) {
  const on = ([z, y]) => put(0, y, z);
  const round = (r, n = 48) => range(n, 0, 360).slice(1).map((a) => on(polar([0, 0], typeof r === 'function' ? r(a) : r, a)));
  const lobed = (a) => 70 + 9 * Math.abs(Math.sin(rad(a * 6))) ** 0.6;
  const petal = (a) => range(12, 0, 360).slice(1).map((b) => { const [u, v] = [51 + 8 * Math.cos(rad(b)), 5.2 * Math.sin(rad(b))]; return on([u * Math.cos(rad(a)) - v * Math.sin(rad(a)), u * Math.sin(rad(a)) + v * Math.cos(rad(a))]); });
  const panel = (low, high) => [[z0 + 30, low], [z0 + 30, high], [z1, high], [z1, low]];
  const inside = (low, high) => [[z1, high - 7], [z0 + 38, high - 7], [z0 + 38, low + 7], [z1, low + 7]].map(on);
  const [sill, rail] = [y0 + 28, -92];
  const studs = [...range(14, y0 + 14, y1 - 14).map((y) => [z0 + 15, y]), ...[y1 - 14, rail - 14, y0 + 14].flatMap((y) => range(9, z0 + 42, z0 + 270).map((z) => [z, y]))];
  return (
    patch([[z0, y0], [z0, y1], [z1, y1], [z1, y0]].map(on), PALE, 1.2) + [[rail, y1 - 28], [sill, rail - 28]].map((p) => patch(panel(...p).map(on), SHADE, 1) + lines([inside(...p)], 0.7)).join('') +
    ticks(studs.map(([z, y]) => [on([z, y - 1.5]), on([z, y + 1.5])]), f(2.6 * size)) +
    patch(round(lobed, 144), PALE, 1.2, 0.12, 30) + patch(round(62), SHADE, 1) + range(12, 0, 360).slice(1).map((a) => patch(petal(a), BARE, 0.8)).join('') + patch(round(37), PALE, 1) + patch(round(29), PALE, 0.9)
  );
}

/** A cord from `from`, `long` down to its tassel */
function tassel([x, y], long, s) {
  const head = [[0, 0], [3.4, 2], [3.4, 9], [2, 11]];
  const skirt = [[2, 11], [5.5, 17], [6.4, 30], [7, 44]];
  const at = ([u, v]) => [x + u * s, y + long + v * s];
  const half = [...curve([head[0], head[1], head[2], head[3]], skirt)];
  const shape = [...half, ...[...half].reverse().map(([u, v]) => [-u, v])].map(at);
  return ticks([[[x - 1 * s, y], [x - 1.6 * s, y + long * 0.5], [x, y + long]], [[x + 1.6 * s, y], [x + 1.4 * s, y + long * 0.5], [x, y + long]]], 1) + patch(shape, PALE, 1.1) + patch([...half.map(at), at([0, 44]), at([0, 0])], SHADE, 0) + ticks([-4.4, -2, 0.6, 3, 5].map((u) => [at([u * 0.45, 12]), at([u * 0.95, 26]), at([u * 1.1, 43])]), 0.7) + ticks([[at([-2.6, 11]), at([2.6, 11])], [at([-2.8, 13]), at([2.8, 13])]], 0.8);
}

/** All of it: the keyhole at `at`, `size` times as large as told, the door as far up and down as `leaf` says, the cord `long` */
function scene(at, size, leaf, long) {
  const { put } = view({ at, size, yaw: 0.42, pitch: 0.2 });
  // the key stands upright on the door: it points where the door faces
  const [a, b] = [put(0, 0, 0), put(-1, 0, 0)];
  const flat = pose({ at: put(0, 4, 0), turn: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, size });
  const hole = [...range(16, 235, -55).map((d) => polar([0, 4], 9, d)), [4, -26], [-4, -26]].map(([z, y]) => put(0, y, z));
  // an eye at the end of the bow; the ring hangs in it, on the left behind its rim
  const [x, y] = flat(397, 0);
  const r = 8 * size;
  const round = (radius, from = 0, to = 360) => range(24, from, to).map((d) => polar([x, y], radius * size, d));
  const eye = patch(round(8.5).slice(1), PALE, 1.2) + patch(round(3.8).slice(1), BARE, 0.9);
  const ring = path(`M${f(x - r)} ${f(y + r)}a${f(r)} ${f(r)} 0 1 1 0 .1`, `stroke-width='${f(3 * size)}'`);
  const [out, inn] = [round(8.5, 95, 190), round(3.8, 190, 95)];
  const rim = patch([...out, ...inn], PALE, 0) + lines([out, inn], 1);
  return door(put, leaf, size) + patch(hole, '#fff', 0.8) + eye + ring + rim + key((u, v) => flat(u, -v), size > 0.6) + tassel([x, y + r * 2.1], long, size);
}

export const wide = sheet(WIDE, scene([597, 184], 1, [-136, 190, -215, 150], 36));
/** On a phone the door is lower and the cord shorter: the heading stands right below */
export const small = sheet(SMALL, scene([284, 73], 0.48, [-136, 190, -200, 110], 10), { weight: 1.1 });
