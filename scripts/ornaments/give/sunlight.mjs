/**
 * The light of a row of carved windows, lying on the floor of a long hall. Each window is a pointed
 * opening with a stucco grille of overlapping circles in it, as in the great mosques of Cairo, and a row
 * of round holes along its edge. One patch of light is drawn, the nearest; the others are the same one
 * further off, each smaller by the same measure towards the point where the hall's lines meet.
 */
import { bezier, f } from '../tools.mjs';
import { clamp, cut, joined, lines, shapes, trace } from './tools.mjs';

const CELL = 46;
const BAR = 5; // the stucco between two panes

const range = (n) => Array.from({ length: n }, (_, i) => i);
const arc = (x, y, r) => (t) => [x + r * Math.cos(t), y + r * Math.sin(t)];

/** Half of the opening's edge, `out` further out: up its side (0 to 1) and over the shoulder to the point (1 to 2) */
function edge(half, spring, out) {
  const w = half + out;
  const shoulder = [[w, spring], [w, spring + half * 0.72], [half * 0.3 + out * 0.6, spring + half * 0.98 + out * 0.5], [0, spring + half * 1.55 + out * 1.3]];
  return (t) => (t < 1 ? [w, spring * t] : bezier(shoulder, clamp(t - 1)));
}

/** A window `across` cells wide and `up` cells high to where it bends in. `lay` puts a point of it on the floor */
function patch({ lay, across, up }) {
  const half = (CELL * across) / 2;
  const spring = CELL * up;
  const outline = (...curves) => joined(...curves.map(([curve, a, b, n = 1]) => trace((t) => lay(curve(t)), a, b, n)));

  // where two circles overlap there is a pane, standing or lying, and one with four corners in the middle of each circle
  const h = CELL / 2;
  const [inner, outer] = [h * Math.SQRT2 - BAR / 2, h * Math.SQRT2 + BAR / 2];
  const lean = Math.acos(h / inner);
  const turn = Math.asin((h - Math.sqrt((outer ** 2 * 2 - CELL ** 2) / 4)) / outer);
  const standing = (x, y) => outline([arc(x - h, y, inner), -lean, lean], [arc(x + h, y, inner), Math.PI - lean, Math.PI + lean]);
  const lying = (x, y) => outline([arc(x, y - h, inner), Math.PI / 2 - lean, Math.PI / 2 + lean], [arc(x, y + h, inner), -Math.PI / 2 - lean, -Math.PI / 2 + lean]);
  const middle = (x, y) => outline(...range(4).map((k) => [arc(...arc(x, y, CELL)((k * Math.PI) / 2), outer), Math.PI * (1 + k / 2) + turn, Math.PI * (1 + k / 2) - turn]));
  const rim = edge(half, spring, 0);
  const profile = range(101).map((i) => rim(1 + i / 100));
  const inside = (x, y) => y < spring || (profile.find((p) => p[1] > y)?.[0] ?? 0) > Math.abs(x) + 3;
  const panes = range(up + across).flatMap((j) =>
    range(across + 1).flatMap((i) => {
      const [x, y] = [(i - (across - 1) / 2) * CELL, (j + 0.5) * CELL];
      return [[standing, x - h, y], [middle, x, y], [lying, x, y + h]].filter(([, ...at]) => inside(...at) && Math.abs(at[0]) <= half).map(([pane, ...at]) => pane(...at));
    }),
  );

  const other = ([x, y]) => [-x, y];
  const frame = outline([rim, 0, 1, 1], [rim, 1, 2, 2], [(t) => other(rim(2 - t)), 0, 1, 2], [(t) => other(rim(1 - t)), 0, 1, 1]);

  // the round holes are evenly apart, so the way along the edge is measured
  const row = edge(half, spring, 13);
  const holes = [];
  let way = 0;
  range(400).forEach((i) => {
    const [p, q] = [row(i / 200), row((i + 1) / 200)];
    way += Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (way > holes.length * 19 + 10) holes.push(q);
  });
  const hole = ([x, y]) => trace((t) => lay(arc(x, y, 5.4)(t)), 0, 2 * Math.PI, 4, true);
  return { panes, frame, holes: holes.flatMap((p) => (p[0] > 8 ? [hole(p), hole(other(p))] : [hole(p)])) };
}

/** `sill`: where the nearest light begins at the right edge, far and near; `tip`: its point; `eye`: where the hall's lines meet */
function hall({ box: [w, h], eye: [ex, ey], sill: [far, near], tip: [tx, ty], step, count, across, up, quiet }) {
  const top = CELL * (up + across * 0.775);
  const depth = (y) => 1000 / (y - ey);
  const [a, b] = [depth(near), depth(far)];
  const lean = ((a + b) / 2 - depth(ty)) / top;
  const reach = ((ex - tx) * depth(ty)) / top;
  const lay = ([x, y]) => {
    const d = (a + b) / 2 - (x * (b - a)) / (CELL * across) - y * lean;
    return [ex - (y * reach) / d, ey + 1000 / d];
  };
  const { panes, frame, holes } = patch({ lay, across, up });
  const further = (i) => {
    const k = step ** -i;
    return i ? `transform='translate(${f(ex * (1 - k))} ${f(ey * (1 - k))})scale(${k.toFixed(3)})' opacity='${(1 - i * 0.17).toFixed(2)}'` : '';
  };
  return cut(
    [0, 0, w, h],
    range(count).map((i) => `<use href='#w' ${further(i)}/>`).join('') + (quiet ? `<path d='M0 0h${w}v${h}H0Z' fill='url(#q)'/>` : ''),
    (quiet ? "<linearGradient id='q'><stop offset='.12'/><stop offset='.85' stop-opacity='.4'/></linearGradient>" : '') +
      `<clipPath id='o'>${lines([frame])}</clipPath><g id='w'><g clip-path='url(#o)'>${shapes(panes, 0.9, '#3a3a3a', 0, '#d0d0d0')}</g>${lines([frame], 0.9, '#b5b5b5')}${shapes(holes, 0.9, '#3a3a3a', 0, '#d0d0d0')}</g>`,
  );
}

export const sunlight = () => hall({ box: [760, 720], eye: [830, -430], sill: [452, 632], tip: [96, 612], step: 1.335, count: 4, across: 5, up: 6 });
/** Beside a tablet's title, and gone before the words begin */
export const sunlightMid = () => hall({ box: [336, 300], eye: [384, -262], sill: [158, 250], tip: [44, 240], step: 1.42, count: 3, across: 3, up: 4, quiet: true });
/** Over a phone's title: the nearest light alone, and only its near side, which runs up from the corner past all words */
export const sunlightLow = () => hall({ box: [416, 124], eye: [440, -130], sill: [-30, 98], tip: [70, -50], step: 1.42, count: 1, across: 4, up: 7 });
