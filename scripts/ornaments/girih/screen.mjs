import { f, svg } from '../tools.mjs';
import { define, put } from './tools.mjs';

/** A screen of turned wood, as in the windows of old Cairo: balls on a slanting grid, held by small spindles. The
 *  light comes from the words and eats the wood away: towards it the balls grow smaller, then stand alone, and at
 *  last are only points. Every row is the same row of balls, put in further left or right: `edge` says where it
 *  begins. `step` is the distance between two rows, `wood` the number of places until a ball has its full size. */
function turnedWood([, , w, h], { step, wood, edge, first = 0 }) {
  const side = step * Math.SQRT2; // from ball to ball
  const size = (k) => Math.min(1, Math.max(0, k / wood));
  const radius = (k) => side * (0.05 + 0.4 * size(k));
  const isHeld = (k) => size(k) > 0.36; // by spindles
  const fine = "stroke-width='.7'";
  const ball = (k) => {
    const r = radius(k);
    if (size(k) < 0.13) return "<circle r='1.7' stroke='none' fill-opacity='1'/>";
    return `<circle r='${f(r)}'/>` + (r > 8 ? `<circle r='${f(r - 3)}' fill='none' ${fine}/>` : '') + (r > 6 ? `<circle r='${f(0.36 * r)}' ${fine}/>` : '');
  };
  // a long spindle has a collar at either end, a short one is a single bead
  const spindle = (k, next) => {
    const [from, to] = [radius(k), side - radius(next)];
    const [length, thick] = [to - from, side * (0.03 + 0.13 * size((k + next) / 2))];
    const bead = (collar) => `<ellipse cx='${f((from + to) / 2)}' rx='${f(length / 2 - collar)}' ry='${f(thick)}'/>`;
    if (length < 12) return bead(0.2);
    const collar = Math.min(2.8, 0.13 * length);
    return `<path d='${[from, to - collar].map((x) => `M${f(x)} ${f(-thick)}h${f(collar)}v${f(2 * thick)}h${f(-collar)}z`).join('')}'/>${bead(collar + 0.5)}`;
  };
  const places = Array.from({ length: Math.ceil(w / step / 2) + 1 }, (_, i) => 2 * i);
  const row = places.map((k) => `<g transform='translate(${k * step})'>${ball(k)}</g>`).join('');
  const shade = places.filter(isHeld).map((k) => `<path d='M${k * step} 0l${step} ${-step} ${step} ${step} ${-step} ${step}z' fill-opacity='${f(0.3 * (size(k) - 0.27), 2)}'/>`).join('');
  // the spindles down to the next row, which begins `on` places further right
  const spindles = (on) =>
    places.flatMap((k) => [[1, 45], [-1, 135]].map(([across, turn]) => [k, k + across - on, turn]))
      .filter(([k, next]) => isHeld(k) && isHeld(next))
      .map(([k, next, turn]) => `<g transform='translate(${k * step})rotate(${turn})'>${spindle(k, next)}</g>`).join('');
  const rows = Array.from({ length: Math.ceil((h - first) / step) + 1 }, (_, j) => ({ y: first + j * step, x: 2 * Math.round((edge(first + j * step) / step - (j % 2)) / 2) + (j % 2) }));
  const moves = rows.slice(1).map(({ x }, j) => x - rows[j].x);
  const lay = (id, list = rows) => list.map(({ x, y }, j) => put(typeof id === 'string' ? id : id(j), [x * step, y])).join('');
  return define({ row, shade, ...Object.fromEntries(moves.map((on) => [`to${on}`, spindles(on)])) }) + lay('shade') +
    `<g fill-opacity='.12' stroke='#000' stroke-width='1.1'>${lay('row')}${lay((j) => `to${moves[j]}`, rows.slice(0, -1))}</g>`;
}
export function screen() {
  const large = [0, 0, 672, 1296]; // higher than most sections: their edges cut it. 27 times two rows: beside very long words it goes on below itself
  const light = (y) => Math.max(60, -60 + Math.sqrt(Math.max(0, 380 ** 2 - (y - 690) ** 2)));
  return {
    'girih-screen': svg(large, turnedWood(large, { step: 24, wood: 19, edge: light })),
    // lying on its side, it hangs from the upper edge
    'girih-screen-small': svg([0, 0, 390, 112], `<g transform='matrix(0 -1 1 0 0 106)'>${turnedWood([0, 0, 112, 390], { step: 15, wood: 6.4, edge: (x) => 100 * (1 - x / 390) ** 1.7, first: 12 })}</g>`),
  };
}
