/**
 * A palmette tree in the margin. Two stems part and cross again, a bud in every cell between them and half-palmettes
 * around it; the whole tree grows out of the ruled line down the page's side (the left edge of this drawing) and
 * leans over towards the heading. Its golden ground wears off on the way, and beads lead from its tip to the words.
 */
import { along, bent, bough, contour, heading, page, palmette, petal, polar, range, wear, weave, wing, worn } from './kit.mjs';
import { svg } from '../tools.mjs';

const CELLS = [120, 103, 87, 72, 58, 46];

export function tree(ground) {
  const [W, H] = [580, 480];
  // drawn upright, s up the tree and v to its right, then bent
  const spine = bough({ from: [108, 394], to: -92, long: 540, bend: 92, curl: 0.84, steps: 270 });
  const put = along(spine);
  const bend = (shapes) => shapes.map((q) => q.map(put));
  const knots = CELLS.reduce((l, c) => [...l, l[l.length - 1] + c], [0]);
  const top = knots[CELLS.length];
  const cell = (s) => Math.min(CELLS.length - 1, Math.max(0, knots.findLastIndex((n) => s >= n)));

  // the stems: how far apart they stand at s, and which of them is on the right; one comes out of the ruled line, the
  // other is a root that rolls up
  const wide = (s) => 0.33 * CELLS[cell(s)] * Math.max(0, Math.sin((Math.PI * (s - knots[cell(s)])) / CELLS[cell(s)])) ** 0.95;
  const up = range(Math.floor(top / 2) + 1).map((i) => i * 2);
  const foot = (side) => {
    const [a, b] = [put([0, 0]), put([4, side * wide(4)])];
    const down = heading([b, a], 1);
    if (side > 0) return bent(a, [polar(52, down, a), [2, H - 66], [2, H]]).reverse().slice(0, -1);
    const run = bough({ from: a, to: down, long: 118, bend: -10 - down, curl: 0.62, steps: 59 });
    return [...run, ...bough({ from: run[59], to: heading(run), long: 118, bend: -425, curl: 1.15, steps: 59 }).slice(1)].reverse().slice(0, -1);
  };
  const stems = [1, -1].map((side) => ({ pts: [...foot(side), ...up.map((s) => put([s, side * (cell(s) % 2 ? -1 : 1) * wide(s)]))], half: (t) => (side > 0 ? 2.7 - 1.3 * t : Math.min(0.9 + 7 * t, 2.7 - 1.3 * t)) }));
  const { edges, middles } = weave(stems, { gap: 1.4, beads: 1 });

  const leaves = [];
  const inner = [];
  CELLS.forEach((c, k) => {
    const s = knots[k];
    inner.push(bend(palmette({ from: [s + c * 0.27, 0], to: 0, n: k > 4 ? 3 : 5, long: c * 0.58, wide: c * 0.115, open: 40, drop: 0.32, curl: -30, foot: 0.12 })));
    for (const side of [1, -1]) {
      // the blade follows the stem from outside, then lets go of it and turns out
      const hug = range(Math.round(c * 0.2)).map((i) => 6 + i * 2).map((x) => [s + x, side * (wide(s + x) + 6.4)]);
      const free = bough({ from: hug[hug.length - 1], to: heading(hug) + side * 2, long: c * (side > 0 ? 1.02 : 0.84) * (k > 4 ? 0.72 : 1), bend: side * 14, flick: side * 128, steps: 48 });
      leaves.push(bend(wing({ spine: [...hug, ...free.slice(1)], lobes: [6, 6, 5, 4, 4, 3][k], deep: 0.2, tip: 0.46, side: -side })));
    }
  });
  const crown = bend(palmette({ from: [top + 8, 0], to: 0, n: 7, long: 48, wide: 9, open: 84, drop: 0.52, curl: 70 }));

  const trunk = stems.map((l) => l.pts.slice(-up.length, -80)).map((l) => [...l, ...[...l].reverse().map(([x, y]) => [x + 0.5, y])]);
  const rim = (away) => contour([...leaves.slice(0, 7).flat(), ...trunk], away).sort((a, b) => b.length - a.length)[0];
  const under = page(ground);
  under.panel([rim(10)], 0.16);
  under.chain([rim(6)], 5.4, 1.3, 'deep');

  const gold = page(ground);
  leaves.forEach((l) => gold.wing(l, { strength: 0.52, wide: 1 }));
  inner.forEach((l) => gold.leaf(l, { strength: 0.52, wide: 1 }));
  gold.leaf(crown, { strength: 0.52, wide: 1 });
  gold.stroke(middles.flat(), 'wash', 3, ` stroke-opacity='.4'`);
  gold.stroke(edges.flat(), 'line', 0.95);
  // a pair of leaves on the root, and a bead where the other root ends
  const root = stems[0].pts;
  const turn = heading(root, 9);
  gold.leaf([petal({ from: root[9], to: turn + 34, long: 40, wide: 10.5, bend: 46, foot: 0.9, tip: 0.8 }), petal({ from: root[9], to: turn - 40, long: 27, wide: 8, bend: -44, foot: 0.9, tip: 0.7 })], { strength: 0.5, wide: 1 });
  gold.beads([stems[1].pts[0]], 5);
  // the last beads, on the way to the heading
  const tip = put([top + 62, 0]);
  const on = bough({ from: tip, to: heading(spine) + 8, long: 60, bend: 30, steps: 60 });
  [[8, 4], [20, 3], [31, 2.3], [41, 1.7], [50, 1.2]].forEach(([i, wide]) => gold.beads([on[i]], wide));
  const [a, b] = [[60, H], put([top, 0])];
  return svg([0, 0, W, H], `<defs>${wear('u', [W, H], a, b, [0.2, 1], [0.62, 0])}</defs>${worn('u', under.draw())}${gold.draw()}`);
}
