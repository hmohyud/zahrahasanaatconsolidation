/**
 * Carved ivory: a long narrow panel of vine scroll that stands at the edge. Its frame comes to an end, and
 * the vine does not: it grows on, free, and leans over towards the words. In the panel the vine stands out
 * from a ground cut deep; above it the leaves are drawn on nothing.
 */
import { f } from '../tools.mjs';
import { mix, clamp, ease, steps, go, RAD, trace, pointAt, ribbon, volute, voluteFrom, flow, shapes, dots } from './curves.mjs';
import { curved, halfPalmette, outline } from './leaf.mjs';
import { grey, painted, dot, fine } from './paint.mjs';

const [WIDE, HIGH] = [520, 760];
const MIDDLE = 424; // of the panel
const TOP = 320; // where the frame has gone

/** The coils of the vine: in the panel, from the foot up, all alike; then free, each so far from the last that they
 *  nearly touch, given by the direction in which it lies and its size. Every second one turns the other way */
const PANEL = 5;
const FREE = [[-98, 70], [-152, 106], [126, 72], [72, 49], [128, 31], [76, 19]];
const coils = [807, 702, 597, 492, 387].map((y) => ({ c: [MIDDLE, y], r: 50 }));
for (const [way, r] of FREE) { const last = coils.at(-1); coils.push({ c: go(last.c, way, (last.r + r) * 1.06), r }); }
coils.forEach((coil, i) => { coil.hand = i % 2 ? 1 : -1; });
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
/** Which way the stem runs from one coil to the next: along the line that touches both */
const joins = coils.slice(1).map((b, i) => {
  const a = coils[i];
  return angle(a.c, b.c) + Math.asin(clamp((a.r * a.hand - b.r * b.hand) / Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1]), -1)) / RAD;
});
/** The stem, and in every coil the branch that leaves it and winds inwards */
const stem = [];
const branches = coils.map(({ c, r, hand }, i) => {
  const at = (way) => way - 90 * hand;
  const from = i ? at(joins[i - 1]) : at(-90) - hand * 60;
  let to = i < joins.length ? at(joins[i]) : from + hand * 200;
  while ((to - from) * hand < 0) to += 360 * hand;
  while ((to - from) * hand > 360) to -= 360 * hand;
  stem.push(...steps(24, from, to).map((t) => go(c, t, r)));
  return volute({ c, a: to, r, b: 0.17, hand });
});

/* what grows in the coils: drawn standing up from 0 0, about 60 high */
const flip = (l) => l.map(([x, y]) => [-x, y]);
const both = (lines) => [...lines, ...[...lines].reverse().map((l) => [...flip(l)].reverse())];
const chain = (...points) => { const out = []; for (let i = 0; i + 3 < points.length; i += 3) out.push(curved(20, ...points.slice(i, i + 4))); return out; };
const line = (lines, w = 0.8) => `<path d='${flow(lines)}' fill='none' ${fine(w)}/>`;
const eyes = (list) => list.flatMap(([x, y, r]) => (x ? [-1, 1] : [1]).map((s) => dot([s * x, y], r, 1))).join('');
const GROWN = {
  leaf:
    `<path ${fine(1.1)} d='${shapes([both(chain([0, 0], [10, 7], [27, 6], [36, -8], [29, -13], [26, -17], [20, -19], [31, -21], [40, -31], [39, -45], [29, -44], [19, -42], [13, -36], [17, -46], [10, -58], [0, -65]))])}'/>` +
    line([[[0, 0], [0, -54]], ...both([curved(12, [0, -8], [9, -12], [18, -8], [27, -8]), curved(12, [0, -16], [10, -24], [22, -30], [31, -37])])]) + eyes([[17.4, -21.6, 1.7], [11.6, -38.8, 1.7]]),
  palmette:
    `<path ${fine(1.1)} d='${shapes([both(chain([0, 0], [12, 5], [31, 7], [32, -5], [33, -13], [26, -15], [20, -13], [33, -15], [42, -23], [36, -32], [31, -38], [22, -34], [16, -28], [26, -36], [28, -50], [18, -53], [10, -55], [7, -46], [6, -39], [6, -48], [4, -58], [0, -63]))])}'/>` +
    line(both([curved(12, [0, -3], [8, -2], [16, -4], [24, -4]), curved(12, [0, -6], [9, -11], [17, -18], [28, -26]), curved(12, [0, -10], [6, -20], [11, -30], [17, -45])]).concat([[[0, -14], [0, -52]]])),
  flower:
    `<path ${fine(1.1)} d='${shapes([both(chain([0, 0], [14, 2], [34, -8], [38, -30], [39, -38], [31, -42], [27, -36], [24, -30], [27, -46], [22, -56], [17, -52], [13, -46], [11, -38], [10, -50], [6, -60], [0, -66]))])}'/>` +
    line(both([curved(16, [27, -36], [25, -22], [14, -10], [0, -6]), curved(16, [11, -38], [12, -24], [6, -12], [0, -6]), curved(16, [21, -47], [21, -32], [14, -18], [4, -9])])) + eyes([[0, -30, 1.8], [0, -38, 1.4], [0, -45, 1.1]]),
  bud: `<path ${fine(1.1)} d='${shapes([both(chain([0, 0], [4, -2], [6, -5], [6, -8], [10, -4], [15, -7], [15, -13], [11, -13], [8, -14], [6, -17], [6, -21], [3, -25], [0, -27]))])}'/>` + line([[[0, -2], [0, -20]]]),
  great: (() => {
    const rib = trace([[0.8, -3], [3.6, -18], [5.4, -34], [3.8, -50], [0, -67]], 1);
    const half = halfPalmette(rib, { lobes: 6, back: (s) => 0.6 + 33 * Math.sin(Math.PI * clamp(s) ** 0.62) ** 0.95, side: 1, from: 0.03, to: 0.8, crowd: 1.15, lean: [-46, 48], sweep: 0.24 });
    const all = [outline(rib, half), outline(rib, half).map(flip)];
    return `<path ${fine(1.2)} d='${shapes(all)}'/>` + line(half.veins.slice(1).flatMap((v) => [v, flip(v)]), 0.7) + line([[[0, -5], [0, -61]]], 0.8);
  })(),
  grapes:
    `<path ${fine(1.1)} d='${shapes([both(chain([0, 4], [10, 6], [27, 4], [34, -10], [24, -14], [12, -10], [0, -2]))])}'/>` +
    [[0, -58], [-6.4, -47.5], [6.4, -47.5], [-12.8, -37], [0, -37], [12.8, -37], [-19, -26.5], [-6.4, -26.5], [6.4, -26.5], [19, -26.5], [-12.8, -16], [0, -16], [12.8, -16]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='6.2' ${fine(1.1)}/>`).join('') +
    `<g stroke='none' fill='#fff'>${[[0, -58], [-6.4, -47.5], [6.4, -47.5], [-12.8, -37], [0, -37], [12.8, -37], [-19, -26.5], [-6.4, -26.5], [6.4, -26.5], [19, -26.5], [-12.8, -16], [0, -16], [12.8, -16]].map(([x, y]) => `<circle cx='${f(x - 1.6)}' cy='${f(y - 1.6)}' r='1.3'/>`).join('')}</g>`,
};
const ORDER = ['flower', 'leaf', 'grapes', 'palmette', 'flower', 'leaf', 'great', 'grapes', 'flower', 'leaf', 'palmette'];

/** What sprouts from the stem where it is free: on which coil, at which angle around it, how large; which way its tip leans */
const SPROUTS = [
  { i: 5, a: 205, k: 1.1 }, { i: 6, a: -62, k: 1.35 }, { i: 6, a: -128, k: 1.1 }, { i: 6, a: 172, k: 1.2 }, { i: 7, a: -38, k: 1.1 }, { i: 7, a: 12, k: 0.9 }, { i: 8, a: 200, k: 0.9 }, { i: 9, a: -20, k: 0.65 },
];
const TENDRILS = [{ i: 5, a: 178, r: 17 }, { i: 6, a: -18, r: 23 }, { i: 6, a: -98, r: 19 }, { i: 7, a: 40, r: 17 }, { i: 8, a: 170, r: 13 }, { i: 9, a: 15, r: 9 }];
function sprouting() {
  const from = ({ i, a }) => go(coils[i].c, a, coils[i].r + 3);
  const buds = SPROUTS.map((one) => { const p = from(one); return `<use href='#bud' transform='translate(${f(p[0])} ${f(p[1])})rotate(${f(one.a + 90 + coils[one.i].hand * 35)})scale(${one.k})' font-size='${f(10 / one.k)}' fill='${grey(0.13)}'/>`; });
  const curls = TENDRILS.map((one) => voluteFrom({ p: from(one), deg: one.a + coils[one.i].hand * 60 }, { r: one.r, b: 0.2, hand: -coils[one.i].hand }).line(0, 600));
  return buds.join('') + `<path d='${flow(curls)}' stroke-width='1.1'/>`;
}

export function ivory() {
  const grown = branches.map((branch, i) => {
    const { c, r, hand } = coils[i];
    const k = r / 50;
    const way = branch.line(0, 236);
    const end = pointAt(way, 1);
    // the branch comes to its end below the middle, and what it bears fills the middle
    const [a, b] = ribbon(way, (s) => mix(6, 1.6, s ** 1.4) * k ** 0.6);
    const foot = end.p;
    const up = angle(foot, go(c, angle(foot, c) + hand * 4, 6)) + 90;
    return `<path d='${shapes([[a, b]])}' fill='#000' stroke-width='1'/><use href='#${ORDER[i]}' transform='translate(${f(foot[0])} ${f(foot[1])})rotate(${f(up)})scale(${(k * 0.93).toFixed(2)})' font-size='${f(10 / (k * 0.93))}' fill='${grey(i < PANEL - 1 ? 0 : i < PANEL ? 0.05 : 0.14)}'/>`;
  }).join('');
  // in the panel: a small leaf in every corner between two coils and the frame
  const corners = coils.slice(1, 4).flatMap(({ c: [, y] }, i) => [-1, 1].map((side) => `<use href='#bud' transform='translate(${MIDDLE + side * 33} ${f((y + coils[i].c[1]) / 2)})rotate(${side * 90})' fill='#000'/>`)).join('');
  const width = (s) => mix(9.5, 2.8, s ** 2.2);
  const [a, b] = ribbon(stem, width);
  const frame = (x, w) => `<path d='M${x} ${HIGH}V${TOP}' stroke='url(#e)' stroke-width='${w}'/>`;
  const pearls = [355, 493].flatMap((x) => { const out = []; for (let y = HIGH - 5; y > TOP + 14; y -= 8.4) out.push({ p: [x, y], r: 2.4 * ease(TOP, TOP + 190, y) }); return out; }).filter(({ r }) => r > 0.3);
  return painted(
    [0, 0, WIDE, HIGH],
    `<path d='M364 ${TOP}H484V${HIGH}H364Z' fill='url(#g)' stroke='none'/>${frame(347, 1.6)}${frame(363, 0.9)}${frame(485, 0.9)}${frame(501, 1.6)}${dots(pearls)}` +
      `<g ${fine(1.1)} font-size='10'>${corners}${sprouting()}${grown}<path d='${shapes([[a, b]])}' fill='#000'/>${line([stem], 0.6)}</g>`,
    `<linearGradient id='e' gradientUnits='userSpaceOnUse' x1='0' y1='${TOP}' x2='0' y2='${TOP + 200}'><stop stop-color='#000'/><stop offset='1' stop-color='#fff'/></linearGradient>` +
      `<linearGradient id='g' gradientUnits='userSpaceOnUse' x1='0' y1='${TOP + 10}' x2='0' y2='${TOP + 190}'><stop stop-color='#000'/><stop offset='1' stop-color='${grey(0.48)}'/></linearGradient>` +
      Object.entries(GROWN).map(([id, body]) => `<g id='${id}'>${body}</g>`).join(''),
  );
}
