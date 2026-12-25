/**
 * The night sky turning round the one star that stands still. Every other star has gone the same part of
 * its circle, against the clock as in the north, and has drawn its line behind it.
 */
import { svg, at, line } from '../tools.mjs';
import { round } from './pens.mjs';

/** Numbers that look like chance and are the same every time */
const chance = (seed) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
/** A star of eight points, every second one shorter */
const star = (size, turn, [x, y]) => line(Array.from({ length: 16 }, (_, i) => at(size * (i % 2 ? 0.24 : i % 4 ? 0.62 : 1), turn + i * 22.5, x, y)), true);

/** `still`: where the still star stands; `turned`: how far the others have gone, in degrees; `radii`: from, to, how many;
 *  `faint`: how far from the still star the others begin to grow faint, and where the last are gone */
export function nightSky({ box, still, turned, radii: [from, to, count], seed, faint }) {
  const next = chance(seed);
  const [trails, stars, rings] = [[], [], []];
  const inside = ([x, y]) => x > box[0] - 4 && x < box[0] + box[2] + 4 && y > box[1] - 4 && y < box[1] + box[3] + 4;
  for (let i = 0; i < count; i++) {
    const r = from + (to - from) * ((i + next() * 0.7) / count) ** 1.12;
    const angle = i * 137.5 + next() * 60; // the golden angle spreads them evenly
    const bright = next();
    const on = (deg, out = 0) => at(r + out, deg, ...still);
    if (![0, 0.5, 1].some((k) => inside(on(angle + turned * k)))) continue;
    // the line swells from its beginning to the star
    const [thin, thick] = [0.2, 0.35 + 0.75 * bright ** 2.4];
    const p = (deg, out) => on(deg, out).map((v) => +v.toFixed(2)).join(' ');
    const arc = (sweep, deg, out) => `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweep} ${p(deg, out)}`;
    trails.push(`M${p(angle + turned, thin)}${arc(0, angle, thick)}L${p(angle, -thick)}${arc(1, angle + turned, -thin)}z`);
    if (bright > 0.86) stars.push(star(8.5, angle, on(angle)));
    else {
      const size = 1.1 + 1.9 * bright ** 1.6;
      stars.push(round(on(angle), size));
      if (bright > 0.7) rings.push(round(on(angle), size + 2.6));
    }
  }
  const rays = Array.from({ length: 16 }, (_, i) => line([at(i % 2 ? 17 : 21, i * 22.5, ...still), at(i % 2 ? 22 : i % 4 ? 31 : 44, i * 22.5, ...still)])).join('');
  const [cx, cy] = still;
  const inFade = (sky) => (faint ? `<radialGradient id='g' gradientUnits='userSpaceOnUse' cx='${cx}' cy='${cy}' r='${faint[1]}'><stop offset='${faint[0] / faint[1]}' stop-color='#fff'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient><mask id='m' maskUnits='userSpaceOnUse' x='${box[0]}' y='${box[1]}' width='${box[2]}' height='${box[3]}'><rect width='${box[2]}' height='${box[3]}' fill='url(#g)'/></mask><g mask='url(#m)'>${sky}</g>` : sky);
  return svg(
    box,
    // two paths: they run round in opposite directions, so that in one a star would be cut open where its trail ends
    inFade(`<path d='${trails.join('')}'/><path d='${stars.join('')}${star(15, -90, still)}'/><path fill='none' stroke='#000' stroke-width='.8' stroke-linecap='round' d='${rings.join('')}${rays}'/>`),
  );
}
