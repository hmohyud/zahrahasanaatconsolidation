/**
 * The tree the themes grow on, on the stories page: a pomegranate, whose fruit is full of seeds. Drawn for
 * this place only, with the tools of the stories' endings.
 */
import { fruit, blossom } from './endings/pomegranate.mjs';
import { chain, chance, drawing, foliage, room, track } from './endings/lib.mjs';

const ROW = 44.8; // from the rule under one theme to the next (.theme in styles/stories.css)

/** The rule under each theme runs on as a branch, bends down into the trunk and goes with the others to
 *  the ground, where they all flow into one line.
 *    lowest  how far above the ground the lowest rule is
 *    join    where a rule becomes a branch, left of the trunk
 *    reach   how far out each branch has leaves, from the lowest up
 *    bend    how wide and how high the bend into the trunk is
 *    top     the shoot above the first theme: its highest place and its end, from there
 *    free    branches on the other side: the height where each leaves the trunk, its highest place, its end */
function themeTree({ seed, lowest, join, reach, bend, top, free = [], roots, hung, flowers = [], long, fade, box, also }) {
  const random = chance(seed);
  const place = room();
  const lanes = reach.length + 1 + free.length;
  const middle = 8; // the lanes up to this one run out to the left, the rest to the right
  const lane = (i, y) => (roots ? 7 * Math.sin((y + 30) / 118) : 0) + (i - (lanes - 1) / 2) * 3.5;
  const slope = (i, y) => lane(i, y + 0.5) - lane(i, y - 0.5);
  const steps = (i) => (i <= middle ? middle - i : i - middle - 1);
  const stem = (i, end) => {
    const y = roots ? -58 - steps(i) * 3 : 0;
    const n = Math.max(1, Math.round((y - end) / 60));
    const up = Array.from({ length: n }, (_, k) => {
      const [a, b] = [y + ((end - y) * k) / n, y + ((end - y) * (k + 1)) / n];
      return [[lane(i, a), a], [lane(i, a) + (slope(i, a) * (b - a)) / 3, a + (b - a) / 3], [lane(i, b) - (slope(i, b) * (b - a)) / 3, b - (b - a) / 3], [lane(i, b), b]];
    });
    if (!roots) return up;
    const out = i <= middle ? -74 - steps(i) * 23 : 62 + steps(i) * 27;
    const low = y * 0.2 - steps(i) * 3.4;
    return [[[out, 0], [out * 0.6, 0], [lane(i, y) + slope(i, y) * (low - y), low], [lane(i, y), y]], ...up];
  };
  const [wide, high] = bend;
  const branches = reach.map((far, j) => {
    const y = -lowest - ROW * j;
    const x = lane(j, y + high);
    return { up: y + high, way: [[[x, y + high], [x, y + high * 0.36], [x - wide / 3, y], [x - wide, y]], [[x - wide, y], [x - wide * 1.2, y], [join + 20, y], [join, y]]], end: far };
  });
  {
    const y = -lowest - ROW * (reach.length - 1) + 20;
    const x = lane(reach.length, y);
    const [a, b] = [[x + top[0][0], y + top[0][1]], [x + top[1][0], y + top[1][1]]];
    branches.push({ up: y, way: [[[x, y], [x, y + (a[1] - y) * 0.68], [x + (a[0] - x) * 0.35, a[1] - 4], a], [a, [a[0] + (b[0] - a[0]) * 0.42, a[1] + 2], [a[0] + (b[0] - a[0]) * 0.75, a[1] + (b[1] - a[1]) * 0.42], b]] });
  }
  [...free].reverse().forEach(({ up, over, to }, k) => {
    const x = lane(reach.length + 1 + k, up);
    branches.push({ up, way: [[[x, up], [x, (up + over[1]) / 2 - 8], [(x + over[0]) / 2, over[1]], over], [over, [over[0] + (to[0] - over[0]) * 0.45, over[1]], [to[0] - 26, to[1] - 16], to]], size: 1.15 });
  });
  const lines = branches.map(({ up, way }, i) => chain([...stem(i, up), ...way]));
  if (roots) lines.push({ start: [box[0], 0], by: [[-200, 0, 100, 0, box[0] + box[2], 0]] });
  const tracks = branches.map((b) => track(b.way));
  branches.forEach((b, i) => place.take(track([...stem(i, b.up), ...b.way]).pts.map((p) => [...p, 1.2])));

  // the fruit first: it needs the most room
  const art = [
    ...hung.map(([i, d, r]) => fruit(tracks[i].point(d).p, r, { turn: random() * 10 - 5, stalk: 5 })),
    ...flowers.map(([i, d, r, turn]) => blossom(tracks[i].point(d).p, r, turn)),
  ];
  art.forEach((a) => place.take(a.discs));
  const leaves = branches.flatMap((b, i) => foliage(place, tracks[i], { from: high * 0.55, to: b.end ? tracks[i].run + join + b.end + 14 : tracks[i].run - 4, step: long * 0.74, long: long * (b.size || 1), random }));
  return drawing(box, { lines, leaves, art: art.map((a) => a.art).join(''), over: also, fade });
}

/** Beside the themes on a wide window; its free branches at the right show on the widest ones. One fruit
 *  has fallen and burst, and its seeds have rolled towards the words. */
const tree = themeTree({
  seed: 11,
  lowest: 152.5,
  join: -190,
  reach: [142, 176, 122, 184, 136, 168, 116, 172, 130, 104],
  bend: [78, 56],
  top: [[-80, -84], [-136, -60]],
  free: [
    { up: -188, over: [104, -282], to: [206, -236] },
    { up: -296, over: [118, -388], to: [232, -356] },
    { up: -398, over: [96, -482], to: [196, -470] },
    { up: -478, over: [72, -566], to: [152, -574] },
  ],
  roots: true,
  hung: [[1, 78, 12.5], [2, 34, 10], [4, 104, 12.5], [5, 50, 11], [7, 86, 13], [11, 104, 13], [12, 118, 16], [13, 138, 17.5], [14, 116, 19]],
  flowers: [[10, 158, 11.5, 34], [13, 208, 10.5, -52]],
  long: 31,
  fade: [[-300, 0], [-190, 0.4], [-96, 1]],
  box: [-300, -664, 572, 668],
  also: fruit([-222, -16.5], 17, { turn: 74, stalk: 0, open: true }).art + `<path d='M-262 -2.4h0M-271.5 -2h0M-280 -1.8h0M-287 -1.6h0' stroke-width='3.4'/>`,
});

/** On a phone: the same with five branches, its trunk in the margin beside the first story */
const small = themeTree({
  seed: 5,
  lowest: 148.5,
  join: -86,
  reach: [66, 70, 52, 62, 58],
  bend: [34, 34],
  top: [[-34, -56], [-74, -46]],
  hung: [[1, 40, 11], [3, 30, 10.5]],
  long: 26,
  fade: [[-104, 0.2], [-86, 0.4], [-52, 1]],
  box: [-104, -388, 114, 388],
});

export const files = { 'story-tree': tree, 'story-tree-small': small };
