/**
 * The Centre, opening: a house cut open, so that one sees into every room, each with one of the things the page
 * names. It is seen from its gate, which stands open on the side of the words: every line that runs into the
 * depth of a room comes from there. One unit is one pixel; x is 0 where the room beside the words begins, y is 0 at
 * the section's foot and falls upwards, z runs into the depth.
 */
import { svg } from '../tools.mjs';
import { drawing, keel, placed, rect, round } from './drawing.mjs';
import { add, along, degrees, dice, frame, lay, mix, normal, range, smooth, through, toward } from './tools.mjs';

const [LINE, THIN, HAIR] = [1.25, 0.8, 0.5];
const DEEP = 100; // the rooms
const EYE = { x: 60, y: -170, d: 700 };
const seen = (x, y, z) => {
  const s = EYE.d / (EYE.d + z);
  return [EYE.x + (x - EYE.x) * s, EYE.y + (y - EYE.y) * s];
};
/** Where a small frame lies: facing us at a depth, on a wall that runs away from us, on a floor */
const facing = (z, x = 0, y = 0, k = 1, flip = false) => ([u, v]) => seen(x + (flip ? -u : u) * k, y + v * k, z);
const side = (x) => ([z, y]) => seen(x, y, z);
const level = (y) => ([x, z]) => seen(x, y, z);

let put;
let look;
let roll;

/** A box: its front, and what is seen of its side and of its top or underside */
const block = (x0, x1, y0, y1, z0, z1, { weight = THIN, fill = 0 } = {}) => {
  put(rect(x0, y1, x1, y0), { map: facing(z0), weight, fill });
  const x = x0 > EYE.x ? x0 : x1;
  put(rect(z0, y1, z1, y0), { map: side(x), weight, fill: fill * 1.6 });
  const y = y1 > EYE.y ? y1 : y0;
  put(rect(x0, z0, x1, z1), { map: level(y), weight });
};

/* ---- round things: an outline from rim to foot, [radius, height] ---- */
const vessel = (half, { bands = [], lid, weight = THIN, fill = 0.09, more } = {}) => (x, y, z, k = 1) => {
  const map = facing(z, x, y, k);
  const see = (h) => (y - h * k - EYE.y) / EYE.d; // how far a circle at this height opens to us
  const front = (r, h, from = 'M') => { const e = see(h) * r; return `${from}${-r} ${-h}C${-r} ${-h + e * 0.55} ${-r * 0.55} ${-h + e} 0 ${-h + e}C${r * 0.55} ${-h + e} ${r} ${-h + e * 0.55} ${r} ${-h}`; };
  const [rim, top] = half[0];
  const [foot, low] = half[half.length - 1];
  more?.(map, see);
  if (lid) lid(map, rim, top);
  else if (see(top) > 0) {
    const e = see(top);
    put(`M${rim} ${-top}C${rim} ${-top + e * rim * 0.55} ${rim * 0.55} ${-top + e * rim} 0 ${-top + e * rim}C${-rim * 0.55} ${-top + e * rim} ${-rim} ${-top + e * rim * 0.55} ${-rim} ${-top}C${-rim} ${-top - e * rim * 0.55} ${-rim * 0.55} ${-top - e * rim} 0 ${-top - e * rim}C${rim * 0.55} ${-top - e * rim} ${rim} ${-top - e * rim * 0.55} ${rim} ${-top}Z`, { map, weight });
  }
  put(bands.map(([r, h]) => front(r, h)).join(''), { map, weight: HAIR, open: true });
  const curve = (points) => smooth(through(points, 0.6).map((q) => q.p), 0.16);
  const [down, up] = [curve(half.map(([r, h]) => [-r, -h])), curve([...half].reverse().map(([r, h]) => [r, -h]))];
  const e = see(low) * foot;
  const under = [[-foot, -low + e * 0.55, -foot * 0.55, -low + e, 0, -low + e], [foot * 0.55, -low + e, foot, -low + e * 0.55, foot, -low]];
  put([{ start: down.start, by: [...down.by, ...under, ...up.by], close: true }], { map, weight, fill });
};
const knobbed = (map, r, h) => {
  put(round(r * 0.1, 0, -h - r * 0.56), { map, weight: THIN });
  put(`M${-r} ${-h}C${-r * 0.8} ${-h - r * 0.56} ${r * 0.8} ${-h - r * 0.56} ${r} ${-h}C${r * 0.5} ${-h + r * 0.16} ${-r * 0.5} ${-h + r * 0.16} ${-r} ${-h}Z`, { map, weight: THIN });
};
const cauldron = vessel([[18.5, 25], [18, 22], [21.6, 14], [18, 4.5], [9, 0]], { bands: [[20.6, 17.5], [21.4, 12]], lid: knobbed, weight: 1, more: (map) => put('M-20.4-19C-27-20-27-10-21.6-12M20.4-19C27-20 27-10 21.6-12', { map, weight: THIN, open: true }) });
const tied = (map, r, h) => put(`M${-r * 1.15} ${-h + 1}C${-r} ${-h - 4.4} ${r} ${-h - 4.4} ${r * 1.15} ${-h + 1}Z`, { map, weight: THIN });
const drugJar = vessel([[4.6, 17], [4, 14.8], [4.2, 12], [3.7, 8], [4.3, 3.6], [4.8, 0]], { bands: [[4.1, 12.4], [4.1, 4.4]], lid: tied });
const roundJar = vessel([[3.4, 15], [3.2, 13], [7, 9.5], [6.6, 4], [3.8, 0]], { bands: [[6.9, 9], [7, 6.4]] });
const bottle = vessel([[2.1, 20], [1.4, 18], [1.6, 11.5], [5.4, 6.4], [4, 0]], { bands: [[1.6, 12.4]] });
const dish = vessel([[8, 6], [6.4, 2.4], [3, 0]]);
const pot = vessel([[8.4, 11], [7.4, 8.6], [5.4, 0]], { bands: [[7.6, 8]] });
const basin = vessel([[21, 15], [20, 11.5], [11, 7.5], [5, 5], [6, 1.5], [9, 0]], { bands: [[20.4, 12.6]], weight: 1 });
const sack = vessel([[4, 22], [4.4, 21], [9.6, 14], [10.4, 6], [8.6, 0]], { weight: THIN, more: (map) => { put('M-5.6-27C-3-25 3-25 5.6-27L4-21.6H-4Z', { map, weight: THIN }); put('M-2.4-20C-5-14-5-8-4-4M2.4-20C4.6-15 6-12 5.6-8', { map, weight: HAIR, open: true }); } });

/* ---- books ---- */
/** On a board from u0 to u1 in some plane: most stand, some lie in a pile */
const books = (map, u0, u1, v, high) => {
  let u = u0;
  while (u < u1 - 2.6) {
    if (roll() < 0.18 && u1 - u > 13) {
      range(3).forEach((i) => put(rect(u + i * 0.7, v - 2.7 * (i + 1), u + 11.6 - i, v - 2.7 * i), { map, weight: HAIR, air: 0 }));
      u += 12.4;
      continue;
    }
    const [w, h] = [Math.min(roll(2.4, 4.4), u1 - u), high * roll(0.74, 1)];
    if (w > 3.2) put(`M${u} ${v - h * 0.8}H${u + w}M${u} ${v - h * 0.72}H${u + w}`, { map, weight: HAIR, open: true });
    put(rect(u, v - h, u + w, v), { map, weight: HAIR, air: 0 });
    u += w;
  }
};
const bookstand = (x, y, z, k = 1) => {
  const map = facing(z, x, y, k);
  // the open book lies in it, seen a little from above
  put('M-10-20.6C-7-22-4-21.6-1.6-19.6M-9.4-18.2C-6.6-19.6-4-19.2-1.6-17.4M10-20.6C7-22 4-21.6 1.6-19.6M9.4-18.2C6.6-19.6 4-19.2 1.6-17.4M0-20.4V-14.6', { map, weight: HAIR, open: true });
  put('M-13-21.4C-8.6-24.4-3.5-23.6 0-20.6C3.5-23.6 8.6-24.4 13-21.4V-15.4C8.6-18 3.5-17.2 0-14.2C-3.5-17.2-8.6-18-13-15.4Z', { map, weight: THIN, fill: 0.12 });
  put('M-8.4 0H-5.4L7.6-13.6L5.6-15.4Z', { map, weight: THIN, fill: 0.08 });
  put('M8.4 0H5.4L-7.6-13.6L-5.6-15.4Z', { map, weight: THIN, fill: 0.08 });
};

/* ---- what hangs, what covers ---- */
const lamp = (x, y, z, drop, k = 1) => {
  const map = facing(z, x, y, k);
  const d = drop / k;
  put(`M0 0V${d - 7}M0 ${d - 7}L-5.4 ${d}M0 ${d - 7}L5.4 ${d}M0 ${d + 15.6}V${d + 19}`, { map, weight: HAIR, open: true });
  put(`M-4.8 ${d + 5}C-7.2 ${d + 9}-5 ${d + 15} 0 ${d + 15.6}C5 ${d + 15} 7.2 ${d + 9} 4.8 ${d + 5}Z`, { map, weight: THIN, fill: 0.14 });
  put(`M-4.8 ${d + 5}L-6.4 ${d}H6.4L4.8 ${d + 5}Z`, { map, weight: THIN });
};
const lattice = (map, u0, v0, u1, v1, step = 6) => {
  put(rect(u0, v0, u1, v1), { map, weight: THIN, open: true });
  let d = '';
  for (let s = u0 - (v1 - v0) + step; s < u1; s += step) {
    const [a, b] = [Math.max(s, u0), Math.min(s + (v1 - v0), u1)];
    if (b > a) d += `M${a} ${v0 + (a - s)}L${b} ${v0 + (b - s)}M${a} ${v1 - (a - s)}L${b} ${v1 - (b - s)}`;
  }
  put(d, { map, weight: HAIR, open: true });
};

/* ---- the walls ---- */
/** The parts of a house that are cut through: strong lines, filled */
const cut = (outline, holes, walls) => {
  put(outline, { weight: LINE, open: true });
  for (const [x0, x1, y0, y1] of holes) put(rect(x0, y1, x1, y0), { weight: LINE, open: true });
  for (const [x0, y0, x1, y1] of walls) put(rect(x0, y0, x1, y1), { weight: 0, fill: 0.34, air: 0.5 });
};
/** The shell of a room, last of all: floor, ceiling beams, the wall on the right, a band round the back */
const shell = ([x0, x1, y0, y1], { paving = 14, dado = 0 } = {}) => {
  look([x0, x1, y1, y0]);
  const [low, high] = [seen(0, y0, DEEP)[1], seen(0, y1, DEEP)[1]];
  const right = seen(x1, 0, DEEP)[0];
  // the wall that runs away is in shade
  put(`M${x1} ${y0}L${right} ${low}V${Math.max(high, y1)}L${x1} ${y1}Z`, { weight: 0, fill: 0.07, open: true });
  put(`M${right} ${low}V${high}M${x1} ${y0}L${right} ${low}M${x1} ${y1}L${right} ${high}`, { weight: THIN, open: true });
  put(`M${x0} ${low}H${right}M${x0} ${high}H${right}`, { weight: THIN, open: true });
  if (y0 - low > 8) {
    const n = Math.round((x1 - x0) / paving) + 4;
    put(range(n + 1).map((i) => `M${x1 - i * paving} 0V${DEEP}`).join('') + range(4).map((i) => `M${x0 - 60} ${(i + 1) * 20}H${x1}`).join(''), { map: level(y0), weight: HAIR, open: true });
  }
  if (y1 < EYE.y) {
    const beams = range(Math.ceil((x1 - x0) / 13) + 5).map((i) => x1 - 6 - i * 13);
    put(beams.map((x) => `M${x} 0V${DEEP}`).join(''), { map: level(y1 + 3.6), weight: HAIR, open: true });
    put(beams.map((x) => rect(x - 4.4, y1, x, y1 + 3.6)).join(''), { weight: HAIR });
  }
  if (dado) {
    put(`M0 ${y0 - dado}H${DEEP}M0 ${y0 - dado - 2.4}H${DEEP}`, { map: side(x1), weight: HAIR, open: true });
    put(`M${x0} ${y0 - dado}H${x1}M${x0} ${y0 - dado - 2.4}H${x1}`, { map: facing(DEEP), weight: HAIR, open: true });
  }
  look();
};
const merlons = (x0, x1, y, z = 0) => {
  const n = Math.round((x1 - x0) / 15);
  const w = (x1 - x0) / n;
  put(range(n).map((i) => {
    const x = x0 + i * w;
    return `M${x + 0.8} ${y}V${y - 4}H${x + w * 0.22}V${y - 8}H${x + w * 0.36}V${y - 12}H${x + w * 0.64}V${y - 8}H${x + w * 0.78}V${y - 4}H${x + w - 0.8}V${y}Z`;
  }).join(''), { map: facing(z), weight: THIN, fill: 0.12 });
};
/** A keel arch of cut stones, in some plane */
const stones = (map, u, v, w, spring, thick = 7) => {
  put(keel(u, v, w, spring), { map, weight: THIN, open: true });
  put(keel(u, v, w + thick * 2, spring), { map, weight: THIN, open: true });
};

/* ---- the rooms ---- */
const kitchen = (room) => {
  const [x0, x1, floor] = room;
  look([x0, x1, room[3], floor]);
  // the great tray everyone eats from, on its ring
  const tray = facing(14, x1 - 34, floor - 13);
  [[-9, -1], [2, 1.6], [11, -1.4], [-1, -3]].forEach(([u, v]) => put(`M${u - 3.4} ${v - 1.4}C${u - 3} ${v + 2} ${u + 3} ${v + 2} ${u + 3.4} ${v - 1.4}C${u + 2} ${v - 2.6} ${u - 2} ${v - 2.6} ${u - 3.4} ${v - 1.4}Z`, { map: tray, weight: HAIR }));
  vessel([[24, 3], [22, 0]], { weight: 1 })(x1 - 34, floor - 11, 14);
  vessel([[12, 11], [9, 5.5], [13, 0]])(x1 - 34, floor, 14);
  sack(x0 + 14, floor, 18);
  sack(x0 + 37, floor, 34, 0.94);
  dish(x0 + 58, floor, 20, 1.2);
  // the hearth with two cauldrons, under its arch
  cauldron(x0 + 84, floor - 30, 80, 0.94);
  cauldron(x0 + 124, floor - 30, 80, 0.74);
  put(`${keel(x0 + 82, floor, 22, floor - 9, 0.5)}${keel(x0 + 116, floor, 18, floor - 8, 0.5)}`, { map: facing(58), weight: THIN });
  block(x0 + 60, x0 + 138, floor, floor - 30, 58, DEEP, { fill: 0.06, weight: 0.9 });
  const back = facing(DEEP);
  stones(back, x0 + 100, floor, 84, floor - 74, 6);
  // boards with jars
  [[-86, [drugJar, roundJar, drugJar]], [-60, [roundJar, bottle, dish]]].forEach(([h, row]) => {
    row.forEach((v, i) => v(x0 + 12 + i * 15, floor + h, 92));
    block(x0 + 2, x0 + 52, floor + h + 2, floor + h, 84, DEEP);
  });
  // ladles on the wall that runs away
  put(range(4).map((i) => `M${28 + i * 15} ${floor - 92}V${floor - 74}`).join('') + `M20 ${floor - 92}H86`, { map: side(x1), weight: THIN, open: true });
  range(4).forEach((i) => put(i % 2 ? round(5, 28 + i * 15, floor - 69) : `M${23 + i * 15} ${floor - 74}H${33 + i * 15}C${33 + i * 15} ${floor - 67} ${23 + i * 15} ${floor - 67} ${23 + i * 15} ${floor - 74}Z`, { map: side(x1), weight: THIN }));
  shell(room);
};
const classroom = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, room[3], floor]);
  [62, 101, 140].forEach((x) => bookstand(x0 + x, floor, 14, 1.12));
  lamp(x0 + 118, top, 50, 16);
  const back = facing(DEEP);
  // books in a cupboard in the wall
  const c = x0 + 30;
  range(3).forEach((i) => {
    books(back, c - 17, c + 17, floor - 12 - i * 22, i === 2 ? 14 : 18);
    put(rect(c - 18, floor - 12 - i * 22, c + 18, floor - 10 - i * 22), { map: back, weight: HAIR });
  });
  stones(back, c, floor - 4, 36, floor - 66, 5);
  // the board, with a figure of geometry
  const [bx, by] = [x0 + 96, floor - 56];
  put(`${round(13, bx, by)}${rect(bx - 9.2, by - 9.2, bx + 9.2, by + 9.2)}M${bx - 13} ${by}L${bx} ${by - 13}L${bx + 13} ${by}L${bx} ${by + 13}Z`, { map: back, weight: HAIR, open: true });
  put(rect(bx - 26, by - 20, bx + 26, by + 20), { map: back, weight: THIN });
  put(rect(bx - 29, by - 23, bx + 29, by + 23), { map: back, weight: THIN, fill: 0.1 });
  lattice(side(x1), 26, floor - 84, 76, floor - 34, 8);
  put(keel(51, floor - 30, 58, floor - 84, 0.3), { map: side(x1), weight: THIN, open: true });
  shell(room);
};

/** Stitching: a treadle machine, an embroidery in its frame, rolls of cloth */
const workshop = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, top, floor]);
  const at = facing(12, x0 + 48, floor);
  // the machine
  put(`${round(1.5, 0.4, -57.4)}M-1.4-55.6H2.2V-54H-1.4Z`, { map: at, weight: THIN });
  put('M13.6-50C17-50 17-39.6 13.6-39.6', { map: at, weight: THIN, open: true });
  put('M-14.6-32H13.6V-35H9.4V-36.6C8-38 7.4-41 7.4-44.6C7.4-47 6-48 3.6-48H-5.6L-6.6-46V-40.4H-10V-46L-11-48.4C-11.4-52 -9.4-54 -6.4-54H7C11.6-54 13.6-51.6 13.6-47.6V-35M-14.6-32V-35H9.4', { map: at, weight: 0.9, open: true });
  put('M-14.6-32V-35H9.4V-36.6C8-38 7.4-41 7.4-44.6C7.4-47 6-48 3.6-48H-5.6L-6.6-46V-40.4H-10V-46L-11-48.4C-11.4-52-9.4-54-6.4-54H7C11.6-54 13.6-51.6 13.6-47.6V-32Z', { map: at, weight: 0.9, fill: 0.16 });
  put('M-8.3-40.4V-35.6', { map: at, weight: THIN, open: true });
  put('M-16-35C-22-37-28-33-29-28C-30-22-26-16-29-8C-25-6-21-8-19-6C-17-14-20-22-17-29L-14-32Z', { map: at, weight: THIN, fill: 0.08 });
  put('M-25-30C-26-22-22-16-24-8M-21-32C-22-24-19-16-21-9', { map: at, weight: HAIR, open: true });
  put('M-28-32H28V-29H-28Z', { map: at, weight: 0.9 });
  put(`${round(9.4, 12, -13)}${round(7.8, 12, -13)}M12-20.8V-5.2M4.2-13H19.8M6.5-18.5L17.5-7.5M17.5-18.5L6.5-7.5`, { map: at, weight: HAIR, open: true });
  put('M-14-4.6H8V-2.6H-14Z', { map: at, weight: THIN });
  put([-1, 1].map((k) => `M${k * 24}-29C${k * 14}-21 ${k * 14}-9 ${k * 25} 0M${k * 15}-29C${k * 25}-21 ${k * 25}-9 ${k * 15} 0M${k * 25} 0H${k * 15}`).join('') + 'M-20-14.6H20', { map: at, weight: THIN, open: true });
  // a stool
  vessel([[8, 15], [8, 13], [5, 12], [5.6, 0]], { bands: [[5.2, 4]] })(x0 + 92, floor, 16);
  // the embroidery: a star of leaves, half of it stitched
  const frame = facing(62, x0 + 134, floor);
  put(`M-26-60H26V-57H-26ZM-26-16H26V-13H-26Z`, { map: frame, weight: THIN });
  put(range(8).map((i) => { const [a, b, c] = [toward(i * 45 - 90), toward(i * 45 - 68), toward(i * 45 - 112)]; return `M${a[0] * 3} ${-37 + a[1] * 3}C${b[0] * 9} ${-37 + b[1] * 9} ${b[0] * 12} ${-37 + b[1] * 12} ${a[0] * 16} ${-37 + a[1] * 16}C${c[0] * 12} ${-37 + c[1] * 12} ${c[0] * 9} ${-37 + c[1] * 9} ${a[0] * 3} ${-37 + a[1] * 3}Z`; }).join('') + round(2, 0, -37), { map: frame, weight: HAIR, open: true });
  put('M-22-56V-17H22V-56Z', { map: frame, weight: HAIR, fill: 0.08 });
  put('M-24-64H-21V0H-24ZM21-64H24V0H21Z', { map: frame, weight: THIN });
  // rolls of cloth on the wall that runs away
  const wall = side(x1);
  [[0, 5], [1, 4], [2, 3]].forEach(([row, n]) => range(n).forEach((i) => {
    const [z, y] = [22 + row * 6 + i * 12, floor - 60 - row * 10.6];
    put(`M${z} ${y}C${z + 2.6} ${y - 2.6} ${z - 3} ${y - 3.4} ${z - 3} ${y}C${z - 3} ${y + 4} ${z + 4.6} ${y + 3.4} ${z + 4} ${y - 1}`, { map: wall, weight: HAIR, open: true });
    put(round(6, z, y), { map: wall, weight: THIN, fill: 0.08 });
  }));
  put(`M10 ${floor - 54}H86V${floor - 51.6}H10Z`, { map: wall, weight: THIN });
  lamp(x0 + 60, top, 40, 14);
  // finished cloths over a rod
  const back = facing(DEEP);
  [[84, 22, 50], [110, 18, 40]].forEach(([u, w, h], k) => {
    put(range(4).map((i) => `M${x0 + u} ${floor - 104 + (i + 1.4) * (h / 5)}h${w}` + (i % 2 ? `m${-w} 0${range(6).map(() => `l${w / 12} -3l${w / 12} 3`).join('')}` : '')).join('') + range(8).map((i) => `M${x0 + u + 1 + i * ((w - 2) / 7)} ${floor - 104 + h}v3.4`).join(''), { map: back, weight: HAIR, open: true });
    put(rect(x0 + u, floor - 104, x0 + u + w, floor - 104 + h), { map: back, weight: THIN, fill: 0.06 + k * 0.05 });
  });
  put(`M${x0 + 76} ${floor - 104}H${x1 + 4}`, { map: back, weight: THIN, open: true });
  shell(room);
};
/** The camp: a couch, jars and bottles, a mortar, a rule to see how a child has grown */
const infirmary = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, top, floor]);
  // table with a mortar
  const mortar = vessel([[6.6, 10], [5.4, 4.4], [3.4, 2], [5, 0]], { bands: [[6.3, 8]] });
  put('M2-9L9-19L11-17.6L5-9Z', { map: facing(16, x0 + 22, floor - 26), weight: THIN });
  mortar(x0 + 22, floor - 26, 16);
  bottle(x0 + 37, floor - 26, 18, 0.8);
  block(x0 + 9, x0 + 47, floor - 23.6, floor - 26, 8, 28);
  put(`M${x0 + 11} ${floor - 23.6}V${floor}M${x0 + 13} ${floor - 23.6}V${floor}M${x0 + 43} ${floor - 23.6}V${floor}M${x0 + 45} ${floor - 23.6}V${floor}M${x0 + 13} ${floor - 7}H${x0 + 43}`, { map: facing(8), weight: THIN, open: true });
  // the couch
  const bed = facing(22);
  put(`M${x1 - 34} ${floor - 23}C${x1 - 33} ${floor - 32} ${x1 - 13} ${floor - 32} ${x1 - 12} ${floor - 23}Z`, { map: bed, weight: THIN, fill: 0.06 });
  put(`M${x1 - 88} ${floor - 17}C${x1 - 91} ${floor - 19} ${x1 - 91} ${floor - 23} ${x1 - 87} ${floor - 23.4}H${x1 - 10}C${x1 - 7} ${floor - 23} ${x1 - 7} ${floor - 18} ${x1 - 10} ${floor - 17}Z`, { map: bed, weight: 0.9, fill: 0.09 });
  put(`M${x1 - 90} ${floor - 17}H${x1 - 7}V${floor - 14}H${x1 - 90}Z`, { map: bed, weight: THIN });
  put([x1 - 86, x1 - 12].map((x) => `M${x - 2} ${floor - 14}H${x + 2}L${x + 1.2} ${floor - 7}L${x + 2} ${floor}H${x - 2}L${x - 1.2} ${floor - 7}Z`).join(''), { map: bed, weight: THIN });
  // a curtain that can be drawn round it, on the wall that runs away
  const wall = side(x1);
  put(`M14 ${floor - 84}H92`, { map: wall, weight: THIN, open: true });
  put(range(6).map((i) => `M${52 + i * 6} ${floor - 82}C${51 + i * 6} ${floor - 60} ${53 + i * 6} ${floor - 40} ${52 + i * 6} ${floor - 14}`).join(''), { map: wall, weight: HAIR, open: true });
  put(`M46 ${floor - 84}C44 ${floor - 60} 48 ${floor - 40} 45 ${floor - 8}Q50 ${floor - 5} 54 ${floor - 8}T62 ${floor - 8}`.replace(/T62.*$/, `Q58 ${floor - 5} 62 ${floor - 8}Q67 ${floor - 5} 71 ${floor - 8}Q76 ${floor - 5} 80 ${floor - 8}Q84 ${floor - 5} 87 ${floor - 8}C84 ${floor - 40} 88 ${floor - 60} 86 ${floor - 84}Z`), { map: wall, weight: THIN, fill: 0.08 });
  lamp(x0 + 96, top, 46, 13);
  const back = facing(DEEP);
  // boards of jars
  [[-74, [drugJar, bottle, drugJar, roundJar, drugJar]], [-48, [roundJar, drugJar, drugJar, bottle]]].forEach(([h, row]) => {
    row.forEach((v, i) => v(x0 + 66 + i * 14.4, floor + h, 92, 0.94));
    block(x0 + 56, x0 + 134, floor + h + 2, floor + h, 84, DEEP);
  });
  put(range(15).map((i) => `M${x1 - 16} ${floor - 14 - i * 4.4}h${i % 5 ? 3 : 6}`).join('') + rect(x1 - 17, floor - 80, x1 - 8, floor - 10), { map: back, weight: HAIR, open: true });
  shell(room);
};
/** Movement: an open hall under the roof, rolled mats, jackets with their belts */
const loggia = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, top, floor]);
  // the parapet in front, of turned wood
  put(`M${x0} ${floor - 25}H${x1}V${floor - 22}H${x0}Z`, { weight: THIN });
  put(range(20).map((i) => { const x = x0 + 4.4 + i * 7.9; return `M${x - 0.8} ${floor - 22}C${x - 3} ${floor - 16} ${x - 3} ${floor - 13} ${x - 0.7} ${floor - 9.4}V${floor}M${x + 0.8} ${floor - 22}C${x + 3} ${floor - 16} ${x + 3} ${floor - 13} ${x + 0.7} ${floor - 9.4}V${floor}`; }).join(''), { weight: HAIR, open: true });
  // mats, rolled, in a basket
  const mats = facing(30, x0 + 32, floor);
  [[-8, 52, -7], [1, 58, 2], [10, 50, 9]].forEach(([x, h, lean]) => {
    const map = facing(30, x0 + 32 + x, floor);
    const tilt = placed(0, 0, { turn: lean });
    put(`M0 ${-h}C2 ${-h - 1.6}-2.6 ${-h - 2}-2.6 ${-h}C-2.6 ${-h + 1.6} 3.4 ${-h + 1.6} 3.4 ${-h - 0.6}`, { map: (q) => map(tilt(q)), weight: HAIR, open: true });
    put(`M-4.6 ${-h}C-4.6 ${-h - 2.6} 4.6 ${-h - 2.6} 4.6 ${-h}V-6H-4.6Z`, { map: (q) => map(tilt(q)), weight: THIN, fill: 0.09 });
  });
  put('M-17-34H17L14 0H-14Z', { map: mats, weight: THIN, fill: 0.08 });
  // two jackets on pegs
  const wall = side(x1);
  [26, 62].forEach((z) => {
    const v = floor - 76;
    put(`M${z} ${v + 2}L${z + 5} ${v + 22}M${z} ${v + 2}L${z - 4} ${v + 13}`, { map: wall, weight: HAIR, open: true });
    put(`M${z - 8} ${v + 21}H${z + 8}V${v + 24}H${z + 2}L${z + 4} ${v + 33}H${z + 1.4}L${z} ${v + 25}L${z - 1.6} ${v + 34}H${z - 4}L${z - 2} ${v + 24}H${z - 8}Z`, { map: wall, weight: THIN, fill: 0.4 });
    put(`M${z - 4} ${v}L${z} ${v + 2}L${z + 4} ${v}L${z + 15} ${v + 8}L${z + 12} ${v + 18}L${z + 8} ${v + 15}V${v + 36}H${z - 8}V${v + 15}L${z - 12} ${v + 18}L${z - 15} ${v + 8}Z`, { map: wall, weight: THIN, fill: 0.05 });
  });
  lamp(x0 + 84, top, 40, 12);
  // three arches open to the sky
  const back = facing(DEEP);
  for (const c of [x0 + 26, x0 + 78, x0 + 130]) {
    stones(back, c, floor, 38, floor - 52, 3.4);
    put(`M${c + 24} ${floor}V${floor - 48}M${c + 28} ${floor}V${floor - 48}M${c + 22} ${floor - 48}H${c + 30}M${c + 22.6} ${floor - 50.6}H${c + 29.4}`, { map: back, weight: THIN, open: true });
  }
  shell(room);
};

/** The store: rations ready to be carried home, sacks, tins, baskets of vegetables */
const store = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, top, floor]);
  // bags with two handles, packed
  [[20, 12, 1], [45, 20, 0.94], [70, 10, 1.04]].forEach(([x, z, k]) => {
    const map = facing(z, x0 + x, floor, k);
    put('M-3-24C-3-33 4-33 4-24M-6-23C-6-31 0-31 1-24', { map, weight: THIN, open: true });
    put('M-8-24C-9-30-4-31-3-27C-2-32 4-32 4-27C7-31 10-28 8-24Z', { map, weight: HAIR });
    put('M-10-24H10L11.6-1C6 1-6 1-11.6-1Z', { map, weight: THIN, fill: 0.1 });
    put('M-6-15H6V-8H-6Z', { map, weight: HAIR, open: true });
  });
  // a basket with carrots and aubergines
  const basket = facing(26, x0 + 104, floor);
  put('M-9-17C-12-24-7-27-4-20C-6-29 1-31 2-20C3-28 10-27 8-18C13-24 17-19 11-14', { map: basket, weight: THIN, open: true });
  put('M-15-15H15L12 0H-12Z', { map: basket, weight: THIN, fill: 0.08 });
  put(range(4).map((i) => `M${-14.4 + i * 0.7} ${-11.6 + i * 3.4}H${14.4 - i * 0.7}`).join('') + range(7).map((i) => `M${-11 + i * 3.7} -15L${-9 + i * 3} 0`).join(''), { map: basket, weight: HAIR, open: true });
  // sacks one on another, along the wall that runs away
  sack(x0 + 138, floor, 30, 1.05);
  sack(x0 + 124, floor, 58);
  sack(x0 + 146, floor, 66, 0.96);
  lamp(x0 + 60, top, 44, 13);
  const back = facing(DEEP);
  [[-34, [bottle, drugJar, bottle, drugJar, roundJar, bottle, drugJar]], [-60, [roundJar, roundJar, drugJar, bottle, roundJar, drugJar, roundJar]], [-86, [drugJar, bottle, roundJar, drugJar, drugJar, roundJar, bottle]]].forEach(([h, row]) => {
    row.forEach((v, i) => v(x0 + 12 + i * 15, floor + h, 92, 0.95));
    block(x0 - 10, x0 + 112, floor + h + 2, floor + h, 84, DEEP);
  });
  shell(room);
};
/** Reading, and learning to use a computer */
const library = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, top, floor]);
  // three places at a long table
  [30, 66, 102].forEach((x, i) => {
    const map = facing(24, x0 + x, floor - 31);
    put('M-12-22H12V-6H-12Z', { map, weight: THIN, fill: 0.12 });
    put('M-13.4-23.4H13.4V-4.6H-13.4Z', { map, weight: THIN });
    put('M-2-4.6H2L3-1H8V0H-8V-1H-3Z', { map, weight: THIN });
    vessel([[7.6, 17.4], [7.6, 15], [4, 14], [5, 0]])(x0 + x + 8, floor, 6 + i * 3);
  });
  block(x0 + 8, x0 + 124, floor - 28.6, floor - 31, 14, 40);
  put([12, 118].map((x) => rect(x0 + x, floor - 28.6, x0 + x + 3, floor)).join(''), { map: facing(16), weight: THIN });
  lamp(x0 + 52, top, 46, 13);
  lamp(x0 + 108, top, 58, 11);
  // books from wall to wall
  const back = facing(DEEP);
  range(4).forEach((i) => {
    books(back, x0 - 6, x1 - 1, floor - 28 - i * 20, 15);
    put(rect(x0 - 20, floor - 28 - i * 20, x1, floor - 26 - i * 20), { map: back, weight: HAIR });
  });
  put([0, 38, 76, 114].map((x) => rect(x0 + x, floor - 106, x0 + x + 2, floor)).join(''), { map: back, weight: HAIR });
  lattice(side(x1), 26, floor - 84, 76, floor - 34, 8);
  put(keel(51, floor - 30, 58, floor - 84, 0.3), { map: side(x1), weight: THIN, open: true });
  shell(room);
};
/** Under the roof: painting and drawing */
const studio = (room) => {
  const [x0, x1, floor, top] = room;
  look([x0, x1, top, floor]);
  // an easel, on it a branch in flower
  const easel = facing(18, x0 + 46, floor);
  put('M0-52C-3-44 3-36-1-24M-1-44C-9-46-10-40-4-39M1-38C9-41 11-34 4-32M-1-31C-8-32-9-26-3-26', { map: easel, weight: HAIR, open: true });
  put(round(2.6, 0, -53), { map: easel, weight: HAIR });
  put('M-16-60H16V-20H-16Z', { map: easel, weight: THIN, fill: 0.08 });
  put('M-19-20H19V-17H-19Z', { map: easel, weight: THIN });
  put('M-1.4-68H1.4V-60H-1.4ZM-13-17H-10L-15 0H-18ZM13-17H10L15 0H18Z', { map: easel, weight: THIN });
  // a low table with brushes and colours
  const table = facing(14, x0 + 100, floor);
  put('M-2-28L-6-44M0-28L1-47M2-28L8-42', { map: table, weight: THIN, open: true });
  put('M-6-44C-9-47-7-50-6.6-52C-5-50-4-47-6-44ZM1-47C-1.4-50 0.4-53 1-55C2.4-53 3.4-50 1-47ZM8-42C7-46 9.4-48 11-49.4C11.6-47 11-44 8-42Z', { map: table, weight: THIN, fill: 0.3 });
  vessel([[4.4, 10], [4, 5], [4.6, 0]])(x0 + 100, floor - 18, 14);
  [82, 116].forEach((x, i) => vessel([[4.4, 5.4], [3.6, 2], [2.6, 0]])(x0 + x, floor - 18, 12 + i * 6));
  block(x0 + 72, x0 + 128, floor - 15.6, floor - 18, 6, 30);
  put([74, 123].map((x) => rect(x0 + x, floor - 15.6, x0 + x + 3, floor)).join(''), { map: facing(6), weight: THIN });
  // papers hung up to dry
  const back = facing(DEEP);
  range(5).forEach((i) => {
    const [x, y] = [x0 + 8 + i * 27, top + 26 + [3, 6, 7, 6, 3][i]];
    put(i % 2 ? `${round(6, x, y + 13)}${round(2.4, x, y + 13)}` : `M${x - 6} ${y + 20}C${x - 2} ${y + 6} ${x + 2} ${y + 6} ${x + 6} ${y + 20}M${x} ${y + 20}V${y + 9}`, { map: back, weight: HAIR, open: true });
    put(rect(x - 10, y, x + 10, y + 27), { map: back, weight: THIN, fill: 0.05 });
  });
  put(`M${x0 - 30} ${top + 24}Q${x0 + 62} ${top + 42} ${x1} ${top + 24}`, { map: back, weight: HAIR, open: true });
  stones(side(x1), 50, floor - 22, 44, floor - 58, 6);
  lattice(side(x1), 30, floor - 58, 70, floor - 24, 7);
  shell(room);
};

/** The court, open to the sky: a banana plant and a fountain, a gallery behind them, the tall wing's wall on the right */
const court = ([x0, x1, floor], roof, tall) => {
  look([x0, x1, -999, floor]);
  // small lamps on a rope from roof to roof
  const rope = through([[x0 - 4, roof + 4], [x0 + 46, roof + 30], [x0 + 96, roof + 22], [x1 + 2, roof - 30]], 1);
  const hung = facing(24);
  range(5).forEach((i) => {
    const [x, y] = along(rope, 0.13 + i * 0.19).p;
    put(`M${x - 2.6} ${y + 5}C${x - 4.4} ${y + 8} ${x - 3} ${y + 11.4} ${x} ${y + 12}C${x + 3} ${y + 11.4} ${x + 4.4} ${y + 8} ${x + 2.6} ${y + 5}Z`, { map: hung, weight: THIN, fill: 0.2 });
    put(`M${x} ${y}V${y + 5}`, { map: hung, weight: HAIR, open: true });
  });
  put([smooth(rope.map((q) => q.p))], { map: hung, weight: THIN, open: true });
  // the fountain
  const [fx, fz] = [x0 + 44, 34];
  put('M0-15C-1-34-12-36-14-16M0-15C1-34 12-36 14-16M0-15C-0.6-27-6-29-7.4-16M0-15C0.6-27 6-29 7.4-16M0-15V-36', { map: facing(fz, fx, floor), weight: HAIR, open: true });
  basin(fx, floor - 4, fz);
  vessel([[27, 4], [27, 0]])(fx, floor, fz);
  banana(x1 - 32, floor, 74);
  // the gallery at the back
  const back = facing(DEEP);
  for (const c of [x0 + 14, x0 + 80]) {
    put(`M${c + 33} ${floor}V${floor - 60}M${c + 38} ${floor}V${floor - 60}M${c + 30.5} ${floor - 60}H${c + 40.5}M${c + 31.5} ${floor - 63}H${c + 39.5}`, { map: back, weight: THIN, open: true });
    stones(back, c + 2, floor, 54, floor - 66, 3.4);
    stones(back, c + 2, floor - 130, 50, floor - 196, 3);
  }
  const rail = floor - 152;
  put(range(24).map((i) => `M${x0 - 20 + i * 7} ${floor - 132}V${rail}`).join('') + `M${x0 - 20} ${rail}H${x1}M${x0 - 20} ${rail - 2.4}H${x1}M${x0 - 20} ${floor - 130}H${x1}M${x0 - 20} ${floor - 122}H${x1}M${x0 - 20} ${roof}H${x1}M${x0 - 20} ${roof + 7}H${x1}`, { map: back, weight: HAIR, open: true });
  merlons(x0 - 12, x1 + 12, roof, DEEP);
  // the wall that runs away
  const wall = side(x1);
  put(`${keel(52, floor, 34, floor - 62)}${keel(52, floor, 42, floor - 62)}`, { map: wall, weight: THIN, open: true });
  for (const v of [-168, -284]) {
    if (v - 60 < tall) break;
    lattice(wall, 34, v - 46, 70, v - 4, 7);
    put(keel(52, v, 44, v - 46, 0.36), { map: wall, weight: THIN, open: true });
  }
  put(`M0 ${floor}H${DEEP}V${tall}H0Z`, { map: wall, weight: THIN, fill: 0.07, open: true });
  put(range(14).map((i) => `M${x0 - 60 + i * 22} 0L${x0 - 60 + i * 22 + 100} ${DEEP}M${x0 - 60 + i * 22} 0L${x0 - 160 + i * 22} ${DEEP}`).join(''), { map: level(floor), weight: HAIR, open: true });
  look();
};
/** A banana plant: great leaves, torn by the wind between their ribs */
const banana = (x, y, z) => {
  const map = facing(z, x, y);
  const top = [-2, -92];
  const leaf = (angle, length, fall, wide) => {
    const pts = [top];
    range(12).forEach((i) => pts.push(add(pts[i], toward(angle + fall * (i / 11) ** 1.4), length / 12)));
    const n = pts.length - 1;
    const ribbed = through(pts.map((p, i) => [...p, wide * Math.min(1, (i / n) * 5) * (1 - (i / n) ** 4) * (i < 2 ? 0.2 : 1) + 0.6]), 1);
    // between two tears the edge is one curve; at a tear it runs in towards the rib and out again
    const edge = (s) => {
      const place = (t, share = 1) => { const q = along(ribbed, t); return add(q.p, normal(q.d), (s * q.w * share) / 2); };
      const tears = [0.36, 0.55, 0.73].map((v, k) => v + (s > 0 ? 0.05 : 0) + k * 0.01);
      return [0, ...tears].flatMap((t, i) => [...range(5).map((k) => place(mix(i ? t + 0.012 : 0, tears[i] ? tears[i] - 0.012 : 1, k / 4))), ...(tears[i] ? [place(tears[i], 0.42)] : [])]);
    };
    const [a, b] = [edge(1), edge(-1).reverse()];
    put([smooth(ribbed.map((q) => q.p), 0.1)], { map, weight: THIN, open: true });
    put(range(13).flatMap((i) => [1, -1].map((s) => {
      const [p, q] = [along(ribbed, 0.2 + i * 0.058), along(ribbed, Math.min(1, 0.25 + i * 0.058))];
      const e = add(q.p, normal(q.d), s * q.w * 0.42);
      return `M${p.p[0]} ${p.p[1]}L${e[0]} ${e[1]}`;
    })).join(''), { map, weight: HAIR, open: true });
    put(`M${[...a, ...b].map((p) => p.join(' ')).join('L')}Z`, { map, weight: THIN, fill: 0.1 });
  };
  leaf(-104, 74, -26, 17);
  leaf(-66, 78, 58, 19);
  leaf(-128, 84, -62, 20);
  leaf(-84, 88, 24, 18);
  leaf(-150, 66, -70, 17);
  leaf(-40, 60, 74, 17);
  put(`M${top[0] - 3.4} ${top[1] + 2}C-5-60-6-30-7.4-8H6.4C4.4-30 3-60 ${top[0] + 3.4} ${top[1] + 2}Z`, { map, weight: THIN, fill: 0.1 });
  vessel([[15, 13], [13.6, 10], [11, 0]], { bands: [[14, 9.6]] })(x, y, z);
};

/* ---- what grows ---- */
const [LEAF, RIB, BUD, PETAL] = ['M0 0C22-30 66-25 100 0C66 25 22 30 0 0Z', 'M0 0C26 0 52 0 76 0', 'M0 0C10-52 74-58 118 0C74 58 10 52 0 0Z', 'M12 0C30-46 78-50 100 0C78 50 30 46 12 0Z'].map((d) => frame(d));
const leaf = (where, map) => {
  put(lay(RIB, where), { map, weight: HAIR, open: true });
  put(lay(LEAF, where), { map, weight: THIN, fill: 0.08 });
};
/** A stem with leaves to both sides; `size` of the lowest */
const sprig = (map, [x, y], angle, length, { size = 14, pairs = 4, bend = 0, bud = false } = {}) => {
  const pts = [[x, y]];
  range(10).forEach((i) => pts.push(add(pts[i], toward(angle + bend * (i / 9)), length / 10)));
  const line = through(pts, 1);
  const end = line[line.length - 1];
  put([smooth(pts, 0.1)], { map, weight: THIN, open: true });
  if (bud) put(lay(BUD, { at: end.p, size: size * 0.6, turn: degrees(end.d) }), { map, weight: THIN, fill: 0.24 });
  else leaf({ at: end.p, size: size * 0.8, turn: degrees(end.d) }, map);
  range(pairs * 2).reverse().forEach((i) => {
    const q = along(line, 0.16 + (i / (pairs * 2)) * 0.78);
    leaf({ at: q.p, size: size * (1 - i / (pairs * 5)), turn: degrees(q.d) + (i % 2 ? 1 : -1) * (58 - i * 2), bend: i % 2 ? 8 : -8 }, map);
  });
};
const potted = (x, y, z, k, stems) => {
  const map = facing(z, x, y, k);
  stems.forEach(([angle, length, bend]) => sprig(map, [0, -11], angle, length, { bend, size: 12, pairs: 3 }));
  pot(x, y, z, k);
};
/** Lemon grass, a handful */
const tuft = (x, y, z, k = 1) => {
  const map = facing(z, x, y, k);
  put(range(9).map((i) => { const [a, h] = [(i - 4) * 4.6 + roll(-2, 2), roll(16, 30)]; return `M${i - 4} 0C${(i - 4) * 1.2} ${-h * 0.6} ${a} ${-h} ${a * 1.7} ${-h * roll(0.72, 1)}`; }).join(''), { map, weight: HAIR, open: true });
};

/* ---- outside ---- */
/** The gate, both its doors open to the words */
const gate = (x0, x1, top) => {
  const c = (x0 + x1) / 2;
  const [sill, head, w] = [-4, -94, 44];
  // the two doors, folded back towards us
  for (const k of [-1, 1]) {
    const leafed = ([u, v]) => seen(c + k * (w / 2 + u * 0.62), v, -u * 0.78);
    put([[-90, -66], [-61, -37], [-32, -9]].map(([a, b]) => rect(4, a, 17, b)).join('') + [[-90, -66], [-61, -37], [-32, -9]].map(([a, b]) => `M10.5 ${a + 3}L15 ${(a + b) / 2}L10.5 ${b - 3}L6 ${(a + b) / 2}Z`).join(''), { map: leafed, weight: HAIR, open: true });
    put(rect(0, head + 1, 21, sill), { map: leafed, weight: THIN, fill: 0.16 });
  }
  // the shell over the door: ribs spreading from a pierced boss, each ending in a small arch
  const [n, boss, r] = [11, -106, 25];
  const rib = (i, q) => add([c, boss], toward(180 + (i * 180) / n), q * (1 + 0.32 * Math.sin((i * Math.PI) / n) ** 5));
  put(`${round(2.2, c, boss)}`, { weight: HAIR });
  put(round(6.4, c, boss), { weight: THIN, fill: 0.2 });
  put(range(n).map((i) => { const [a, b, m] = [rib(i, r), rib(i + 1, r), rib(i + 0.5, r + 5.4)]; return `M${a.join(' ')}Q${m.join(' ')} ${b.join(' ')}`; }).join('') + range(n + 1).map((i) => `M${rib(i, 8).join(' ')}L${rib(i, r).join(' ')}`).join(''), { weight: HAIR, open: true });
  put(`M${c - 31} ${boss + 3}H${c + 31}M${c - 31} ${boss + 6}H${c + 31}`, { weight: THIN, open: true });
  put(range(7).map((i) => `M${c - 22 + i * 7.33} ${boss + 6}V${head}`).join(''), { weight: HAIR, open: true });
  // through the open gate: the passage, a second arch, green beyond it
  look([c - w / 2, c + w / 2, head, sill]);
  const far = facing(DEEP);
  sprig(far, [c - 5, -8], -96, 44, { bend: 14, size: 15, pairs: 4 });
  sprig(far, [c + 9, -8], -70, 30, { bend: 10, size: 12, pairs: 3 });
  put(`${keel(c, sill, 30, -58)}${keel(c, sill, 37, -58)}`, { map: far, weight: THIN, open: true });
  for (const x of [c - w / 2, c + w / 2]) put(`M0 ${sill}H${DEEP}M0 ${head}H${DEEP}`, { map: side(x), weight: HAIR, open: true });
  put(`M${c - w / 2} ${sill}V${head}M${c + w / 2} ${sill}V${head}`, { map: far, weight: HAIR, open: true });
  put(range(5).map((i) => `M${c - w / 2} ${i * 22}H${c + w / 2}`).join('') + range(5).map((i) => `M${c - w / 2 + (i * w) / 4} 0V${DEEP}`).join(''), { map: level(sill), weight: HAIR, open: true });
  look();
  // its front
  put(rect(c - w / 2, head, c + w / 2, sill), { weight: 1, open: true });
  put(keel(c, sill, 62, -106, 0.62), { weight: 1, open: true });
  put(`M${c - 28} 0H${c + 28}V-4H${c - 28}Z`, { weight: THIN });
  put([x0 + 2.4, x1 - 2.4].map((x) => `M${x - 1.4} ${top + 12}V0M${x + 1.4} ${top + 12}V0`).join('') + `M${x0} ${top + 12}H${x1}M${x0} ${top + 9}H${x1}`, { weight: HAIR, open: true });
  put(rect(x0, top, x1, 0), { weight: LINE, fill: 0.1 });
  merlons(x0, x1, top);
};
/** From the gate the path runs out under the words, and its garden thins out with it */
const garden = (x1) => {
  const y = -5;
  potted(x1 - 13, y, 4, 0.95, [[-94, 34, -10], [-116, 22, -22], [-66, 22, 26]]);
  [[-34, 30, 1.1], [-92, 36, 0.86], [-150, 30, 0.7], [-226, 34, 0.52], [-318, 34, 0.36]].forEach(([x, z, k], i) => {
    const map = facing(z, x1 + x, y, k);
    sprig(map, [0, 0], -92, 40, { bend: -14, size: 15, pairs: 4, bud: true });
    sprig(map, [-3, 0], -124, 28, { bend: -26, size: 13, pairs: 3, bud: i % 2 === 1 });
    if (i % 2 === 0) sprig(map, [3, 0], -56, 28, { bend: 24, size: 13, pairs: 3 });
    tuft(x1 + x + 28, y, z + 12, k);
  });
  // stepping stones, ever smaller
  range(15).forEach((i) => {
    const [x, r] = [x1 - 14 - i * 29, 11.5 * (1 - i / 17)];
    const q = r * 1.1;
    put(`M${x - r} 13C${x - r} ${13 - q} ${x + r} ${13 - q} ${x + r} 13C${x + r} ${13 + q} ${x - r} ${13 + q} ${x - r} 13Z`, { map: level(y + 1), weight: THIN, fill: 0.14 });
  });
};
/** On the lower roof: a pergola with a climber in flower */
const pergola = (x0, x1, y) => {
  const beam = y - 54;
  const over = facing(8);
  // what hangs from it
  [[0.1, 30], [0.26, 16], [0.47, 38], [0.63, 20], [0.8, 34], [0.94, 18]].forEach(([t, length], i) => {
    sprig(over, [mix(x0, x1, t), beam - 1], 74 + (i % 3) * 16, length, { bend: i % 2 ? 22 : -20, size: 11, pairs: Math.round(length / 8), bud: i % 2 === 0 });
  });
  range(11).forEach((i) => {
    const at = [mix(x0 - 6, x1 + 4, (i + 0.5) / 11) + roll(-3, 3), beam - roll(3, 7)];
    if (i % 3 === 1) range(5).forEach((k) => put(lay(PETAL, { at, size: 6.6, turn: i * 40 + k * 72 }), { map: over, weight: THIN, fill: 0.1 }));
    else range(3).forEach((k) => leaf({ at, size: roll(11, 15), turn: -150 + k * 60 + roll(-14, 14) }, over));
  });
  put(rect(x0 - 10, beam, x1 + 10, beam + 3.6), { map: over, weight: THIN });
  put(range(9).map((i) => rect(mix(x0, x1, i / 8) - 1.4, beam - 3, mix(x0, x1, i / 8) + 1.4, beam)).join(''), { map: over, weight: HAIR });
  put([x0, x1].map((x) => rect(x - 1.8, beam + 3.6, x + 1.8, y)).join(''), { map: over, weight: THIN });
  put(range(9).map((i) => `M${mix(x0, x1, i / 8)} 8V88`).join(''), { map: level(beam), weight: HAIR, open: true });
  const back = facing(88);
  put(`M${x0 - 6} ${beam}H${x1 + 6}M${x0 - 6} ${beam + 3}H${x1 + 6}M${x0} ${beam + 3}V${y}M${x1} ${beam + 3}V${y}`, { map: back, weight: HAIR, open: true });
};
/** On the high roof: the wind-catcher that brings cool air down into the house, and washing on the line */
const rooftop = (x, x1, y) => {
  const [w, high, low] = [62, 78, 40];
  put(range(7).map((i) => `M${10 + i * 9} ${y - high + 10}V${y - 24}`).join('') + range(5).map((i) => `M4 ${y - high + 18 + i * 9}H70`).join(''), { map: side(x), weight: HAIR, open: true });
  put(rect(4, y - high + 8, 70, y - 22), { map: side(x), weight: THIN, open: true });
  put(`M0 ${y}V${y - high}H76V${y}Z`, { map: side(x), weight: THIN, fill: 0.16 });
  put(`M${x - 5} ${y - high - 3}L${x + w + 6} ${y - low - 3}V${y - low}L${x - 5} ${y - high}Z`, { weight: THIN });
  put(keel(x + w / 2, y - 12, 18, y - 26), { weight: THIN, fill: 0.16 });
  put(`M${x} ${y}V${y - high}L${x + w} ${y - low}V${y}Z`, { weight: 1 });
  // the line
  const line = facing(40);
  const [a, b] = [x + w + 34, x1 - 16];
  const cloth = (u, width, long, more) => { const v = y - 58 + 9 * Math.sin(((u - a) / (b - a)) * Math.PI); more?.(u, v); put(`M${u} ${v}C${u + width * 0.3} ${v + 2} ${u + width * 0.7} ${v + 2} ${u + width} ${v}C${u + width + 1} ${v + long * 0.5} ${u + width - 2} ${v + long * 0.7} ${u + width + 1} ${v + long}C${u + width * 0.7} ${v + long - 2} ${u + width * 0.3} ${v + long + 2} ${u - 1} ${v + long}C${u + 1.6} ${v + long * 0.6} ${u - 1} ${v + long * 0.4} ${u} ${v}Z`, { map: line, weight: THIN, fill: 0.08 }); };
  cloth(a + 12, 46, 42, (u, v) => put(`M${u} ${v + 34}Q${u + 23} ${v + 36} ${u + 46} ${v + 34}M${u} ${v + 31}Q${u + 23} ${v + 33} ${u + 46} ${v + 31}M${u + 9} ${v + 2}Q${u + 11} ${v + 18} ${u + 8} ${v + 31}M${u + 30} ${v + 2}Q${u + 27} ${v + 18} ${u + 31} ${v + 31}`, { map: line, weight: HAIR, open: true }));
  const shirt = [a + 84, y - 50];
  put('M0 4V17M-3 0C-2 4 2 4 3 0', { map: ([u, v]) => line([u + shirt[0], v + shirt[1]]), weight: HAIR, open: true });
  put('M-7 0L-18 8L-14 16L-9 13L-11 42Q0 45 11 42L9 13L14 16L18 8L7 0Q0 3-7 0Z', { map: ([u, v]) => line([u + shirt[0], v + shirt[1]]), weight: THIN, fill: 0.08 });
  cloth(a + 112, 22, 26);
  cloth(a + 142, 34, 36, (u, v) => put(range(4).map((i) => `M${u} ${v + 7 + i * 7}Q${u + 17} ${v + 9 + i * 7} ${u + 34} ${v + 7 + i * 7}`).join(''), { map: line, weight: HAIR, open: true }));
  put(`M${a} ${y - 58}Q${(a + b) / 2} ${y - 40} ${b} ${y - 58}`, { map: line, weight: THIN, open: true });
  put([a, b].map((u) => rect(u - 1.4, y - 66, u + 1.4, y)).join(''), { map: line, weight: THIN });
};
/** Beyond the house, for the widest windows: the garden wall, and trees behind it */
const beyond = (x0, x1) => {
  const top = -74;
  put(range(Math.floor((x1 - x0) / 84)).map((i) => keel(x0 + 74 + i * 84, 0, 44, -34, 0.5)).join(''), { map: facing(30), weight: THIN, open: true });
  put(rect(x0 - 20, top, x1, 0), { map: facing(30), weight: THIN, fill: 0.1 });
  merlons(x0 - 4, x1, top, 30);
  banana(x0 + 150, -40, 80);
  [[270, 120, 32], [440, 90, 26]].forEach(([x, h, size]) => range(3).forEach((i) => sprig(facing(90, x0 + x, -60), [i * 6 - 6, 0], -90 + (i - 1) * 22, h * (i === 1 ? 1 : 0.8), { size, pairs: 3, bend: (i - 1) * 14 })));
};

/** The house as far as `box` shows it; its high wing with `floors` floors */
const build = (box, floors, bold) => {
  const sheet = drawing(box, bold);
  ({ put, look } = sheet);
  roll = dice(4);
  const [ground, first, second, roof] = [-10, -140, -258, -258];
  const tall = floors === 3 ? -364 : roof;
  const wing = [[111, 283, ground, -132], [111, 283, first, -250]];
  const main = [[431, 590], [596, 752]].flatMap(([a, b]) => [[a, b, ground, -132], [a, b, first, -250], [a, b, second, -356]].slice(0, floors));
  garden(18);
  gate(18, 104, -186);
  cut(rect(104, roof, 290, 0), wing, [[104, roof, 111, 0], [283, roof, 290, 0], [111, ground, 283, 0], [111, first, 283, -132], [111, roof, 283, -250]]);
  cut(rect(424, tall, 759, 0), main, [[424, tall, 431, 0], [752, tall, 759, 0], [590, tall, 596, 0], ...main.map(([a, b, floor]) => [a, floor, b, floor === ground ? 0 : floor + 8]), ...[[431, 590], [596, 752]].map(([a, b]) => [a, tall, b, tall + 8])]);
  put('M290-10H424M290 0H424', { weight: LINE, open: true });
  put(rect(290, -10, 424, 0), { weight: 0, fill: 0.34 });
  kitchen(wing[0]);
  classroom(wing[1]);
  court([290, 424, ground], roof, tall);
  put(rect(104, roof, 290, 0), { weight: 0 });
  [workshop, infirmary, loggia].slice(0, floors).forEach((room, i) => room(main[i]));
  [store, library, studio].slice(0, floors).forEach((room, i) => room(main[floors + i]));
  put(rect(424, tall, 759, 0), { weight: 0 });
  for (const [x0, x1, y] of [[100, 294, roof], [420, 763, tall]]) {
    put(`M${x0} ${y - 4}H${x1}`, { weight: HAIR, open: true });
    put(rect(x0, y - 14, x1, y), { weight: 1 });
    merlons(x0, x1, y - 14);
  }
  pergola(128, 268, roof - 14);
  if (floors === 3) rooftop(446, 763, tall - 14);
  beyond(759, 1400);
  return svg(box, `<g fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'>${sheet.picture()}</g>`);
};
export const house = () => build([-560, -470, 1960, 470], 3, 1);
/** Phones: the gate, the lower wing and the court, under the words */
export const housePhone = () => build([-60, -346, 600, 346], 2, 1.2);
