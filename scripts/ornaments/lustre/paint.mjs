/**
 * Painting in gold: a grey picture inside a mask, where white is full gold and black is the bare ground. So
 * a shape can hide what lies below it, and a pattern can be left bare on gold as well as painted on bare
 * ground. With it, what is painted around a dish.
 */
import { f, svg, line as straight } from '../tools.mjs';
import { RAD, steps, go, ribbon, flow, shapes } from './curves.mjs';

export const grey = (v) => `#${Math.round(v * 255).toString(16).padStart(2, '0').repeat(3)}`;
/** The picture as a drawing: `defs` are what it uses */
export const painted = ([x, y, w, h], picture, defs = '') =>
  svg([x, y, w, h], `<defs>${defs}<mask id='m' maskUnits='userSpaceOnUse' x='${x}' y='${y}' width='${w}' height='${h}'><g fill='none' stroke='#fff'>${picture}</g></mask></defs><path d='M${x} ${y}h${w}v${h}h${-w}z' mask='url(#m)'/>`);
/** For a drawing used at many sizes: lines given in parts of a font size, which every copy sets, keep their weight */
export const fine = (v) => `stroke-width='${v / 10}em'`;
/** A strap, or a part of one: its body hides what lies below, its two edges are lines */
export function laid(line, width, wash = 0.34) {
  const [a, b] = ribbon(line, width);
  const [body, edges] = line.length > 2 ? [shapes([[a, b]]), flow([a, b])] : [straight([...a, ...b], true), straight(a) + straight(b)];
  return `<path d='${body}' fill='${grey(wash)}' stroke='none'/><path d='${edges}' stroke-width='.9'/>`;
}

/** A ring around the dish's middle, `w` wide */
export const ring = (r, w, v = 1) => `<circle r='${f(r)}' stroke='${grey(v)}' stroke-width='${f(w)}'/>`;
export const dot = ([x, y], r, v) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}' fill='${grey(v)}' stroke='none'/>`;
/** A strip laid around the dish at the radius r: x runs along it from the left, y towards the middle */
export const wrapped = (r) => (line) => line.map(([x, y]) => go([0, 0], 180 + x / r / RAD, r - y));
/** n copies of a drawing around the dish; `reach`: how many degrees to each side of the left they are drawn */
export const around = (id, n, body, reach = 180) => {
  const step = 360 / n;
  const most = Math.min(Math.ceil((reach + step / 2) / step), Math.floor(n / 2));
  const turns = steps(2 * most, -most, most).filter((i) => i && !(reach >= 180 && n % 2 === 0 && i === -most));
  return `<g id='${id}'>${body}</g>` + turns.map((i) => `<use href='#${id}' transform='rotate(${f(i * step)})'/>`).join('');
};
