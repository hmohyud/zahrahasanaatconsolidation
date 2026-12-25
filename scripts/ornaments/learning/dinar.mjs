/**
 * Gold coins with rings of leaves, plaits and grains where a Fatimid dinar has its writing: one whole, two
 * behind it, the last slipping out of the room. A strand of beads runs from under them to the words.
 */
import { at, bezier, chords, line } from '../tools.mjs';
import { HIDE, TONE, around, clamp, dist, dots, engraving, grains, lengthOf, mix, num, pathOf, rad, range, ring, shade } from './kit.mjs';
import { bloom, growth } from './leaves.mjs';
import { braid } from './straps.mjs';

const R = 132;
const FIELD = " fill='url(#a)'"; // sunk ground: what stands on it is left light
const petal = (r0, r1, w) => { const [a, b] = [r0 + (r1 - r0) * 0.28, r0 + (r1 - r0) * 0.6]; return `M0-${r0}C-${w}-${num(a)}-${w}-${num(b)} 0-${r1}C${w}-${num(b)} ${w}-${num(a)} 0-${r0}Z`; };

/* what every coin has: its thickness, its rim, a row of grains, the field */
const blank = `<g id='e'><circle cx='2.6' cy='3.6' r='${R}' fill='#5a5a5a'/>${ring(R, 0, HIDE)}${ring(R - 3.6, 0.9)}${grains(R - 9, 120, 3.4)}${ring(R - 14.4, 0, FIELD)}</g>`;

/** a running vine; its leaves leave it where it crosses the middle of the band, and fill its hollows */
const vine = (id, r, high, waves, size) => {
  const wave = (2 * Math.PI * r) / waves;
  const run = (h) => range(121, (i) => at(r + h * Math.sin(rad(6 * i)), (6 * i) / waves - 90));
  const { leaves } = growth(run(high * 0.3), [[0, -1], [0.5, 1]].map(([t, side]) => [t * wave, side, 'two', size]), () => 0);
  const seeds = [[-0.04, -1], [0.46, 1]].map(([t, side]) => at(r + side * 9.8, (360 * t) / waves - 90));
  return around(id, waves, `<path d='${pathOf([run(high).slice(0, 61)])}'/><path d='${leaves}'${HIDE} stroke-width='1.1'/><path d='${dots(seeds)}' stroke-width='2.6'/>`);
};

const first =
  vine('v', 103, 7.6, 8, 32) + ring(88.6, 0, HIDE) + grains(84, 90, 2.2) + ring(79.4, 0.9, FIELD) + braid('p', 67.6, 6.8, 15, 4, 5) + ring(55.8, 0.9, HIDE) + ring(52) +
  around('q', 12, `<path d='${petal(21, 48, 4.8)}'${TONE} stroke-width='1.2'/><path d='M0-26V-38' stroke-width='.8'/><g transform='rotate(15)'><path d='${dots([[0, -31], [0, -37]])}' stroke-width='2'/><path d='${dots([[0, -43.6]])}' stroke-width='3.4'/></g>`) +
  ring(20) + grains(15.4, 18, 2.4) + ring(11, 0.9) + ring(5, 0, TONE);

const curl = "<path id='w' d='M0 0C9 3 14 10 12.5 17C11 23 3.5 23 3.5 17.5C3.5 13.5 8.5 13 9 16.5' transform='translate(0-114)scale(.86)'/><use href='#w' transform='scale(-1 1)'/>";
const second =
  `<g stroke-width='1.2'>${around('h', 24, curl)}</g>` + ring(88.6, 0, HIDE) + grains(83.4, 72, 3) + ring(78.2, 0.9, HIDE) +
  `<g stroke-width='1.1' fill='url(#b)'>${around('s', 24, "<path d='M-3.9-30L-8.7-66A9.4 9.4 0 0 1 8.7-66L3.9-30'/>")}</g>` + ring(30, 0, HIDE) + ring(26, 0.9) +
  `<path d='${line(range(16, (i) => at(i % 2 ? 9 : 21, i * 22.5)), true)}'${TONE} stroke-width='1.1'/>` + ring(4.4, 0.9, HIDE);

const third =
  braid('k', 103, 8.4, 18, 5.2, 6) + ring(88.6, 0, HIDE) + ring(84.6, 0.9) +
  around('l', 20, `<path d='M0-79.5L7-69L0-58.5L-7-69Z'${TONE} stroke-width='1.1'/><g transform='rotate(9)'><path d='${dots([[0, -78], [0, -60]])}' stroke-width='2.2'/></g>`) + ring(53, 0, FIELD) + ring(49, 0.9) + `<path d='${chords(16, 7, 49)}' stroke-width='.8'/>`;

const coins = [[506, 262, third], [410, 137, second], [276, 210, first]].map(([x, y, body]) => `<g transform='translate(${x} ${y})'><use href='#e'/>${body}</g>`).join('');

/* ------------------------------------------------------------------ the strand of beads, growing smaller towards the words */

const way = [[[436, 330], [392, 372], [330, 386], [256, 384]], [[256, 384], [160, 381], [62, 352], [34, 286]], [[34, 286], [17, 246], [50, 214], [74, 236]], [[74, 236], [88, 249], [78, 268], [62, 262]]].flatMap((c) => range(60, (i) => bezier(c, i / 60)));
const long = lengthOf(way);
const strand = [];
for (let i = 1, s = 0, next = 0, n = 0; i < way.length; i++) {
  const l = dist(way[i], way[i - 1]);
  for (; next <= s + l; n++) {
    const p = mix(way[i - 1], way[i], (next - s) / l).map(num);
    const k = 1 - 0.62 * clamp(next / long, 0, 1);
    const large = n % 4 === 0;
    strand.push(large ? `<use href='#o' transform='translate(${p.join(' ')})scale(${num(k)})'/>` : `<path d='M${p.join(' ')}h0' stroke-width='${num(4.4 * k)}'/>`);
    next += (n % 4 === 0 || n % 4 === 3 ? 9.4 : 7.4) * k;
  }
  s += l;
}
const bead = `<circle id='o' r='4.6' fill='url(#c)'/>`;

/* ------------------------------------------------------------------ */

export const dinar = engraving({
  sheen: [150, 0, 430, 400],
  fades: [['x', [0, 0.4], [0.25, 0], [0.85, 0], [0.94, 0.5], [1, 1]]],
  defs:
    blank + bead + shade('a', [-44, -56, 200], [[0, 0.06], [1, 0.32]]) + // the light comes from the upper left
    shade('b', [0, 0, 76], [[0.4, 0.34], [1, 0.03]]) + shade('c', [0, 0, 4.6], [[0.1, 0], [1, 0.42]]),
  body: `${strand.join('')}<path d='${bloom(way, 0.36, { small: true })}'${TONE} stroke-width='1.1'/>${coins}`,
});
