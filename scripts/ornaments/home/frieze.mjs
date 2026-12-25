/**
 * The four figures under the welcome, drawn by one cord that comes in at the window's left edge and leaves
 * at the right one, higher than it came. A point is a person, the cord what joins them.
 *
 *   hub     the cord goes round seven people and through the middle they share
 *   loops   five loops of the cord: what one holds, the next holds too
 *   arch    the cord climbs over a vault that stands because its points hold each other
 *   growth  a point, a ring, a flower, and the star of the first figure again
 *
 * Between them it runs as far as the page needs: a piece of it to be stretched, low as it comes to a figure
 * and high as it leaves the last.
 */
import { at } from '../tools.mjs';
import { range } from './tools.mjs';
import { beads, measured, painted, thread } from './plant.mjs';
import { woven } from './knots.mjs';

const LINE = 200; // the height of the cord between the figures
const W = 5; // its width
/** Each figure in a sheet of the same height; stretched to whole pixels, all of them and the cord between them meet */
const sheet = (w, parts) => painted([0, 0, w, 214], parts, { fit: 'none' });
const deg = (a) => (a * 180) / Math.PI;
const n = (v) => Math.round(v * 10) / 10;

/** Even steps along a line given by points */
const even = (pts, step = 3) => {
  const m = measured(pts);
  return measured(range(Math.round(m.length / step)).map((t) => m.at(t * m.length)));
};
/** A cord drawn tight around circles [x, y, r], always turning to the left */
function belt(circles) {
  const sides = circles.slice(1).map((c, i) => {
    const o = circles[i];
    const [dx, dy] = [c[0] - o[0], c[1] - o[1]];
    const a = Math.atan2(dy, dx) - Math.asin((c[2] - o[2]) / Math.hypot(dx, dy)) * -1;
    const out = [-Math.sin(a), Math.cos(a)]; // the right-hand side of the way it runs
    return { a, from: [o[0] + out[0] * o[2], o[1] + out[1] * o[2]], to: [c[0] + out[0] * c[2], c[1] + out[1] * c[2]] };
  });
  const pts = [];
  sides.forEach((side, i) => {
    const [x, y, r] = circles[i];
    const before = i ? sides[i - 1].a : 0;
    let turn = side.a - before;
    while (turn > 0) turn -= 2 * Math.PI;
    if (i || r) for (const t of range(Math.ceil((-turn * r) / 2))) pts.push(at(r, deg(before + turn * t) + 90, x, y));
    pts.push(side.from, side.to);
  });
  return { pts, a: sides.at(-1).a };
}

const petal = (cx, cy, turn, from, to, half) => {
  const m = from + (to - from) * 0.55;
  const [a, b, c, d] = [at(from, turn, cx, cy), at(m, turn + half, cx, cy), at(to, turn, cx, cy), at(m, turn - half, cx, cy)].map((p) => p.map(n).join(' '));
  return `<path d='M${a}Q${b} ${c}Q${d} ${a}Z'/>`;
};
const flower = (x, y, r) => range(7, 0, 7).map((i) => petal(x, y, 45 * i + 22.5, r * 0.24, r, 28)).join('') + beads([[n(x), n(y), n(r * 0.13)]]);
const hole = (x, y, r, w = 1.3) => `<circle cx='${n(x)}' cy='${n(y)}' r='${r}' fill='#000' stroke-width='${w}'/>`;

/** The star: up from the ground, round seven of its eight points, and down to the ground again */
function star(cx, ground, R, { loop, foot, spread }) {
  const cy = ground - R - loop * 0.4;
  const points = range(6, 1, 7).map((i) => at(R, 90 - 135 * i, cx, cy));
  const { pts, a } = belt([[cx - spread, ground - foot, foot], ...points.map((p) => [...p, loop]), [cx + spread, ground - foot, foot]]);
  const end = range(Math.ceil((a * foot) / 2)).map((t) => at(foot, 90 + deg(a * (1 - t)), cx + spread, ground - foot));
  return { cy, points, pts: [...pts, ...end] };
}
const disc = (cx, cy, r) => `<circle cx='${n(cx)}' cy='${n(cy)}' r='${r}' stroke-width='.75'/>`;
const starPoints = (cx, { cy, points }, bead, inner) => flower(cx, cy, inner) + beads(points.map(([x, y]) => [x, y, bead]));

function hub() {
  const [w, cx, R] = [214, 104, 82];
  const s = star(cx, LINE, R, { loop: 11, foot: 30, spread: 24 });
  const line = even([[0, LINE], ...s.pts, [w, LINE]]);
  return sheet(w, [disc(cx, s.cy, R), woven([{ line, width: W }]), starPoints(cx, s, 4, 23)]);
}

function loops() {
  const [w, r, step, from] = [246, 43, 39, 28];
  const tall = (t) => r * (1 + 0.24 * Math.sin((Math.PI * Math.min(5, Math.max(0, t))) / 5) ** 2); // the middle one stands highest
  const turns = range(500, 0, 5).map((t) => [from + step * t + r * Math.sin(2 * Math.PI * t), LINE - tall(t) + tall(t) * Math.cos(2 * Math.PI * t)]);
  const line = even([[0, LINE], ...turns, [w, LINE]]);
  const inside = range(4, 0, 4).map((i) => `<path d='M${turns.slice(i * 100, i * 100 + 101).map((p) => p.map(n).join(' ')).join('L')}Z' fill='#fff' fill-opacity='.07' stroke='none'/>`);
  // each loop shares its points with the next
  return sheet(w, [...inside, woven([{ line, width: W }]), beads(range(5, 0, 5).map((t) => [from + step * t, LINE - tall(t) - 2, 4]))]);
}

function arch() {
  const [w, cx, R, r] = [250, 122, 110, 80];
  const half = (q) => even(range(90).map((t) => at(q, 180 + 180 * t, cx, LINE)));
  const outer = range(8, 180, 360).map((d) => at(R, d, cx, LINE));
  const inner = range(8, 180, 360).map((d) => at(r, d, cx, LINE));
  const ties = outer.flatMap((p, i) => [inner[i - 1], inner[i], inner[i + 1]].filter(Boolean).map((q) => thread([p, q], 0.9)));
  const line = (x0, x1) => ({ line: even([[x0, LINE], [x1, LINE]]), width: W });
  return sheet(w, [
    `<path d='M${cx - R} ${LINE}A${R} ${R} 0 0 1 ${cx + R} ${LINE}H${cx + r}A${r} ${r} 0 0 0 ${cx - r} ${LINE}Z' stroke='none'/>`,
    ...ties,
    woven([line(0, cx - R), line(cx + R, w), { line: half(R), width: W }]),
    woven([{ line: half(r), width: W }]),
    ...outer.map(([x, y]) => hole(x, y, 7.6)),
    ...inner.map(([x, y]) => hole(x, y, 5.6, 1.1)),
    beads([...outer.map(([x, y]) => [x, y, 3.5]), ...inner.map(([x, y]) => [x, y, 2.3])]),
  ]);
}

function growth() {
  const [w, up, cx, R] = [262, LINE - 66, 196, 46];
  const s = star(cx, up, R, { loop: 7, foot: 18, spread: 14 });
  const rise = range(30).map((t) => [78 + 74 * t, LINE - 66 * t * t * (3 - 2 * t)]);
  const line = even([[0, LINE], ...rise, ...s.pts, [w, up]]);
  const [a, b, c] = [[16, LINE], [52, LINE], [112, LINE - 28]];
  return sheet(w, [
    disc(cx, s.cy, R),
    woven([{ line, width: W }]),
    starPoints(cx, s, 2.8, 11.5),
    beads([[...a, 4.4]]),
    hole(...b, 10) + beads([[...b, 4]]),
    hole(...c, 19) + flower(...c, 14.5),
  ]);
}

const run = (y) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 214' preserveAspectRatio='none'><path d='M0 ${y - W / 2}h9M0 ${y + W / 2}h9' stroke='#000' stroke-width='1.3'/></svg>`;

export const frieze = () => ({ 'home-hub': hub(), 'home-loops': loops(), 'home-arch': arch(), 'home-growth': growth(), 'home-run': run(LINE), 'home-run-high': run(LINE - 66) });
