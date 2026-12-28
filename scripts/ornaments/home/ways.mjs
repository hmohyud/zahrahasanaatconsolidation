/**
 * The ways along which public/draw.js lays some of the drawings: the middle of their lines, in the measure of their sheets.
 * It takes them from the same numbers as the drawings themselves (frieze.mjs, tree.mjs):
 * whoever changes a drawing there prints them again with `node scripts/ornaments/home/ways.mjs` and puts them into draw.js.
 *
 * A way is a row of pieces [n, w, wait, x, y, x, y, …]: `n` is how far the gold reaches to either side of the line when it is
 * laid, `w` how far in the end; with `wait` it spreads only once the piece is whole, otherwise behind the tip.
 */
import { at } from '../tools.mjs';
import { range } from './tools.mjs';
import { through, coil } from './plant.mjs';

/** The fewest points that stay within `near` of the line (Douglas-Peucker) */
const few = (pts, near = 0.5) => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [far, k] = [0, 0];
  pts.forEach((p, i) => { const d = l ? Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l : Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > far) [far, k] = [d, i]; });
  return far < near ? [a, b] : [...few(pts.slice(0, k + 1), near).slice(0, -1), ...few(pts.slice(k), near)];
};
const piece = (n, w, wait, pts, near) => [n, w, +wait, ...few(pts, near).flat().map((v) => Math.round(v * 10) / 10)];
const deg = (a) => (a * 180) / Math.PI;

/* ---- the four points ---- */
const LINE = 200;
/** As in frieze.mjs */
function star(cx, ground, R, { loop, foot, spread }) {
  const cy = ground - R - loop * 0.4;
  const circles = [[cx - spread, ground - foot, foot], ...range(6, 1, 7).map((i) => [...at(R, 90 - 135 * i, cx, cy), loop]), [cx + spread, ground - foot, foot]];
  const pts = []; let before = 0;
  circles.forEach(([x, y, r], i) => {
    const next = circles[i + 1]; let a = 0;
    if (next) { const [dx, dy] = [next[0] - x, next[1] - y]; a = Math.atan2(dy, dx) + Math.asin((next[2] - r) / Math.hypot(dx, dy)); }
    let turn = a - before; while (turn > 0.001) turn -= 2 * Math.PI;
    if (!next) turn = -before - 0; // back onto the ground
    const n = Math.max(2, Math.ceil(Math.abs(turn) / 0.5));
    for (const t of range(n)) pts.push(at(r, deg(before + turn * t) + 90, x, y));
    before = a;
  });
  return pts;
}
const growthStar = star(196, LINE - 66, 46, { loop: 7, foot: 18, spread: 14 });
const rise = range(16).map((t) => [78 + 74 * t, LINE - 66 * t * t * (3 - 2 * t)]);
const loops = range(80, 0, 5).map((t) => { const tall = 43 * (1 + 0.24 * Math.sin((Math.PI * t) / 5) ** 2); return [28 + 39 * t + 43 * Math.sin(2 * Math.PI * t), LINE - tall + tall * Math.cos(2 * Math.PI * t)]; });
const arc = range(14).map((t) => at(110, 180 + 180 * t, 122, LINE));
const L = 3.6;
export const ways = {
  hub: [214, [[piece(L, 5, 0, [[0, LINE], [80, LINE]]), piece(L, 36, 1, star(104, LINE, 82, { loop: 11, foot: 30, spread: 24 })), piece(L, 5, 0, [[128, LINE], [214, LINE]])]]],
  links: [246, [[piece(L, 5, 0, [[0, LINE], loops[0]]), piece(L, 30, 1, loops, 0.4), piece(L, 5, 0, [loops.at(-1), [246, LINE]])]]],
  bridge: [250, [[piece(9, 9, 0, [[0, LINE], arc[0]]), piece(9, 44, 0, arc, 0.4), piece(9, 9, 0, [arc.at(-1), [250, LINE]])]]],
  growth: [262, [[piece(5.5, 6, 0, [[0, LINE], [40, LINE]]), piece(12, 12, 0, [[40, LINE], [64, LINE]]), piece(L, 5, 0, [[64, LINE], ...rise.filter(([x]) => x > 78 && x < 97)]), piece(20, 20, 0, rise.filter(([x]) => x > 90 && x < 134)), piece(L, 5, 0, [...rise.filter(([x]) => x > 128), growthStar[0]]), piece(L, 25, 1, growthStar), piece(L, 5, 0, [growthStar.at(-1), [262, LINE - 66]])]]],
};

/* ---- the tree: tree.mjs, strands() and crownPhone() ---- */
const [ox, oy] = [-540, 800];
const moved = (pts, x, y) => pts.map((p) => [p[0] + x, p[1] + y]);
const branch = (pts) => moved(through(pts).pts, ox, oy);
const bough = branch([[1371, -346], [1382, -412], [1362, -520], [1292, -618], [1180, -676], [1046, -700], [920, -702], [810, -688], ...coil([716, -648], 157, { radius: 102, end: 40, turns: 1.2 })]);
const inner = branch([[1355, -348], [1342, -402], [1308, -464], [1258, -502], ...coil([1216, -509], 184, { radius: 40, end: 19, turns: 0.95 })]);
const outer = branch([[1386, -348], [1401, -406], [1411, -490], [1408, -580], [1392, -654], [1362, -708]]);
/** A branch with leaves up to `to`, a few small ones up to `on`, then a bare coil with a leaf at its end; all of it by the way along the line */
const grown = (pts, n, [leaves, buds, bare, last], [to, on, end], near) => {
  const way = [0]; for (let i = 1; i < pts.length; i++) way.push(way[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const cut = [0, to, on, way.at(-1) - end, way.at(-1)].map((l) => way.findIndex((v) => v >= l - 1e-6));
  return [leaves, buds, bare, last].map((w, i) => piece(n, w, 0, pts.slice(cut[i], cut[i + 1] + 1), near));
};
const trunk = moved([[1370, 4], [1370, -350]], ox, oy);
const p8 = (pts) => moved(through(pts).pts, 0, 260);
export const trees = {
  tree: [900, { trunk: [piece(26, 30, 0, trunk)], bough: grown(bough, 9, [96, 46, 8, 60], [780, 900, 66], 0.8), inner: grown(inner, 7, [10, 10, 10, 30], [100, 200, 30], 0.5), outer: [piece(7, 60, 0, outer, 0.8)] }],
  treePhone: [390, {
    trunk: [piece(12, 12, 0, moved([[395, 80], [380, 0], [380, -56]], 0, 260))],
    bough: grown(p8([[380.5, -58], [383, -92], [370, -146], [334, -190], [276, -213], [212, -219], [150, -214], [98, -202], ...coil([60, -181], 152, { radius: 42, end: 17, turns: 1.16 })]), 4, [48, 40, 3.6, 28], [300, 362, 32], 0.5),
    inner: [piece(4, 18, 0, p8([[374, -58], [365, -86], [348, -112], [328, -124], ...coil([314, -124], 178, { radius: 17, end: 8, turns: 0.95 })]), 0.4)],
    outer: [piece(4, 28, 0, p8([[386, -58], [387, -100], [385, -150], [377, -196], [367, -222]]), 0.5)],
  }],
};
/** As they stand in public/draw.js */
const lit = (o) => JSON.stringify(o).replace(/"(\w+)":/g, '$1:').replace(/,/g, ', ').replace(/\{/g, '{ ').replace(/\}/g, ' }');
export const printed = () => [
  'const WAYS = {',
  ...Object.entries({ ...ways, ...trees }).map(([name, way]) => `  ${name}: ${lit(way)},`),
  '};',
].join('\n');
if (/ways[^/\\]*\.mjs$/.test(process.argv[1] || '')) console.log(printed());
