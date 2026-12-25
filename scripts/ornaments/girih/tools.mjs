/** What the single pieces of geometry are put together from. They are plain shapes, black and more or less
 *  see-through: the site uses them as masks over a sheet of gold. */
import { f } from '../tools.mjs';
import { runs } from '../girih.mjs';

export const shape = (style, list, close = 'z') => `<path ${style} d='${runs(list, close)}'/>`;
export const dot = ([x, y], r) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}'/>`;
export const define = (parts) => `<defs>${Object.entries(parts).map(([id, body]) => `<g id='${id}'>${body}</g>`).join('')}</defs>`;
export const put = (id, [x, y], turn = 0) => `<use href='#${id}' ${turn ? `transform='translate(${f(x)} ${f(y)})rotate(${turn})'` : `x='${f(x)}' y='${f(y)}'`}/>`;
