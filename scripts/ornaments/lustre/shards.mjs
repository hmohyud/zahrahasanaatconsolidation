/**
 * A broken dish that is whole again: at one side its pieces are joined with seams of gold, at the other they
 * are still on their way. The pattern runs on from piece to piece, so that the eye makes the dish complete.
 */
import { f, at, line as straight } from '../tools.mjs';
import { ease, mix, steps, go, shapes } from './curves.mjs';
import { grey, painted, ring, dot, wrapped, around } from './paint.mjs';
import { curved } from './leaf.mjs';

const R = 268;
/** What is painted on the dish */
function dish() {
  const teeth = around('t', 48, `<path d='M-258 0L${straight([at(236, 176.25), at(236, 183.75)]).slice(1)}Z' fill='${grey(0.6)}' stroke='none'/>`);
  const r = 194;
  const lay = wrapped(r);
  const w = (2 * Math.PI * r) / 10;
  const leaf = (sx, sy) => [curved(24, [0, 0], [6, -12], [14, -24], [30, -27]), curved(24, [30, -27], [28, -14], [18, -2], [0, 0])].map((l) => lay(l.map(([x, y]) => [w / 2 + sx * (x + 1), sy * y])));
  const rosette = `<g transform='translate(-${r} 0)'>${dot([0, 0], 27, 0)}<circle r='27' stroke-width='1.3'/><path id='o' d='M0-6C-8-11-8-19 0-24C8-19 8-11 0-6Z' fill='${grey(0.62)}' stroke='none'/>${steps(6, 1, 7).map((i) => `<use href='#o' transform='rotate(${i * 45})'/>`).join('')}${dot([0, 0], 3.4, 1)}</g>`;
  const medals = around('e', 10, rosette + `<path d='${shapes([leaf(1, 1), leaf(-1, 1), leaf(1, -1), leaf(-1, -1)])}' fill='#000' stroke-width='1'/>` + dot(lay([[w / 2, 0]])[0], 3, 1));
  const petal = [curved(24, [-50, 0], [-60, 32], [-112, 40], [-148, 0]), curved(24, [-148, 0], [-112, -40], [-60, -32], [-50, 0])];
  const inner = [curved(24, [-66, 0], [-76, 17], [-108, 21], [-130, 0]), curved(24, [-130, 0], [-108, -21], [-76, -17], [-66, 0])];
  const petals = around('p', 10, `<path d='${shapes([petal])}' fill='#000' stroke-width='1.3'/><path d='${shapes([inner])}' fill='${grey(0.42)}' stroke='none'/>`);
  return `<circle r='${R}' fill='#000'/>` + ring(R - 1, 2) + ring(R - 7, 0.8) + teeth + ring(231, 1.5) + ring(227, 0.8) + ring(r, 62, 0.26) + medals + ring(161, 0.8) + ring(156, 1.5) + ring(101, 106, 0.16) + petals + ring(48, 1.4) + ring(40, 10, 0.4) + ring(30, 0.8);
}

/** Even numbers that look thrown, the same at every run */
const thrown = (i, k = 0) => { const x = Math.sin(i * 91.345 + k * 47.53 + 7.1) * 47453.5453; return x - Math.floor(x); };
/** The middles of the pieces: every spot of the dish belongs to the nearest one */
const seeds = [[0.1, 200, 1], [0.44, 20, 5], [0.84, 0, 10]].flatMap(([out, turn, n], ringNo) =>
  Array.from({ length: n }, (_, i) => at(R * (out + 0.1 * (thrown(i, ringNo) - 0.5)), turn + (360 / n) * (i + 0.55 * (thrown(i, ringNo + 9) - 0.5)))));
/** What is left of a shape on p's side of the line halfway between p and q */
function nearer(shape, p, q) {
  const side = ([x, y]) => (x - (p[0] + q[0]) / 2) * (q[0] - p[0]) + (y - (p[1] + q[1]) / 2) * (q[1] - p[1]);
  return shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const [s, t] = [side(a), side(b)];
    const cut = [mix(a[0], b[0], s / (s - t)), mix(a[1], b[1], s / (s - t))];
    return s <= 0 ? (t <= 0 ? [a] : [a, cut]) : t <= 0 ? [cut] : [];
  });
}
/** A crack is never quite straight. Both pieces that share it get the same one */
function crack(a, b) {
  const [p, q] = a[0] + a[1] / 7 < b[0] + b[1] / 7 ? [a, b] : [b, a];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n = Math.max(1, Math.round(l / 24));
  const line = steps(n).map((t, i) => { const o = i % n ? (thrown(Math.round(p[0]), Math.round(q[1]) + i) - 0.5) * 9 : 0; return [mix(p[0], q[0], t) - ((q[1] - p[1]) / l) * o, mix(p[1], q[1], t) + ((q[0] - p[0]) / l) * o]; });
  return p === a ? line : line.reverse();
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const onRim = (p) => Math.hypot(...p) > R - 0.6;
/** The pieces: `sides`, each with the number of the piece beyond it, and how far each still has to come */
function broken() {
  const rim = steps(180, 0, 358).map((deg) => at(R, deg));
  return seeds.map((seed, i) => {
    const corners = seeds.reduce((shape, other) => (other === seed ? shape : nearer(shape, seed, other)), rim);
    const sides = corners.map((a, k) => {
      const b = corners[(k + 1) % corners.length];
      if (onRim(a) && onRim(b)) return { line: [a, b] };
      const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const beyond = seeds.reduce((best, s, j) => (j !== i && (best < 0 || far(s, middle) < far(seeds[best], middle)) ? j : best), -1);
      return { line: crack(a, b), beyond };
    });
    // not loose at all at the lower right, and more and more towards the upper left
    const loose = ease(-0.12, 0.95, (-0.8 * seed[0] - 0.6 * seed[1]) / R);
    const move = go(go([0, 0], (Math.atan2(seed[1], seed[0]) * 180) / Math.PI, 78 * loose), 212, 46 * loose ** 2);
    const turn = loose * (thrown(i, 30) - 0.5) * 50;
    const place = loose ? ` transform='translate(${f(move[0])} ${f(move[1])})rotate(${f(turn)} ${f(seed[0])} ${f(seed[1])})'` : '';
    return { i, loose, place, sides, edge: straight(sides.flatMap(({ line }) => line.slice(0, -1)), true) };
  });
}

export function shards() {
  const pieces = broken();
  const thick = pieces.map(({ i, place }) => `<g${place}><use href='#s${i}' transform='translate(2.5 3.5)'/></g>`).join('');
  const faces = pieces.map(({ i, place }) => `<g${place}><g clip-path='url(#c${i})'><use href='#dish'/></g><use href='#s${i}' stroke-width='1.2'/></g>`).join('');
  // a seam of gold along every crack between two pieces that are both in their place, thicker at its ends
  const seams = pieces.flatMap(({ i, loose, sides }) => sides.filter(({ beyond }) => !loose && beyond > i && !pieces[beyond].loose).map(({ line }) => line));
  const seam = seams.map((l) => straight(l)).join('');
  return painted(
    [-400, -400, 700, 700],
    `<g fill='${grey(0.5)}' stroke='none'>${thick}</g>${faces}<g stroke-linecap='round' stroke-linejoin='round'><path d='${seam}' stroke='#000' stroke-width='7'/><path d='${seam}' stroke-width='2.8'/></g>${seams.flatMap((l) => [l[0], l.at(-1)]).map((p) => dot(p, 2.6, 1)).join('')}`,
    `<g id='dish'>${dish()}</g>` + pieces.map(({ i, edge }) => `<path id='s${i}' d='${edge}'/><clipPath id='c${i}'><use href='#s${i}'/></clipPath>`).join(''),
  );
}
