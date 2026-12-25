/**
 * Inlaid brass: a band of interlaced roundels that comes in at the window's edge and narrows to a point.
 * Two straps run around the roundels, over and under each other and through a ring at every crossing.
 * Every roundel is a little smaller than the one before, and none is filled like another.
 */
import { f, line as straight, ngon } from '../tools.mjs';
import { mix, steps, go, RAD, flow, shapes } from './curves.mjs';
import { grey, painted, laid } from './paint.mjs';

const TIP = 640;
const HALF = 74; // half the band's height at x = 0
/** The band's outline: at first nearly even, then drawing together */
const half = (x) => { const u = Math.min(1, Math.max(0, x / TIP)); return HALF * mix(1 - u, Math.cos((u * Math.PI) / 2) ** 2, 0.55); };
const strapWidth = (x) => 0.9 + half(x) * 0.095;

/** The roundels. A strap's circle has the radius r; the next is so far that the straps cross at the same angle */
const roundels = [];
for (let x = 30; half(x) > 4.5; ) {
  const r = half(x) * 0.82;
  roundels.push({ x, r });
  let next = x + 2 * r;
  for (let i = 0; i < 30; i++) next = x + 1.2 * (r + half(next) * 0.82);
  x = next;
}
/** Where the straps cross between two roundels, and how steeply */
const links = roundels.slice(1).map((b, i) => {
  const a = roundels[i];
  return { x: a.x + ((b.x - a.x) * a.r) / (a.r + b.r), tilt: Math.asin((a.r + b.r) / (b.x - a.x)) / RAD, r: mix(a.r, b.r, 0.5) * 0.36 };
});
/** One strap: over the first roundel, under the second, and so on: arcs, and the straight lines that touch both */
const strap = (sign) =>
  roundels.flatMap(({ x, r }, i) => {
    const side = i % 2 ? -sign : sign;
    const [a, b] = [i ? 270 - links[i - 1].tilt : 180, links[i] ? 270 + links[i].tilt : 360];
    return steps(30, a, b).map((t) => { const [px, py] = go([0, 0], t, r); return [x + px, side * py]; });
  });
function weave() {
  let out = [1, -1].map((s) => laid(strap(s), (_, p) => strapWidth(p[0]))).join('');
  links.forEach(({ x, tilt, r }, i) => {
    const w = strapWidth(x);
    const piece = (falling, a, b) => laid([go([x, 0], falling ? tilt : -tilt, a), go([x, 0], falling ? tilt : -tilt, b)], w); // of one strap, from a to b
    const first = i % 2 === 1;
    out += piece(first, -w, w);
    out += `<circle cx='${f(x)}' r='${f(r)}' stroke-width='${f(w * 0.8 + 0.9)}'/><circle cx='${f(x)}' r='${f(r)}' stroke='${grey(0.34)}' stroke-width='${f(w * 0.8 - 0.9)}'/>`;
    for (const side of [-1, 1]) out += piece(!first, side * r - w * 0.75, side * r + w * 0.75);
  });
  return out;
}

/* what fills the roundels, in a circle of radius 100 */
const petal = (from, to, wide) => {
  const y = (t) => f(-mix(from, to, t));
  return `M0 ${y(0)}C${f(-wide)} ${y(0.35)} ${f(-wide)} ${y(0.72)} 0 ${y(1)}C${f(wide)} ${y(0.72)} ${f(wide)} ${y(0.35)} 0 ${y(0)}Z`;
};
let named = 0;
/** n copies of a shape around the middle, the first one turned by `from` */
const turned = (n, shape, from = 0, fill = 0.85) => {
  const id = `i${named++}`;
  return `<g fill='${fill ? grey(fill) : '#000'}'><path id='${id}' d='${shape}' transform='rotate(${f(from)})'/>${steps(n - 2, 1, n - 1).map((i) => `<use href='#${id}' transform='rotate(${f((360 * i) / n)})'/>`).join('')}</g>`;
};
const ring = (r, w) => `<circle r='${r}' stroke='#fff' stroke-width='${w}'/>`;
const boss = (r, fill = '#fff') => `<circle r='${r}' fill='${fill}'/>`;
const curl = (s) => `M0-20C${s * 6}-40 ${s * 22}-46 ${s * 36}-40C${s * 52}-32 ${s * 50}-54 ${s * 36}-58C${s * 20}-62 ${s * 4}-52 0-34Z`;
const FILLINGS = [
  // a rosette of eight, with lozenges between its petals
  turned(8, petal(20, 90, 21)) + turned(8, petal(58, 96, 8), 22.5) + turned(8, petal(34, 70, 7), 0, 0) + boss(11),
  // four palmettes that grow out of one ring
  turned(4, petal(20, 92, 15) + curl(1) + curl(-1)) + turned(4, petal(48, 88, 9), 45) + ring(13, 5),
  // a wheel in motion
  turned(9, 'M0-16C-20-34-16-70 14-92C10-68 26-44 0-16Z') + boss(9),
  // a star of ten
  `<path d='${steps(9, 0, 9).map((i) => { const p = ngon(10, 88, -90); return straight([p[i], p[(i + 3) % 10]]); }).join('')}' stroke='#fff' stroke-width='5'/>${boss(16)}`,
  turned(8, petal(60, 90, 15)) + ring(34, 9) + boss(10),
  turned(5, petal(12, 88, 34)) + boss(14, '#000'),
  ring(46, 14) + boss(12),
  boss(34),
];
/** An inlaid leaf in the corners over and under a crossing, 100 high */
const CORNER = 'M0 0C-14-20-18-52 0-84C18-52 14-20 0 0ZM8-10C22-24 34-50 60-56C78-60 88-46 78-38C70-32 62-40 66-46C44-40 34-18 8-10ZM-8-10C-22-24-34-50-60-56C-78-60-88-46-78-38C-70-32-62-40-66-46C-44-40-34-18-8-10Z';

export function brass() {
  const edges = (k, from, to) => [1, -1].map((s) => steps(60, from, to).map((x) => [x, s * half(x) * k]));
  const body = edges(1, -4, TIP);
  const put = (x, y, k, flip = 1) => `transform='translate(${f(x)} ${f(y)})scale(${(k / 100).toFixed(3)} ${((flip * k) / 100).toFixed(3)})'`;
  const fields = roundels.map(({ x, r }, i) => `<circle cx='${f(x)}' r='${f(r * 0.8)}' fill='${grey(0.24)}' stroke-width='${f(mix(0.7, 1.2, r / 60))}'/><g stroke='none' ${put(x, 0, r * 0.75)}>${FILLINGS[Math.min(i, FILLINGS.length - 1)]}</g>`).join('');
  const corners = links.slice(0, 7).flatMap(({ x, r }) => [1, -1].map((s) => `<use href='#k' ${put(x, -s * r * 1.5, r * 1.5, s)}/>`)).join('');
  // a bud on the tip, and three beads that run ahead of it
  const finial = `<path d='M632 0C640-9 652-9 664 0C652 9 640 9 632 0Z' fill='${grey(0.4)}' stroke-width='1.1'/>${[[671, 2.4], [679, 1.7], [686, 1.1]].map(([x, r]) => `<circle cx='${x}' r='${r}' fill='#fff' stroke='none'/>`).join('')}`;
  return painted(
    [0, -80, 700, 160],
    `<path d='${shapes([[body[0], [...body[1]].reverse()]])}' fill='${grey(0.13)}' stroke-width='1.6'/><path d='${flow(edges(0.92, -4, TIP * 0.9))}' stroke-width='.7'/><g fill='${grey(0.8)}' stroke='none'>${corners}</g>${weave()}${fields}${finial}`,
    `<path id='k' d='${CORNER}'/>`,
  );
}
