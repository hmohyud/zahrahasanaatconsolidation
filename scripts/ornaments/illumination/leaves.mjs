/**
 * The leaves of a manuscript as they turn: sheets of thin gold that lie over each other, so that the light gathers in the
 * fold. The open page is ruled, with a gold point where each verse ends and a rosette in its margin; no letters.
 */
import { bough, even, FINE, page, path, range, wreath } from './kit.mjs';
import { f, svg } from '../tools.mjs';

const [W, H] = [660, 520];
const FOOT = [376, 508]; // the near end of the spine
const FAR = [178, -178]; // the way from there to its other end
const LONG = 332; // the breadth of a page
const HIGH = LONG * 1.35;
/** How far each leaf has turned, from lying at the right (0) to lying at the left (1) */
const TURNS = [0, 0.006, 0.014, 0.025, 0.04, 0.06, 0.12, 0.2, 0.3, 0.41, 0.53, 0.66, 0.79, 0.9, 0.955, 0.97, 0.982, 0.99, 0.996, 1];
const OPEN = 14; // the leaf on top of those at the left
/** The leaves with a rosette: how far up the page it stands, and its size */
const ROSETTES = { 8: [0.5, 20.6], 10: [0.4, 20.6], 12: [0.62, 20.6], [OPEN]: [0.5, 25.7] };

/** A leaf as it lies in the picture: gives the place for a point of the page, s of its breadth from the spine and t of its height */
const leaf = (turn, i) => {
  const across = i / (TURNS.length - 1);
  const root = [FOOT[0] + (0.5 - across) * 32, FOOT[1] - 5.12 * Math.sin(Math.PI * across)];
  const lying = Math.abs(2 * turn - 1);
  const lines = new Map();
  /** Its bend at the height t. In the air its lower corner is ahead, for that is where a leaf is turned */
  const bend = (t) => {
    if (!lines.has(t)) {
      const now = turn + 0.09 * (1 - lying ** 2) * (0.5 - t);
      lines.set(t, even(bough({ from: root, to: -52 - 76 * now, long: LONG, bend: 50 - 106 * now, curl: 1.5 - 0.95 * lying, steps: 90 }), 2));
    }
    return lines.get(t);
  };
  return (s, t) => {
    const line = bend(Math.round(t * 200) / 200);
    const x = Math.min(0.9999, Math.max(0, s)) * (line.length - 1);
    const n = Math.floor(x);
    return [0, 1].map((k) => {
      const at = line[n][k] + (line[n + 1][k] - line[n][k]) * (x - n);
      return at + t * (FAR[k] - (at - root[k]) * 0.12); // what is farther away is smaller
    });
  };
};

export function leaves(ground) {
  const p = page(ground);
  const sheets = TURNS.map((turn, i) => {
    const at = leaf(turn, i);
    const row = (t, from = 0, to = 1) => range(41).map((k) => at(from + ((to - from) * k) / 40, t));
    const column = (s, from = 0, to = 1) => range(17).map((k) => at(s, from + ((to - from) * k) / 16));
    const strength = (1 - 0.4 * Math.abs(2 * turn - 1) ** 3) * (turn > 0.5 ? 0.9 : 1); // clearest in the air, fainter towards the words
    const line = (lines, wide, less = 1) => p.stroke(lines, 'line', wide, ` stroke-opacity='${f(strength * less)}'`);
    line([row(0), column(1), row(1)], 1.15);
    if (ROSETTES[i]) {
      const [up, r] = ROSETTES[i];
      const put = (shapes) => shapes.map((s) => s.map(([x, y]) => at(0.89 + x / LONG, up + y / HIGH)));
      line([row(0.09, 0.14, 0.78), column(0.78, 0.09, 0.91), row(0.91, 0.14, 0.78)], 0.86, 0.8);
      p.fill(put(wreath(8, 22.5, r * 0.5, { long: r * 0.62, wide: r * 0.3, foot: 1.2, tip: 0.9 })), 'leaf', 0.6);
      p.fill(put(wreath(8, 0, r * 0.2, { long: r * 0.8, wide: r * 0.4, foot: 1.1, tip: 0.8 })), 'deep', 0.95);
    }
    if (i === OPEN) {
      const rows = range(9).map((k) => 0.17 + 0.0825 * k);
      line(rows.map((t) => row(t, 0.18, 0.75)), 0.69, 0.75);
      p.beads(rows.flatMap((t, k) => [0.36, 0.62].map((s, n) => at(s + 0.13 * Math.sin(k * 2.3 + n * 4), t))), 4.14, 'deep');
    }
    return `<path d='${path([[...row(0), ...column(1).slice(1), ...row(1).reverse().slice(1)]], { off: 0.4 })}' opacity='${f(strength)}'/>`;
  });
  const [x, y] = [0, 1].map((k) => (FOOT[k] + FAR[k] / 2) * FINE);
  const light = [[0, 'leaf', 0.19], [0.5, 'wash', 0.06], [1, 'leaf', 0.11]].map(([way, tone, strength]) => `<stop offset='${way}' stop-color='${p.ink[tone]}' stop-opacity='${strength}'/>`).join('');
  const fold = `<radialGradient id='g' gradientUnits='userSpaceOnUse' cx='${x}' cy='${y}' r='${f(LONG * 1.15 * FINE)}'>${light}</radialGradient>`;
  return svg([0, 0, W, H], `<defs>${fold}</defs><g fill='url(#g)' transform='scale(${1 / FINE})'>${sheets.join('')}</g>${p.draw()}`);
}
