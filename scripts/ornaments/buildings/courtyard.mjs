/**
 * The court of a mosque, after the front of al-Azhar's court (12th century): keel arches on slender columns, a
 * fluted roundel over each arch and a ribbed niche over each column, a vine and stepped merlons along the top;
 * in the middle a fountain. To the left, towards the words, the building goes back to how it was set out: axes,
 * the circle in each arch and its two tangents.
 */
import { f, line, ngon } from '../tools.mjs';
import { sheet, rect, cover, PAPER, tone, placed, xy, path, moved, fit, KEEL, keel, arch, shell } from './lib.mjs';

const BAY = 124; // from column to column
const w = 51; // half an opening
const h = w * KEEL;
const [FLOOR, SPRING, CORNICE, TOP] = [318, 215, 76, 60]; // the ground, where the arches spring, the foot and the top of the vine
const TALL = FLOOR - SPRING; // the columns
const middle = (k) => 370 + k * BAY; // of bay k; the fountain stands before bay 0
const use = (id, x, y, more = '') => `<use href='#${id}' x='${f(x)}' y='${f(y)}'${more}/>`;

/* ---- the arcade ---- */
const column =
  `<g id='c'><path ${PAPER} d='M-11 0V-4.6H11V0ZM-9.2-4.6C-11.4-5.6-11.4-8.6-9.2-9.6H9.2C11.4-8.6 11.4-5.6 9.2-4.6ZM-6.4-9.6C-6-12-5.2-12.6-4.8-15L-4.3 ${29 - TALL}H4.3L4.8-15C5.2-12.6 6-12 6.4-9.6Z'/>` +
  `<path ${PAPER} d='${placed('M-6 29H6V26H-6ZM-5.2 26C-5.6 17-11.8 16-12.2 9H12.2C11.8 16 5.6 17 5.2 26ZM-13.6 9V5H13.6V9ZM-11 5V0H11V5', 0, -TALL)}'/>` +
  `<path d='M1.8-15L1.6 ${29 - TALL}${placed('M0 25C-4 20-3.8 15 0 11C3.8 15 4 20 0 25M-3 24C-3.6 19-6 16-9.6 13M3 24C3.6 19 6 16 9.6 13', 0, -TALL)}' stroke-width='.8'/></g>`;
const archway = `<g id='o'><path d='${arch(w, h)}'/><path d='${arch(w, h, 10.6)}' stroke-width='1.2'/><path d='${arch(w, h, 3.2)}' stroke-width='.8'/><path d='${arch(w, h, 6.9)}' stroke-width='4.2' stroke-dasharray='.8 3.7'/></g>`;
const openings = (bays) => bays.map((k) => {
  const [left, right] = [middle(k) - BAY / 2, middle(k) + BAY / 2];
  return `M${f(left)} ${FLOOR}V${SPRING}H${f(middle(k) - w)}${path(moved(keel(w, h), ([x, y]) => [x + middle(k), y + SPRING]), false)}H${f(right)}V${FLOOR}Z`;
}).join('');
const shade =
  `<linearGradient id='w' x2='0' y2='1'><stop stop-color='#fff' stop-opacity='.2'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></linearGradient>`;

/* ---- the floor and what stands on it are seen from above, their lines running to one point ---- */
const HORIZON = FLOOR - 128;
/** The point x to the side of the middle, `up` from the floor, z in front of the arcade */
const seen = (x, up, z) => {
  const k = 520 / (520 - z);
  return [middle(0) + x * k, HORIZON + (128 - up) * k];
};
// the next row of the arcade, seen through this one
const behind = (bays, from, to) => {
  const k = 0.86;
  const [spring, floor] = [HORIZON + (SPRING - HORIZON) * k, HORIZON + 128 * k];
  const row = bays.map((bay) => {
    const cx = middle(0) + bay * BAY * k;
    const pier = (x) => line([[x - 7.6, spring + 5], [x - 7.6, spring], [x + 7.6, spring], [x + 7.6, spring + 5]], true) + line([[x - 3.6, spring + 5], [x - 3.6, floor]]) + line([[x + 3.6, spring + 5], [x + 3.6, floor]]);
    return arch(w * k, h * k, 0, { cx, cy: spring }) + pier(cx - (BAY / 2) * k) + pier(cx + (BAY / 2) * k);
  });
  return `<path d='${row.join('')}M${from} ${f(floor)}H${to}' stroke-width='.7' opacity='.7'/>`;
};
const slabs = (left, count, from, to) => [
  ...Array.from({ length: count }, (_, i) => ((i - left) * BAY) / 3 + BAY / 6).map((x) => line([seen(x, 0, 0), seen(x, 0, 206)])),
  ...[1, 2, 3, 4].map((i) => `M${from} ${f(seen(0, 0, (i * BAY) / 3)[1])}H${to}`),
];
const floor = (...where) => `<path d='${slabs(...where).join('')}' stroke-width='.8' opacity='.6'/>`;

/* ---- on the wall: roundels and niches, the vine and the merlons, three to a bay ---- */
const flutes = (n, r0, r1, swell) => {
  const rim = ngon(n, r1, -90 - 180 / n);
  const caps = rim.map((a, i) => {
    const b = rim[(i + 1) % n];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const k = 1 + swell / Math.hypot(...m);
    return `Q${xy([m[0] * k, m[1] * k])} ${xy(b)}`;
  });
  return `${rim.map(([x, y]) => line([[(x * r0) / r1, (y * r0) / r1], [x, y]])).join('')}M${xy(rim[0])}${caps.join('')}`;
};
const roundel = `<g id='r'><circle r='19'/><circle r='16.4' stroke-width='.8'/><path d='${flutes(12, 4.4, 11.6, 3.8)}' stroke-width='.9'/><circle r='4.4' stroke-width='.9'/></g>`;
const { ribs, caps } = shell(10.6, 12.2, 2.6, 7);
const niche =
  `<g id='n'><path d='${arch(14, 16.2, 0, { leg: 42 })}M-17 42H17V45.6H-17Z'/><path d='${ribs}${caps}M-14 0H-9.4M14 0H9.4M-10.6 3.4V39M-13.8 39H-9.4M10.6 3.4V39M13.8 39H9.4M-14 3.4H-9.4V0M14 3.4H9.4V0' stroke-width='.8'/></g>`;
const THIRD = BAY / 3;
const steps = [[4.4, 0], [4.4, 8.6], [9.8, 8.6], [9.8, 17.2], [15.2, 17.2], [15.2, 27]].map(([x, up]) => [x - THIRD / 2, -up]);
const merlon = `<g id='e'><path d='${line([...steps, ...[...steps].reverse().map(([x, y]) => [-x, y])])}'/><path d='M0-5C-3.6-9.4-3.4-13.6 0-18.4C3.4-13.6 3.6-9.4 0-5Z' stroke-width='.8'/></g>`;
const WAVE = THIRD / 4;
const leaves = [-1, 1].map((q) => {
  const at = (x, y) => `${f(q * (WAVE - x))} ${f(q * y)}`;
  return `M${at(6.4, 4.4)}C${at(3, 0.8)} ${at(-3, -0.2)} ${at(-5.4, -4.6)}C${at(1, -5.8)} ${at(6.4, -3.6)} ${at(6.4, 4.4)}Z`;
});
const vine = `<g id='s' stroke-width='.9'><path d='M${f(-2 * WAVE)} 0C${f(-1.36 * WAVE)}-7.6 ${f(-0.64 * WAVE)}-7.6 0 0S${f(1.36 * WAVE)} 7.6 ${f(2 * WAVE)} 0'/><path d='${leaves.join('')}' ${tone(0.2)}/></g>`;
const inThirds = (id, k, y) => [-THIRD, 0, THIRD].map((x) => use(id, middle(k) + x, y)).join('');
const wall = (bays) => bays.map((k) => use('r', middle(k), 116) + use('n', middle(k) - BAY / 2, 124) + inThirds('s', k, (CORNICE + TOP) / 2)).join('') + use('n', middle(bays[0]) + BAY / 2, 124);
const front = (bays, from, to) =>
  bays.map((k) => use('o', middle(k), SPRING)).join('') + bays.map((k) => use('c', middle(k) - BAY / 2, FLOOR)).join('') + use('c', middle(bays[0]) + BAY / 2, FLOOR) + bays.map((k) => inThirds('e', k, TOP - 5)).join('') +
  `<path d='${[CORNICE, TOP, TOP - 5, FLOOR].map((y) => `M${from} ${y}H${to}`).join('')}'/><path d='${[CORNICE + 3.4, FLOOR + 5].map((y) => `M${from} ${y}H${to}`).join('')}' stroke-width='.8'/>`;

/* ---- what a fountain is made of: an eight-sided basin, bowls, water falling in parabolas ---- */
const corners = (r) => ngon(8, r / Math.cos(Math.PI / 8), 22.5);
const eight = (z0, r, up) => corners(r).map(([x, z]) => seen(x, up, z0 + z));
/** One slab of a basin whose middle is z0 in front of the arcade: its top and its three near sides */
const slab = (z0, r, low, high) => {
  const [a, b] = [eight(z0, r, high), eight(z0, r, low)];
  return `<path ${PAPER} d='${line([a[7], a[0], b[0], b[1], b[2], b[3], a[3], a[4], a[5], a[6]], true)}${line([a[0], a[1], a[2], a[3]])}${line([a[1], b[1]])}${line([a[2], b[2]])}'/>`;
};
/** n keel arches along each near side, on legs from `foot` up to `spring` */
const arcades = (z0, r, n, foot, spring) => [0, 1, 2].map((k) => {
  const [a, b] = [corners(r)[k], corners(r)[k + 1]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const on = ([u, up]) => seen(a[0] + ((b[0] - a[0]) * u) / long, up, z0 + a[1] + ((b[1] - a[1]) * u) / long);
  const one = long / n;
  return Array.from({ length: n }, (_, i) => {
    const curve = moved(keel(one * 0.36, one * 0.42), ([x, y]) => on([one * (i + 0.5) + x, spring - y]));
    return `M${xy(on([one * (i + 0.14), foot]))}L${xy(curve[0][0])}${path(curve, false)}L${xy(on([one * (i + 0.86), foot]))}Z`;
  }).join('');
}).join('');
/** A circle `up` from the floor */
const ring = (z0, r, up) => path(fit((t) => seen(r * Math.cos(t), up, z0 + r * Math.sin(t)), 0, 2 * Math.PI, 8));
/** Water that falls in parabolas from one circle, [radius, up], to a wider one, at these degrees */
const falling = (z0, from, to, degrees) => degrees.map((d) => {
  const t = (d * Math.PI) / 180;
  const at = ([r, up]) => seen(r * Math.cos(t), up, z0 + r * Math.sin(t));
  const [a, b] = [at(from), at(to)];
  return `M${xy(a)}Q${xy([a[0] + (b[0] - a[0]) * 0.9, a[1] + 2])} ${xy(b)}`;
}).join('');

/* ---- the fountain beside a page's opening words ---- */
const Z = 122;
const R = 52;
const basin =
  `<g stroke-width='1.2'>${slab(Z, R + 11, 0, 3)}${slab(Z, R, 3, 22)}<path d='${arcades(Z, R, 3, 5, 14)}' stroke-width='.9' ${tone()}/>${slab(Z, R + 3, 22, 27)}<path ${tone(0.14)} d='${line(eight(Z, R - 7, 27), true)}'/></g>` +
  `<path d='${ring(Z, 31, 24)}${ring(Z, 20, 24)}' stroke-width='.8' stroke-dasharray='22 6 8 6'/>`;
const RIM = 74; // how high the bowl is
const y = (up) => f(seen(0, up, Z)[1]);
const bowl =
  `<g transform='translate(${middle(0)} 0)' stroke-width='1.2'><path ${PAPER} d='M-9 ${y(24)}C-8 ${y(30)}-3.6 ${y(33)}-3.2 ${y(42)}L-3 ${y(60)}H3L3.2 ${y(42)}C3.6 ${y(33)} 8 ${y(30)} 9 ${y(24)}M-5.4 ${y(41.6)}H5.4V${y(44.6)}H-5.4Z'/>` +
  `<path ${PAPER} d='M-30 ${y(RIM)}C-27 ${y(64)}-14 ${y(62)}-5 ${y(59)}H5C14 ${y(62)} 27 ${y(64)} 30 ${y(RIM)}'/>` +
  `<path d='M-5 ${y(59)}C-15 ${y(63)}-19 ${y(67)}-20.6 ${y(71)}M5 ${y(59)}C15 ${y(63)} 19 ${y(67)} 20.6 ${y(71)}M-2.6 ${y(59)}C-6.4 ${y(63)}-8 ${y(67)}-8.6 ${y(70.2)}M2.6 ${y(59)}C6.4 ${y(63)} 8 ${y(67)} 8.6 ${y(70.2)}' stroke-width='.8'/>` +
  `<ellipse cy='${y(RIM)}' rx='30' ry='6' ${PAPER}/><ellipse cy='${y(RIM)}' rx='26.6' ry='4.6' ${tone(0.14)} stroke-width='.8'/></g>`;
// one quadratic curve is a parabola exactly
const jets = [[10, 38], [21, 26]].flatMap(([reach, high]) => [1, -1].map((q) => `M0 ${y(RIM)}Q${f((q * reach) / 2)} ${f(seen(0, RIM, Z)[1] - 2 * high)} ${f(q * reach)} ${y(RIM)}`));
const water = `<g stroke-linecap='round' stroke-width='1.6' stroke-dasharray='0 4'><path d='${jets.join('')}' transform='translate(${middle(0)} 0)'/><path d='${falling(Z, [22.4, RIM], [31, 24], [8, 48, 132, 172])}'/></g>`;

/* ---- setting out: for each bay its axes, the circles of its arch and the two tangents ---- */
const tangent = (q) => {
  const [sin, cos] = [Math.sin(Math.PI / 3), Math.cos(Math.PI / 3)];
  const touch = [q * w * cos, -w * sin];
  const on = (way) => [touch[0] + q * sin * way, touch[1] + cos * way];
  return line([on(-w * Math.tan(Math.PI / 6) - 30), on(30)]) + line([[0, 0], touch]);
};
const axis = (x) => `M${x} ${f(TOP - SPRING - 42)}V${f(TALL + 14)}`;
const set = `<g id='g1'><circle r='${w}'/><circle r='${f(w + 10.6)}'/><path d='${tangent(1)}${tangent(-1)}${axis(0)}${axis(f(-BAY / 2))}'/><circle cy='${f(116 - SPRING)}' r='19'/></g>`;
const settingOut = (bays, from) =>
  `<g stroke-width='.8' opacity='.62'>${bays.map((k) => use('g1', middle(k), SPRING, k === -1 ? " opacity='.5'" : '')).join('')}` +
  `<path d='M${from} ${SPRING}H${f(middle(0) - w)}M${from} ${f(SPRING - h)}H${f(middle(0) - 20)}M${from} ${CORNICE}H250M${from} ${TOP}H250M${from} ${FLOOR}H200'/></g>`;
const parts = shade + column + archway + roundel + niche + merlon + vine + set;

/* ---- beside a page's opening words ---- */
export default (() => {
  const box = [0, 0, 560, 400];
  const bays = [1, 0, -1, -2, -3];
  const near = bays.slice(0, 3);
  // what is further back fades first
  const wallFades = cover('u', box, [[0.34, 1], [0.54, 0]]);
  const frontFades = cover('v', box, [[0.2, 1], [0.42, 0]]);
  const allFades = cover('t', box, [[0, 1], [0.22, 0.25], [0.5, 0], [0.92, 0], [1, 1]]);
  const floorFades = [`<linearGradient id='x' x2='0' y2='1'><stop offset='.15' stop-opacity='0'/><stop offset='1'/></linearGradient>`, rect([0, 325, 560, 75], "fill='url(#x)' stroke='none'")];
  return sheet(
    box,
    wallFades[0] + frontFades[0] + allFades[0] + floorFades[0] + parts,
    `<path d='${openings(near)}' fill='url(#w)' stroke='none'/>` + behind(near, 200, 560) + wall(bays) + wallFades[1] + floor(22, 28, 0, 560) + floorFades[1] + front(bays, 0, 560) + frontFades[1] + settingOut([-1, -2, -3], 0) + basin + bowl + water + allFades[1],
  );
})();

/* ---- behind a page's title: a greater fountain with two bowls, before a longer arcade ---- */
/** `k`: how much thicker its lines are. A thick one leaves out what is small */
function great(k = 1) {
  const plain = k > 1;
  const width = (n) => `stroke-width='${f(n * k)}'`;
  const z0 = 104;
  const m = 520 / (520 - z0);
  const at = (x, up) => [middle(0) + x * m, HORIZON + (128 - up) * m];
  /** A bowl on its stem: the rim r wide at `up`, `deep` to the stem, which is s wide; `ribs` run up its side */
  const bowl = (r, up, deep, s, ribs) => {
    const side = (q) => [[at(q * r, up), at(q * r * 0.94, up - deep * 0.6), at(q * r * 0.52, up - deep * 0.72), at(q * s, up - deep)]];
    const inner = ribs.flatMap((k) => [-k, k]).map((k) => path(side(k))).join('');
    return `<path ${PAPER} d='${path(side(-1))}L${xy(at(s, up - deep))}${path(side(1).map((c) => [...c].reverse()), false)}Z'/><path d='${inner}' ${width(0.9)}/><path ${plain ? tone(0.4) : PAPER} d='${ring(z0, r, up)}'/>${plain ? '' : `<path ${tone(0.3)} d='${ring(z0, r - 3.4, up)}' ${width(0.9)}/>`}`;
  };
  /** A turned stem, as [half its width, up] from below, the same on both sides */
  const stem = (points) => {
    const right = points.map(([x, up]) => at(x, up));
    const left = points.map(([x, up]) => at(-x, up)).reverse();
    return `<path ${PAPER} d='${line([...right, ...left], true)}'/>`;
  };
  const drops = (d, size = 1.8) => `<path d='${d}' ${width(size)} stroke-dasharray='0 ${f(4.4 * k)}'/>`;
  const top = 135;
  const jets = [[8, 30], [17, 20]].flatMap(([reach, high]) => [1, -1].map((q) => `M${xy(at(0, top))}Q${xy(at((q * reach) / 2, top + 2 * high))} ${xy(at(q * reach, top))}`)).join('');
  // a clear edge round the bowls keeps the arcade behind them away
  const clear = `<path d='M${xy(at(-50, 100))}L${xy(at(50, 100))}M${xy(at(-22, top))}L${xy(at(22, top))}M${xy(at(0, 40))}L${xy(at(0, top))}' stroke='#000' stroke-width='17' stroke-linecap='round'/>`;
  return (
    `${clear}<g ${width(1.4)}>${slab(z0, 94, 0, 4)}${slab(z0, 82, 4, 31)}<path d='${arcades(z0, 82, plain ? 3 : 4, 7, 19)}' ${width(1)} ${tone(0.24)}/>${slab(z0, 86, 31, 38)}<path ${tone(0.26)} d='${line(eight(z0, 74, 38), true)}'/></g>` +
    `<path d='${ring(z0, 46, 36)}${plain ? '' : ring(z0, 62, 36) + ring(z0, 30, 36)}' ${width(0.9)} stroke-dasharray='30 7 10 7'/>` +
    `<g ${width(1.4)}>${stem([[13, 35], [11, 40], [5, 45], [4, 54], [8, 57], [8, 61], [4, 64], [5, 74], [9, 80]])}${bowl(50, 100, 22, 8, plain ? [0.4] : [0.24, 0.52, 0.79])}` +
    `${stem([[7, 98], [3.2, 103], [2.8, 109], [5.2, 112], [5.2, 115], [2.8, 118], [5, 122]])}${bowl(22, top, 14, 5, plain ? [0.4] : [0.36, 0.72])}</g>` +
    `<g stroke-linecap='round'>${drops(jets)}${drops(falling(z0, [22, top], [37, 100], plain ? [14, 166] : [14, 60, 120, 166]))}${drops(falling(z0, [50, 100], [63, 36], plain ? [6, 50, 130, 174] : [6, 38, 72, 108, 142, 174]), 2)}</g>`
  );
}
export const header = (() => {
  const box = [-190, -20, 760, 420];
  const [from, to] = [-190, 570];
  const bays = [2, 1, 0, -1, -2, -3];
  const near = bays.slice(0, 4);
  // what is further back fades first
  const wallFades = cover('u', box, [[0.46, 1], [0.66, 0]]);
  const frontFades = cover('v', box, [[0.36, 1], [0.56, 0]]);
  const allFades = cover('t', box, [[0, 1], [0.24, 0.5], [0.46, 0]]);
  return sheet(
    box,
    wallFades[0] + frontFades[0] + allFades[0] + parts,
    `<g opacity='.66'><path d='${openings(near)}' fill='url(#w)' stroke='none'/>${behind(near, 200, to)}${wall(bays)}${wallFades[1]}${floor(22, 34, from, to)}${front(bays, from, to)}${frontFades[1]}</g>` + settingOut([-1, -2, -3, -4], from) + great() + allFades[1],
    { ground: 'dark', light: 0.72 },
  );
})();

/* ---- the same on a phone, along the foot: the fountain, two plain arches, and how the others were set out ---- */
export const small = (() => {
  const box = [-194, 118, 754, 283];
  const arches = [1, 0, -1].map((k) => arch(w, h, 0, { cx: middle(k), cy: SPRING }) + arch(w, h, 9.6, { cx: middle(k), cy: SPRING })).join('');
  const piers = [1.5, 0.5, -0.5, -1.5].map((k) => placed(`M-13 0V-9H13V0M-6-9V-90H6V-9M-14-90V-103H14V-90Z`, middle(k), FLOOR)).join('');
  const circles = [-1, -2, -3, -4].map((k) => `<circle cx='${middle(k)}' cy='${SPRING}' r='${w}'/><path d='${placed(`M0-80V${TALL}M-51 0H51M${f(-BAY / 2)}-80V${TALL}`, middle(k), SPRING)}'/><g transform='translate(${middle(k)} ${SPRING})'><path d='${tangent(1)}${tangent(-1)}'/></g>`).join('');
  const allFades = cover('t', box, [[0, 1], [0.5, 0]]);
  const archesFade = cover('v', box, [[0.34, 1], [0.6, 0]]);
  return sheet(
    box,
    allFades[0] + archesFade[0] + shade,
    `<g opacity='.75'><path d='${openings([1, 0, -1])}' fill='url(#w)' stroke='none'/><path d='${arches}'/><path ${PAPER} d='${piers}'/><path d='M-194 ${FLOOR}H560'/>${archesFade[1]}<g stroke-width='1.2'>${circles}</g></g>${great(1.5)}${allFades[1]}`,
    { ground: 'dark', light: 0.78, weight: 2 },
  );
})();
