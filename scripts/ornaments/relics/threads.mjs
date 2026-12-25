/**
 * Threads on a loom. The cloth comes in from the edge of the window with one patterned band finished and
 * the next half woven, its other half still a drawing on the warp; the shuttle lies between the threads.
 * From there they run on unwoven, sink to the foot of the section and thin out under the words. Every
 * thread is one line from the cloth to its end.
 */
import { f, at, bezier, svg } from '../tools.mjs';
import { between, ease, flow, range, shown } from './tools.mjs';

const [W, H] = [1440, 520];
const WARPS = 52;
const WEFT = 3.4; // from one weft to the next
const SPAN = 128; // half the width of the cloth

/* the way the cloth and its threads take, as points; `way` is measured along it */
const path = [
  [[1450, 176], [1330, 170], [1210, 172], [1120, 206]],
  [[1120, 206], [962, 266], [940, 456], [700, 480]],
  [[700, 480], [520, 498], [260, 482], [20, 492]],
].flatMap((c, i) => range(80).slice(i ? 1 : 0).map((t) => bezier(c, t)));
const way = [0];
for (let i = 1; i < path.length; i++) way.push(way[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
const END = way[way.length - 1];
const heading = path.map((_, i) => {
  const [p, q] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
});
/** Half the width of the warp, so far along */
const half = (s) => between(between(SPAN, 27, ease(340, 790, s)), 10, ease(760, END, s));
/** A place on the cloth: `s` along it from the edge of the window, `y` across it, counted as if it were flat */
function put([s, y]) {
  let i = way.findIndex((w) => w > s) - 1;
  if (i < 0) i = s <= 0 ? 0 : way.length - 2;
  const u = (s - way[i]) / (way[i + 1] - way[i]);
  const [x0, y0, dx, dy] = [path, heading].flatMap((l) => [0, 1].map((k) => between(l[i][k], l[i + 1][k], u)));
  const w = (half(s) * y) / SPAN;
  return [x0 + dy * w, y0 - dx * w];
}
const cloth = (pts, near = 0.12) => flow([pts.map(put)], near);

/* ---- the pattern: roundels edged with pearls around a star, between two bands of zigzag ---- */
const BAND = 122;
const ZIGZAG = 34;
const FIRST = 56; // where the first band begins
const SECOND = FIRST + BAND + ZIGZAG + 26;
const FELL = SECOND + 68; // the last weft so far
const circle = (s, y, r) => range(48).map((t) => at(r, t * 360, s, y));
const star = (s, y, r) => range(16).map((t) => at(Math.round(t * 16) % 2 ? r * 0.765 : r, t * 360, s, y));
const centres = [-64, 64];
const rings = (from) => centres.map((y) => [from + BAND / 2, y]);
const petals = (s, y, r) => range(64).map((t) => at(r * (0.68 + 0.32 * Math.cos(8 * t * 2 * Math.PI)), t * 360, s, y));
const lines = (from) =>
  rings(from)
    .map(([s, y]) => cloth(circle(s, y, 57)) + cloth(circle(s, y, 41)) + flow([star(s, y, 34).map(put)], 0.1, 20) + cloth(petals(s, y, 17)))
    .join('') +
  // a lozenge in every gap between the roundels
  [-SPAN, 0, SPAN].flatMap((y) => [from, from + BAND].map((s) => flow([[[s, y - 20], [s + (s > from ? -13 : 13), y], [s, y + 20]].filter((p) => Math.abs(p[1]) <= SPAN).map(put)], 0.1, 10))).join('');
const pearls = (from) =>
  rings(from)
    .flatMap(([s, y]) => Array.from({ length: 20 }, (_, i) => put(at(49, i * 18 + 9, s, y))))
    .map((p) => `M${p.map(f).join(' ')}h0`)
    .join('');
const zigzag = (from) => flow([range(16).map((t) => put([from + ZIGZAG / 2 + (Math.round(t * 16) % 2 ? 8 : -8), between(-SPAN, SPAN, t)]))], 0.1, 20);
const dots = (from) => range(14, -SPAN + 16, SPAN - 16).map((y, i) => `M${put([from + ZIGZAG / 2 + (i % 2 ? 7 : -7), y]).map(f).join(' ')}h0`).join('');
const rule = (s) => `M${put([s, -SPAN]).map(f).join(' ')}L${put([s, SPAN]).map(f).join(' ')}`;

/* ---- the shuttle, lying between the threads: every other one passes over it ---- */
const LEAN = 0.2;
const lying = ([u, v]) => [FELL + 84 + u * Math.sin(LEAN) + v * Math.cos(LEAN), -6 + u * Math.cos(LEAN) - v * Math.sin(LEAN)];
/** Half its width, so far from its middle: a boat with a point at each end */
const hull = (u) => 11 * Math.max(0, 1 - Math.abs(u / 64) ** 2.3);
const boat = (wide, long) => [...range(24, -64, 64).map((u) => [u * long, hull(u) * wide]), ...range(24, 64, -64).map((u) => [u * long, -hull(u) * wide])].map(lying);
const under = ([s, y]) => {
  const [a, b] = [s - FELL - 84, y + 6];
  const [u, v] = [a * Math.sin(LEAN) + b * Math.cos(LEAN), a * Math.cos(LEAN) - b * Math.sin(LEAN)];
  return Math.abs(u) < 64 && Math.abs(v) < hull(u);
};
const eye = [...range(8, -Math.PI / 2, Math.PI / 2).map((t) => [30 + 6 * Math.cos(t), 5.4 * Math.sin(t)]), ...range(8, Math.PI / 2, Math.PI * 1.5).map((t) => [-30 + 6 * Math.cos(t), 5.4 * Math.sin(t)])];
const bobbin = range(15, -25, 25).map((u) => [[u - 1.2, -3.4], [u + 1.2, 3.4]].map(lying));

export function threads() {
  const y = (i) => ((2 * (i + 0.5)) / WARPS - 1) * SPAN;
  const zigzags = [FIRST - ZIGZAG - 6, FIRST + BAND + 6];
  const wefts = Array.from({ length: Math.floor(FELL / WEFT) }, (_, j) => rule((j + 0.5) * WEFT)).join('');
  // one thread in four runs to the end; the others thin out on the way
  const groups = [[], [], []];
  const ends = [];
  for (let i = 0; i < WARPS; i++) {
    const kind = [0, 1, 2, 1][i % 4];
    const t = y(i) / SPAN;
    const long = kind === 0 ? between(0.62, 1, 1 - Math.abs(t) ** 0.8 * 0.9 - 0.1 * Math.cos(i)) * END : kind === 1 ? 760 : 960;
    const loose = (s) => ease(FELL + 60, 900, s) * (4.5 * Math.sin(s / 150 + t * 2.6) + 2 * Math.sin(s / 70 + i * 1.3));
    const pts = range(150, 0, long).map((s) => {
      const p = put([s, y(i)]);
      return [p[0], p[1] + loose(s)];
    });
    // where the shuttle lies, every other thread runs beneath it
    const laid = range(150, 0, long).map((s) => [s, y(i)]);
    for (const run of i % 2 ? shown(pts, (p) => !under(laid[pts.indexOf(p)])) : [pts]) groups[kind].push(run);
    if (kind === 0) ends.push(pts[pts.length - 1]);
  }
  // the weft leaves the edge of the cloth and goes back in, to the shuttle
  const yarn = range(40).map((t) => bezier([[FELL - 2, SPAN], [FELL + 34, SPAN + 26], [FELL + 96, SPAN - 4], lying([64, 0])], t));
  const side = (y0) => range(30, 0, FELL).map((s) => put([s, y0]));
  const fade = (id, a, b, o = 0) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${a}' y1='0' x2='${b}' y2='0'><stop stop-opacity='${o}'/><stop offset='1'/></linearGradient>`;
  return svg(
    [0, 0, W, H],
    `<defs>${fade('a', 40, 700, 0.3)}${fade('b', 830, 1080)}${fade('c', 650, 980)}` +
      `<g id='l' stroke-linejoin='round'><path d='${lines(FIRST)}${lines(SECOND)}'/></g>` +
      `<mask id='m' maskUnits='userSpaceOnUse' x='1000' y='0' width='440' height='400'><g fill='none' stroke='#fff' stroke-width='4.6'><use href='#l'/><path d='${zigzags.map(zigzag).join('')}'/><path d='${zigzags.flatMap((s) => [rule(s), rule(s + ZIGZAG)]).join('')}'/><path d='${pearls(FIRST)}${pearls(SECOND)}${zigzags.map(dots).join('')}' stroke-width='7.6' stroke-linecap='round'/></g></mask>` +
      `</defs><g fill='none' stroke='#000'>` +
      `<path d='${flow([[...side(-SPAN), ...side(SPAN).reverse()]], 0.1)}Z' fill='#000' fill-opacity='.06' stroke='none'/>` +
      `<path d='${wefts}' stroke-width='2.3' stroke-opacity='.85' mask='url(#m)'/><use href='#l' stroke-width='.7' stroke-opacity='.6'/>` +
      groups.map((g, i) => `<path d='${flow(g, 0.3)}' stroke='url(#${'abc'[i]})' stroke-width='.9'/>`).join('') +
      `<path d='${flow([side(-SPAN), side(SPAN)], 0.1)}' stroke-width='1.3'/>` +
      `<path d='${cloth(boat(1, 1))}${cloth([...eye, eye[0]].map(lying))}' stroke-width='1.2'/><path d='${cloth(boat(0.72, 0.93))}${flow(bobbin.map((l) => l.map(put)))}${cloth(yarn)}' stroke-width='.8'/>` +
      `<path d='${ends.map((p) => `M${p.map(f).join(' ')}h0`).join('')}' stroke='url(#a)' stroke-width='3.4' stroke-linecap='round'/></g>`,
  );
}
