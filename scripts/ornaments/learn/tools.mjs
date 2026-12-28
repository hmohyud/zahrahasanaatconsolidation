/**
 * What the pieces in this folder draw with, besides ../tools.mjs. CSS cuts them out of the section's own
 * gold (as a mask), so they are black on nothing: lines are full, and a wash inside a shape is faint.
 */
import { at, f, svg } from '../tools.mjs';

/* ---- what a shape is drawn with */

/** Lines along `d`, `w` thick */
export const pen = (d, w = 1.3, more = '') => `<path d='${d}' stroke-width='${w}'${more}/>`;
/** The same, with a wash inside */
export const body = (d, tone = 0.12, w = 1.3, more = '') => `<path d='${d}' stroke-width='${w}' fill='#000' fill-opacity='${tone}'${more}/>`;
/** Only a wash */
export const wash = (d, tone = 0.12, more = '') => `<path d='${d}' stroke='none' fill='#000' fill-opacity='${tone}'${more}/>`;
export const dot = (x, y, r) => `<circle cx='${f(x)}' cy='${f(y)}' r='${r}' fill='#000' stroke='none'/>`;
export const ring = (x, y, r, w = 1.3, more = '') => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}' stroke-width='${w}'${more}/>`;
/** A row of beads along a line: a dotted line, so the row costs one path */
export const beaded = (d, size, gap, more = '') => `<path d='${d}' stroke-width='${size}' stroke-dasharray='0 ${gap}'${more}/>`;
/** One with a bead at both ends of the line, and `n` even spaces between them */
export const strung = (d, size, n) => beaded(d, size, 1, ` pathLength='${n}'`);
/** `n` beads in a ring, each in its own place: along so small a circle a dotted line does not close evenly */
export const beadRing = (x, y, r, size, n) => pen(Array.from({ length: n }, (_, i) => `M${at(r, (360 * i) / n - 90, x, y).map(f).join(' ')}h0`).join(''), size);
/** A thing and its mirror image in the line x = 0 */
export const pair = (s) => `${s}<g transform='scale(-1 1)'>${s}</g>`;
export const place = (s, x, y, turn = 0, k = 1) => `<g transform='translate(${f(x)} ${f(y)})${turn ? `rotate(${f(turn)})` : ''}${k === 1 ? '' : `scale(${k})`}'>${s}</g>`;

/* ---- outlines */

/** An outline with every point of it moved by `to`. It must be written with M, L, C, Q, H, V and Z, in capitals */
export function mapped(d, to) {
  let [x, y] = [0, 0];
  return d.replace(/([MLCQHVZ])([^A-Z]*)/g, (_, c, rest) => {
    const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    if (c === 'Z') return c;
    const flat = c === 'H' ? n.flatMap((v) => [v, y]) : c === 'V' ? n.flatMap((v) => [x, v]) : n;
    [x, y] = flat.slice(-2);
    const out = [];
    for (let i = 0; i < flat.length; i += 2) out.push(...to([flat[i], flat[i + 1]]).map(f));
    return (/[HV]/.test(c) ? 'L' : c) + out.join(' ');
  });
}
/** Turned by `turn` degrees, made `k` times as large (`kx`: only as wide) and set down at x, y. Its lines stay as fine */
export const set = (x, y, turn = 0, k = 1, kx = 1) => {
  const [c, s] = [Math.cos((turn * Math.PI) / 180) * k, Math.sin((turn * Math.PI) / 180) * k];
  return ([u, v]) => [x + c * u * kx - s * v, y + s * u * kx + c * v];
};
/** A circle or an ellipse as an outline */
export function oval(x, y, rx, ry = rx) {
  const [a, b] = [rx * 0.5523, ry * 0.5523];
  return `M${x} ${y - ry}C${x + a} ${y - ry} ${x + rx} ${y - b} ${x + rx} ${y}C${x + rx} ${y + b} ${x + a} ${y + ry} ${x} ${y + ry}C${x - a} ${y + ry} ${x - rx} ${y + b} ${x - rx} ${y}C${x - rx} ${y - b} ${x - a} ${y - ry} ${x} ${y - ry}Z`;
}
/** A smooth line through what `point(t)` gives for t from `a` to `b`, in `n` curves */
export function track(point, a, b, n) {
  const e = (b - a) * 1e-4;
  const slope = (t) => [0, 1].map((i) => (point(t + e)[i] - point(t - e)[i]) / (2 * e));
  const step = (b - a) / n;
  let d = `M${point(a).map(f).join(' ')}`;
  for (let i = 0; i < n; i++) {
    const [t, u] = [a + step * i, a + step * (i + 1)];
    const [p, q, v, w] = [point(t), point(u), slope(t), slope(u)];
    d += `C${[p[0] + (v[0] * step) / 3, p[1] + (v[1] * step) / 3, q[0] - (w[0] * step) / 3, q[1] - (w[1] * step) / 3, ...q].map(f).join(' ')}`;
  }
  return d;
}

/* ---- a whole drawing */

/** Things one in front of the other, the first at the back. Each hides what its outline covers of those behind it: they are cut
 *  by a path of the whole drawing with a hole, which is sharp in every browser (Safari's masks are not) */
export function layers(id, box, things) {
  const [x, y, w, h] = box.map(f);
  return things.reduce(
    (behind, { outline, draw }, i) =>
      (behind && outline
        ? `<clipPath id='${id}${i}'><path clip-rule='evenodd' d='M${x} ${y}h${w}v${h}h-${w}z${outline}'/></clipPath><g clip-path='url(#${id}${i})'>${behind}</g>`
        : behind) + draw,
    '',
  );
}
export const drawing = (box, inside, defs = '') => svg(box, `${defs ? `<defs>${defs}</defs>` : ''}<g fill='none' stroke='#000' stroke-linejoin='round' stroke-linecap='round'>${inside}</g>`);
