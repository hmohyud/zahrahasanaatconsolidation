/**
 * The Centre, closing links: the court of the centre, in which its pictures stand. Over the middle of each of four
 * pictures stands one thing: the pool, the path to the gate, a column, a nearer column. On the right the arcade comes
 * towards us until the window cuts it off. After the court of al-Azhar in Cairo: keel arches, a niche over every column,
 * a roundel over every arch, a woven band under the roof.
 * Lengths are in metres: x to the right of the eye, h above the arcade's floor, z away from the eye. On the sheet one unit
 * is one pixel; x is 0 where the first picture begins, y is 0 at the pictures' upper edge and falls upwards.
 */
import { svg } from '../tools.mjs';
import { drawing, rect, round } from './drawing.mjs';
import { add, range, toward } from './tools.mjs';

const BAY = 2.8; // from column to column
const WALL = 0.6; // how thick the arcade is
const HALF = (BAY - WALL) / 2; // of an arch
const [BLOCK, SPRING, ROOF] = [3.62, 3.9, 7.1]; // where the stone on a capital begins, the arch on it, the roof
const DEEP = 3.6; // from the arches to the wall behind them
const FLOOR = -0.2; // the court lies a step lower than the arcade
const [FAR, SIDE] = [6 * BAY, 3.5 * BAY]; // how far away the far side of the court is, and the arcade on the right

const [PICTURE, NEXT] = [309, 323.6]; // how wide a picture is, and from one to the next
const MIDDLE = PICTURE / 2 + NEXT; // of the second one: there stands the gate, and the eye before it
const LENS = (NEXT * 4 * BAY) / (SIDE + WALL / 2); // so that the columns 4 and 2 bays away stand over the last two
const [EYE, HORIZON] = [2.1, -160];
const seen = (x, h, z) => [MIDDLE + (x * LENS) / z, HORIZON + ((EYE - h) * LENS) / z];

let put;
/** Lines are thinner the further away they are: outlines, parts, fine work */
const weights = (z) => (z < 3.6 * BAY ? [1.25, 0.8, 0.5] : z < 5.2 * BAY ? [1, 0.65, 0.4] : [0.8, 0.5, 0.35]);

/* ---- parts, in small frames of their own: u along, v downwards, 0 on the arcade's floor ---- */
/**
 * Half a keel arch as part of a path: from its foot, `a` to the right or left of its middle `u`, over a round shoulder
 * straight to the point, or the same way `down`. A moulding runs parallel to it, `out` further out
 */
const half = (u, foot, a, { out = 0, down = false } = {}) => {
  const [c, s] = toward(57);
  const [w, side] = [Math.abs(a), Math.sign(a)];
  const [r, stands] = [0.66 * w + out, foot - 0.23 * w];
  const [x, y, bend] = [0.34 * w + r * c, stands - r * s, 0.339 * r];
  const at = (p, q) => `${u + side * p} ${q}`;
  const [low, high, end, point] = [at(w + out, stands - bend), at(x + bend * s, y + bend * c), at(x, y), at(0, y - (x * c) / s)];
  return down ? `L${point}L${end}C${high} ${low} ${at(w + out, stands)}V${foot}` : `V${stands}C${low} ${high} ${end}L${point}`;
};
/** An opening with a keel arch, from its left foot on `floor` to its right one */
const opening = (u, floor, spring, a) => `M${u - a} ${floor}V${spring}${half(u, spring, -a)}${half(u, spring, a, { down: true })}V${floor}`;
/** The hollow of a niche, fluted like a shell from a hub at its foot */
const shell = (u, foot, a, n) => {
  const rib = (i, r) => { const [x, y] = toward(180 + (i * 180) / n); return `${u + x * r * a} ${foot + y * r * a * (1 + 0.3 * Math.abs(y) ** 5)}`; };
  return range(n).map((i) => `M${rib(i, 0.86)}Q${rib(i + 0.5, 1.04)} ${rib(i + 1, 0.86)}`).join('') + range(n + 1).map((i) => `M${rib(i, 0.2)}L${rib(i, 0.86)}`).join('');
};
/** A flower of twelve leaves between two rings */
const flower = (u, v, r) => round(r * 0.8, u, v) + round(r * 0.24, u, v) + range(12).map((i) => {
  const at = (k, turn) => add([u, v], toward(i * 30 + turn), k * r).join(' ');
  return `M${at(0.24, 0)}L${at(0.5, -9)}L${at(0.78, 0)}L${at(0.5, 9)}Z`;
}).join('');
/** Two strands that cross, and a bead in every eye */
const woven = (from, to, v) => {
  const w = BAY / 8;
  return range(Math.round((to - from) / w)).map((i) => {
    const u = from + i * w;
    return [0.17, -0.17].map((h) => `M${u} ${v}C${u + w * 0.36} ${v + h} ${u + w * 0.64} ${v + h} ${u + w} ${v}`).join('') + round(0.03, u + w / 2, v);
  }).join('');
};
/** A low fringe of stepped stones, four to a bay */
const fringe = (from, to) => {
  const w = BAY / 4;
  const stairs = [[0.04, 1], [0.15, 2], [0.26, 3], [w - 0.26, 2], [w - 0.15, 1], [w - 0.04, 0]];
  return range(Math.round((to - from) / w)).map((i) => `M${from + i * w} ${-ROOF}${stairs.map(([x, n]) => `H${from + i * w + x}V${-ROOF - n * 0.13}`).join('')}`).join('');
};

/* ---- one side of the court ---- */
/** A column's outline from the floor up: how far from its axis, how high */
const OUTLINE = [[0.33, 0], [0.33, 0.16], [0.25, 0.19], [0.29, 0.25], [0.29, 0.3], [0.22, 0.36], [0.2, 0.46], [0.18, 0.56], [0.155, 3.06], [0.19, 3.08], [0.19, 3.15], [0.16, 3.17], [0.165, 3.3], [0.2, 3.44], [0.27, 3.55], [0.29, BLOCK]];
const column = (x, z, fine) => {
  const [bold, , hair] = weights(z);
  const map = ([u, v]) => seen(x + u, -v, z);
  /** The front of a ring around it: below our eye it hangs, above it stands up */
  const ring = ([r, h]) => { const sag = ((EYE - h) * r * 1.3) / z; return `M${-r} ${-h}C${-r * 0.6} ${-h + sag} ${r * 0.6} ${-h + sag} ${r} ${-h}`; };
  put([1, 4, 9, 10].map((i) => ring(OUTLINE[i])).join(''), { map, weight: hair, open: true });
  if (fine) put([-1, 0, 1].map((k) => `M${k * 0.088} -3.18L${k * 0.094} -3.32L${k * 0.138} -3.58`).join(''), { map, weight: hair, open: true });
  const [right, left] = [1, -1].map((k) => OUTLINE.map(([r, h]) => `L${k * r} ${-h}`));
  put(`${ring(OUTLINE[0])}${right.join('')}${left.reverse().join('')}Z`, { map, weight: bold });
};
/**
 * So many columns, counted from the corner of the court, each with the wall it carries: half an arch to either side. The
 * one in the corner belongs to both sides of the court. `u` runs along the wall from there: `wall(d)` is the frame of its
 * front, or of what lies `d` behind that, `away(u)` how far from the eye a place is, `facing(u)` on which side of a column
 * there, 1 or -1, we see into the thickness of the wall
 */
const arcade = (columns, wall, away, facing) => {
  const map = wall(0);
  const parts = range(columns).map((k) => {
    const u = k * BAY;
    const [from, to] = [k ? u - BAY / 2 : 0, u + BAY / 2];
    const arch = (side, out = 0) => `M${u + side * (WALL / 2 - out)} ${-SPRING}${half(side > 0 ? to : from, -SPRING, -side * HALF, { out })}`;
    const solid = `M${from} ${-ROOF}${k ? half(from, -SPRING, HALF, { down: true }) : `V${-SPRING}`}H${u + WALL / 2}${half(to, -SPRING, -HALF)}V${-ROOF}Z`;
    return { k, u, from, to, arch, solid, sides: k ? [1, -1] : [1] };
  });
  for (const { k, u, from, to, arch, sides } of parts) {
    const [bold, thin, hair] = weights(away(u));
    const fine = away(u) < 4.7 * BAY; // carving can be told apart
    const line = (d, weight) => put(d, { map, weight, open: true });
    const [x, y] = wall(WALL / 2)([k ? u : -WALL / 2, 0]);
    const z = (EYE * LENS) / (y - HORIZON);
    column(((x - MIDDLE) * z) / LENS, z, fine);
    // the stone on it, and its side
    put(rect(k ? u - WALL / 2 : 0, -SPRING, u + WALL / 2, -BLOCK), { map, weight: thin, fill: 0.05 });
    put(rect(0, -SPRING, WALL, -BLOCK), { map: ([d, v]) => wall(d)([u + (facing(u) * WALL) / 2, v]), weight: thin, fill: 0.14 });
    if (k) {
      if (fine) line(shell(u, -5.5, 0.26, 7) + rect(u - 0.44, -4.94, u + 0.44, -4.86), hair);
      if (fine) line(opening(u, -4.94, -5.46, 0.38), thin);
      put(`${opening(u, -4.94, -5.46, 0.28)}Z`, { map, weight: fine ? thin : hair, fill: 0.14 });
    }
    if (fine) line(flower(to, -6.02, 0.3), hair);
    put(round(0.32, to, -6.02), { map, weight: fine ? thin : hair, fill: 0.06 });
    if (away(to) < FAR) line(woven(from, to, -6.72), hair);
    line([6.48, 6.54, 6.9, 6.96].map((h) => `M${from} ${-h}H${to}`).join(''), hair);
    line(`M${from} ${-ROOF}H${to}`, bold);
    line(fringe(from, to), thin);
    line(sides.map((side) => arch(side)).join(''), bold);
    if (fine) line(sides.map((side) => arch(side, 0.08)).join(''), hair);
    line(sides.map((side) => arch(side, 0.24)).join(''), thin);
  }
  for (const { solid } of parts) put(solid, { map, weight: 0, fill: 0.05 });
  for (const { u, arch } of parts) put(arch(facing(u)), { map: wall(WALL), weight: weights(away(u))[1], open: true });
  for (const { solid } of parts) put(solid, { map: wall(WALL), weight: 0, fill: 0.1 });
};
const across = (d) => ([u, v]) => seen(SIDE - u, -v, FAR + d);
const along = (d) => ([u, v]) => seen(SIDE + d, -v, FAR - u);

/* ---- what stands in the court ---- */
/** The gate, and through it doors one behind another, the last one full of light */
const gate = (z) => {
  const map = (d) => ([u, v]) => seen(u, -v, z + d);
  for (const [d, fill] of [[33, 0.9], [18, 0.42], [9, 0.3], [3, 0.2]]) put(`${opening(0, 0, -3.1, 0.95)}Z`, { map: map(d), weight: 0.6, fill });
  put(`${opening(0, -FLOOR, -4.2, 1.3)}Z`, { map: map(0), weight: 0.8, fill: 0.12 });
  put(`${opening(0, -FLOOR, -4.2, 1.46)}M-1.66 ${-FLOOR}V-7.7H1.66V${-FLOOR}`, { map: map(0), weight: 0.5, open: true });
  put(round(0.34, 0, -6.8), { map: map(0), weight: 0.6, fill: 0.1 });
  put(rect(-1.95, -8.3, 1.95, -FLOOR), { map: map(0), weight: 0.95, fill: 0.04 });
};
const path = (width, from, to) => {
  const map = ([u, z]) => seen((u * width) / 2, FLOOR, z);
  put(`M-1 ${from}V${to}M1 ${from}V${to}`, { map, weight: 0.8, open: true });
  put(range(Math.floor((from - to) / 0.95)).map((i) => `M-1 ${from - 0.95 * (i + 1)}H1`).join(''), { map, weight: 0.5, open: true });
};
/** Eight sides, as regular as if it lay straight before us, and rings on its water */
const pool = (x, z) => {
  const map = (h) => ([u, w]) => [MIDDLE + (x * LENS) / z + (u * LENS) / (z + w), seen(0, h, z + w)[1]];
  const corners = (r) => range(8).map((i) => toward(i * 45 + 22.5).map((v) => v * r));
  const closed = (points) => `M${points.map((p) => p.join(' ')).join('L')}Z`;
  const [rim, foot] = [0.16, FLOOR].map((h) => corners(2.3).map(map(h)));
  for (const i of [4, 5, 6]) put(closed([rim[i], foot[i], foot[i + 1], rim[i + 1]]), { weight: 1, fill: i === 5 ? 0.05 : 0.12 });
  put([0.3, 0.75, 1.3].map((r) => round(r, -0.2, 0)).join(''), { map: map(0.05), weight: 0.5, open: true });
  put(closed(corners(2)), { map: map(0.16), weight: 0.8, fill: 0.18 });
  put(closed(corners(2.3)), { map: map(0.16), weight: 1 });
};

export const court = () => {
  const box = [-640, -700, 3240, 1000];
  const sheet = drawing(box);
  ({ put } = sheet);
  pool((-NEXT * 9) / LENS, 9);
  path(1.6, FAR - 0.6, 4.4);

  const end = FAR - 1.4; // there the arcade passes beside us
  arcade(6, along, (u) => FAR - u, () => 1);
  put(`M0 0H${end}`, { map: along(0), weight: 0.8, open: true });
  put(`M0 ${-FLOOR}H${end}`, { map: along(-0.25), weight: 1.25, open: true });
  // the sun falls through its arches onto the floor and the wall behind
  const floor = ([u, d]) => seen(SIDE + d, 0, FAR - u);
  for (const u of range(6).map((k) => (k + 0.5) * BAY)) {
    const on = u - 0.25 * DEEP;
    put(`${opening(on, 0, 0.75 * DEEP - SPRING, HALF)}Z`, { map: along(DEEP), weight: 0, fill: 0.04 });
    put(`M${u - HALF} 0H${u + HALF}L${on + HALF} ${DEEP}H${on - HALF}Z`, { map: floor, weight: 0, fill: 0.04 });
  }
  const corner = (-FAR * DEEP) / SIDE; // where that wall comes out from behind the corner
  put(`M${corner} 0H${end}`, { map: along(DEEP), weight: 0.5, open: true });
  put(rect(corner, -ROOF, end, 0), { map: along(DEEP), weight: 0, fill: 0.16 });
  put(`M0 0H${end}V${DEEP}H${corner}Z`, { map: floor, weight: 0, fill: 0.12 });

  gate(FAR - 0.6);
  put('M0 0H62', { map: across(0), weight: 0.65, open: true });
  put(`M0.25 ${-FLOOR}H62`, { map: across(-0.25), weight: 0.8, open: true });
  arcade(22, across, () => FAR, (u) => (u < SIDE ? 1 : -1));
  put(rect(-1, -ROOF + 1, 62, 0), { map: across(WALL), weight: 0, fill: 0.16 });
  return svg(box, `<g fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'>${sheet.picture()}</g>`);
};
