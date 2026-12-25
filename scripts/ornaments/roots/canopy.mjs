/**
 * About, the quotation: "All of creation are the children of God". One tree that shelters the words. Five
 * strands run from the tip of a root to the tip of a bough and make the trunk together, each bough bears
 * leaves of its own, and the longest root comes up again at the far corner as a young shoot.
 */
import { f, svg } from '../tools.mjs';
import { add, along, beside, clamp, curves, degrees, dice, grown, lay, len, mix, normal, range, sheet, smooth, sub, through, toward } from './tools.mjs';
import { blossom, BUD, CUP, FRUITS, LEAVES, PETAL, reach } from './leaves.mjs';

const LINE = 1.3;
const DOWN = 90;
/** So much of the way from one direction towards the ground */
const droop = (turn, share) => (((DOWN - turn + 540) % 360) - 180) * share;
const tip = (line) => line[line.length - 1];

/**
 * A plant on a sheet. `wood` holds its strands: a line of points with their widths, and how near each point is (z), so
 * that a strand passes over or under another. `words` are places that stay empty.
 */
function plant({ box, wood, words = [], seed }) {
  const room = sheet(box);
  const near = sheet(box, 1); // where a leaf lies over the wood, with a little air around it
  const leaves = sheet(box, 1); // and without it, for the twigs
  for (const [x, y, w, h] of words) room.take([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  for (const line of Object.values(wood)) room.take([...beside(line, 0.5, 1), ...beside(line, -0.5, -1).reverse()]);
  const roll = dice(seed);
  const drawn = { outline: [], shade: [], fine: [], dots: [], twigs: [] };

  const put = (piece, where) => {
    for (const poly of reach(piece, where)) {
      room.take(grown(poly, 1.6));
      near.take(grown(poly, 1.5));
      leaves.take(poly);
    }
    drawn.outline.push(...lay(piece.outline, where));
    if (piece.shade) drawn.shade.push(...lay(piece.shade, where));
    drawn.fine.push(...lay(piece.fine, where));
    if (piece.dots) drawn.dots.push(...piece.dots.map(([x, y]) => [where.at[0] + x * where.size, where.at[1] + y * where.size]));
  };
  /** A piece where it fits: turned a little, or a little smaller, if the first place is taken */
  const grow = (piece, where, give = 26) => {
    for (const smaller of [1, 0.88, 0.78]) {
      for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) {
        const w = { ...where, size: where.size * smaller, turn: where.turn + turn * give };
        if (reach(piece, w).every((poly) => room.free(poly.slice(1)))) {
          put(piece, w);
          return true;
        }
      }
    }
    return false;
  };
  /** A twig, `t` (0 to 1) of the way along a bough: `side` 1 is to the right of the way it grows, -1 to the left */
  const twig = (name, t, side, length, { lean = 46, curl = -30 } = {}) => {
    const { p, d, w, z } = along(wood[name].bough, t);
    const [a, b] = [degrees(d) + side * lean, side * curl];
    let q = add(p, normal(d), side * w * 0.3);
    const pts = [q];
    for (let i = 0; i < 12; i++) pts.push((q = add(q, toward(a + (b * i) / 11), length / 12)));
    const line = through(pts);
    drawn.twigs.push({ line, z, name });
    return line;
  };
  /** Leaves along a twig, one side and then the other, and one at its end */
  const leafy = (line, kind, size, n, { open = 48, bend = 16, pairs = false, from = 0.3, last = true } = {}) => {
    const end = tip(line);
    if (last) grow(LEAVES[kind], { at: end.p, size, turn: degrees(end.d), bend: roll(-bend, bend) }, 14);
    for (let i = n - 1; i >= 0; i--) {
      const { p, d } = along(line, mix(from, 0.94, n === 1 ? 0.5 : i / (n - 1)));
      for (const side of pairs ? [1, -1] : [i % 2 ? 1 : -1]) grow(LEAVES[kind], { at: p, size: size * roll(0.86, 1), turn: degrees(d) + side * open, bend: -side * bend, flip: side < 0 });
    }
  };
  /** Leaves from one point at the end of a twig, spread like fingers and hanging a little */
  const spread = (line, kind, size, angles) => {
    const { p, d } = tip(line);
    for (const a of angles) grow(LEAVES[kind], { at: p, size: size * (1 - Math.abs(a) / 700) * roll(0.9, 1.04), turn: degrees(d) + a, bend: droop(degrees(d) + a, 0.24), flip: a < 0 }, 18);
  };
  const hang = (at, kind, size, turn = DOWN) => grow(FRUITS[kind], { at, size, turn }, 20);
  /** A sprig of almond. `what` it bears, in order: o blossom, O one turned away, c cup, b bud, l leaf */
  const sprig = (name, t, side, length, what, { lean = 40, curl = -20, size = 15 } = {}) => {
    const line = twig(name, t, side, length, { lean, curl });
    const grew = [...what].map((kind, i) => {
      const last = i === what.length - 1;
      const { p, d } = last ? tip(line) : along(line, mix(0.34, 0.92, i / (what.length - 1)));
      const turn = degrees(d) + (last ? 0 : (i % 2 ? 1 : -1) * side * 58);
      if (kind === 'l') return grow(LEAVES.almond, { at: p, size: size * 1.6, turn, bend: droop(turn, 0.12) });
      if (kind === 'b') return grow(BUD, { at: p, size, turn });
      if (kind === 'c') return grow(CUP, { at: p, size: size * 1.15, turn });
      const at = add(p, toward(turn), size * (last ? 0.9 : 1.25));
      const open = grow(blossom(kind === 'o' ? 1 : 0.62), { at, size, turn: kind === 'o' ? roll(0, 72) : turn + 90 });
      if (open && !last) drawn.twigs.push({ line: range(8).map((j) => ({ p: add(p, sub(at, p), j / 7) })), z: 2 });
      return open;
    });
    // no twig ends bare: if there was no room for the last piece, it ends at the one before
    const ends = grew.lastIndexOf(true);
    if (ends < 0) drawn.twigs.pop();
    else if (ends < what.length - 1) line.splice(line.findIndex((q) => q.s > tip(line).s * mix(0.34, 0.92, ends / (what.length - 1))) + 1);
  };
  const petals = (list) => list.forEach(([x, y, size, turn, bend]) => put(PETAL, { at: [x, y], size, turn, bend }));
  /** The end of a root come up as a shoot: its leaves in pairs, one at the top */
  const shoot = (name, size) => {
    const line = through(wood[name].filter((q, i) => i % 6 === 0 && q.s < 100).map((q) => q.p).reverse());
    grow(LEAVES.orange, { at: tip(line).p, size, turn: degrees(tip(line).d), bend: 14 });
    for (const [t, side] of [[0.86, 1], [0.76, -1], [0.56, 1], [0.44, -1]]) {
      const { p, d } = along(line, t);
      grow(LEAVES.orange, { at: add(p, normal(d), side * 2.6), size: size * 0.94, turn: degrees(d) + side * 52, bend: side * 18, flip: side < 0 });
    }
  };

  const picture = () => {
    const [edges, grain, washes] = [[], [], []];
    /** The parts of a line that nothing nearer covers, with a little air at each crossing */
    const seen = (pts, self, { least = 8, over = near } = {}) => {
      const runs = [[]];
      for (const { p, z } of pts) {
        const hidden = !over.free([p]) || Object.entries(wood).some(([name, line]) => name !== self && line.some((q) => q.z > z && len(sub(p, q.p)) < q.w / 2 + 2.2));
        if (hidden) runs.push([]);
        else runs[runs.length - 1].push(p);
      }
      return runs.filter((r) => r.length > least).map((r) => smooth(r, 0.15));
    };
    for (const [name, line] of Object.entries(wood)) {
      const at = (share, inwards, part) => seen(line.filter((q) => part(q.w)).map((q) => ({ z: q.z, p: add(q.p, normal(q.d), share * q.w - Math.sign(share) * inwards) })), name);
      // a strand is as wide as its two edges together; where they meet, one is enough
      edges.push(...at(0.5, LINE / 2, (w) => w >= LINE), ...at(-0.5, LINE / 2, (w) => w >= LINE));
      for (const half of [line.slice(0, line.length >> 1), line.slice(line.length >> 1)]) edges.push(...seen(half.filter((q) => q.w < LINE + 0.1), name, { least: 2 }));
      for (const [share, least] of [[0.22, 12], [-0.02, 17], [-0.27, 9]]) grain.push(...at(share, 0, (w) => w > least));
      washes.push(`<path d='${curves([smooth([...beside(line, 0.5), ...beside(line, -0.5).reverse(), beside(line, 0.5)[0]], 0.4, true)])}'/>`);
    }
    const stems = drawn.twigs.flatMap(({ line, z, name }) => {
      // a twig ends at its last leaf, and begins at the edge of the bough
      const end = line.findLastIndex(({ p: [x, y] }) => !near.free([[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 6], [x - 6, y + 6]]));
      const out = line.slice(0, end + 1).filter(({ p }) => !name || !wood[name].some((q) => len(sub(p, q.p)) < q.w / 2 + 0.6));
      return seen(out.map(({ p }) => ({ p, z })), name, { least: 1, over: leaves });
    });
    return (
      `<g fill='none' stroke='#000' stroke-width='${LINE}' stroke-linecap='round' stroke-linejoin='round'><g opacity='.1' stroke='none' fill='#000'>${washes.join('')}</g>` +
      `<path d='${curves(edges)}'/><path d='${curves(grain)}' stroke-width='.75' opacity='.7'/><path d='${curves(stems)}' stroke-width='1.2'/>` +
      `<path d='${curves(drawn.shade)}' stroke='none' fill='#000' fill-opacity='.12'/><path d='${curves(drawn.outline)}' fill='#000' fill-opacity='.1' stroke-width='1.2'/><path d='${curves(drawn.fine)}' stroke-width='.7'/>` +
      `<path d='${drawn.dots.map(([x, y]) => `M${f(x)} ${f(y)}h0`).join('')}' stroke-width='1.5'/></g>`
    );
  };
  return { wood, twig, leafy, spread, hang, sprig, shoot, petals, grow, picture };
}

/* ---- the whole tree: x is 0 over the middle of the words, y is 0 at the section's foot ---- */

/** The trunk turns like a rope: where a strand is at a height, seen from the front, and how near */
const trunk = (h, phase) => {
  const a = ((h / 400) * 360 + phase) * (Math.PI / 180);
  const r = 28 + 22 * Math.exp(-h / 24) + 12 * clamp((h - 190) / 70) ** 2;
  return { x: -545 + 10 * Math.sin(h / 95) + r * Math.cos(a), z: Math.sin(a) };
};
/** Each: the way it lies in the trunk, its root from the tip on, between which heights and how wide it runs in the trunk, its bough */
const STRANDS = {
  right: { phase: 180, root: [[-770, 0, 1], [-704, -5, 8], [-638, -15, 18]], from: 48, to: 190, w: 31, bough: [[-506, -262, 30], [-462, -352, 27], [-392, -430, 23], [-300, -486, 20], [-190, -519, 17], [-70, -532, 14], [60, -528, 11.5], [190, -511, 9], [310, -480, 7], [414, -432, 5], [492, -366, 3.2], [532, -292, 1]] },
  left: { phase: -40, root: [[470, -96, 1], [462, -70, 1.8], [466, -40, 2.2], [452, -14, 2.4], [404, -5, 2.4], [300, -8, 2.4], [180, -3, 2.6], [50, -7, 3], [-90, -2, 4], [-210, -6, 5.5], [-320, -2, 8.5], [-410, -8, 14], [-476, -22, 24]], from: 56, to: 176, w: 30, bough: [[-582, -258, 27], [-638, -318, 23], [-704, -372, 18.5], [-766, -434, 13], [-806, -506, 7], [-822, -560, 1]] },
  top: { phase: 108, root: [[-668, 8, 6], [-624, -4, 15]], from: 48, to: 206, w: 26, bough: [[-536, -300, 23], [-534, -384, 18], [-508, -458, 13], [-458, -516, 8], [-392, -548, 4], [-336, -556, 1]] },
  high: { phase: 36, root: [[-420, 12, 7], [-462, -4, 15]], from: 48, to: 184, w: 26, bough: [[-566, -248, 24], [-600, -332, 19], [-622, -416, 13], [-622, -492, 7], [-606, -552, 1]] },
  low: { phase: 252, root: [[-566, 16, 18]], from: 40, to: 146, w: 23, bough: [[-502, -204, 19], [-452, -236, 14], [-398, -238, 10], [-354, -210, 6.5], [-336, -166, 3.6], [-344, -126, 1]], short: [[-505, -207, 17], [-476, -234, 12], [-408, -242, 7.5], [-345, -222, 4], [-326, -188, 1]] },
};
/** The strands as lines. `fit` moves the whole for a narrower window, with short boughs where there is one */
const strandsAt = (fit) =>
  Object.fromEntries(
    Object.entries(STRANDS).map(([name, { phase, root, from, to, w, bough, short = bough }]) => {
      const inTrunk = range(5).map((i) => mix(from, to, i / 4)).map((h) => [trunk(h, phase).x, -h, w]);
      const line = through(fit ? [...root, ...inTrunk, ...short].map(fit) : [...root, ...inTrunk, ...bough]);
      // in the trunk it is as near as it turns, outside as near as it was when it left it
      for (const q of line) q.z = trunk(clamp(-q.p[1], from, to), phase).z;
      const first = line.find((q) => q.p[0] < -300 && q.p[1] <= -to).s;
      line.bough = line.filter((q) => q.s >= first).map((q) => ({ ...q, s: q.s - first }));
      return [name, line];
    }),
  );

function tree({ box, words, fit }) {
  const { wood, twig, leafy, spread, hang, sprig, shoot, petals, grow, picture } = plant({ box, words, wood: strandsAt(fit), seed: 11 });
  // fig: few leaves, the largest, at the outer edge
  for (const [t, side, l] of [[0.05, -1, 46], [0.31, -1, 52], [0.48, 1, 44], [0.56, -1, 50], [0.74, 1, 36], [0.8, -1, 44]]) {
    const line = twig('left', t, side, l, { lean: 56 });
    if (side < 0) hang(along(line, 0.5).p, 'fig', 28);
    leafy(line, 'fig', 62, 1, { open: 74, bend: 10, from: 0.4 });
  }
  leafy(wood.left.bough.slice(-20), 'fig', 56, 1, { open: 70 });
  // mango: long leaves in a sheaf, a fruit below them
  for (const [t, side, l] of [[0.5, -1, 34], [0.34, 1, 24], [0.76, -1, 26], [0.66, 1, 24], [1, 1, 4]]) {
    const line = twig('high', t, side, l, { lean: 52 });
    if (side < 0) hang(tip(line).p, 'mango', 36, DOWN + 22);
    spread(line, 'mango', 58, [0, -36, 38, -74, 78]);
  }
  // olive: slender pairs
  for (const [t, side, l, n] of [[0.26, 1, 46, 3], [0.38, -1, 58, 4], [0.5, 1, 62, 4], [0.62, -1, 54, 4], [0.74, 1, 46, 3], [0.86, -1, 40, 3]]) {
    const line = twig('top', t, side, l, { lean: 44 });
    hang(along(line, 0.34).p, 'olive', 12, DOWN + (degrees(along(line, 0.34).d) > -90 ? -1 : 1) * 38); // beside the twig, not over it
    leafy(line, 'olive', 31, n, { pairs: true, open: 40, from: 0.45 });
  }
  leafy(wood.top.bough.slice(-60), 'olive', 28, 3, { pairs: true, open: 40 });
  // orange: round fruit near the words
  for (const [t, side, l, n] of fit ? [[0.44, -1, 16, 1], [0.6, 1, 8, 0]] : [[0.22, -1, 34, 2], [0.4, 1, 26, 1], [0.5, -1, 32, 2], [0.68, 1, 24, 1], [0.76, -1, 22, 2]]) {
    const line = twig('low', t, side, l);
    if (side > 0) hang(tip(line).p, 'orange', 27);
    leafy(line, 'orange', 36, n, { last: side < 0 });
  }
  leafy(wood.low.bough.slice(-40), 'orange', 34, 2, { open: 40 });
  // almond, over the words: close at first, thinner to the right
  for (const [t, side, length, what, more] of [
    [0.1, 1, 74, 'lOloc', { lean: 34, curl: 26 }],
    [0.155, -1, 34, 'lob', { lean: 60 }],
    [0.21, 1, 44, 'loc', { lean: 26, curl: 0 }],
    [0.235, -1, 58, 'lolbo', { lean: 34, curl: 26 }],
    [0.3, 1, 22, 'lO', { lean: 48 }],
    [0.34, -1, 40, 'lbo', { lean: 40, curl: 24 }],
    [0.385, 1, 46, 'lolc', { lean: 26, curl: -14 }],
    [0.43, -1, 22, 'lo', { lean: 66 }],
    [0.47, -1, 62, 'lbloO', { lean: 24, curl: 20 }],
    [0.505, 1, 24, 'lb', { lean: 46 }],
    [0.555, 1, 50, 'lOlo', { lean: 24, curl: -10 }],
    [0.59, -1, 24, 'lc', { lean: 60 }],
    [0.645, -1, 44, 'lob', { lean: 32, curl: 14 }],
    [0.69, 1, 28, 'lb', { lean: 44 }],
    [0.735, -1, 20, 'lb', { lean: 56 }],
    [0.785, 1, 92, 'llOlbo', { lean: 34, curl: 26, size: 14 }],
    [0.83, -1, 36, 'lo', { lean: 40, size: 14 }],
    [0.875, 1, 58, 'lblO', { lean: 24, curl: 26, size: 13.5 }],
    [0.915, -1, 30, 'lob', { lean: 44, size: 13 }],
    [0.965, 1, 18, 'lb', { lean: 40, size: 12 }],
  ]) sprig('right', t, side, length, what, more);
  grow(blossom(0.7), { at: add(tip(wood.right).p, [2, 10]), size: 12.5, turn: 20 });
  petals([[566, -258, 15, 20, 50], [528, -214, 14, 150, -60], [574, -172, 13, 250, 40], [536, -128, 13.5, 70, 60], [594, -92, 12, 330, -40], [560, -5, 13, 184, 0]].map(([x, y, ...how]) => [...(fit ? fit([x, y]).slice(0, 2) : [x, y]), ...how]));
  shoot('left', 30);
  return svg(box, picture());
}

export const canopy = () => tree({ box: [-896, -650, 1616, 650], words: [[-314, -446, 628, 74], [-60, -306, 120, 20], [-314, -276, 628, 190]] });
/** Between the phone's one column and a wide window: the trunk nearer to the words, the arch lower */
export const canopyNarrow = () => {
  const steps = [[-860, -767], [-480, -387], [-336, -344], [0, 0], [314, 296], [600, 452]];
  const across = (x) => {
    const i = steps.findIndex(([from], k) => x <= from || k === steps.length - 1);
    const [[a, b], [c, d]] = i ? [steps[i - 1], steps[i]] : [steps[0], steps[1]];
    return mix(b, d, (x - a) / (c - a));
  };
  return tree({ box: [-600, -600, 1200, 600], words: [[-300, -418, 612, 76], [-60, -280, 120, 20], [-316, -256, 632, 180]], fit: ([x, y, w]) => [across(x), y < -190 ? y * 0.92 - 15 : y, w] });
};

/* ---- small: two boughs over the words, in the upper 204, the root and its shoot under them, in the lower 78.
   x is 0 at the thin end; the edge of the window cuts the thick end off ---- */
export function canopyPhone() {
  const box = [-960, -24, 960, 296];
  const strand = (points, z) => {
    const line = through(points);
    for (const q of line) q.z = z;
    line.bough = line;
    return line;
  };
  const { wood, twig, leafy, hang, sprig, shoot, petals, grow, picture } = plant({
    box,
    seed: 5,
    words: [[-352, 116, 312, 46], [-700, 124, 660, 38]],
    wood: {
      almond: strand([[-1000, 158, 24], [-880, 128, 21], [-740, 100, 18], [-600, 80, 15.5], [-470, 66, 13], [-370, 56, 11], [-280, 49, 9.3], [-200, 46, 7.5], [-124, 52, 5.4], [-66, 66, 3.6], [-32, 86, 2.2], [-17, 106, 1]], 1),
      orange: strand([[-1000, 122, 20], [-870, 86, 16.5], [-740, 58, 13.5], [-620, 40, 11], [-510, 26, 8.5], [-410, 14, 6], [-330, 9, 3.6], [-262, 11, 1]], 0),
      root: strand([[-30, 219, 1], [-37, 237, 1.8], [-34, 254, 2.2], [-54, 266, 2.4], [-110, 268, 2.6], [-230, 265, 3], [-360, 269, 4], [-500, 266, 6], [-700, 268, 9], [-1000, 264, 13]], 1),
    },
  });
  for (const [t, side, l, n] of [[0.08, -1, 44, 2], [0.18, -1, 20, 1], [0.29, -1, 42, 3], [0.41, -1, 24, 1], [0.5, -1, 32, 2], [0.63, -1, 26, 2], [0.73, -1, 14, 1], [0.86, 1, 16, 1]]) leafy(twig('orange', t, side, l), 'orange', 34, n);
  for (const t of [0.34, 0.62, 0.8]) hang(tip(twig('orange', t, 1, 10)).p, 'orange', 24);
  leafy(wood.orange.slice(-24), 'orange', 30, 2, { open: 42 });
  for (const [t, side, length, what, more] of [
    [0.1, 1, 40, 'loc', { lean: 34 }],
    [0.2, 1, 40, 'lobO', { lean: 24, curl: -10 }],
    [0.34, 1, 34, 'loc', { lean: 26, curl: -10 }],
    [0.44, -1, 22, 'lb', { lean: 50 }],
    [0.46, 1, 40, 'lobO', { lean: 26, curl: -10 }],
    [0.58, 1, 38, 'loc', { lean: 26, curl: -10 }],
    [0.645, -1, 26, 'lo', { lean: 52 }],
    [0.69, 1, 34, 'lbO', { lean: 30, curl: 0 }],
    [0.735, -1, 42, 'lbo', { lean: 34, curl: 20 }],
    [0.79, 1, 26, 'lb', { lean: 34 }],
    [0.825, -1, 34, 'lob', { lean: 40, curl: 16, size: 14 }],
    [0.89, -1, 30, 'lbo', { lean: 36, size: 13 }],
    [0.95, -1, 16, 'lb', { lean: 40, size: 12 }],
  ]) sprig('almond', t, side, length, what, more);
  grow(blossom(0.7), { at: add(tip(wood.almond).p, [0, 10]), size: 12, turn: 20 });
  petals([[-96, 258, 12, 200, 20], [-12, 146, 12, 60, 40]]);
  shoot('root', 23);
  return svg(box, picture());
}
