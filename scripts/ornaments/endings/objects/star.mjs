/**
 * Stories of those who shine. A star of ten unfolds as a draughtsman of girih would make it: a point, a circle, its ten
 * parts, the lines across it, the star; and the last one, with its petals, under the compasses that draw the circle round it.
 */
import { f } from '../../tools.mjs';
import { between, rad, range } from '../../relics/tools.mjs';
import { BARE, PALE, path, polar, SHADE, sheet, SMALL, ticks, WIDE } from './tools.mjs';

const TEN = range(10, 0, 360).slice(0, -1);
const NOTCH = 0.7265; // how far in the notches of a star of ten lie, if its lines run from each tip to the third next
const circle = ([x, y], r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 0 .01Z`;
/** A shape with straight sides */
const cut = (points, fill, line) => path(`M${points.map((p) => p.map(f).join(' ')).join('L')}Z`, `fill='${fill}'${line ? ` stroke-width='${line}'` : " stroke='none'"}`);

/** The first steps, each within a circle: 0 its middle, 1 the ten parts, 2 the lines from each to the third next, 3 the star */
function step(c, r, n, turn) {
  const tips = TEN.map((a) => turn + a);
  const half = (a) => [c, polar(c, r, a), polar(c, r * NOTCH, a + 18)];
  return (
    path(circle(c, r), `fill='${BARE}'`) +
    (n > 2 ? cut(tips.flatMap((a) => half(a).slice(1)), PALE, 1.2) + tips.map((a) => cut(half(a), SHADE)).join('') : '') +
    (n > 0 ? ticks(tips.slice(0, 5).map((a) => [polar(c, r, a), polar(c, r, a + 180)]), n > 1 ? 0.5 : 0.7) : path(circle(c, 0.8), "stroke-width='1.6'")) +
    (n > 1 ? ticks(tips.map((a) => [polar(c, r, a), polar(c, r, a + 108)]), n > 2 ? 0.5 : 0.8) : '')
  );
}

/** The finished star: ten rays, ten kites between them and ten petals round it, every one with a light and a dark half; the petals
 *  counted by `drawn` are not inlaid yet */
function rosette(c, R, turn, drawn, line) {
  const a = R * 0.291; // the tips of the star
  const [n, o, w] = [a * NOTCH, a * 1.902, a * 0.5878]; // its notches; where two petals touch; half the width of a petal
  const at = (r, deg) => polar([0, 0], r, deg);
  const side = (s, k = 1) => [[a, 0], [o * Math.cos(rad(18)), s * w], [R - w / Math.tan(rad(36)), s * w], [R, 0]].map(([x, y]) => [between((a + R) / 2, x, k), y * k]);
  const petal = (k) => [...side(1, k), ...side(-1, k).reverse().slice(1, -1)];
  const inlaid = cut(petal(1), PALE, line) + cut(side(1), SHADE) + cut(petal(0.74), 'none', 0.65);
  const middle =
    cut([at(n, 18), at(a, 0), at(o, 18), at(a, 36)], BARE, line) + cut([at(n, 18), at(a, 36), at(o, 18)], PALE) +
    cut([[0, 0], at(n, -18), [a, 0], at(n, 18)], PALE, line) + cut([[0, 0], [a, 0], at(n, 18)], SHADE);
  const put = (id) => (d) => `<use href='#${id}' transform='translate(${c.map(f)})rotate(${f(turn + d)})'/>`;
  return (
    `<defs><g id='i'>${inlaid}</g><g id='s'>${middle}</g></defs>` +
    drawn.map((k) => cut(petal(1).map((p) => polar(c, Math.hypot(...p), turn + TEN[k] + (Math.atan2(p[1], p[0]) * 180) / Math.PI)), 'none', 0.6)).join('') +
    TEN.filter((_, k) => !drawn.includes(k)).map(put('i')).join('') + TEN.map(put('s')).join('')
  );
}

/** Compasses of brass, coming in from the right: one point stands at `pin`, the pen of the other draws at `nib`; their legs are `long` */
function compasses(pin, nib, long, w) {
  const [mx, my] = [(pin[0] + nib[0]) / 2, (pin[1] + nib[1]) / 2];
  const half = Math.hypot(nib[0] - pin[0], nib[1] - pin[1]) / 2;
  const up = Math.sqrt(long * long - half * half) / (2 * half);
  const joint = [mx + up * (nib[1] - pin[1]), my - up * (nib[0] - pin[0])];
  // a leg as [share of its length, half its width], from the joint on: a flat bar that narrows, a turned knob between two rings, a point
  const ring = (d) => [[d, 0.5], [d, 0.84], [d + 0.022, 0.84], [d + 0.022, 0.5]];
  const bar = [[0, 1], ...ring(0.5), ...range(8, 0.1, 0.9).map((t) => [0.522 + 0.11 * t, 0.42 + 0.62 * Math.sin(Math.PI * t)]), ...ring(0.632), [0.66, 0.42], [1, 0.03]];
  const leg = (to) => {
    const turn = (Math.atan2(to[1] - joint[1], to[0] - joint[0]) * 180) / Math.PI;
    const on = ([d, off]) => polar(polar(joint, d * long, turn), off * w, turn + 90);
    const edge = (s) => bar.map(([d, off]) => on([d, off * s]));
    return cut([...edge(1), ...edge(-1).reverse()], PALE, 1.2) + cut([...edge(-1), ...bar.map(([d]) => on([d, 0])).reverse()], SHADE) + cut([[0.86, 0.17], [1, 0.03], [1, -0.03], [0.86, -0.17]].map(on), '#fff');
  };
  const boss = range(16, 0, 360).slice(0, -1).map((a, i) => polar(joint, w * (i % 2 ? 0.85 : 1.25), a));
  return leg(pin) + leg(nib) + path(circle(joint, w * 1.75), `fill='${PALE}' stroke-width='1.2'`) + cut(boss, BARE, 0.9) + path(circle(joint, w * 0.35), "stroke-width='.9'");
}

/** The whole lesson: the last star in a circle of radius R round C, every step before it `k` times smaller, all between two lines that
 *  open from one point; `tilt`: how far these lines fall to the right */
function lesson(C, R, { k, tilt, steps, long, w, line, tail }) {
  const open = (k - 1) / (k + 1);
  const V = polar(C, R / open, tilt + 180);
  const ray = (Math.asin(open) * 180) / Math.PI;
  const nib = polar(C, R, 100);
  return (
    ticks([-1, 1].map((s) => [V, polar(V, (R / open) * Math.cos(rad(ray)) + tail, tilt + s * ray)]), 0.6) + path(circle(V, 0.9), "stroke-width='1.8'") +
    range(steps - 1, steps, 1).map((i) => step(polar(V, R / open / k ** i, tilt), R / k ** i, 4 - i, tilt)).join('') +
    path(`M${polar(C, R, -36).map(f).join(' ')}A${R} ${R} 0 1 0 ${nib.map(f).join(' ')}`, "stroke-width='1.6'") +
    rosette(C, R * 0.93, tilt, [1, 2], line) +
    compasses(C, nib, long, w)
  );
}

export const wide = sheet(WIDE, lesson([516, 202], 165, { k: 2.1, tilt: 12, steps: 4, long: 154, w: 11, line: 1.2, tail: 60 }), { fade: [50, 330, 0.6] });
/** On a phone one step fewer, and the last star nearer the words above */
export const small = sheet(SMALL, lesson([250, 77], 68, { k: 2, tilt: 9, steps: 3, long: 66, w: 5.5, line: 1, tail: 22 }), { weight: 1, fade: [40, 150, 0.65] });
