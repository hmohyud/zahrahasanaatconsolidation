/**
 * The vine of the stories (learning/vine.mjs) for a strip as narrow as a thumb: the list of stories on a phone. The same
 * coil with the same split leaves and the same bloom in its middle, but fewer of them, and lines that are still one
 * pixel wide when it is shown at a quarter of the other's size.
 */
import { GOLD, gold, svg } from '../tools.mjs';
import { range } from './kit.mjs';
import { bloom, coil, growth, stemOf } from './leaves.mjs';

export function vineSmall({ box = [0, 0, 176, 236], middle = [84, 112], out = 63, from = 48, close = 0.14, turns = 1.52, leaves = 6, k = 1.2, weight = 2.3 } = {}) {
  const wound = coil(middle, out, from, 1, turns, close);
  const slant = Math.hypot(1, close);
  const lead = 1.6 * out * slant;
  const [a, b] = wound; const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const stem = [[a[0] - ((b[0] - a[0]) / l) * lead, a[1] - ((b[1] - a[1]) / l) * lead], ...wound];
  const radius = (s) => out - (Math.max(0, s - lead) * close) / slant;
  const half = (s) => 0.032 * radius(s);
  const step = (2 * Math.PI) / leaves;
  const items = range(12).flatMap((i) => {
    const angle = 0.1 - step + step * i;
    const r = out * Math.exp(-close * Math.max(0, angle));
    const s = angle < 0 ? lead + angle * out * slant : lead + ((out - r) * slant) / close;
    if (angle > 2 * Math.PI) return [];
    const inside = i % 2 === 0;
    return [[s, inside ? -1 : 1, inside ? 'inner' : 'outer', r * step * (angle > 2 * Math.PI ? 0.8 : k) * (inside ? 0.82 : 1.06), 0], ...(i % 2 && angle < 5 ? [[s + r * step * 0.1, -1, 'tendril', r * step * 0.9]] : [])];
  });
  const grown = growth(stem, items, half, { tall: [1.3, 1.1] });
  return svg(box, `<defs>${gold('g', 'dark')}</defs><g fill='none' stroke='url(#g)' stroke-linejoin='round' stroke-linecap='round' stroke-width='${weight}'><path d='${grown.leaves}${bloom(wound, 0.62)}' fill='${GOLD.dark[1]}' fill-opacity='.3'/><path d='${stemOf(stem, half)}${grown.lines}'/></g>`);
}
