/**
 * A coiling stem with split leaves, as on the carved doors and beams of Fatimid palaces. It comes in from the
 * right. Used behind the titles and on the cards of stories too (--orn-vine), so its box, its outline and the
 * weight of its lines stay as they are.
 */
import { GOLD, gold, svg } from '../tools.mjs';
import { range } from './kit.mjs';
import { bloom, coil, growth, stemOf } from './leaves.mjs';

const [MIDDLE, OUT, FROM] = [[256, 232], 214, 40.1]; // the coil: its middle, its radius and direction at the start
const [CLOSE, TURNS] = [0.115, 1.84]; // how fast it winds in, and how far
const LEAVES = 8; // to a turn, by turns outside and inside; opposite each a tendril, or at every third a bud

const wound = coil(MIDDLE, OUT, FROM, 1, TURNS, CLOSE);
const slant = Math.hypot(1, CLOSE);
const LEAD = 0.75 * OUT * slant; // before it winds, the stem runs straight
const [a, b] = wound;
const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
const stem = [[a[0] - ((b[0] - a[0]) / l) * LEAD, a[1] - ((b[1] - a[1]) / l) * LEAD], ...wound];

const radius = (s) => OUT - (Math.max(0, s - LEAD) * CLOSE) / slant; // of the coil, some way along the stem
const turned = (s) => Math.log(OUT / radius(s)) / CLOSE;
const half = (s) => 0.02 * radius(s) * (1 - (0.4 * turned(s)) / (TURNS * 2 * Math.PI));

const step = (2 * Math.PI) / LEAVES;
const items = range(16).flatMap((i) => {
  const angle = 0.16 - 0.75 + step * i;
  const r = OUT * Math.exp(-CLOSE * Math.max(0, angle));
  const s = angle < 0 ? LEAD + angle * OUT * slant : LEAD + ((OUT - r) * slant) / CLOSE;
  const size = r * step * 1.12;
  if (angle + step * 0.9 > TURNS * 2 * Math.PI) return [];
  const side = i % 2 ? 1 : -1;
  return [[s, side, side > 0 ? 'outer' : 'inner', size, size > 90 ? 3 : 1], [s, -side, i % 3 === 1 ? 'bud' : 'tendril', size]];
});
const grown = growth(stem, items, half, { tall: [1.22, 1] });

/** `ground`: 'dark' or 'ivory', what it lies on */
export const vine = (ground) =>
  svg(
    [0, 0, 540, 530],
    `<defs>${gold('g', ground)}</defs><g fill='none' stroke='url(#g)' stroke-linejoin='round' stroke-linecap='round' stroke-width='1.3'>` +
      `<path d='${grown.leaves}${bloom(wound, 0.85)}' fill='${GOLD[ground][1]}' fill-opacity='.16'/><path d='${grown.veins}' stroke-width='.8'/><path d='${stemOf(stem, half)}${grown.lines}'/></g>`,
  );
