/**
 * Stories of sewing. A branch of cotton comes in from the edge; out of its open boll the fibres are drawn and
 * spun into a thread, the thread goes through the eye of a needle, and the needle is halfway through the seam
 * between the story and what follows it.
 */
import { between, ease, flow, range } from '../../relics/tools.mjs';
import { boll, BRACT, bract, leaf, open } from './cotton.mjs';
import { limb, lines, PALE, patch, path, sheet, SMALL, ticks, way, WIDE } from './tools.mjs';

/** Two strands turned round each other: a line, cut by its own twist */
function thread(w, thick = 3) {
  const cuts = [];
  for (let d = 3; d < w.run - 1; d += 4.6) cuts.push([w.on(d - 1.5, thick * 0.6).p, w.on(d + 1.5, -thick * 0.6).p]);
  return lines([w.all], thick) + ticks(cuts, 0.9, "stroke='#000'");
}

/** From the eye at `e` to the point at `p`, thick at the eye. Between `down` and `up` (shares of its length) it is
 *  under the cloth, which is fine enough to show it. `tail`: the short end of the thread, on the far side of the eye. */
function needle(e, p, { thick, down, up, tail }) {
  const w = way(e, p);
  const L = w.run;
  const half = (d) => (thick / 2) * (d < 5 ? Math.sqrt(1 - ((5 - d) / 5) ** 2) : between(1, 0.78, ease(L * 0.1, L * 0.24, d)) * (1 - ease(L * 0.42, L * 1.06, d)) ** 0.75);
  const slot = limb(w, L * 0.024, L * 0.118, (d) => thick * 0.46 * Math.sqrt(Math.max(0, 1 - ((d - L * 0.071) / (L * 0.047)) ** 4)));
  const close = (points) => `${flow([[...points, points[0]]])}z`;
  const piece = (a, b, hole = '') =>
    path(close([w.on(a).p, ...w.side(a, b, half, 1.5), ...w.side(b, a, (d) => -half(d), 1.5)]) + hole, `fill='${PALE}' fill-rule='evenodd' stroke-width='1.1'`) +
    patch([...w.side(a, b, half), ...w.side(b, a, (d) => half(d) * between(1, 0.1, ease(L * 0.1, L * 0.2, d)))], '#d8d8d8', 0);
  // the cloth where the needle goes under it, drawn up in small folds
  const folds = (d, s) => [[0, 8, 1.2], [4.5, 12, 0.8], [9.5, 15, 0.6]].map(([back, n, line]) => lines([range(10, -n, n).map((k) => w.on(d + s * (back - n * 0.42 * Math.cos((k / n) * 1.5)), k).p)], line)).join('');
  return (
    thread(tail, 2.4) +
    piece(0, L * down + 2, close(slot)) +
    piece(L * up - 2, L) +
    path(close(limb(w, L * down, L * up, (d) => half(d) * 2 + 1)), "fill='#1a1a1a' stroke='#1a1a1a'") +
    folds(L * down, 1) +
    folds(L * up, -1)
  );
}

/** A stalk through a few points, from a to b thick */
const stalk = (a, b, ...points) => {
  const w = way(...points);
  return patch(limb(w, 0, w.run, (d) => between(a, b, d / w.run)), PALE, 1);
};
const petiole = (...points) => lines([way(...points).all], 1.8);

function onWide() {
  const stem = way([676, 180], [634, 128], [572, 92], [500, 76], [436, 74], [388, 88]);
  const cotton = open([472, 136], 60, 14, [[-0.08, 1.95], [-0.24, 2.7]]);
  const [e, p] = [[292, 308], [66, 98]];
  const slot = [between(e[0], p[0], 0.071), between(e[1], p[1], 0.071)];
  const spun = way(cotton.end, cotton.on, [396, 324], [368, 334], [338, 335], [321, 358], [340, 386], [370, 375], [373, 340], [352, 306], [322, 286], [296, 284], slot);
  return sheet(
    WIDE,
    BRACT +
      petiole([646, 140], [640, 180], [618, 222], [596, 250]) +
      leaf({ at: [596, 250], turn: 122, size: 126, droop: 0.05 }) +
      petiole([566, 90], [554, 60], [528, 42]) +
      leaf({ at: [528, 42], turn: 184, size: 92, wide: 0.55, lean: 14, droop: 0.12 }) +
      petiole([662, 160], [652, 120], [650, 82]) +
      leaf({ at: [650, 82], turn: -124, size: 66, wide: 0.8, droop: 0.06 }, true) +
      stalk(4, 3, [506, 76], [484, 88], [472, 108], [468, 138]) +
      stalk(3.4, 2.8, [602, 108], [592, 124], [589, 146]) +
      patch(limb(stem, 0, stem.run, (d) => between(9, 2, ease(0, stem.run, d) ** 0.7)), PALE) +
      cotton.art +
      thread(spun) +
      needle(e, p, { thick: 11, down: 0.3, up: 0.45, tail: way(slot, [262, 300], [250, 318], [254, 340], [240, 356]) }) +
      boll({ at: [588, 164], turn: 96, size: 40 }) +
      bract({ at: [590, 146], turn: 60, size: 36 }) +
      bract({ at: [590, 146], turn: 124, size: 36 }) +
      leaf({ at: [388, 88], turn: 158, size: 48, droop: 0.1 }, true),
    { sheen: [[0, 1], [0.3, 2], [0.46, 0], [0.62, 2], [0.84, 1], [1, 2]] },
  );
}

export const wide = onWide();
/** On a phone: the needle above the heading that follows, the thread in the margin beside it */
function onSmall() {
  const stem = way([322, 62], [300, 32], [262, 14], [226, 13], [196, 25]);
  const cotton = open([258, 34], 30, 12, [[-0.05, 1.95], [-0.2, 2.6]], 13);
  const [e, p] = [[210, 136], [58, 22]];
  const slot = [between(e[0], p[0], 0.071), between(e[1], p[1], 0.071)];
  const spun = way(cotton.end, cotton.on, [241, 128], [237, 150], [246, 170], [264, 168], [264, 150], [244, 134], [222, 122], [205, 121], slot);
  return sheet(
    SMALL,
    BRACT +
      petiole([310, 44], [306, 80], [298, 112]) +
      leaf({ at: [298, 112], turn: 112, size: 58, droop: 0.05 }, true) +
      stalk(2.8, 2.2, [276, 19], [264, 24], [258, 34]) +
      patch(limb(stem, 0, stem.run, (d) => between(6, 1.6, ease(0, stem.run, d) ** 0.7)), PALE) +
      cotton.art +
      thread(spun, 2.2) +
      needle(e, p, { thick: 8, down: 0.22, up: 0.4, tail: way(slot, [190, 128], [184, 137], [188, 146]) }) +
      leaf({ at: [196, 25], turn: 164, size: 34, droop: 0.1 }, true),
    { weight: 1.1 },
  );
}
export const small = onSmall();
