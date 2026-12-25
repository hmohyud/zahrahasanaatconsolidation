/**
 * Goldsmith's work: one plain wire comes from over the words, begins to curl, becomes a band of curled wire
 * and grains between two beaded edges, and winds up into a wheel as large as the page's free side; drops
 * hang from the band. The wheel shrinks by the same share at every turn, so all its scrolls are one scroll,
 * drawn once and set smaller and smaller.
 */
import { f, at, svg, bezier, heart } from '../tools.mjs';
import { between, ease, flow, rad, range } from './tools.mjs';

const [W, H] = [1440, 540];
const C = [1228, 302]; // the middle of the wheel
const OUT = 225; // the band's middle line at the top of the wheel, where the arm arrives
const SHRINK = 0.6; // each turn is so large, compared with the one around it
const HALF = 0.228; // half the band's width, compared with its distance from the middle
const CELLS = 16; // scrolls in one turn
const TURNS = 3.25;
const LEAN = -Math.log(SHRINK) / (2 * Math.PI); // how steeply the spiral closes

/** The arm, from the top of the wheel to the plain wire: [length so far, x, y] */
const arm = [];
for (const t of range(600)) {
  const p = bezier([[C[0], C[1] - OUT], [C[0] - 170, C[1] - OUT - 170 * LEAN], [930, 120], [752, 50]], t);
  const q = arm[arm.length - 1];
  arm.push([q ? q[0] + Math.hypot(p[0] - q[1], p[1] - q[2]) : 0, ...p]);
}
const LONG = arm[arm.length - 1][0];
const armHalf = (l) => between(OUT * HALF, 0.6, Math.min(1, l / LONG) ** 1.35);
const starts = [0]; // how far along the arm each scroll begins
for (let l = 0; armHalf(l) > 3.4; ) starts.push((l += ((2 * Math.PI) / CELLS / HALF) * armHalf(l + 0.8 * armHalf(l)) * 0.98));
starts.push(LONG); // and the plain rest
const ENDS = -(starts.length - 1);

/** The way of the band. u counts scrolls: from 0 inwards round the wheel, below 0 along the arm.
 *  Gives the place, the direction (in degrees, towards the wheel) and half the width there. */
function way(u) {
  if (u >= 0) {
    const turn = u / CELLS;
    const r = OUT * SHRINK ** turn;
    return { p: at(r, 360 * turn - 90, ...C), dir: 360 * turn + (Math.atan(LEAN) * 180) / Math.PI, half: r * HALF * (1 - ease(TURNS - 0.5, TURNS, turn)) };
  }
  const i = Math.min(starts.length - 2, Math.floor(-u));
  const l = between(starts[i], starts[i + 1], -u - i);
  const k = Math.min(arm.length - 1, Math.max(1, arm.findIndex((q) => q[0] >= l)));
  const [a, b] = [arm[k - 1], arm[k]];
  const t = Math.min(1, (l - a[0]) / (b[0] - a[0]));
  return { p: [between(a[1], b[1], t), between(a[2], b[2], t)], dir: (Math.atan2(a[2] - b[2], a[1] - b[1]) * 180) / Math.PI, half: armHalf(l) };
}
/** A place in the band: v from the outer edge (-1) to the inner (1), and so many units further in */
const put = (u, v, more = 0) => {
  const { p, dir, half } = way(u);
  const d = v * half + more;
  return [p[0] - d * Math.sin(rad(dir)), p[1] + d * Math.cos(rad(dir))];
};

/** One scroll, for a band 100 wide on each side of its middle line: it leaves the stem and winds in to a grain;
 *  curls from the edge and grains fill the corners. The edge is a curve too: `bend` is how far it has come
 *  towards the middle, 80 to the left and 80 to the right. */
function scroll(turns, corners, bend) {
  const main = range(Math.round(turns * 60)).map((t) => at(66 * (1 - 0.87 * t ** 0.9) + 20 * Math.max(0, 1 - (turns * 360 * t) / 95) ** 2, 190 + turns * 360 * t, 0, 16));
  const curl = (side) => range(40).map((t) => at(23 * (1 - 0.8 * t ** 0.8), -90 + 440 * t, 74, -77 + bend[side < 0 ? 0 : 1])).map(([x, y]) => [side * x, y]);
  const grains = corners ? [[0, 16, 9], [0, -80, 8], [-16, -83, 5.5], [16, -83, 5.5]] : [[0, 16, 11]];
  return `<path d='${flow(corners ? [main, curl(-1), curl(1)] : [main], 0.5)}'/><g fill='#000' stroke='none'>${grains.map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}'/>`).join('')}</g>`;
}

/** The plain wire over the words: it curls three times on its way and ends in a curl */
function wire() {
  const way = [[[752, 50], [706, 32], [650, 14], [588, 20]], [[588, 20], [520, 27], [480, 46], [410, 40]], [[410, 40], [340, 34], [300, 18], [236, 26]]].flatMap((c, i) => range(40).slice(i ? 1 : 0).map((t) => bezier(c, t)));
  // a curl of radius r that leaves the wire at x, over it (1) or under it (-1)
  const curl = (i, r, over) => {
    const [a, b] = [way[i], way[i + 1]];
    const dir = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    const c = at(r, dir + 90 * over, ...a);
    return range(50).map((t) => at(r * (1 - 0.85 * t ** 0.9), dir - 90 * over + over * 640 * t, ...c));
  };
  const curls = [curl(24, 13, -1), curl(66, 10.5, 1), curl(94, 8.5, -1), curl(way.length - 2, 7, -1)];
  return { lines: flow([way, ...curls], 0.15), ends: curls.map((l) => l[l.length - 1]) };
}

/** A drop on a chain, hung from x, y */
function drop(x, y, long, size) {
  const e = y + long;
  const pear = (k) => `M${f(x)} ${f(e - 12 * size * k)}C${f(x + 2 * size * k)} ${f(e - 4 * size * k)} ${f(x + 6.5 * size * k)} ${f(e)} ${f(x + 6.5 * size * k)} ${f(e + 6 * size * k)}A${f(6.5 * size * k)} ${f(6.5 * size * k)} 0 1 1 ${f(x - 6.5 * size * k)} ${f(e + 6 * size * k)}C${f(x - 6.5 * size * k)} ${f(e)} ${f(x - 2 * size * k)} ${f(e - 4 * size * k)} ${f(x)} ${f(e - 12 * size * k)}z`;
  return { chain: `M${f(x)} ${f(y + 2)}V${f(e - 13 * size)}`, pear: pear(1) + pear(0.62), grain: [x, e + 6 * size, 1.7 * size] };
}

export function filigree() {
  const inner = CELLS * TURNS;
  const trace = (a, b, v, more = 0) => range(Math.ceil((b - a) * 5), a, b).map((u) => put(u, v, more));
  const cells = [];
  for (let i = ENDS; i < inner - 4; i++) {
    const { p, dir, half } = way(i + 0.5);
    if (half < 4) continue;
    const k = half / 100;
    const side = i % 2 ? -1 : 1; // the stem's bow is on the outer side (1) or the inner
    const id = half > 11 ? (half > 20 ? 'a' : 'b') + (i < 0 ? 'x' : side > 0 ? 'o' : 'i') : 'c';
    cells.push(`<use href='#${id}' transform='translate(${f(p[0])} ${f(p[1])})rotate(${f(dir)})scale(${k.toFixed(3)} ${(side * k).toFixed(3)})' stroke-width='${f(between(0.75, 1.1, ease(8, 50, half)) / k)}'/>`);
  }
  const kinds = { ao: [2.3, 1, [6, 6]], ai: [2.3, 1, [-9, -9]], ax: [2.3, 1, [12, -4]], bo: [1.8, 1, [6, 6]], bi: [1.8, 1, [-9, -9]], bx: [1.8, 1, [12, -4]], c: [1.2, 0] };
  const stem = range(Math.round((inner + 5 - ENDS) * 10), ENDS, inner + 5).map((u) => put(u, 0.62 * Math.sin(Math.PI * u)));
  const plain = wire();
  // two beaded wires inside the edges, finer from turn to turn
  const beaded = [[ENDS + 5, 15, 2], [15, 31, 1.5], [31, inner - 8, 1]].map(([a, b, w]) => `<path d='${flow([trace(a, b, -1, 1.9 * w), trace(a, b, 1, -1.9 * w)], 0.2)}' stroke-width='${w}' stroke-dasharray='0 ${f(w * 1.7)}'/>`);
  const drops = [[1002, 78, 1.25], [964, 70, 1.15], [929, 60, 1.05], [897, 50, 0.95], [868, 41, 0.86], [842, 33, 0.78], [819, 26, 0.7]].map(([x, long, size]) => {
    const u = range(400, ENDS, 0).find((v) => put(v, 1)[0] > x);
    return drop(x, put(u, 1)[1], long, size);
  });
  const dots = (list) => list.map(([x, y, r]) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}'/>`).join('');
  return svg(
    [0, 0, W, H],
    `<defs>${heart('h')}${Object.entries(kinds).map(([id, k]) => `<g id='${id}'>${scroll(...k)}</g>`).join('')}</defs>` +
      `<g fill='none' stroke='#000' stroke-linejoin='round' stroke-linecap='round'><path d='${flow([trace(ENDS, inner, -1), trace(ENDS, inner, 1), stem], 0.2)}${plain.lines}${drops.map((d) => d.pear).join('')}' stroke-width='1.2'/>${cells.join('')}${beaded.join('')}` +
      `<g transform='translate(${C[0]} ${C[1]})'><g stroke-width='1.6'>${range(7, 0, 315).map((d) => `<use href='#h' transform='rotate(${d})translate(0 14)scale(.72)'/>`).join('')}</g><circle r='12' stroke-width='2.6' stroke-dasharray='0 4.712'/></g><path d='${drops.map((d) => d.chain).join('')}' stroke-width='2.2' stroke-dasharray='0 4'/></g>` +
      dots([[...C, 5.5], ...plain.ends.map((p) => [...p, 2]), ...drops.map((d) => d.grain)]),
  );
}
