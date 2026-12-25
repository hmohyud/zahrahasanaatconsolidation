/**
 * The tree of the figures, and the plait it grows out of. Five strands come plaited from under the photo of the
 * outreach section; one spray turns up, one goes down beside the words, and three go on together through the
 * section's edge as the trunk of the tree, which parts again and bends round the largest figure. What stands there
 * is carried by what is joined below.
 *
 * It is one drawing, seen through two openings, so the two always meet: `home-tree` is what stands above the edge
 * between the sections (0), `home-plait` what lies below it. In the measure of a window 1440 wide.
 * On a phone, 390 wide, the photo lies between them, and they are two drawings.
 */
import { range } from './tools.mjs';
import { beads, coil, leaf, painted, stem, taper, thread, through } from './plant.mjs';

const rad = (deg) => (deg * Math.PI) / 180;
const BODY = ['#808080', '#4c4c4c']; // how much gold there is in a strand: they lie light and dark beside each other

/** Three strands twisted round a line that runs upwards, `x(y)`: each comes to the front once in a `period` */
function twist({ x, sway, period }) {
  const turn = (phase, y) => rad(phase + (360 * y) / period);
  return {
    point: (phase, y) => [x(y) + sway(y) * Math.sin(turn(phase, y)), y],
    front: (phase, y) => Math.cos(turn(phase, y)),
    way(phase, low, high) {
      return range(Math.ceil((low - high) / 11), low, high).map((y) => this.point(phase, y));
    },
  };
}
/** Five strands plaited round a level line: strand `k` as far as `to`, where it leaves the plait at an upper or lower turn */
const plaited = ({ from, zero = from, middle, swing, period }) => (k, to) =>
  range(Math.ceil((to - from) / 9), from, to).map((x) => [x, middle + swing * Math.cos(2 * Math.PI * ((x - zero) / period + k / 5))]);

/** Where two lines cross: how far along each, and the point */
function crossings(a, b) {
  const out = [];
  for (let i = 1; i < a.pts.length; i++) {
    const [p, q] = [a.pts[i - 1], a.pts[i]];
    for (let j = 1; j < b.pts.length; j++) {
      const [r, s] = [b.pts[j - 1], b.pts[j]];
      if (Math.max(p[0], q[0]) < Math.min(r[0], s[0]) || Math.min(p[0], q[0]) > Math.max(r[0], s[0]) || Math.max(p[1], q[1]) < Math.min(r[1], s[1]) || Math.min(p[1], q[1]) > Math.max(r[1], s[1])) continue;
      const [ux, uy, vx, vy] = [q[0] - p[0], q[1] - p[1], s[0] - r[0], s[1] - r[1]];
      const d = ux * vy - uy * vx;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((r[0] - p[0]) * vy - (r[1] - p[1]) * vx) / d;
      const u = ((r[0] - p[0]) * uy - (r[1] - p[1]) * ux) / d;
      if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push({ p: [p[0] + ux * t, p[1] + uy * t], a: a.way[i - 1] + Math.hypot(ux, uy) * t, b: b.way[j - 1] + Math.hypot(vx, vy) * u, falls: uy / ux > vy / vx });
    }
  }
  return out;
}
/** Every strand cut into pieces, one for each crossing: those that lie under are painted first. `over` says of a
 *  crossing whether the first of its two strands lies on top. Each is painted from `from` to `to`. */
function woven(strands, over, gap) {
  const cuts = strands.map(() => []);
  strands.forEach((a, i) =>
    strands.slice(i + 1).forEach((b, j) =>
      crossings(a.line, b.line).forEach((x) => {
        if (x.a < a.from || x.a > a.to || x.b < b.from || x.b > b.to) return;
        const top = over(x, a, b, strands);
        cuts[i].push({ s: x.a, top });
        cuts[i + 1 + j].push({ s: x.b, top: !top });
      }),
    ),
  );
  const layers = { under: '', over: '' };
  strands.forEach(({ line, width, body, from, to }, i) => {
    const list = cuts[i].sort((x, y) => x.s - y.s);
    const ends = [from, ...list.slice(1).map((c, n) => (c.s + list[n].s) / 2), to];
    ends.slice(1).forEach((end, n) => (layers[list[n]?.top ? 'over' : 'under'] += stem(line, width, { from: ends[n] - (n ? 0.5 : 0), to: end + (n < ends.length - 2 ? 0.5 : 0), gap, body })));
  });
  return layers.under + layers.over;
}
/** In a plait a strand goes over and under in turn: which it is depends on how many others run above that place */
const inTurn = ({ p, falls }, a, b, all) => {
  const above = all.filter((s) => s !== a && s !== b && s.line.pts.some(([x, y], i, pts) => i && pts[i - 1][0] <= p[0] && x > p[0] && y < p[1])).length;
  return falls === (above % 2 === 0);
};
/** Pearls inside a strand: they begin small where it comes free, and grow smaller again as it does */
const pearls = ({ line, width }, from, to, step) => {
  const out = [];
  const most = width(from + 60);
  for (let s = from; s < to; s += step * (0.45 + (0.55 * width(s)) / most)) if (width(s) > most * 0.36) out.push([...line.at(s), Math.round(width(s) * 1.7 * Math.min(1, 0.35 + (s - from) / 70)) / 10]);
  return beads(out);
};
/** A leafy end: leaves by turns on either side of a strand from `at` on, every third one a berry on its stalk, and
 *  the strand running out in a bud and three points */
function spray({ line, width }, { at, size, side, step = 0.62, bud }) {
  const [out, dots] = [[], []];
  let [s, k] = [at, side];
  for (let n = 1; s < line.length - bud * 0.8; n++) {
    const long = size * (1 - 0.5 * ((s - at) / (line.length - at)));
    if (n % 3) out.push(leaf(line, { kind: n % 2 ? 'split' : 'bud', at: s, size: n % 2 ? long : long * 1.25, side: k, foot: width(s) / 2 - 0.4, tilt: 12 }));
    else {
      out.push(thread(range(8).map((t) => line.at(s + long * 0.5 * t, k * (width(s) / 2 + long * 0.36 * t ** 1.7))), 0.9));
      dots.push([...line.at(s + long * 0.5, k * (width(s) / 2 + long * 0.36)), size * 0.055]);
    }
    k = -k;
    s += long * step;
  }
  out.push(leaf(line, { kind: 'palmette', at: line.length - 2, size: bud }));
  [1.16, 1.36, 1.6].forEach((d, i) => dots.push([...line.at(line.length + bud * d), size * (0.05 - 0.012 * i)]));
  return out.join('') + beads(dots);
}
/** A strand of a plait that goes its own `way` from `leaves` on, and grows thin */
const loose = (side, thick) => (k, leaves, way, thin) => {
  const line = through([...side(k, leaves), ...way]);
  return { line, body: BODY[k % 2], from: 0, to: line.length, parts: line.way[line.pts.findIndex(([x]) => x > leaves)], width: taper([[0, thick], [line.length * 0.42, thick * 0.9], [line.length, thin]]) };
};
/** A cord wound round the trunk where it parts: it holds the strands together, and their ends lie under it */
const binding = ([x, y], half, high) => {
  const bow = high * 0.16;
  const edge = (dy) => `M${x - half} ${y + dy}q${half} ${bow} ${2 * half} 0`;
  return `<path d='M${x - half} ${y}q${half} ${bow} ${2 * half} 0v${high}q${-half} ${bow} ${-2 * half} 0z' fill='#000' stroke='#000' stroke-width='3'/><path d='M${x - half} ${y}q${half} ${bow} ${2 * half} 0v${high}q${-half} ${bow} ${-2 * half} 0z' fill='#4c4c4c'/>` +
    `<path d='${edge(high * 0.2)}${edge(high * 0.8)}' fill='none' stroke-width='.8'/>` + beads(range(4, -0.76, 0.76).map((t) => [x + half * t, y + high / 2 + bow * (1 - t * t) * 0.5, high * 0.115]));
};

/* ------------------------------------------------------------------ wide */

/** The strands from the photo to the tips of the tree: [the lines, and where on each the trunk begins and ends] */
function strands() {
  const knot = -326; // where the trunk parts
  const t = twist({ x: () => 1370, sway: (y) => 8 + 5 * Math.min(1, Math.max(0, -y / 160)), period: 156 });
  const [low, high] = [-14, knot + 8];
  const side = plaited({ from: 600, middle: 163, swing: 47, period: 250 });
  const at0 = (360 * low) / 156;
  /** Number k of the plait leaves it at `leaves`, arrives in the trunk on the side that `phase` says, and goes on as a branch */
  const rising = (k, leaves, phase, way, crown, ends) => {
    const line = through([...side(k, leaves), ...way, ...t.way(phase - at0, low, high), ...crown]);
    const s = (y) => line.way[line.pts.findIndex((p) => p[0] > 1300 && p[1] <= y)];
    const parts = s(knot - 14);
    return { line, s, parts, phase: phase - at0, body: BODY[k % 2], width: taper([[0, 11], [s(-20), 11], [s(-230), 15], [parts, 15], [line.length, ends]]) };
  };
  const free = loose(side, 11);
  return {
    knot,
    // the strand in front there
    front: ({ p }, a, b) => t.front(a.phase, p[1]) > t.front(b.phase, p[1]),
    bough: rising(3, 1075, 180, [[1130, 122], [1210, 118], [1290, 94], [1348, 40]], [[1371, -346], [1382, -412], [1362, -520], [1292, -618], [1180, -676], [1046, -700], [920, -702], [810, -688], ...coil([716, -648], 157, { radius: 102, end: 40, turns: 1.2 })], 3),
    inner: rising(4, 1025, -60, [[1090, 92], [1180, 84], [1270, 66], [1336, 24]], [[1355, -348], [1342, -402], [1308, -464], [1258, -502], ...coil([1216, -509], 184, { radius: 40, end: 19, turns: 0.95 })], 2.6),
    outer: rising(1, 1050, 60, [[1110, 206], [1200, 186], [1290, 142], [1352, 70]], [[1386, -348], [1401, -406], [1411, -490], [1408, -580], [1392, -654], [1362, -708]], 3),
    down: free(2, 1000, [[1060, 226], [1140, 232], [1230, 236], [1310, 262], [1364, 330], [1378, 430], [1362, 530], [1350, 620], [1366, 700]], 3),
    up: free(0, 975, [[1030, 84], [1100, 54], [1170, 38], [1232, 32]], 2.6),
  };
}

/* ------------------------------------------------------------------ for phones */

/** The baseline of the figure is 0; the trunk comes in from the window's right edge below it */
function crownPhone() {
  const knot = -48;
  const t = twist({ x: (y) => 380 + 0.0036 * Math.max(0, y + 14) ** 2, sway: () => 4.2, period: 60 });
  const branch = (phase, crown, ends) => {
    const line = through([...t.way(phase, 96, knot + 4), ...crown]);
    const s = (y) => line.way[line.pts.findIndex((p) => p[1] <= y)];
    return { line, phase, body: BODY[1], from: 0, to: s(knot - 3), parts: s(knot - 6), width: taper([[0, 6.4], [s(knot), 6.4], [line.length, ends]]) };
  };
  const bough = branch(0, [[380.5, -58], [383, -92], [370, -146], [334, -190], [276, -213], [212, -219], [150, -214], [98, -202], ...coil([60, -181], 152, { radius: 42, end: 17, turns: 1.16 })], 2.2);
  const inner = branch(-120, [[374, -58], [365, -86], [348, -112], [328, -124], ...coil([314, -124], 178, { radius: 17, end: 8, turns: 0.95 })], 1.8);
  const outer = branch(120, [[386, -58], [387, -100], [385, -150], [377, -196], [367, -222]], 1.8);
  const [b, foot] = [bough.line, bough.parts];
  const leaves = [
    [b, { at: foot + 98, size: 84, side: 1, foot: 2.6 }],
    [b, { kind: 'twin', at: foot + 154, size: 70, side: -1, foot: 2.6 }],
    [b, { at: foot + 200, size: 88, side: 1, foot: 2.4 }],
    [b, { at: foot + 264, size: 76, side: -1, foot: 2.4 }],
    [b, { kind: 'twin', at: foot + 306, size: 66, side: 1, foot: 2 }],
    [b, { kind: 'bud', at: foot + 366, size: 66, side: -1, foot: 1.6 }],
    [b, { kind: 'palmette', at: b.length - 1, size: 30 }],
    [inner.line, { kind: 'palmette', at: inner.line.length - 1, size: 17 }],
    [outer.line, { kind: 'palmette', at: outer.line.length - 1, size: 26 }],
  ].map(([line, o]) => leaf(line, o));
  const branches = [outer, inner, bough];
  return painted([0, -260, 390, 340], [
    ...leaves,
    ...branches.map((s) => stem(s.line, s.width, { from: s.parts - 6, gap: 1, body: BODY[1] })),
    woven(branches, ({ p }, a, c) => t.front(a.phase, p[1]) > t.front(c.phase, p[1]), 1),
    binding([380, knot - 6], 9.6, 12),
    ...[[bough, 150], [inner, 0], [outer, 24]].map(([s, short]) => pearls(s, s.parts + 14, s.line.length - short, 6)),
  ], { wash: '#3b3b3b', line: 1 });
}

/** The plait comes in from the left edge, under the photo, and all its strands end beside each other */
function plaitPhone() {
  const free = loose(plaited({ from: -14, zero: 0, middle: 66, swing: 30, period: 170 }), 8);
  const ends = [
    [free(4, 119, [[146, 24], [176, 15], [204, 15]], 2), { size: 26, side: 1, bud: 18 }],
    [free(3, 153, [[194, 27], [240, 28], [282, 20], [312, 17]], 2), { size: 30, side: -1, bud: 21 }],
    [free(2, 187, [[236, 45], [288, 60], [330, 54], [352, 36]], 2), { size: 30, side: -1, bud: 22 }],
    [free(0, 170, [[226, 96], [272, 90], [316, 95], [343, 112]], 2), { size: 32, side: 1, bud: 23 }],
    [free(1, 136, [[170, 111], [208, 133], [252, 141], [292, 135]], 2), { size: 32, side: 1, bud: 22 }],
  ];
  return painted([0, -8, 390, 176], [...ends.map(([s, o]) => spray(s, { at: s.parts + 34, ...o })), woven(ends.map(([s]) => s), inTurn, 1.2)], { wash: '#4a4a4a', line: 1 });
}

export function trees() {
  const g = strands();
  const { bough, inner, outer, down, up, knot } = g;
  const branches = [outer, inner, bough];
  const [b, foot] = [bough.line, bough.parts];
  const leaves = [
    [b, { at: foot + 240, size: 176, side: 1, foot: 6 }],
    [b, { kind: 'twin', at: foot + 350, size: 156, side: -1, foot: 6 }],
    [b, { at: foot + 452, size: 174, side: 1, foot: 5 }],
    [b, { at: foot + 568, size: 156, side: -1, foot: 5 }],
    [b, { kind: 'twin', at: foot + 658, size: 132, side: 1, foot: 4 }],
    [b, { kind: 'bud', at: foot + 778, size: 130, side: -1, foot: 3 }],
    [b, { kind: 'bud', at: foot + 880, size: 100, side: 1, foot: 3 }],
    [b, { kind: 'palmette', at: b.length - 3, size: 62 }],
    [inner.line, { kind: 'palmette', at: inner.line.length - 3, size: 34 }],
    [outer.line, { kind: 'bud', at: outer.line.length - 128, size: 66, side: 1, foot: 3 }],
    [outer.line, { kind: 'palmette', at: outer.line.length - 2, size: 58 }],
  ].map(([line, o]) => leaf(line, o));
  return {
    'home-tree': painted([540, -800, 900, 800], [
      ...leaves,
      ...branches.map((s) => stem(s.line, s.width, { from: s.parts - 14, body: BODY[1] })),
      woven(branches.map((s) => ({ ...s, body: BODY[1], from: s.s(16), to: s.s(knot - 6) })), g.front, 1.6),
      binding([1370, knot - 16], 25, 30),
      ...[[bough, 420], [inner, 0], [outer, 60]].map(([s, short]) => pearls(s, s.parts + 24, s.line.length - short, 11)),
    ], { wash: '#3b3b3b' }),
    'home-plait': painted([600, 0, 840, 800], [
      spray(up, { at: up.parts + 40, size: 58, side: 1, bud: 44 }),
      spray(down, { at: down.parts + 60, size: 64, side: -1, bud: 52 }),
      woven([...branches.map((s) => ({ ...s, from: 0, to: s.s(-16) })), down, up], (x, a, c, all) => (x.p[1] < 40 && x.p[0] > 1200 ? g.front(x, a, c) : inTurn(x, a, c, all)), 1.6),
    ], { wash: '#4a4a4a' }),
    'home-tree-phone': crownPhone(),
    'home-plait-phone': plaitPhone(),
  };
}
