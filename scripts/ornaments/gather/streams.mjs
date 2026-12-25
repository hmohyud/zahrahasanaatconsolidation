/**
 * Streams that come in one after another from the left edge of the window and go down side by side as one
 * river, each keeping the pattern it came with. It grows beside a long text and leaves at its foot. For
 * the 2017 conference: "myriad systems of thought" and how they live together.
 */
import { svg, GOLD } from '../tools.mjs';
import { sheen, behind, beside, path, relax, through } from './lines.mjs';
import { beads, chevrons, lozenges, petals, scales, threads, twist, vine } from './bands.mjs';

/**
 * From the first to the last: how far down it comes in, how far down it has reached the others, how soon it
 * turns down (0 to 1), how far it swings from side to side on its way and in how many bends, and its pattern
 */
const STREAMS = [
  [64, 500, 0.02, 16, 2, threads],
  [250, 720, 0.3, 30, 4, twist],
  [540, 900, -0.12, 22, 3, beads],
  [660, 1210, 0.42, 34, 5, vine],
  [1080, 1450, 0.05, 20, 2, chevrons],
  [1240, 1760, 0.3, 30, 4, lozenges],
  [1640, 1960, -0.1, 24, 3, petals],
  [1770, 2190, 0.36, 22, 3, scales],
];
const GAP = 7; // the land between two of them, once they flow together
/** A brook that runs into the first of them from far above: it is seen beside a text that is longer than the river */
const BROOK = [[-40, -1130], [90, -1085], [235, -990], [330, -830], [290, -650], [165, -500], [120, -330], [190, -170], [300, -40], [380, 90], [440, 200], [482, 300]];

export function streams(ground, box) {
  const [, , w, h] = box;
  // the bank nearest to the words
  const bank = (y) => w - 72 + 24 * Math.sin(y / 215) + 13 * Math.sin(y / 88 + 1);
  let across = 0;
  const flows = STREAMS.map(([from, meets, dive, swing, bends, band]) => {
    const wide = band.wide + 7;
    const middle = across + wide / 2;
    across += wide + GAP;
    const lane = (y) => bank(y) - middle;
    const [x, deep] = [lane(meets), meets - from];
    const points = [];
    for (let i = 0; i < 9; i++) {
      const t = i / 10;
      const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3];
      const sway = swing * Math.sin(bends * Math.PI * t) * Math.sin(Math.PI * t) ** 0.7;
      points.push([a * -40 + b * x * 0.5 + (c + d) * x + sway * 0.5, a * from + b * (from + deep * dive) + c * (from + deep * 0.55) + d * meets - sway]);
    }
    for (let y = meets; y < box[1] + h + 80; y += 60) points.push([lane(y), y]);
    return { line: relax(through(points, 6), 220), wide, band };
  });
  const banks = ({ line, wide }) => path(beside(line, wide / 2), 14) + path(beside(line, -wide / 2).reverse(), 14).replace('M', 'L') + 'z';
  const water = (d) => `<path d='${d}' fill='${GOLD[ground][1]}' fill-opacity='.13' stroke-width='1.2'/>`;
  const drawn = ({ line, band }) => band.draw(line).map(([d, width, dash]) => `<path d='${d}' stroke-width='${width}'${dash ? ` stroke-dasharray='${dash}'` : ''}/>`).join('');
  const mouth = [430, 490].map((y) => flows[0].line.find((p) => p[1] > y));
  const brook = { line: relax(through([...BROOK, ...mouth], 6), 160), wide: 12, band: { draw: (l) => [[path(l, 14), 2.6, '0 8']] } };
  return svg(
    box,
    `<defs>${sheen('g', ground, box)}</defs><g fill='none' stroke='url(#g)' stroke-linecap='round' stroke-linejoin='round'>` +
      behind('b', banks(flows[0]), water(banks(brook)) + drawn(brook)) +
      water(flows.map(banks).join('')) +
      flows.map(drawn).join('') +
      '</g>',
  );
}
