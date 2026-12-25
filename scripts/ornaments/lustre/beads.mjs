/**
 * A string of great beads that swings in from the window's edge: gold wire, grains of gold, crystal, cut
 * glass, ivory and inlaid brass. Towards the words it is not finished, and the last ones wait to be threaded.
 */
import { f, line as straight } from '../tools.mjs';
import { mix, ease, steps, go, RAD, trace, run, pointAt, flow, shapes, volute, voluteFrom } from './curves.mjs';
import { curved } from './leaf.mjs';
import { grey, painted, fine as w } from './paint.mjs';

const [WIDE, HIGH] = [600, 640];
const dot = ([x, y], r, v = 1) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}' fill='${grey(v)}' stroke='none'/>`;
const hoop = ([x, y], r, wash = 0, v = 1) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}' fill='${grey(wash)}' ${w(v)}/>`;
/** Points mirrored to all four quarters */
const four = (list) => list.flatMap(([x, y]) => [[x, y], [-x, y], [x, -y], [-x, -y]].filter(([a, b], i, all) => all.findIndex(([c, d]) => c === a && d === b) === i));
const grains = (list, r) => `<g fill='#fff' stroke='none'>${list.map(([x, y]) => `<circle cx='${f(x)}' cy='${f(y)}' r='${r}'/>`).join('')}</g>`;
/** A row of grains along a line: a dash of no length with round ends */
const row = (line, r, apart) => `<path d='${flow([line])}' stroke-width='${r * 2}' stroke-linecap='round' stroke-dasharray='0 ${apart}'/>`;
/** A line from pole to pole over a ball `long` by `high`, k of the way up */
const meridian = (long, high, k, n = 24) => steps(n, 0, 180).map((deg) => [-(long / 2) * Math.cos(deg * RAD), -(high / 2) * k * Math.sin(deg * RAD)]);
/** A round body, what is on it, and its outline over that */
const ball = (long, high, wash, inner) => { const e = `<ellipse rx='${long / 2}' ry='${high / 2}'`; return `${e} fill='${grey(wash)}' stroke='none'/>${inner}${e} ${w(1.6)}/>`; };
const field = (long, high, a, b, wash) => `<path d='${shapes([[...meridian(long, high, a), ...meridian(long, high, b).reverse()]])}' fill='${grey(wash)}' stroke='none'/>`;
const lines = (list, v = 1) => `<path d='${flow(list)}' ${w(v)}/>`;
/** The caps at both ends, where the string goes in */
const caps = (x, h) => [-1, 1].map((s) => `<rect x='${f(s * x - 3.6)}' y='${f(-h / 2)}' width='7.2' height='${f(h)}' rx='3' fill='${grey(0.5)}' ${w(1.1)}/>`).join('');

/** Every bead lies on the string from left to right, its middle at 0 0: its length along the string, and its drawing */
const BEADS = {
  // gold wire: ribs with grains along them, and curled wire in the fields between
  wire: [122, () => {
    const curl = (x, y, r, hand, a) => volute({ c: [x, y], a, r, b: 0.19, hand }).line(0, 620);
    const pairs = [[-31, 15, 1], [0, 19.5, 1], [31, 15, 1]].flatMap(([x, r]) => [curl(x - r * 0.52, 0, r * 0.56, 1, -20), curl(x + r * 0.52, 0, r * 0.56, 1, 160)]);
    const upper = [[-36, 25.5, 6], [-20, 31, 7.6], [0, 33, 8.4], [20, 31, 7.6], [36, 25.5, 6]];
    return ball(120, 120, 0, field(120, 120, 0.36, -0.36, 0.2) + field(120, 120, 1, 0.76, 0.2) + field(120, 120, -0.76, -1, 0.2) +
      lines([0.36, -0.36, 0.76, -0.76].map((k) => meridian(120, 120, k)), 1.2) + lines(pairs, 1.3) + grains([[-31, 0], [0, 0], [31, 0], [-47.5, 0], [47.5, 0]], 2.4) +
      [-1, 1].map((s) => upper.map(([x, y, r]) => hoop([x, s * y], r, 0, 1.1) + dot([x, s * y], r * 0.36)).join('')).join('') +
      [0.42, -0.42, 0.7, -0.7].map((k) => row(meridian(120, 120, k, 26).slice(3, -3), 0.9, 4.2)).join('') + grains(four([[0, 52.6], [10, 51.4], [20, 48.4], [29.6, 43.4]]), 2)) + caps(60, 30);
  }],
  // grains of gold on two cones, base to base
  cones: [172, () => {
    const up = [curved(30, [-84, -6], [-58, -10], [-36, -38], [0, -38]), curved(30, [0, -38], [36, -38], [58, -10], [84, -6])];
    const high = (x) => { const row = [...up[0], ...up[1].slice(1)]; const i = row.findIndex((p) => p[0] >= x); return -mix(row[i - 1][1], row[i][1], (x - row[i - 1][0]) / (row[i][0] - row[i - 1][0])); };
    const across = (x, bow) => trace([[x, -high(x)], [x + Math.sign(x) * bow, 0], [x, high(x)]], 4);
    const cone = (s) => {
      const heap = [[27, 5], [32.4, 4], [37.8, 3], [43.2, 2], [48.6, 1]].flatMap(([x, n]) => Array.from({ length: n }, (_, i) => [s * x, (i - (n - 1) / 2) * 6.1]));
      const sides = [-1, 1].flatMap((v) => [[25, 25.4], [30.6, 22.4], [36.2, 19.2], [41.8, 15.8]].map(([x, y]) => [s * x, v * y]));
      return grains(heap, 2.5) + grains(sides, 1.6) + grains([-1, 0, 1].map((v) => [s * 69, v * 4.4]), 1.3);
    };
    return `<path d='${shapes([[...up.flat(), ...up.flat().map(([x, y]) => [-x, -y])]])}' fill='#000' ${w(1.6)}/>` + `<path d='${shapes([[...across(-15, 3), ...across(15, 3).reverse()]])}' fill='${grey(0.32)}' ${w(1.1)}/>` +
      lines([...[-1, 1].flatMap((s) => [across(s * 20, 3), across(s * 56, 3), across(s * 62, 3)])]) + [[0, 0, 8.4], [0, -21.6, 6.4], [0, 21.6, 6.4]].map(([x, y, r]) => hoop([x, y], r, 0, 1.1) + dot([x, y], r * 0.4)).join('') + cone(1) + cone(-1) + caps(83, 19);
  }],
  // rock crystal: a table, eight cuts around it, and eight more towards the edge
  crystal: [112, () => {
    const o = [[-54, -18], [-29, -48], [29, -48], [54, -18], [54, 18], [29, 48], [-29, 48], [-54, 18]];
    const t = o.map(([x, y]) => [x * 0.5, y * 0.5]);
    const m = o.map((p, i) => { const q = o[(i + 1) % 8]; return [(p[0] + q[0]) * 0.385, (p[1] + q[1]) * 0.385]; });
    const [edge, inner] = [[0.46, 0.1, 0.3, 0.05, 0.2, 0.4, 0.08, 0.32], [0.12, 0.36, 0.06, 0.28, 0.44, 0.1, 0.24, 0.04]];
    const cut = (points, v) => `<path d='${straight(points, true)}' fill='${grey(v)}'/>`;
    return `<g ${w(0.8)} stroke-linejoin='round'>` + o.map((p, i) => cut([p, o[(i + 1) % 8], m[i]], edge[i]) + cut([p, m[i], t[i], m[(i + 7) % 8]], inner[i]) + cut([m[i], t[i], t[(i + 1) % 8]], edge[(i + 3) % 8] * 0.7)).join('') + cut(t, 0.03) +
      `<path d='${straight([t[1], t[4], t[6]], true)}' fill='${grey(0.14)}' stroke='none'/></g><path d='${straight(o, true)}' ${w(1.6)}/>`;
  }],
  // fluted glass, with a light on every fold
  glass: [106, () => ball(106, 98, 0.05, [[1, 0.8], [0.52, 0.18], [-0.18, -0.52], [-0.8, -1]].map(([a, b]) => field(106, 98, a, b, 0.32)).join('') + lines([0.8, 0.52, 0.18, -0.18, -0.52, -0.8].map((k) => meridian(106, 98, k)), 1.1) +
    lines([0.67, 0, -0.33].map((k) => meridian(106, 98, k).slice(5, 11)), 1.4)) + caps(53, 26)],
  // ivory with rings drilled into it
  ivory: [136, () => {
    const across = (x) => trace([[x, -42 * Math.sqrt(1 - (x / 68) ** 2)], [x * 1.09, 0], [x, 42 * Math.sqrt(1 - (x / 68) ** 2)]], 4);
    const eye = ([x, y], r) => hoop([x, y], r, 0, 1.4) + (r > 5 ? hoop([x, y], r * 0.6, 0.3, 0.9) : '') + dot([x, y], r * 0.26);
    return ball(136, 84, 0.1, lines([-1, 1].flatMap((s) => [across(s * 48), across(s * 54)])) + eye([0, 0], 17) + four([[29, 18]]).map((p) => eye(p, 9.6)).join('') + four([[36, 0]]).map((p) => eye(p, 4.6)).join('') + grains(four([[0, 28], [12, 25], [24.2, 0]]), 2));
  }],
  // inlaid brass: a drum with a rosette
  brass: [104, () => {
    const o = [[-50, -29], [-39, -48], [39, -48], [50, -29], [50, 29], [39, 48], [-39, 48], [-50, 29]];
    const petal = 'M0-9C-9-15-9-24 0-31C9-24 9-15 0-9Z';
    return `<path d='${straight(o, true)}' fill='${grey(0.16)}' ${w(1.6)}/><path d='M-39-48V48M39-48V48M-35-48V48M35-48V48' ${w(0.9)}/>` + hoop([0, 0], 35, 0, 1.2) + hoop([0, 0], 32, 0, 0.7) +
      `<g fill='#fff' stroke='none'><path id='q' d='${petal}'/>${steps(6, 1, 7).map((i) => `<use href='#q' transform='rotate(${i * 45})'/>`).join('')}</g>` + dot([0, 0], 5) + grains(steps(7, 0, 7).map((i) => go([0, 0], 22.5 + i * 45, 25)), 1.7) + grains(four([[29.5, 41], [44.5, 22], [44.5, 11], [44.5, 0]]), 1.9);
  }],
  // gold in slanting folds
  folds: [70, () => {
    const s = (k) => steps(24).map((t) => { const deg = 180 * t - 180; return [35 * Math.cos(deg * RAD), 35 * Math.sin(deg * RAD) * Math.max(-1, Math.min(1, k + 0.9 * (t - 0.5)))]; });
    return ball(70, 70, 0.3, `<path d='${shapes([[0.92, 0.7], [0.46, 0.24], [0, -0.22], [-0.46, -0.68]].map(([a, b]) => [...s(a), ...s(b).reverse()]))}' fill='#000' ${w(1)}/>`) + caps(35, 20);
  }],
  disc: [15, () => `<rect x='-6' y='-23' width='12' height='46' rx='5.4' fill='${grey(0.5)}' ${w(1.2)}/>`],
  pearl: [21, () => `<circle r='10' fill='${grey(0.1)}' ${w(1.2)}/><path d='M-5.8-2.4A6.3 6.3 0 0 1-2.4-5.8' ${w(1.2)}/>`],
};

/** The way of the string, from its open end to where it leaves the picture */
const STRING = trace([[120, 398], [196, 474], [310, 500], [420, 452], [494, 348], [530, 226], [564, 122], [630, 58], [720, 20]], 3);
const ORDER = 'pearl folds pearl glass disc ivory disc wire pearl cones pearl crystal disc brass disc folds'.split(' ');

export function beads() {
  const { total } = run(STRING)[0];
  const size = (s) => mix(0.46, 1.22, ease(-0.12, 0.5, s)) * mix(1, 0.74, ease(0.55, 1.05, s)); // greatest where the string hangs lowest
  const placed = [];
  for (let way = 4, i = 0; i < ORDER.length; i++) {
    const long = BEADS[ORDER[i]][0];
    const k = size((way + (long * size(way / total)) / 2) / total);
    if (way + long * k > total) break;
    const { p, deg } = pointAt(STRING, (way + (long * k) / 2) / total);
    placed.push({ name: ORDER[i], p, deg, k });
    way += long * k + 1;
  }
  const end = voluteFrom({ p: STRING[0], deg: 210 }, { r: 54, b: 0.14, hand: 1 }).line(0, 250);
  const waiting = [['brass', [108, 560], -18, 0.6], ['pearl', [50, 506], 0, 0.7], ['crystal', [34, 604], 24, 0.46]].map(([name, p, deg, k]) => ({ name, p, deg, k }));
  return painted(
    [0, 0, WIDE, HIGH],
    `<path d='${flow([STRING, end])}' stroke-width='1.4'/>` + [...waiting, ...placed].map(({ name, p, deg, k }) => `<use href='#${name}' transform='translate(${f(p[0])} ${f(p[1])})rotate(${f(deg)})scale(${k.toFixed(2)})' font-size='${f(10 / k)}'/>`).join(''),
    Object.entries(BEADS).map(([id, [, draw]]) => `<g id='${id}'>${draw()}</g>`).join(''),
  );
}
