/**
 * The wall of a library in Fatimid Cairo: cupboards under keel arches, where the books lie flat, one on the
 * other. It is high at the window's edge and comes down in steps to a low table with a few more beside the words:
 * no book lies open, and none on the floor.
 * Everything stands on the section's foot, y = 0; the wall goes on to the right as far as a window is wide.
 */
import { f } from '../tools.mjs';
import { beaded, beadRing, body, dot, drawing, layers, mapped, oval, pen, ring, set, wash } from './tools.mjs';

const BOX = [-70, -640, 990, 640];

/* ---- books. Each is { outline, draw }, so that what stands behind it is hidden */

/** Lying flat, `w` long and `t` thick, seen from the end where the pages show. Its back is on the left, or on the right */
function lying(x, y, w, t, { right = false, clasp = false, label = false, dark = false } = {}) {
  const to = right ? ([u, v]) => [x + w - u, y + v] : ([u, v]) => [x + u, y + v];
  const d = (path) => mapped(path, to);
  const outline = d(`M4 ${-t}C-1.500 ${-t}-1.500 0 4 0H${w}V-2.200H${w - 3}V${-t + 2.2}H${w}V${-t}Z`);
  const n = Math.max(1, Math.round((t - 6) / 3));
  const leaves = Array.from({ length: n }, (_, i) => -2.2 - ((t - 4.4) * (i + 1)) / (n + 1));
  return {
    outline,
    draw:
      body(outline, 0.06, 1.2) +
      wash(d(`M4 ${-t}C-1.500 ${-t}-1.500 0 4 0H${w}V-2.200H6C3 -5 3 ${-t + 5} 6 ${-t + 2.2}H${w}V${-t}Z`), dark ? 0.6 : 0.24) +
      pen(d(`M5 -2.200H${w - 3}M5 ${-t + 2.2}H${w - 3}`), 0.9) +
      pen(d(leaves.map((v, i) => `M${i % 2 ? 6 : 4.5} ${f(v)}H${f(w - 3 - (i % 3))}`).join('')), 0.55) +
      (label ? body(d(`M${f(w * 0.4)} -2.200H${f(w * 0.62)}V${-t + 2.2}H${f(w * 0.4)}Z`), 0.2, 0.8) + dot(...to([w * 0.51, -t / 2]), 1.1) : '') +
      // the flap that is folded round the open side
      (clasp ? body(d(`M${w - 13} ${-t}H${w}C${w + 2.6} ${-t} ${w + 2.6} 0 ${w} 0H${w - 13}Z`), 0.3, 1) + dot(...to([w - 8, -t / 2]), 1.2) : ''),
  };
}
/** Books on top of each other, from the lowest: [length, thickness, how far in from the left, what it has] */
const pile = (x, y, books) => {
  let top = y;
  return books.map(([w, t, dx = 0, more]) => {
    const book = lying(x + dx, top, w, t, more);
    top -= t;
    return book;
  });
};
/** Standing, its back to us, leaning by `turn` degrees over its lower right corner, or its lower left one if it leans left */
function standing(x, y, w, h, turn = 0, kind = 0) {
  const to = turn > 0 ? (([u, v]) => set(x + w, y, turn)([u - w, v])) : set(x, y, turn);
  const d = (path) => mapped(path, to);
  const outline = d(`M0 0V${-h + 1}C${f(w * 0.2)} ${-h - 0.3} ${f(w * 0.8)} ${-h - 0.3} ${w} ${-h + 1}V0Z`);
  const band = (v) => `M0 ${f(-v)}H${w}M0 ${f(-v - 2.6)}H${w}`;
  const m = w / 2;
  const mark = [
    `M${m} ${f(-h * 0.5 - 8)}C${m + w * 0.32} ${f(-h * 0.5 - 3)} ${m + w * 0.32} ${f(-h * 0.5 + 3)} ${m} ${f(-h * 0.5 + 8)}C${m - w * 0.32} ${f(-h * 0.5 + 3)} ${m - w * 0.32} ${f(-h * 0.5 - 3)} ${m} ${f(-h * 0.5 - 8)}Z`,
    [0.36, 0.5, 0.64].map((k) => oval(m, +f(-h * k), +f(Math.min(2.4, w * 0.2)))).join(''),
    [0.3, 0.44, 0.58].map((k) => `M0 ${f(-h * k)}H${w}`).join('') + oval(m, +f(-h * 0.7), +f(w * 0.2)),
    `M${m} ${f(-h * 0.68)}V${f(-h * 0.32)}`,
  ][kind];
  return { outline, draw: body(outline, [0.12, 0.24, 0.3, 0.06][kind], 1.2) + pen(d(band(h * 0.12) + band(h * 0.82)), 0.8) + body(d(mark), 0.3, 0.8) };
}
/** Books standing next to each other from x on: [width, height, kind, turn]. One that is turned leans on its neighbour */
const row = (x, y, books) => {
  let left = x;
  return books.map(([w, h, kind, turn = 0], i) => {
    const lean = h * Math.sin((Math.abs(turn) * Math.PI) / 180);
    const book = standing(left + (turn < 0 ? lean : 0), y, w, h, turn, kind);
    left += w + (turn > 0 && books[i + 1]?.[3] > 0 ? 1 : lean);
    return book;
  });
};
/** Set against the back of the shelf, its cover to us: an almond with pendants, a piece in each corner */
function shown(x, y, w, h) {
  const d = (path) => mapped(path, set(x + w / 2, y - h / 2));
  const [a, b] = [w / 2, h / 2];
  const outline = d(`M${-a} ${-b}H${a}V${b}H${-a}Z`);
  const [p, q] = [a - 5, b - 5];
  const quarter = (s, t) => `M${s * p} ${t * (q - 15)}C${s * (p - 5)} ${t * (q - 13)} ${s * (p - 5)} ${t * (q - 7)} ${s * (p - 8)} ${t * (q - 7)}C${s * (p - 8)} ${t * (q - 4)} ${s * (p - 13)} ${t * (q - 5)} ${s * (p - 15)} ${t * q}H${s * p}Z`;
  const almond = (k, l) => `M0 ${-l}C${k * 0.4} ${-l * 0.66} ${k} ${-l * 0.46} ${k} 0C${k} ${l * 0.46} ${k * 0.4} ${l * 0.66} 0 ${l}C${-k * 0.4} ${l * 0.66} ${-k} ${l * 0.46} ${-k} 0C${-k} ${-l * 0.46} ${-k * 0.4} ${-l * 0.66} 0 ${-l}Z`;
  return {
    outline,
    draw:
      body(outline, 0.16, 1.3) + pen(d(`M${-p} ${-q}H${p}V${q}H${-p}Z`), 0.8) + body(d(quarter(1, 1) + quarter(-1, 1) + quarter(1, -1) + quarter(-1, -1)), 0.2, 0.7) +
      body(d(almond(12, 18)), 0.26, 1) + pen(d(almond(8.5, 13)), 0.6) + body(d('M0-4.500C-3-2-3 2 0 4.500C3 2 3-2 0-4.500Z'), 0.5, 0.6) +
      pen(d('M0-18V-21M0 18V21'), 0.8) + dot(...set(x + w / 2, y - h / 2)([0, -22.500]), 1.3) + dot(...set(x + w / 2, y - h / 2)([0, 22.500]), 1.3),
  };
}
/** An inkwell with two reed pens */
function inkwell(x, y) {
  const d = (path) => mapped(path, set(x, y));
  const outline = 'M-11 0C-14-5-13-13-6-15V-19H6V-15C13-13 14-5 11 0Z';
  return { outline: d(outline), draw: pen(d('M-2-19L-9-50M2-19L15-47'), 1.6) + pen(d('M-9-50L-8.500-43M15-47L12-40'), 0.8) + body(d(outline), 0.24, 1.2) + pen(d('M-12.500-6H12.500M-12.500-9.500H12.500'), 0.7) + body(d('M-8-19H8V-22H-8Z'), 0.3, 1) };
}

/* ---- cupboards */

/** A keel arch over an opening `half` wide on each side of `x`, that springs at `spring`; `out` further out all round */
function arch(x, half, spring, out = 0, foot = 0) {
  const w = half + out;
  const rise = half * 0.92 + out * 1.35;
  const side = (s) => [[1, -0.375], [0.88, -0.58], [0.63, -0.716], [0.42, -0.83], [0.15, -0.864], [0, -1]].map(([u, v]) => [x + s * u * w, spring + v * rise].map(f).join(' '));
  const [l, r] = [side(-1), side(1)];
  return `M${f(x - w)} ${foot}V${f(spring)}C${l[0]} ${l[1]} ${l[2]}C${l[3]} ${l[4]} ${l[5]}C${r[4]} ${r[3]} ${r[2]}C${r[1]} ${r[0]} ${f(x + w)} ${f(spring)}V${foot}`;
}
/** A wall from `left` to `right`, `top` high, with one cupboard in it: its shelves, and the things on them, from the back */
function cupboard({ id, left, right, top, half, spring, shelves, things, crown = '', over = '' }) {
  const x = (left + right) / 2;
  const inner = `${arch(x, half, spring)}Z`;
  const plank = (y) => `M${f(x - half)} ${y}H${f(x + half)}V${y + 5}H${f(x - half)}Z`;
  const back = wash(inner, 0.13) + (crown ? `<clipPath id='${id}c'><path d='${arch(x, half, spring, 0, spring)}Z'/></clipPath><g clip-path='url(#${id}c)'>${crown}</g>` : '');
  return (
    layers(id, BOX, [{ draw: back }, { outline: things.map((t) => t.outline).join(''), draw: things.map((t) => t.draw).join('') }]) +
    body(shelves.map(plank).join(''), 0.3, 1) +
    pen(inner, 1.4) + pen(arch(x, half, spring, 5), 0.8) +
    pen(`M${left} 0V${-top}H${right}V0M${left + 6} 0V${-top + 6}H${right - 6}V0`, 0.9) +
    over
  );
}
/** A low table under two keel arches, `h` high, from x to x + w */
function table(x, w, h) {
  const half = w / 4 - 7;
  const doors = [0.27, 0.73].map((k) => arch(x + w * k, half, 5 - h + half * 0.92 + 6));
  const front = `M${f(x + w - 4)} 0V${8 - h}H${f(x + 4)}V0${doors.map((d) => d.replace('M', 'L')).join('')}Z`;
  return {
    outline: `M${x} ${-h}H${x + w}V${8 - h}H${f(x + w - 4)}V0H${f(x + 4)}V${8 - h}H${x}Z`,
    draw: body(front, 0.14, 1.2) + [0.27, 0.73].map((k) => pen(arch(x + w * k, half, 5 - h + half * 0.92 + 6, 3), 0.7)).join('') + body(`M${x} ${-h}H${x + w}V${8 - h}H${x}Z`, 0.24, 1.2) + beaded(`M${x + 5} ${4 - h}H${x + w - 4}`, 2, 7),
  };
}
/** The cornice over a wall: two lines, a row of beads between them, and it stands out a little to the left */
const cornice = (left, right, y) => body(`M${left - 7} ${y}H${right}V${y - 11}H${left - 7}Z`, 0.12, 1.2) + beaded(`M${left - 2} ${y - 5.5}H${right}`, 2.6, 7);
/** In the corners beside the point of an arch: a boss with a small flower */
const boss = (x, y, r) => {
  const k = r - 6.2;
  const petals = Array.from({ length: 8 }, (_, i) => mapped('M0-.150C.300-.400.300-.750 0-1C-.300-.750-.300-.400 0-.150Z', set(x, y, i * 45, k))).join('');
  return ring(x, y, r, 1.1) + beadRing(x, y, r - 3.4, 1.6, Math.round((Math.PI * (r - 3.4)) / 2)) + (r > 10 ? body(petals, 0.4, 0.6) : dot(x, y, 1.6));
};

/** Pigeonholes for scrolls: a net of diamonds `s` wide to each side, standing on the shelf at x, y. Of the scrolls
 *  only the rolled ends are seen, lying on each other in the lower corner of each */
function pigeonholes(x, y, s, rows, cols) {
  const [h, r] = [s * 0.86, 6.4];
  const curl = 'M1-.500C0-2.500-3-1.500-2.500 1C-2 4 3 4.200 4 .500C4.800-3.500 0-6 -3.600-4.200';
  const slope = Math.hypot(s, h);
  const [low, dx, dy] = [(r * slope) / s, (2 * r * s) / slope, (2 * r * h) / slope]; // where they come to rest between the two sides
  let net = '';
  let ends = '';
  const inArch = (u, v, more) => Math.hypot((u - x) / 128, (y - v) / 116) < 1 + more; // the arch cuts off the rest
  const roll = (u, v, turn) => {
    if (inArch(u, v, 0.08)) ends += oval(+f(u), +f(v), r) + mapped(curl, set(u, v, turn));
  };
  for (let i = 0; i <= rows; i++)
    for (let c = -cols; c <= cols; c++) {
      if ((i + c) % 2) continue;
      const [u, v] = [x + c * s, y - i * h];
      if (!inArch(u, v, 0.3)) continue;
      net += `M${f(u - s)} ${f(v)}L${f(u)} ${f(v - h)}L${f(u + s)} ${f(v)}`;
      const many = i ? [3, 1, 4, 2][(i * 5 + c * 3 + 60) % 4] : 0;
      if (!i) roll(u, y - r, 70 * c);
      if (many) roll(u, v + h - low, 80 * c + 30 * i);
      if (many > 1) roll(u - dx, v + h - low - dy, 50 * c);
      if (many > 2) roll(u + dx, v + h - low - dy, 200 + 40 * i);
      if (many > 3) roll(u, v + h - low - 2 * dy, 120 * i);
    }
  return pen(net, 1.1) + body(ends, 0.1, 0.8);
}

export function library() {
  const parts = [
    // the wall that only very wide windows show
    cupboard({
      id: 'd', left: 716, right: 910, top: 330, half: 76, spring: -205, shelves: [-77, -147, -210],
      things: [...pile(742, 0, [[118, 18], [104, 14, 8, { right: true }], [96, 16, 4, { clasp: true }]]), ...pile(752, -77, [[104, 15, 0, { label: true }], [88, 12, 6]]), ...pile(748, -147, [[92, 16, 0, { right: true }], [80, 13, 6]])],
    }) + cornice(716, 910, -330),
    cupboard({
      id: 'a', left: 408, right: 716, top: 660, half: 128, spring: -300, shelves: [-83, -163, -237, -305],
      crown: pigeonholes(562, -305, 32, 5, 5),
      things: [
        ...pile(444, 0, [[128, 22, 0, { clasp: true }], [112, 17, 8, { right: true, dark: true }], [104, 15, 2]]), ...pile(586, 0, [[92, 19, 0, { right: true }], [80, 14, 4, { label: true }], [70, 20, 6, { dark: true }]]),
        ...row(436, -83, [[15, 62, 0], [10, 54, 3], [17, 58, 1], [12, 64, 2], [11, 55, 3, -8]]), shown(524, -83, 50, 66), ...pile(588, -83, [[90, 16, 0, { dark: true }], [78, 13, 5, { right: true }], [66, 14, 9]]),
        ...pile(446, -163, [[94, 15, 0, { right: true }], [82, 19, 6, { label: true }], [70, 12, 8, { dark: true }]]), ...row(594, -163, [[12, 54, 3, 10], [16, 60, 0, 8], [11, 52, 2], [17, 61, 1], [13, 56, 3], [11, 59, 0]]),
        ...pile(440, -237, [[88, 15, 0, { clasp: true }], [74, 12, 7, { right: true }]]), ...row(538, -237, [[13, 53, 1], [17, 50, 3], [11, 55, 0], [12, 48, 2, -10]]), ...pile(616, -237, [[68, 16, 0, { dark: true }], [58, 11, 4, { right: true }]]),
      ],
      over: boss(434, -406, 17) + boss(690, -406, 17),
    }),
    cupboard({
      id: 'b', left: 212, right: 408, top: 312, half: 76, spring: -200, shelves: [-77, -145, -205],
      things: [
        ...pile(242, 0, [[126, 20, 0, { right: true }], [112, 15, 10, { dark: true }], [102, 18, 4, { clasp: true }]]),
        ...pile(240, -77, [[76, 16, 0, { label: true }], [64, 13, 5, { right: true }]]), ...row(323, -77, [[12, 47, 3, 11], [14, 54, 0], [10, 49, 2], [16, 52, 1]]),
        ...row(235, -145, [[12, 47, 1], [15, 51, 3], [10, 45, 0], [11, 46, 2, -8]]), ...pile(298, -145, [[82, 15, 0], [68, 12, 6, { right: true, dark: true }]]),
        inkwell(310, -205),
      ],
      over: boss(232, -290, 11) + boss(388, -290, 11),
    }) + cornice(212, 408, -312),
    cupboard({
      id: 'c', left: 92, right: 212, top: 196, half: 45, spring: -120, shelves: [-65, -125],
      things: [...pile(111, 0, [[82, 17], [72, 14, 6, { right: true }], [66, 12, 3, { dark: true }]]), ...pile(114, -65, [[74, 14, 0, { clasp: true }], [62, 12, 5]])],
      over: boss(108, -180, 8) + boss(196, -180, 8),
    }) + cornice(92, 212, -196),
  ];
  const last = [table(-50, 130, 46), ...pile(-36, -46, [[104, 17, 0, { clasp: true }], [92, 13, 8, { right: true, dark: true }], [78, 15, 5, { label: true }]])];
  return drawing(BOX, parts.join('') + layers('p', BOX, last));
}

/** For a phone: three low cupboards, each lower than the one before, from the right edge to the left */
export function librarySmall() {
  const niche = cupboard({ id: 'e', left: 268, right: 400, top: 106, half: 46, spring: -46, shelves: [], things: pile(294, 0, [[82, 17, 0, { right: true }], [70, 13, 6, { dark: true }], [60, 15, 3, { clasp: true }]]) }) + cornice(268, 400, -106);
  const next = cupboard({ id: 'f', left: 176, right: 268, top: 74, half: 34, spring: -24, shelves: [], things: row(191, 0, [[9, 34, 3], [12, 39, 0], [9, 36, 2], [14, 41, 1], [9, 35, 3, -9]]) }) + cornice(176, 268, -74);
  const last = cupboard({ id: 'g', left: 98, right: 176, top: 48, half: 25, spring: -9, shelves: [], things: pile(116, 0, [[43, 12, 0, { right: true, dark: true }], [35, 10, 4, { label: true }]]) }) + cornice(98, 176, -48);
  return drawing([0, -120, 390, 120], niche + next + last);
}
