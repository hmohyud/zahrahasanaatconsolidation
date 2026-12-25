/**
 * A ribbed dome on an eight-sided drum, as over the shrines of Sayyida Atika (about 1120) and Sayyida Ruqayya
 * (1133) in Cairo, with pierced windows between ribbed niches. Below it the parapet with its stepped merlons and
 * a band of vine runs out to the left, where a second dome stands further off.
 */
import { f, line, bezier } from '../tools.mjs';
import { sheet, PAPER, tone, xy, path, moved, mirror, backwards, keelHalf, arch, shell, beadsOn } from './lib.mjs';
import * as vine from './panel.mjs';

const AXIS = 398; // the middle of the dome
const SPRING = 206; // and its foot
const sin = (degrees) => Math.sin((degrees * Math.PI) / 180);

/** The rest of a segment after t */
function after([a, b, c, d], t) {
  const mid = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const [ab, bc, cd] = [mid(a, b), mid(b, c), mid(c, d)];
  const [abc, bcd] = [mid(ab, bc), mid(bc, cd)];
  return [mid(abc, bcd), bcd, cd, d];
}
/** A ribbed dome with its foot on 0,0: `r` wide to either side, a keel arch `rise` high over a straight foot of
 *  `stilt`. The grooves lie `every` degrees apart, a rib in front; each rib is dark for its last `dark` degrees,
 *  away from the light, and ends in a scallop. `outer` and `inner` are the widths of the lines. */
function ribbed({ r, rise, stilt, every, dark, outer, inner }) {
  const profile = [[[r, 0], [r, -stilt / 3], [r, (-2 * stilt) / 3], [r, -stilt]], ...moved(keelHalf(r, rise), ([x, y]) => [x, y - stilt])];
  const meridian = (degrees) => moved(profile, ([x, y]) => [x * sin(degrees), y]);
  const half = Math.ceil(80 / every - 0.5); // the grooves on either side
  const grooves = Array.from({ length: 2 * half }, (_, i) => (i - half + 0.5) * every);
  const feet = [-90, ...grooves, 90].map((d) => r * sin(d));
  const scallops = feet.slice(1).map((b, i) => {
    const a = feet[i];
    const depth = Math.min(r * 0.082, (b - a) * 0.55) * 1.33;
    return [[a, 0], [a + (b - a) * 0.04, depth], [b - (b - a) * 0.04, depth], [b, 0]];
  });
  const shades = grooves.map((d, i) => {
    const x = r * sin(d - dark);
    let [lo, hi] = [0, 1];
    for (let n = 0; n < 30; n++) {
      const t = (lo + hi) / 2;
      if (bezier(scallops[i], t)[0] < x) lo = t;
      else hi = t;
    }
    const foot = after(scallops[i], lo);
    return `${path(backwards(meridian(d - dark)))}L${xy(foot[0])}C${foot.slice(1).map(xy).join(' ')}${path(meridian(d), false)}Z`;
  });
  const outline = `M${xy([-r, 0])}${path(moved(profile, mirror), false)}${path(backwards(profile), false)}${backwards(scallops).map((s) => `C${s.slice(1).map(xy).join(' ')}`).join('')}Z`;
  return `<path d='${outline}' ${PAPER} stroke-width='${outer}'/><path d='${shades.join('')}' ${tone(0.2)} stroke='none'/><path d='${grooves.map((d) => path(meridian(d))).join('')}' stroke-width='${inner}'/>`;
}
const finial = (y, k) =>
  `<g transform='translate(0 ${y})scale(${k})'><path ${PAPER} d='M-7 4C-6.4-2-2.4-3-2.2-8H2.2C2.4-3 6.4-2 7 4C3 1.6-3 1.6-7 4Z'/><circle cy='-14.6' r='7' ${PAPER}/><path d='M-6.3-17.6H6.3M-6.3-11.6H6.3' stroke-width='.8'/>` +
  `<path ${PAPER} d='M-2-21.4V-24.6H2V-21.4'/><circle cy='-28.8' r='4.4' ${PAPER}/><path ${PAPER} d='M-1.4-33C-1.4-36-3.2-38 0-46C3.2-38 1.4-36 1.4-33Z'/></g>`;

const dome = `<g transform='translate(${AXIS} ${SPRING})'>${ribbed({ r: 110, rise: 136, stilt: 12, every: 15, dark: 5.4, outer: 1.4, inner: 1 })}${finial(-148, 1)}</g>`;

/* ---- the drum: three of its eight sides are seen, each with a window between two niches ---- */
const DRUM = { top: SPRING + 8, high: 84, half: 118 }; // half its width
const BAND = 20; // the vine around its top
const side = DRUM.half * Math.tan(Math.PI / 8); // half of the side in front
const { ribs, caps } = shell(7.6, 8.8, 2, 7);
const niche = `<g id='n'><path d='${arch(10.6, 12.2, 0, { leg: 32 })}' stroke-width='1.1'/><path d='${ribs}${caps}M-7.6 2.6V32M7.6 2.6V32M-10.6 0V2.6H-6.8V0ZM10.6 0V2.6H6.8V0Z' stroke-width='.8'/></g>`;
const opening = arch(12, 13.9, 0, { leg: 34, close: true });
const lattice = `<pattern id='x' width='8' height='9' patternUnits='userSpaceOnUse' x='-4' y='-4.5'><path d='M0 0L8 9M8 0L0 9' stroke='#fff' stroke-width='.8'/><circle cx='4' cy='4.5' r='1.3' fill='#fff'/></pattern>`;
const window = (light) => `<g id='w'><path d='${opening}' ${tone(light)}/><path d='${opening}' fill='url(#x)' stroke-width='1.2'/><path d='${arch(12, 13.9, 3.4, { leg: 34 })}' stroke-width='1'/></g>`;
const [a, b] = [f(-side), f(side)];
const front =
  `<g id='s'><path d='M${a} 0V${DRUM.high}M${a} ${BAND}H${b}M${a} ${DRUM.high - 4}H${b}' stroke-width='1.1'/><path d='M${a} 3H${b}M${a} ${BAND + 3}H${b}' stroke-width='.8'/>` +
  [-1, 0, 1].map((k) => `<use href='#v' transform='translate(${f((k * side * 2) / 3)} ${BAND / 2 + 1.6})scale(${f((side * 2) / 3 / 6.9) / 10} .33)'/>`).join('') +
  `<use href='#w' y='${BAND + 26}'/><use href='#n' x='${f(-side * 0.655)}' y='${BAND + 28}'/><use href='#n' x='${f(side * 0.655)}' y='${BAND + 28}'/></g>`;
// the sides next to it turn away by 45 degrees
const beside = [1, -1].map((q) => `<use href='#s' transform='translate(${f(q * side * (1 + Math.SQRT1_2))} 0)scale(${(q * Math.SQRT1_2).toFixed(3)} 1)'/>`).join('');
const slab = (half, y0, y1) => `M${AXIS - half} ${y0}H${AXIS + half}V${y1}H${AXIS - half}Z`;
const drum =
  `<g transform='translate(${AXIS} ${DRUM.top})'><path ${PAPER} d='M${-DRUM.half} 0H${DRUM.half}V${DRUM.high}H${-DRUM.half}Z'/><use href='#s'/>${beside}</g>` +
  `<path ${PAPER} d='${slab(DRUM.half + 3, SPRING + 4.4, SPRING + 9)}${slab(113, SPRING, SPRING + 4.4)}'/>`;
const plinth = `<path ${PAPER} d='${slab(DRUM.half + 6, DRUM.top + DRUM.high, DRUM.top + DRUM.high + 5)}'/>`;
const great = drum + dome + plinth;

/* ---- the second dome, further off ---- */
const far =
  `<g opacity='.8'><g transform='translate(150 272)' stroke-width='1'><path ${PAPER} d='M-55 4H55V64H-55Z'/><path d='M-55 8H55M-55 15H55M-23 4V64M23 4V64' stroke-width='.7'/>${beadsOn('M-54 11.5H54', 24, 2)}` +
  [[-39, 5], [0, 7], [39, 5]].map(([cx, half]) => `<path d='${arch(half, 8.1, 0, { cx, cy: 27, leg: 40, close: true })}' ${tone(0.2)} stroke-width='.8'/>`).join('') +
  `<path ${PAPER} d='M-56.6 0H56.6V4H-56.6Z'/>${ribbed({ r: 50, rise: 61, stilt: 6, every: 22.5, dark: 7, outer: 1, inner: 0.8 })}${finial(-67, 0.55)}</g></g>`;

/* ---- the parapet: merlons, a vine between fillets, and the first courses of the wall ---- */
const PITCH = 40;
const steps = [[4.6, 0], [4.6, 8.6], [10, 8.6], [10, 17.2], [15.4, 17.2], [15.4, 27]].map(([x, up]) => [x - PITCH / 2, -up]);
const merlon = `<g id='e'><path ${PAPER} d='${line([...steps, ...[...steps].reverse().map(mirror)], true)}'/><path d='M0-5C-3.6-9.4-3.4-13.6 0-18.4C3.4-13.6 3.6-9.4 0-5Z' stroke-width='.8'/></g>`;
const scroll = `<g id='h' stroke-width='1.5'><path d='${vine.stem}'/><path d='${vine.leaf}${vine.sprig}' ${tone()} stroke-width='1.3'/></g><g id='v'><use href='#h'/><use href='#h' transform='scale(-1)'/></g>`;
/** The merlons stand at `top`, one of them at `axis`; the wall below them is `width` wide and ends at `foot` */
function parapet({ axis, top, width, foot }) {
  const row = (pitch, first) => Array.from({ length: Math.ceil(width / pitch) + 1 }, (_, i) => first + i * pitch).filter((x) => x > -pitch / 2 && x < width + pitch / 2);
  const merlons = row(PITCH, (axis % PITCH) - PITCH).map((x) => `<use href='#e' x='${x}' y='${top}'/>`).join('');
  const scrolls = row(60, ((axis + 30) % 60) - 60).map((x) => `<use href='#v' transform='translate(${x} ${top + 19})scale(.87 .56)'/>`).join('');
  const courses = [0, 1].map((i) => {
    const y = top + 37 + i * 19;
    const joints = Array.from({ length: Math.ceil(width / 46) }, (_, k) => 23 + i * 23 + k * 46).filter((x) => x < width);
    return `M0 ${y + 19}H${width}${joints.map((x) => `M${x} ${y}v19`).join('')}`;
  }).join('');
  return (
    `${merlons}<path ${PAPER} d='M0 ${top}H${width}V${foot}H0Z' stroke='none'/><path d='M0 ${top}H${width}M0 ${top + 5}H${width}M0 ${top + 33}H${width}'/><path d='M0 ${top + 8}H${width}M0 ${top + 30}H${width}M0 ${top + 37}H${width}' stroke-width='.8'/>` +
    `<path d='${courses}' stroke-width='.8' opacity='.5'/>${scrolls}`
  );
}

/* ---- beside a page's opening words: the parapet runs on to the right, out through the window's edge (styles/page.css) ---- */
export default sheet([0, 0, 640, 400], lattice + merlon + niche + window(0.2) + scroll + front, far + great + parapet({ axis: AXIS, top: 330, width: 640, foot: 400 }), {
  x: [[0, 0], [0.18, 0.55], [0.4, 1]],
  y: [[0.9, 1], [1, 0]],
});

/* ---- behind a page's title: larger, and the windows are lit ---- */
export const header = (() => {
  const [axis, top, k] = [588, 376, 1.22];
  const spring = top - 125; // the drum goes down behind the merlons
  return sheet(
    [0, 0, 760, 420],
    lattice + merlon + niche + window(0.6) + scroll + front,
    `<g transform='translate(224 46)'>${far}</g><g transform='translate(${f(axis - AXIS * k)} ${f(spring - SPRING * k)})scale(${k})'>${great}</g>${parapet({ axis, top, width: 760, foot: 420 })}`,
    { ground: 'dark', light: 0.74, x: [[0, 0], [0.3, 0.5], [0.52, 1]] },
  );
})();

/* ---- the same on a phone, along the foot: fewer ribs, plain drums and merlons ---- */
export const small = (() => {
  const top = 318;
  /** A dome on a drum `tall` high, with lit windows at these places, each [middle, half its width] */
  const plain = ({ r, rise, every, tall, windows, k }) =>
    `<path ${PAPER} d='M${-r - 6} 0H${r + 6}V${tall}H${-r - 6}Z'/>${windows.map(([cx, half]) => `<path d='${arch(half, half * 1.2, 0, { cx, cy: tall * 0.48, leg: tall, close: true })}' ${tone(0.62)}/>`).join('')}` +
    `<path ${PAPER} d='M${-r - 10} 0H${r + 10}V${f(r * 0.075)}H${-r - 10}Z'/>${ribbed({ r, rise, stilt: r * 0.11, every, dark: every * 0.4, outer: 2.8, inner: 2.2 })}${finial(-rise - r * 0.11, k)}`;
  const merlons = Array.from({ length: 22 }, (_, i) => line([...steps, ...[...steps].reverse().map(mirror)].map(([x, y]) => [i * 46 + 4 + x * 1.15, top + y * 1.15]), true)).join('');
  return sheet(
    [0, -8, 980, 368],
    '',
    `<g transform='translate(486 252)'><g opacity='.8'>${plain({ r: 58, rise: 70, every: 30, tall: 60, windows: [[-41, 7], [0, 10], [41, 7]], k: 0.62 })}</g></g>` +
      `<g transform='translate(786 222)'>${plain({ r: 122, rise: 150, every: 18, tall: 96, windows: [[-92, 15], [0, 21], [92, 15]], k: 1.1 })}</g>` +
      `<path ${PAPER} d='${merlons}'/><path ${PAPER} d='M0 ${top}H980V362H0Z' stroke='none'/><path d='M0 ${top}H980M0 ${top + 28}H980'/>${beadsOn(`M0 ${top + 14}H980`, 62, 6)}`,
    { ground: 'dark', light: 0.8, weight: 2.6, x: [[0, 0], [0.5, 1]] },
  );
})();
