/**
 * Outreach, "Our approach": a lane at night. Far away its doors are still shut; each nearer one stands further open,
 * and more light falls out of it into the lane. All of it is seen from the middle of the lane, the houses on the
 * right. Lengths are in the lane's own units: x to the right of the eye, h above the ground, z away from the eye.
 */
import { svg } from '../tools.mjs';
import { drawing, keel, read, rect, round } from './drawing.mjs';
import { add, cut, dice, inside, mix, points, range, sub, toward } from './tools.mjs';

let put;
let look;
let roll;
let seen; // a place in the lane, on the sheet
let wall; // how far to the right the houses stand
let turn; // which of the lights is being drawn: 1 is the furthest

/** Lines are thinner the further away they are: outlines, parts, fine work */
const weights = (z) => (z < 1130 ? [1.3, 0.85, 0.55] : z < 1660 ? [1.05, 0.7, 0.45] : z < 2400 ? [0.85, 0.6, 0.4] : [0.7, 0.5, 0.35]);
/** On the houses' front: u to the right (towards us), v upwards negative, 0 at z on the ground */
const front = (z, x = wall) => ([u, v]) => seen(x, -v, z - u);
/** Across the lane, facing us */
const facing = (z, x = wall) => ([u, v]) => seen(x + u, -v, z);
const ground = ([x, z]) => seen(x, 0, z);

/* ---- the light on the ground ---- */
/** The part of a line that lies in a convex patch */
const within = (patch, a, b) => {
  let [t0, t1] = [0, 1];
  const turn = Math.sign(patch.reduce((s, p, i) => { const n = patch[(i + 1) % patch.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0));
  for (let i = 0; i < patch.length; i++) {
    const [p, q] = [patch[i], patch[(i + 1) % patch.length]];
    const side = (v) => turn * ((q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]));
    const [m, n] = [side(a), side(b)];
    if (m < 0 && n < 0) return null;
    if (m < 0) t0 = Math.max(t0, m / (m - n));
    if (n < 0) t1 = Math.min(t1, m / (m - n));
  }
  return t1 - t0 > 0.02 ? [t0, t1].map((t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)]) : null;
};
/** What falls out of a door that stands open by `angle`: through the gap between its near post and its leaf */
const light = (z, w, angle, reach, strength) => {
  const lamp = [wall + 190, z + 20];
  const post = [wall, z - w / 2];
  const tip = angle < 90 ? [wall - w * Math.sin((angle * Math.PI) / 180), z + w / 2 - w * Math.cos((angle * Math.PI) / 180)] : [wall, z + w / 2];
  const cast = (p) => { const d = sub(p, lamp); return add(p, d, (wall - reach - p[0]) / d[0]); };
  const patch = [post, cast(post), cast(tip), tip];
  const [from, to] = [ground([wall, z]), ground([wall - reach, z])];
  const stones = [];
  const [x0, z0, z1] = [wall - reach, Math.min(...patch.map((p) => p[1])), Math.max(...patch.map((p) => p[1]))];
  for (let x = wall - 20, row = 0; x > x0 - 60; x -= 58, row++) {
    const cut = within(patch, [x, z0 - 10], [x, z1 + 10]);
    if (cut) stones.push(cut);
    for (let q = Math.floor(z0 / 96) * 96 + (row % 2) * 48; q < z1; q += 96) {
      const joint = within(patch, [x, q], [x - 58, q]);
      if (joint) stones.push(joint);
    }
  }
  return { patch, stones, from, to, strength };
};

/* ---- a door ---- */
/** The leaf as a frame of its own: 0…w wide, 0…-h high; a star of eight in the middle, borders, a ring to knock with */
const leaf = (map, w, h, [bold, thin, hair], fine) => {
  if (fine) {
    const [x0, x1] = [w * 0.1, w * 0.9];
    const r = (x1 - x0) / 6;
    // the ring to knock with
    put(round(r * 0.42, x1 - r * 0.2, -h * 0.4), { map, weight: thin, open: true });
    put(round(r * 0.16, x1 - r * 0.2, -h * 0.4 - r * 0.44), { map, weight: thin, fill: 0.9 });
    // three stars across; between them the crosses
    const stars = (y, rows) => range(rows * 3).map((i) => {
      const c = [x0 + r * (1 + 2 * (i % 3)), y + r * (1 + 2 * Math.floor(i / 3))];
      return `M${range(16).map((k) => add(c, toward(k * 22.5), k % 2 ? r * 0.765 : r).join(' ')).join('L')}Z`;
    }).join('');
    const field = -h * 0.5 - r * 4;
    put(stars(field, 4) + stars(-h * 0.06 - r * 2, 1) + stars(-h * 0.94, 1), { map, weight: hair, open: true });
    put(rect(x0, field, x1, field + r * 8) + rect(x0, -h * 0.06 - r * 2, x1, -h * 0.06) + rect(x0, -h * 0.94, x1, -h * 0.94 + r * 2), { map, weight: hair, open: true });
  } else put(rect(w * 0.16, -h * 0.9, w * 0.84, -h * 0.52) + rect(w * 0.16, -h * 0.44, w * 0.84, -h * 0.08), { map, weight: hair, open: true });
  put(rect(0, -h, w, 0), { map, weight: bold, fill: 0.12 });
};
/** What one can see through a doorway: left, right, top and foot on the sheet */
const opening = (z, w, h) => {
  const [a, b] = [seen(wall, h + 14, z + w / 2), seen(wall, 14, z - w / 2)];
  return [a[0], b[0], seen(wall, h + 14, z - w / 2)[1], b[1]];
};
/** The leaf turns on the far post and opens into the lane */
const swung = (z, angle, { w = 150, h = 292 } = {}) => {
  const a = (angle * Math.PI) / 180;
  leaf(([u, v]) => seen(wall - u * Math.sin(a), 14 - v, z + w / 2 - u * Math.cos(a)), w, h, weights(z), z < 2500);
};
/** All the rest of the door, which stands behind its leaf */
const door = (z, angle, { w = 150, h = 292 } = {}) => {
  const [bold, thin, hair] = weights(z);
  const fine = z < 2500;
  const face = front(z);
  // the step
  put(`M${-w / 2 - 16} 0V-14H${w / 2 + 16}V0Z`, { map: front(z, wall - 34), weight: thin, fill: 0.06 });
  put(`M0 0V-14H34V0Z`, { map: ([u, v]) => seen(wall - 34 + u, -v, z - w / 2 - 16), weight: thin, fill: 0.06 });
  put(`M${-w / 2 - 16} -34H${w / 2 + 16}V0H${-w / 2 - 16}Z`, { map: ([u, v]) => seen(wall + v, 14, z - u), weight: thin, fill: 0.1 });
  // inside: light, and a second arch in it
  const lit = angle > 5 ? Math.min(0.72, 0.3 + angle / 200) : 0;
  let glow;
  if (lit) {
    // a lit room, and through its arch the lamp itself; both lie behind the opening, as seen from here
    look(opening(z, w, h));
    const lamp = seen(wall * 1.5 + 6, h * 0.66, z * 1.5);
    const tall = seen(0, 0, z)[1] - seen(0, h, z)[1];
    glow = { from: lamp, r: tall * 0.95, a: Math.min(0.9, lit + 0.2), b: lit * 0.62 };
    if (fine) {
      const room = (k) => ([u, v]) => seen(wall * k, -v, z * k - u);
      put(round(9, 6, -h * 0.66), { map: room(1.5), weight: 0, fill: 1, light: turn });
      put(`M6 ${-h * 1.3}V${-h * 0.69}`, { map: room(1.5), weight: hair, open: true });
      put(`${keel(8, -20, w * 0.62, -h * 0.66)}`, { map: room(1.24), weight: hair, fill: { from: lamp, r: tall * 0.62, a: 1, b: lit + 0.14 }, light: turn });
      put(keel(8, -20, w * 0.8, -h * 0.66), { map: room(1.24), weight: hair, open: true });
    }
    look();
    put(rect(-w / 2, -h - 14, w / 2, -14), { map: face, weight: thin, fill: glow, light: turn });
  } else put(rect(-w / 2, -h - 14, w / 2, -14), { map: face, weight: thin });
  // over it the carved shell, round it the arch of cut stones
  const top = -h - 14;
  const n = 9;
  const rib = (i, r) => { const t = Math.PI + (i / n) * Math.PI; return [Math.cos(t) * r, top - 8 + Math.sin(t) * r * (1 + 0.3 * Math.abs(Math.sin(t)) ** 5)]; };
  if (fine) {
    put(range(n).map((i) => `M${rib(i, w * 0.42).join(' ')}Q${rib(i + 0.5, w * 0.5).join(' ')} ${rib(i + 1, w * 0.42).join(' ')}`).join('') + range(n + 1).map((i) => `M${rib(i, w * 0.12).join(' ')}L${rib(i, w * 0.42).join(' ')}`).join(''), { map: face, weight: hair, open: true });
    put(round(w * 0.07, 0, top - 9), { map: face, weight: hair, fill: 0.5 });
  }
  put(`M${-w / 2 - 6} ${top}H${w / 2 + 6}V${top - 7}H${-w / 2 - 6}Z`, { map: face, weight: thin });
  put(keel(0, 0, w + 26, top - 6, 0.6), { map: face, weight: bold, fill: 0.08 });
  if (fine) put(keel(0, 0, w + 54, top - 6, 0.6), { map: face, weight: thin });
};

/* ---- what stands and hangs in the lane ---- */
const lantern = (z, h, lit) => {
  const [bold, thin, hair] = weights(z);
  const x = wall - 46;
  const map = facing(z, x);
  put('M-9 6L-11 34C-11 40 11 40 11 34L9 6Z', { map: ([u, v]) => map([u, v - h]), weight: thin, fill: lit, light: turn });
  put('M-9 6H9M-4 6L-5 38M4 6L5 38M-8.6 0L-3 -12H3L8.6 0ZM0-12V-26M-6 40H6L3 47H-3Z', { map: ([u, v]) => map([u, v - h]), weight: hair, open: true });
  put(`M0 ${-h - 26}C10 ${-h - 40} 34 ${-h - 30} 46 ${-h - 44}M46 ${-h - 60}V${-h - 20}M46 ${-h - 24}C32 ${-h - 24} 24 ${-h - 30} 22 ${-h - 37}`, { map, weight: thin, open: true });
};
/** The bars of a lattice, each from end to end */
const crossed = (u0, v0, u1, v1, step) => {
  const bars = [];
  for (let s = u0 - (v1 - v0) + step; s < u1; s += step) {
    const [a, b] = [Math.max(s, u0), Math.min(s + (v1 - v0), u1)];
    if (b > a) bars.push([[a, v0 + (a - s)], [b, v0 + (b - s)]], [[a, v1 - (a - s)], [b, v1 - (b - s)]]);
  }
  return bars;
};
const lines = (bars) => bars.map((bar) => `M${bar.map((p) => p.join(' ')).join('L')}`).join('');
const lattice = (map, u0, v0, u1, v1, step, weight) => put(lines(crossed(u0, v0, u1, v1, step)), { map, weight, open: true });
/** A bay of turned wood hanging over the lane, light behind it */
const bay = (z, w, h, high, out, glow, lit) => {
  const [bold, thin, hair] = weights(z);
  const [side, end] = [front(z, wall - out), ([u, v]) => seen(wall - out + u, -v, z - w / 2)];
  const step = z < 1160 ? 15 : z < 1750 ? 21 : 34;
  const rows = [h + high * 0.3, h + high * 0.86];
  const behind = lit ? { fill: Math.min(0.42, glow * 1.9), dim: glow * 0.5, light: turn } : { fill: glow }; // above an open door someone is at home
  range(3).forEach((i) => {
    const [u0, u1] = [-w / 2 + 6 + (i * (w - 6)) / 3, -w / 2 + (i + 1) * ((w - 6) / 3)];
    lattice(side, u0, -rows[1], u1, -rows[0], step, hair);
    put(rect(u0, -rows[1], u1, -rows[0]), { map: side, weight: thin, ...behind });
  });
  lattice(end, 5, -rows[1], out - 3, -rows[0], step, hair);
  put(rect(5, -rows[1], out - 3, -rows[0]), { map: end, weight: thin, ...behind });
  for (const [map, a, b] of [[side, -w / 2, w / 2], [end, 0, out]]) {
    put(`M${a} ${-h - high * 0.24}H${b}M${a} ${-h - high * 0.92}H${b}`, { map, weight: thin, open: true });
    put(rect(a, -h - high, b, -h), { map, weight: bold, fill: 0.09 });
  }
  // its little roof
  put(`M${-w / 2 - 8} ${-h - high}H${w / 2 + 8}V${-h - high - 8}H${-w / 2 - 8}Z`, { map: front(z, wall - out - 10), weight: thin, fill: 0.09 });
  put(rect(0, -h - high - 8, out + 10, -h - high), { map: ([u, v]) => seen(wall - out - 10 + u, -v, z - w / 2 - 8), weight: thin, fill: 0.09 });
};
/** What carries a bay: three brackets on the wall, the nearest first, so that each stands before the next. `wanted` is asked how far away one is */
const brackets = ([z, w, h, , out], wanted) => {
  for (const at of [z - w / 2 + 10, z, z + w / 2 - 10].filter(wanted)) {
    put(`M0 ${-h}C0 ${-h + 22} ${out * 0.4} ${-h + 34} ${out} ${-h + 48}V${-h}Z`, { map: ([p, v]) => seen(wall - out + p, -v, at), weight: weights(z)[1], fill: 0.09 });
  }
};
const pot = (z, x, k = 1) => {
  const [, thin, hair] = weights(z);
  const map = ([u, v]) => facing(z, wall - x)([u * k, v * k]);
  for (const [a, l, b] of [[-90, 70, 6], [-118, 58, -24], [-62, 58, 26], [-140, 44, -34], [-40, 44, 36]]) {
    const p = add([0, -40], toward(a), l * 0.5);
    const q = add(p, toward(a + b), l * 0.6);
    put(`M0-40Q${p.join(' ')} ${q.join(' ')}`, { map, weight: hair, open: true });
    const n = toward(a + b / 2 + 90);
    put(`M0-40Q${add(p, n, 8).join(' ')} ${q.join(' ')}Q${add(p, n, -8).join(' ')} 0-40Z`, { map, weight: thin, fill: 0.12 });
  }
  put('M-20-42C-20-36 20-36 20-42C20-48-20-48-20-42Z', { map, weight: thin });
  put('M-20-42C-18-30-15-10-13 0C-8 4 8 4 13 0C15-10 18-30 20-42C20-36-20-36-20-42Z', { map, weight: thin, fill: 0.14 });
};
/** A bench of stone at the foot of a wall, from z back to `to` */
const bench = (z, to) => {
  const [bold, thin] = weights(z);
  put(`M0 0V-46H${to - z}V0Z`, { map: front(to, wall - 52), weight: thin, fill: 0.08 });
  put(rect(0, -46, 52, 0), { map: facing(z, wall - 52), weight: thin, fill: 0.12 });
  put(`M0 0H${to - z}V52H0Z`, { map: ([u, v]) => seen(wall - v, 46, to - u), weight: bold, fill: 0.18 });
};
/** Where the lane ends: a gate across it, a light behind */
const gate = (z) => {
  const map = facing(z, wall - 500);
  put(keel(0, 0, 300, -290), { map, weight: 0.5, fill: 0.5 });
  put('M-260 0V-560H500V0Z', { map, weight: 0.5, fill: 0.08 });
  put(range(8).map((i) => rect(-260 + i * 100, -620, -200 + i * 100, -560)).join(''), { map, weight: 0.4, fill: 0.08 });
};
/** A small window with a pointed top; the bars of its lattice end where that begins */
const slit = (z, u, h) => {
  const [, thin, hair] = weights(z);
  const map = front(z);
  const arch = keel(u, -h, 30, -h - 40, 0.5);
  const [{ start, by }] = read(arch);
  const edge = [start, ...points({ start: by[0], by: by.slice(1, 3) }, 24), by[3]];
  const bars = crossed(u - 15, -h - 60, u + 15, -h, z < 1400 ? 10 : 15).flatMap(([p, q]) => {
    const places = range(150).map((i) => [mix(p[0], q[0], i / 149), mix(p[1], q[1], i / 149)]);
    return cut(places, (at) => !inside(edge, at)).map((run) => [run[0], run[run.length - 1]]);
  });
  put(lines(bars), { map, weight: hair, open: true });
  put(arch, { map, weight: thin, fill: 0.3 });
};

/** The houses, from the nearest to the furthest: from where to where along the lane, how high, and what each has */
const draw = ({ box, vp, horizon, eye, focal, side, houses, end, bold }) => {
  const sheet = drawing(box, bold, 3);
  ({ put, look } = sheet);
  roll = dice(3);
  wall = side;
  seen = (x, h, z) => [vp + (x * focal) / z, horizon + ((eye - h) * focal) / z];
  const patches = [];
  // first all that stands out into the lane, from near to far
  turn = houses.filter((h) => h.door?.[1] > 5).length;
  for (const { door: d, bay: b, lamp, seat, pots = [] } of houses) {
    if (seat) bench(...seat);
    pots.forEach(([z, x, k]) => pot(z, x, k));
    if (lamp) lantern(...lamp);
    if (b) bay(...b, d?.[1] > 5);
    // the leaf of an open door stands before those brackets of the bay that are further away than the post on which it turns
    const post = d ? d[0] + 75 : Infinity;
    if (b) brackets(b, (at) => at < post);
    if (d) swung(d[0], d[1]);
    if (b) brackets(b, (at) => at >= post);
    if (d) {
      door(d[0], d[1]);
      if (d[1] > 5) patches.push({ ...light(d[0], 150, d[1], ...d[2]), light: turn });
    }
    if (d?.[1] > 5) turn--;
  }
  // then their fronts
  houses.forEach(({ from, to, high, slits = [], courses = 0 }, i) => {
    const [strong, thin, hair] = weights((from + to) / 2);
    const map = front(to);
    slits.forEach((s) => slit(...s));
    put(`M0 ${-high}H${to - from}V${-high - 12}H0Z`, { map: front(to, wall - 12), weight: thin, fill: 0.09 });
    if (courses) put(range(courses).map((k) => `M0 ${-22 - k * 26}H${to - from}`).join(''), { map, weight: hair, open: true });
    put(rect(0, -high, to - from, 0), { map, weight: strong, fill: 0.05 });
    // between it and the cornice the underside of that: nothing which stands behind the house is seen there
    put(rect(0, 0, to - from, 12), { map: ([u, v]) => seen(wall - v, high, to - u), weight: 0, fill: 0.02, air: 0 });
    // the end wall of a house that is higher than the one before it
    const before = houses[i - 1]?.high ?? 0;
    if (i && high > before) put(rect(0, -high, 260, -before), { map: facing(from), weight: strong, fill: 0.03 });
  });
  // the light on the ground, the largest patch in front
  for (const { patch, stones, from, to, strength, light } of patches) {
    put(stones.map(([a, b]) => { const [p, q] = [ground(a), ground(b)]; const d = sub(q, p); const l = Math.hypot(...d) || 1; const n = [(-d[1] / l) * 0.32, (d[0] / l) * 0.32]; return `M${add(p, n).join(' ')}L${add(q, n).join(' ')}L${add(q, n, -1).join(' ')}L${add(p, n, -1).join(' ')}Z`; }).join(''), { weight: 0, open: true, fill: { from, to, a: 0.8, b: 0 }, light });
    put(`M${patch.map((p) => p.join(' ')).join('L')}Z`, { map: ground, weight: 0, fill: { from, to, a: strength, b: 0 }, light });
  }
  gate(end);
  const g = (d) => `<g fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'>${d}</g>`;
  return {
    dark: svg(box, g(sheet.picture())),
    lights: svg(box, g(sheet.lit())),
  };
};

const FAR = [
  { from: 1640, to: 2080, high: 600, door: [1880, 34, [480, 0.36]], lamp: [1748, 264, 0.8], bay: [1980, 160, 390, 150, 50, 0.12] },
  { from: 2080, to: 2620, high: 720, door: [2330, 14, [300, 0.3]], lamp: [2200, 264, 0.6], bay: [2500, 200, 410, 170, 54, 0.1] },
  { from: 2620, to: 3080, high: 560, door: [2840, 0], bay: [2990, 150, 380, 130, 50, 0.06] },
  { from: 3080, to: 3700, high: 690, door: [3340, 0], bay: [3540, 200, 400, 160, 54, 0.05] },
  { from: 3700, to: 4300, high: 590, door: [3960, 0] },
  { from: 4300, to: 5200, high: 660, door: [4700, 0] },
  { from: 5200, to: 6400, high: 560 },
  { from: 6400, to: 9000, high: 640 },
];
export const doors = () => draw({
  box: [-700, -680, 1560, 680],
  vp: -144,
  horizon: -140,
  eye: 140,
  focal: 700,
  side: 716,
  houses: [
    { from: 300, to: 640, high: 700, bay: [430, 220, 400, 210, 62, 0.16], slits: [[560, 0, 150]] },
    { from: 640, to: 1130, high: 640, door: [880, 104, [980, 0.5]], lamp: [738, 268, 1], bay: [1015, 180, 400, 170, 56, 0.24], seat: [560, 715], pots: [[1000, 40, 1]] },
    { from: 1130, to: 1640, high: 790, door: [1350, 62, [700, 0.42]], lamp: [1212, 268, 0.9], bay: [1470, 230, 430, 200, 58, 0.18], pots: [[1455, 36, 0.9]] },
    ...FAR,
  ],
  end: 9000,
});
/** One column: a narrower lane with lower houses, under the words. The nearest roof leaves the sheet at its side, not at its top */
export const doorsPhone = () => draw({
  box: [-560, -364, 960, 364],
  vp: 30,
  horizon: -84,
  eye: 150,
  focal: 462,
  side: 500,
  bold: 1.15,
  houses: [
    { from: 440, to: 1130, high: 500, door: [880, 104, [980, 0.5]], lamp: [738, 268, 1], bay: [1015, 180, 350, 126, 50, 0.24], seat: [560, 715], pots: [[1000, 40, 1]] },
    { from: 1130, to: 1640, high: 640, door: [1350, 62, [700, 0.42]], lamp: [1212, 268, 0.9], bay: [1470, 230, 400, 170, 52, 0.18], pots: [[1455, 36, 0.9]] },
    ...FAR,
  ],
  end: 9000,
});
