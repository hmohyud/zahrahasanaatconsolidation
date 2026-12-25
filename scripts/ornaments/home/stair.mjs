/**
 * The staircase of Grants & Livelihoods, "the path from crisis to stability to self-reliance": two flights with a
 * landing between them, seen from the side, climbing across the whole picture. The posts of its rail carry a point,
 * then a bud, then a leaf that has opened. In the wall under it the lattice of the opening statement: single
 * points and circles where the climb begins, whole stars at its top.
 */
import { f } from '../tools.mjs';
import { drawn, pattern } from '../girih.mjs';
import { range } from './tools.mjs';
import { beads, leaf, measured, painted } from './plant.mjs';

const P = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');

/** `tread` and `rise` are one step, `flights` how many rises each of the two has, `landing` how long the floor between
 *  them is, `x0` where the first step stands; the ground is the lower edge. `rail` is how high the rail runs over the
 *  steps, `board` where the board under them begins and ends, `per` how many turned posts stand on a step */
function stair({ size: [w, h], x0, tread, rise, flights: [n1, n2], landing, rail, board, per, post, tip, lattice, line }) {
  const slope = rise / tread;
  const x1 = x0 + (n1 - 1) * tread; // the landing begins
  const x2 = x1 + landing; // the second flight begins
  const x3 = x2 + (n2 - 1) * tread; // the upper floor begins
  const [y1, y2] = [h - n1 * rise, h - (n1 + n2) * rise];
  /** The line through the inner corners of the steps, moved down by d */
  const pitch = (d) => [[x0 + d / slope, h], [x1 + tread, y1 + d], [x2, y1 + d], [x3 + tread, y2 + d], [w + 4, y2 + d]];
  const under = (x, d) => {
    const pts = pitch(d);
    const i = Math.max(1, pts.findIndex((p, k) => p[0] >= x || k === pts.length - 1));
    const [[a, b], [c, e]] = [pts[i - 1], pts[i]];
    return b + ((e - b) * (x - a)) / (c - a);
  };
  const flight = (x, y, n) => range(n - 1, 0, n - 1).flatMap((i) => [[x + i * tread, y - i * rise], [x + i * tread, y - (i + 1) * rise]]);
  const steps = [...flight(x0, h, n1), ...flight(x2, y1, n2), [w + 4, y2]];
  const tops = [...range(n1 - 1, 0, n1 - 1).map((i) => [x0 + i * tread, h - (i + 1) * rise, i < n1 - 1 ? tread : landing]), ...range(n2 - 1, 0, n2 - 1).map((i) => [x2 + i * tread, y1 - (i + 1) * rise, i < n2 - 1 ? tread : w + 4 - x3])];

  /* the wall, and the lattice in it */
  const { scale, at, value, ...style } = lattice;
  const wall = drawn(pattern({ tiling: 'twelve', scale, at, box: [0, 0, w, h] }), { ...style, value: ([x, y]) => (y < under(x, board[1] + scale * 0.35) ? 0 : value([x, y])) }).replaceAll("'#000'", "'#fff'");

  /* the rail: over the steps it runs as they do, over the floors it is level */
  const nose = (x) => (x < x1 ? h - rise - (x - x0) * slope : x < x2 ? y1 : x < x3 ? y1 - rise - (x - x2) * slope : y2);
  const stand = [x0 - tread * 0.28, x1 + tread * 0.3, x2 - tread * 0.28, x3 + tread * 0.3];
  const feet = [h, y1, y1, y2];
  const heads = [h - rise + tread * 0.28 * slope, y1, y1, y2].map((y) => y - rail);
  const bar = (d) => `${P([[stand[0], heads[0] + d], [stand[1], heads[1] + d]])}${P([[stand[1], heads[1] + d], [stand[2], heads[2] + d]])}${P([[stand[2], heads[2] + d], [stand[3], heads[3] + d]])}${P([[stand[3], heads[3] + d], [w + 4, heads[3] + d]])}`;
  const railAt = (x) => { const i = Math.max(1, stand.findIndex((s) => s >= x)); return x > stand[3] ? heads[3] : heads[i - 1] + ((heads[i] - heads[i - 1]) * (x - stand[i - 1])) / (stand[i] - stand[i - 1]); };

  /* a turned post between a foot and the rail, drawn as its two sides */
  const turned = (x, foot, top, k) => {
    const H = foot - top;
    const y = (t) => foot - H * t;
    const side = (s) => {
      const X = (v) => x + s * v * k;
      return `M${f(X(2.6))} ${f(y(0))}V${f(y(0.07))}C${f(X(1.2))} ${f(y(0.09))} ${f(X(1))} ${f(y(0.12))} ${f(X(1.2))} ${f(y(0.15))}C${f(X(5))} ${f(y(0.24))} ${f(X(4.4))} ${f(y(0.4))} ${f(X(1.3))} ${f(y(0.52))}C${f(X(3.2))} ${f(y(0.54))} ${f(X(3.2))} ${f(y(0.6))} ${f(X(1.3))} ${f(y(0.62))}L${f(X(1))} ${f(y(0.86))}C${f(X(2.8))} ${f(y(0.88))} ${f(X(2.8))} ${f(y(0.94))} ${f(X(1.6))} ${f(y(0.96))}V${f(top)}`;
    };
    return side(1) + side(-1);
  };
  const rods = [];
  for (const [x, y, long] of tops) {
    const n = Math.max(1, Math.round((Math.min(long, w - x) / tread) * per) - (long > tread ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const at = x + ((i + 0.5) * Math.min(long, w - x)) / n;
      if (stand.every((s) => Math.abs(s - at) > post * 1.4)) rods.push(turned(at, y, railAt(at) + line * 5, tread / 49));
    }
  }

  /* the four thick posts, and what each carries */
  const posts = stand.map((x, i) => {
    const [a, b, top] = [post / 2, feet[i], heads[i] - post * 0.8];
    const cap = post * 0.32;
    return `<path d='M${f(x - a)} ${f(b)}V${f(top)}H${f(x + a)}V${f(b)}Z' fill='#2e2e2e'/><path d='M${f(x - a * 0.5)} ${f(b - post * 0.5)}V${f(top + post * 0.5)}H${f(x + a * 0.5)}V${f(b - post * 0.5)}Z' stroke-width='${line * 0.6}' fill='none'/><path d='M${f(x - a - cap)} ${f(top)}v${f(-cap)}h${f(post + 2 * cap)}v${f(cap)}z' fill='#4c4c4c'/>` +
      crowned(x, top - cap, i);
  });
  function crowned(x, y, i) {
    const up = measured([[x, y], [x, y - tip * 0.3], [x, y - tip * 0.6]]);
    if (!i) return `<circle cx='${f(x)}' cy='${f(y - tip * 0.24)}' r='${f(tip * 0.24)}' fill='#4c4c4c'/>${beads([[x, y - tip * 0.24, tip * 0.09]])}`;
    if (i < 3) return leaf(up, { kind: 'palmette', at: 0, size: tip * 0.86 });
    return [[1, 34], [-1, 34]].map(([side, tilt]) => leaf(up, { kind: 'bud', at: 0, size: tip * 1.02, side, foot: 0.4, tilt })).join('') + leaf(up, { kind: 'palmette', at: 0, size: tip * 1.2 });
  }

  /* on the end of every step a small leaf */
  const brackets = tops.slice(0, -1).map(([x, y, long]) => leaf(measured([[x + 1, y + rise * 0.3], [x + long / 2, y + rise * 0.3], [x + tread, y + rise * 0.3]]), { kind: 'twin', at: tread * 0.12, size: tread * 0.62, side: -1 }));
  const body = [...steps, [w + 4, y2 + board[1]], ...pitch(board[1]).reverse().slice(1)];
  const middle = (board[0] + board[1]) / 2;
  const along = measured(pitch(middle));
  const string = range(Math.floor(along.length / (board[1] - board[0]) / 0.62)).map((t) => [...along.at(t * along.length), (board[1] - board[0]) * 0.12]);
  return painted([0, 0, w, h], [
    `<g fill='#fff' stroke='none'>${wall}</g>`,
    `<path d='${P(body)}Z' fill='#242424' stroke='#000' stroke-width='4'/>`,
    ...brackets,
    `<path d='${P(pitch(board[0]))}${P(pitch(board[1]))}' fill='none'/><path d='${P(pitch(board[0] + line * 2.6))}${P(pitch(board[1] - line * 2.6))}' fill='none' stroke-width='${line * 0.6}'/>`,
    beads(string),
    `<path d='${rods.join('')}' fill='none' stroke-width='${line * 0.85}'/>`,
    `<path d='${P(steps)}' fill='none' stroke-width='${line * 1.25}'/><path d='${tops.map(([x, y, long]) => `M${f(x - 4)} ${f(y)}v${f(line * 2.6)}h${f(long - 1)}`).join('')}M0 ${f(h - 0.6)}H${f(x0)}' fill='none' stroke-width='${line * 0.8}'/>`,
    `<path d='${bar(0)}' stroke='#000' stroke-width='${line * 9}' fill='none'/><path d='${bar(-line * 2.4)}${bar(line * 2.8)}' fill='none'/><path d='${bar(line * 5)}' fill='none' stroke-width='${line * 0.6}'/>`,
    ...posts,
  ], { line });
}

/** Whole at the upper end of the climb, undone towards its beginning */
const growing = (from, to) => ([x]) => (x - from) / (to - from);

export const stairs = () => ({
  'home-stair': stair({
    size: [820, 474], x0: 82, tread: 49, rise: 29, flights: [5, 6], landing: 118, rail: 76, board: [9, 33], per: 2, post: 15, tip: 34, line: 1.2,
    lattice: { scale: 34, at: [742, 356], value: growing(150, 640), width: 4.6, line: 1.15, fine: 0.8 },
  }),
  'home-stair-phone': stair({
    size: [390, 230], x0: 40, tread: 32, rise: 18.6, flights: [3, 5], landing: 70, rail: 44, board: [6, 21], per: 1, post: 9.5, tip: 21, line: 1,
    lattice: { scale: 21, at: [342, 172], value: growing(60, 300), width: 3.4, line: 0.95, fine: 0.7 },
  }),
});
