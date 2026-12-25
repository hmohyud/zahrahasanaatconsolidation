/**
 * A headpiece over the left two thirds of a section: a panel of gold with the interlace left free in it, as the
 * illuminators did, and a fringe of finials under it. Towards its open end the gold wears off, the straps go on as
 * lines, let go of each other and roll up into scrolls; the lower rule turns into a leaf that dips to the heading.
 */
import { arc, bent, bough, coil, FINE, heading, page, palmette, path, petal, polar, range, weave, wing } from './kit.mjs';
import { f, svg } from '../tools.mjs';

const [W, H] = [1000, 230];
const [Y, FOOT] = [57, 113]; // the line through the middle of the band, and its lower rule
const [R, r] = [38, 13]; // its large and small roundels
const STEP = 2 * Math.SQRT2 * (R + r);
const LARGE = range(5).map((i) => 6 + i * STEP);

/** One of the two straps: over a large roundel, across, under a small one, across, and so on */
const strap = (side) => {
  const all = LARGE.flatMap((x, i) => (i < LARGE.length - 1 ? [[x, R], [x + STEP / 2, r]] : [[x, R]]));
  return all.flatMap(([x, size], i) => arc([x, Y], size, (i % 2 ? side : -side) * 135, (i % 2 ? side : -side) * 45));
};
/** A half-palmette that leaves a line at its point i, to the right of it (1) or to the left (-1): along it first, then away */
const leafAt = (line, i, side, long, lobes = 5) => {
  const a = heading(line, i);
  return wing({ spine: bough({ from: polar(4.6, a + side * 90, line[i]), to: a + side * 5, long, bend: side * 34, flick: side * 118, steps: 60 }), lobes, deep: 0.25, tip: 0.46, side: -side });
};
/** One in which a line that rolls up ends */
const lastLeaf = (line, turn, r0, lobes) => wing({ spine: coil({ from: line[line.length - 1], to: heading(line), turn, r0, r1: r0 * 0.3 }), lobes, deep: 0.23, tip: 0.5, side: Math.sign(turn), blade: 0.04 });

export function headpiece(ground) {
  const p = page(ground);
  const at = [LARGE[4] + Math.SQRT2 * R, Y];
  const down = bent(at, [[694, 94], [704, 172], [764, 172]]);
  const big = coil({ from: down[down.length - 1], to: 0, turn: -318, r0: 60, r1: 40 });
  const up = coil({ from: at, to: -45, turn: 47, r0: 112 });
  const run = bough({ from: up[up.length - 1], to: 2, long: 142, bend: -2, steps: 71 });
  const small = coil({ from: run[71], to: 0, turn: 330, r0: 41, r1: 25 });
  const rule = [[-10, FOOT], [600, FOOT], ...coil({ from: [600, FOOT], to: 0, turn: 52, r0: 74 }).slice(1)];
  const thin = (from) => (t) => (t < from ? 3 : 3 - 1.9 * ((t - from) / (1 - from)));
  const straps = [
    { pts: [...strap(1), ...down.slice(1), ...big.slice(1)], half: thin(0.7) },
    { pts: [...strap(-1), ...up.slice(1), ...run.slice(1), ...small.slice(1)], half: thin(0.7) },
    { pts: rule, half: thin(0.9) },
  ];
  const { edges, middles } = weave(straps, { gap: 1.3, beads: 1 });

  // the palmettes in the roundels and over and under the small ones
  const inner = palmette({ from: [0, 21], to: -90, n: 7, long: 46, wide: 9.5, open: 84, drop: 0.56, curl: 40, foot: 0.1 });
  const between = palmette({ from: [STEP / 2, -r - 6], to: -90, n: 5, long: 30, wide: 8.5, open: 86, drop: 0.24, curl: 66 });
  const defs = [['a', inner], ['b', between]].map(([id, shapes]) => `<path id='${id}' d='${path(shapes)}'/>`).join('');
  const uses = (look) => LARGE.map((x, i) => `<use href='#a' x='${f(x * FINE)}' y='${Y * FINE}' ${look(i)}/>` + (i < 4 ? [1, -1].map((s) => `<use href='#b' transform='translate(${f(x * FINE)} ${Y * FINE})scale(1 ${s})' ${look(i + 0.5)}/>`).join('') : '')).join('');
  const free = [strap(1), strap(-1)].map((l) => [...l, at]);
  const rect = (fill, more = '') => `<rect width='760' height='${FOOT}' fill='${fill}'${more}/>`;
  const mask = `<mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='760' height='${FOOT}'>${rect('url(#g)')}<g transform='scale(${1 / FINE})'><path d='${path(free, { open: true })}' fill='none' stroke='#000' stroke-width='${7.4 * FINE}'/>${uses(() => '')}</g></mask>`;
  const fade = `<linearGradient id='g'><stop offset='.34' stop-color='#fff'/><stop offset='.9' stop-color='#fff' stop-opacity='0'/></linearGradient>`;
  const dots = `<pattern id='d' width='5' height='5' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'><circle cx='2' cy='2' r='.62' fill='${p.ink.line}' fill-opacity='.55'/></pattern>`;

  // the leaves
  const leaves = [
    lastLeaf(rule, -34, 190, 6),
    leafAt(big, 4, 1, 116, 7), leafAt(big, 34, 1, 60, 5), lastLeaf(big, -215, 40, 6),
    leafAt(up, 9, 1, 88, 6), leafAt(small, 12, -1, 86, 6), leafAt(small, 44, -1, 56, 5), lastLeaf(small, 215, 26, 5),
  ];
  leaves.forEach((l) => p.wing(l, { strength: 0.48, wide: 0.95 }));
  range(5).forEach((i) => p.beads([polar(12 + i * 11 - i * i * 0.6, 24 + i * 9, [953, 75])], 3.4 - i * 0.58));
  p.stroke(middles.flat(), 'wash', 3.2, ` stroke-opacity='.35'`);
  p.stroke(edges.flat(), 'line', 0.95);

  // the fringe
  const tips = range(24).map((i) => 6 + (i * STEP) / 6);
  tips.forEach((x, i) => {
    const long = (i % 2 ? 9 : 22) * (1 - 0.5 * (x / at[0]) ** 2);
    const y = FOOT + 4;
    p.stroke([[[x, y], [x, y + long]]], 'line', 0.8);
    if (i % 2) return p.beads([[x, y + long + 3]], 2.6);
    p.leaf([petal({ from: [x, y + long], to: 90, long: 11, wide: 5, foot: 0.8, tip: 1 })], { away: 0, strength: 0.75 });
    p.beads([[x, y + long + 15]], 2);
    p.beads([[x, y + long + 20]], 1.3);
  });
  return svg([0, 0, W, H], `<defs>${defs}${fade}${dots}${mask}</defs><g mask='url(#m)'>${rect(p.ink.leaf, ` fill-opacity='${f(0.42 * p.ink.thick)}'`)}${rect('url(#d)')}</g><g transform='scale(${1 / FINE})' stroke='${p.ink.line}' stroke-width='3.6' fill='${p.ink.leaf}'>${uses((i) => `fill-opacity='${f(Math.max(0, (i - 1.5) * 0.2))}'`)}</g>${p.draw()}`);
}
