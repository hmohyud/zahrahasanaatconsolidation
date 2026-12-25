import { beads, f, svg } from '../tools.mjs';
import { dome, drawn, from, rosette } from '../girih.mjs';

/** Stars wound around a centre, as on the carved stone domes of Cairo: small at the edge, growing towards the
 *  words. The outermost are only sketched, and of the last ones there are only points. */
export function stardome() {
  const piece = ({ box, at: middle, columns, r, turn, hole, band, star, value, whole = 0.34, lines, points, ...thickness }) => {
    const [, , w, h] = box;
    const field = drawn(dome({ tiling: 'eight', columns, at: middle, r, rings: [0.9 * hole, 1.2 * w], box, turn }), { value, ...thickness, steps: { whole, lines, tiles: 1, circles: 1, arcs: 1, points } });
    const ring = `M${middle[0] - hole} ${middle[1]}a${hole} ${hole} 0 1 0 ${2 * hole} 0a${hole} ${hole} 0 1 0 ${-2 * hole} 0`;
    return svg(box,
      // a ring with beads ends the field around the middle
      `<clipPath id='field'><path clip-rule='evenodd' d='M0 0H${w}V${h}H0z${ring}'/></clipPath><g clip-path='url(#field)'>${field}</g>` +
      `<g transform='translate(${middle.join(' ')})'><g fill='none' stroke='#000'><circle r='${hole}' stroke-width='1.2'/><circle r='${hole - band}' stroke-width='.9'/>${beads(hole - band / 2, 5 * columns, f(0.29 * band))}</g>` +
      `${star ? rosette({ n: columns, r: star, rim: hole - band - 6 }) : ''}</g>`);
  };
  return {
    'girih-stardome': piece({ box: [0, 0, 672, 640], at: [684, 316], columns: 14, r: 246, hole: 106, band: 11, star: 52, value: from([684, 280], [665, 305], 2), whole: 0.31, lines: 0.09, points: -0.11, width: 5.6, line: 1.2 }),
    'girih-stardome-small': piece({ box: [0, 0, 390, 136], at: [336, -86], columns: 12, r: 136, turn: -90, hole: 92, band: 8, value: from([336, -86], [262, 214], 2), lines: 0.05, points: 0, width: 4.4, line: 1.1 }),
  };
}
