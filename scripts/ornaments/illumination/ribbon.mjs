/**
 * A ribbon of twelve gold threads, plaited out of three strands of four. It comes in from the window's edge, loosens
 * until the threads lie side by side behind the heading, and then lets them go: every thread its own way, to its own curl.
 */
import { bent, coil, even, heading, page, petal, polar, range, wear, weave, worn } from './kit.mjs';
import { svg } from '../tools.mjs';

/**
 * The wide one, and one of its own for a phone. `y` is the height of the heading, `still` where the plait has come to
 * rest, `part` where the threads leave each other, `gap` the room between two; `ends` says for each thread, from the
 * top one down, where its curl begins, its direction there, how it turns and how wide the curl is; `veil` how strong
 * the gold is along the way.
 */
const WIDE = {
  size: [1440, 230], y: 150, still: 640, part: 880, gap: 5.6, swing: 37, turns: 5, veil: [[220, 1], [350, 0.45], [520, 0.2], [930, 0.2], [1085, 0.45], [1190, 1]],
  ends: [
    [1006, 94, -30, -470, 36], [1086, 72, -30, -480, 42], [1180, 60, -26, -480, 45], [1278, 64, -21, -480, 44],
    [1368, 84, -14, -480, 40], [1460, 98, -8], [1460, 122, -4], [1460, 146, 0],
    [1398, 163, 2, 470, 24], [1332, 172, 4, 470, 22], [1264, 177, 4, 470, 19], [1198, 179, 3, 470, 16],
  ],
};
const SMALL = {
  size: [960, 160], y: 88, still: 170, part: 184, gap: 4.4, swing: 31, turns: 2, veil: [[400, 1], [940, 0]],
  ends: [
    [232, 48, -26, -470, 18], [268, 40, -30, -480, 23], [312, 38, -26, -480, 24], [354, 52, -18, -480, 20],
    [960, 40, 0], [960, 62, 0], [960, 91, 0], [960, 118, 0],
    [366, 114, 8, 470, 13], [334, 121, 12, 470, 13], [300, 126, 14, 470, 12], [266, 126, 14, 470, 10],
  ],
};

export function ribbon(ground, of = WIDE) {
  const { size: [W, H], y: Y, still, part, gap, swing, turns, veil, ends } = of;
  const p = page(ground);
  const rest = (4 * gap) / Math.sin((2 * Math.PI) / 3); // how far the strands swing when they lie side by side
  const at = (x, k) => {
    const u = Math.min(1, Math.max(0, x / still));
    const turn = turns * Math.PI * (x < 0 ? (1.5 * x) / still : 1 - (1 - u) ** 1.5);
    return Y + (swing + (rest - swing) * u) * Math.sin(turn + (2 * Math.PI * k) / 3);
  };
  const xs = range(481).map((i) => -20 + (i / 480) * (part + 20));
  const { edges, threads, middles } = weave(range(3).map((k) => ({ pts: xs.map((x) => [x, at(x, k)]), half: 1.5 * gap })), { gap: 2.2, threads: [-1 / 3, 1 / 3] });
  const under = page(ground);
  under.stroke(middles.flat(), 'wash', 3 * gap, ` stroke-opacity='.34'`);
  p.stroke([...edges, ...threads].flat(), 'line', 1.05);

  // a drop and a bead in every dip along the plait's edges
  for (const side of [1, -1]) {
    const rim = xs.map((x) => Math.max(...range(3).map((k) => side * (at(x, k) - Y))));
    rim.forEach((v, i) => {
      if (!(xs[i] > 4 && xs[i] < still * 0.8 && v < rim[i - 1] && v <= rim[i + 1])) return;
      const k = 1 - 0.55 * (xs[i] / still);
      const y = Y + side * (v + 1.5 * gap + 6);
      p.leaf([petal({ from: [xs[i], y], to: side * 90, long: 14 * k, wide: 6.4 * k, foot: 0.8, tip: 1 })], { away: 0, strength: 0.8 });
      p.beads([[xs[i], y + side * 19 * k]], 2.4 * k);
      p.beads([[xs[i], y + side * 24.5 * k]], 1.6 * k);
    });
  }

  // the threads, each with a leaf where its curl begins and a bead in it
  ends.forEach(([x, y, to, turn, r], k) => {
    const from = [part, Y + (k - 5.5) * gap];
    const far = x - part;
    const way = bent(from, [[part + far * 0.42, from[1]], polar(-far * 0.4, to, [x, y]), [x, y]]);
    if (!turn) return p.stroke([way], 'line', 1.05);
    const line = even([...way, ...coil({ from: [x, y], to, turn, r0: r, r1: 3 }).slice(1)], 1);
    p.stroke([line], 'line', 1.05);
    p.beads([line[line.length - 1]], r * 0.11);
    // the leaf leaves the thread a little before the curl, on its outer side
    const i = even(way, 1).length - Math.round(r * 0.35);
    const [side, on] = [-Math.sign(turn), heading(line, i)];
    p.leaf([petal({ from: polar(1.5, on + side * 90, line[i]), to: on + side * 22, long: r * 0.8, wide: r * 0.24, bend: side * -34, foot: 0.9, tip: 1 })], { away: 0, strength: 0.75 });
  });
  const defs = wear('v', [W, H], [0, 0], [W, 0], ...veil.map(([x, k]) => [x / W, k])) + wear('u', [W, H], [0, 0], [still, 0], [0.5, 1], [1, 0]);
  return svg([0, 0, W, H], `<defs>${defs}</defs>${worn('v', worn('u', under.draw()) + p.draw())}`);
}

/** The one for a phone; four of its threads run on, for the width of a tablet */
export const ribbonSmall = (ground) => ribbon(ground, SMALL);
