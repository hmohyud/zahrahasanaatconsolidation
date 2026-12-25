/**
 * A cloth with woven bands that hangs in from the top of the page: longest at the window's edge, shorter in
 * steps towards the words, so that its hem runs to and fro over the folds and shows the back of the cloth
 * where it turns; at the hem a knotted fringe. The folds are real ones: the cloth is laid in waves and seen
 * from the side and a little from below; everything on it is drawn on the flat cloth first, and what a
 * nearer fold covers is left out.
 */
import { f, svg } from '../tools.mjs';
import { between, ease, flow, rad, range, shown } from './tools.mjs';

const [W, H] = [1440, 640];
const WIDE = 1720; // the cloth, laid flat; its shorter side, and how much longer it gets across its width
const SHORT = 74;
const SLANT = 0.24;
const FRINGE = 74;
const FOLDS = 3.9;
const ABOVE = 40; // it begins this far above the page
const [TURN, BELOW] = [rad(32), 0.16]; // the eye stands this far to one side, and this much below
const hem = (s) => SHORT + SLANT * s;

/** How the cloth lies: for every second height the way across it, seen from above */
const LONG = hem(WIDE) + FRINGE;
const ways = range(Math.ceil(LONG / 2)).map((k) => {
  const sway = rad(between(117, 90, ease(0, 0.9, k))); // folds open as they fall
  let [x, z] = [0, 0];
  return range(WIDE, 0, WIDE).map((s) => {
    const seen = [x * Math.cos(TURN) + z * Math.sin(TURN), z * Math.cos(TURN) - x * Math.sin(TURN)];
    const way = sway * Math.sin((2 * Math.PI * FOLDS * (s + 0.5)) / WIDE + Math.PI);
    x += Math.cos(way);
    z += Math.sin(way);
    return seen;
  });
});
/** A point of the flat cloth (s across, t down) as it hangs: x and y on the page, how near it is, and how far
 *  the cloth is turned to the eye there: 1 seen straight on, 0 at the edge of a fold, less on its back */
function hang(s, t) {
  const [i, j] = [Math.min(ways.length - 1.001, Math.max(0, t / 2)), Math.min(WIDE - 0.001, Math.max(0, s))];
  const [a, b] = [Math.floor(i), Math.floor(j)];
  const get = (row, k) => between(row[b][k], row[b + 1][k], j - b);
  const [x, z] = [0, 1].map((k) => between(get(ways[a], k), get(ways[a + 1], k), i - a));
  const edge = between(ways[a][WIDE][0], ways[a + 1][WIDE][0], i - a); // this edge hangs plumb, at the window's side
  return [W + 6 + x - edge, t - BELOW * z, z + BELOW * t, ways[a][b + 1][0] - ways[a][b][0]];
}
const open = ([s, t]) => (s >= 0 && s <= WIDE ? hang(s, t)[3] : -1);

/** The nearest layer for every point of the page, the fringe counted as cloth; and where that is the cloth's back */
const near = new Float32Array((W + 60) * (H + 240)).fill(-1e9);
const back = new Uint8Array(near.length);
const cell = (x, y) => Math.round(x) + (W + 60) * (Math.round(y) + 100);
for (let s = 0; s <= WIDE; s += 0.5) {
  for (let t = -ABOVE; t < hem(s) + FRINGE; t += 0.5) {
    const [x, y, z, turned] = hang(s, t);
    const i = cell(x, y);
    if (x < 1 || x > W + 58 || y < -98 || z < near[i]) continue;
    near[i] = z;
    back[i] = turned < 0 && t < hem(s) ? 1 : 0;
  }
}
// near the edge of a fold the cloth runs steeply away from the eye, so there the test is less strict
const seen = ([x, y, z, turned]) => x < W + 12 && y > -9 && z > near[cell(x, y)] - 3 - Math.min(14, 1.5 / Math.abs(turned));

/** Lines drawn on the flat cloth, as they show in the folds */
const lay = (lines, close) => flow(lines.flatMap((l) => shown(l.map((p) => hang(...p)), seen)), close);
/** The same for short straight lines */
const straight = (list) =>
  list
    .flatMap((l) => {
      const parts = l.slice(1).map((b, i) => range(5).map((k) => hang(between(l[i][0], b[0], k), between(l[i][1], b[1], k))));
      if (parts.every((part) => part.every(seen))) return [[parts[0][0], ...parts.map((part) => part[5])]];
      return parts.flatMap((part) => shown(part, seen)).map((part) => [part[0], part[part.length - 1]]);
    })
    .map((l) => l.map(([x, y]) => [Math.round(x * 2) / 2, Math.round(y * 2) / 2]))
    .map((l) => l.map(([x, y], i) => (i ? `l${x - l[i - 1][0]} ${y - l[i - 1][1]}` : `M${x} ${y}`)).join('').replace(/ -/g, '-'))
    .join('');
/** And for dots, none so close to the last that they run together */
const dots = (list, apart) => {
  let last = [0, 0];
  return list
    .map((p) => hang(...p))
    .filter((p) => seen(p) && Math.hypot(p[0] - last[0], p[1] - last[1]) > apart && (last = p))
    .map(([x, y]) => `M${f(x)} ${f(y)}h0`)
    .join('');
};

/** Along the hem (a) and up from it (b), as a place on the flat cloth */
const q = Math.hypot(1, SLANT);
const END = WIDE * q;
const up = ([a, b]) => [(a + b * SLANT) / q, SHORT + (a * SLANT - b) / q];
const along = (b) => range(Math.round(END / 3), -100, END).map((a) => up([a, b])).filter(([s]) => s >= 0 && s <= WIDE);
/** A flower of so many petals; left out where a fold covers most of it or the cloth turns away */
const flower = (a, b, r, petals) => {
  const way = (d) => r * Math.abs(Math.cos(rad((petals / 2) * d)));
  const line = range(96, 0, 360).map((d) => up([a + way(d) * Math.cos(rad(d)), b + way(d) * Math.sin(rad(d))]));
  const good = (p) => open(p) > 0.25 && seen(hang(...p));
  return line.filter(good).length > 50 ? shown(line, good) : [];
};
const every = (step, one) => range(Math.floor(END / step) - 1, 0.5, Math.floor(END / step) - 0.5).flatMap((i) => one(step * i));

/** Two strands that cross and part again, one over the other in turn; `edges`: a line each, or two */
function interlace(b, tall, long, edges) {
  const wave = (a, side) => b + side * tall * Math.sin((Math.PI * a) / long);
  const flat = Math.cos(Math.atan((tall * Math.PI) / long));
  const wide = Math.max(...edges) + 1.6;
  return [1, -1].flatMap((side) =>
    edges.flatMap((edge) => {
      const strand = range(Math.round(END / 1.5), -60, END).map((a) => {
        const slope = (side * tall * Math.PI * Math.cos((Math.PI * a) / long)) / long;
        const l = Math.hypot(1, slope);
        return [a - (edge * slope) / l, wave(a, side) + edge / l];
      });
      const over = ([a, y]) => Math.round(a / long) % 2 === (side > 0 ? 1 : 0) || Math.abs(y - wave(a, -side)) * flat > wide;
      return shown(strand, over).flatMap((l) => shown(l.map(up), (p) => open(p) > 0.12));
    }),
  );
}

/** The edges of the folds: where, on its way across, the cloth turns back */
function turns() {
  const out = [];
  for (let t = -ABOVE; t < hem(WIDE); t += 4) {
    let k = 0;
    for (let s = 2; s < WIDE - 2; s++) {
      const [a, b] = [open([s, t]), open([s + 1, t])];
      if (a > 0 === b > 0) continue;
      if (t < hem(s)) (out[k] ||= []).push(seen(hang(s + (a > 0 ? -3 : 4), t)) ? hang(s + 0.5, t) : null);
      k++;
    }
  }
  return flow(out.flatMap((l) => shown(l, Boolean)), 0.5);
}

/** The large piece of the cloth's back that is seen at the side of the words */
function inside() {
  const [left, right] = [[], []];
  for (let y = -9; y < H; y += 3) {
    let x = 0;
    while (x < W && !back[cell(x, y)]) x++;
    let end = x;
    while (back[cell(end, y)] || back[cell(end + 1, y)] || back[cell(end + 2, y)]) end++;
    if (x === W || end - x < 3 || (left.length && Math.abs(x - left[left.length - 1][0]) > 30)) break;
    left.push([x, y]);
    right.unshift([end, y]);
  }
  return flow([[...left, ...right]], 1.2) + 'z';
}

export function cloth() {
  const n = 108;
  const threads = range(n, 0, n).flatMap((i) => {
    const l = range(110, -ABOVE, hem((WIDE * i) / n)).map((t) => [(WIDE * i) / n, t]);
    return i % 2 ? shown(l, (p) => open(p) < 0) : [l]; // twice as many on the back, which lies in shade
  });
  const pearls = [16, 118].flatMap((b) => range(Math.round(END / 10), 0, END).map((a) => up([a, b])).filter((p) => open(p) > 0));
  const sides = [0, WIDE].map((s) => range(110, -ABOVE, hem(s)).map((t) => [s, t]));

  // the fringe: threads gathered in knots, parted and gathered again, then hanging loose; plain where the back is seen
  const G = 18;
  const from = (s, d) => [s, hem(s) + d];
  const ends = range(Math.floor(WIDE / G) - 1, 0.5, Math.floor(WIDE / G) - 0.5).map((i) => i * G);
  const knots = ends.filter((s) => open(from(s, 30)) > 0.2);
  const plain = ends.flatMap((s) => [s - 4, s + 4]).filter((s) => open(from(s, 30)) < -0.1).map((s) => [from(s, 0), from(s, 62 + (s % 5))]);
  const net = knots.flatMap((s) => [[from(s - 6, 0), from(s, 11), from(s + 6, 0)], [from(s, 11), from(s + G / 2, 25), from(s + G, 11)], [from(s - G / 2, 25), from(s, 39), from(s + G / 2, 25)]]);
  const loose = knots.flatMap((s, i) => [[from(s - 4, 66 + (i % 3)), from(s, 39), from(s + 4, 68 - (i % 2))]]);
  const tied = knots.flatMap((s) => [from(s, 11), from(s + G / 2, 25), from(s, 39)]);

  return svg(
    [0, 0, W, H],
    `<path d='${inside()}' fill-opacity='.1'/><g fill='none' stroke='#000' stroke-linejoin='round' stroke-linecap='round'><path d='${lay(threads, 0.8)}' stroke-width='.6' stroke-opacity='.5'/>` +
      `<path d='${lay([8, 26, 108, 126, 214, 266, 356].map(along), 0.6)}${lay([...every(96, (a) => flower(a, 67, 24, 8)), ...every(48, (a) => flower(a, 240, 9, 4)), ...interlace(240, 17, 48, [0])], 0.4)}' stroke-width='.8'/>` +
      `<path d='${lay(interlace(67, 33, 96, [-3, 3]), 0.4)}' stroke-width='.9'/><path d='${dots(pearls, 5)}' stroke-width='3.4'/>` +
      `<path d='${lay([...sides, along(0), along(3)], 0.5)}${turns()}' stroke-width='1.2'/><path d='${straight([...net, ...loose, ...plain])}' stroke-width='.7'/><path d='${dots(tied, 3)}' stroke-width='3'/></g>`,
  );
}
