/**
 * What the endings of the stories (this folder) and the tree of themes (../stories.mjs) are drawn with.
 *
 * Each drawing is a mask of whites and greys over one sheet of gold: a grey is a faint wash, and what is
 * painted later hides what is behind it, while the page still shows through. Nothing touches anything
 * else, as in metal inlay: every leaf looks for a free place and grows smaller, or not at all, without one.
 */
import { f, bezier, curves, gold, svg } from '../tools.mjs';

/** The two boxes of an ending: on a wide window, and below 960px, where it is composed anew. 0, 0 is where the right edge
 *  of the window meets the line between the story and what follows it (styles/stories.css: --below) */
export const WIDE = [-640, -232, 652, 420];
export const SMALL = [-300, -104, 308, 200];

export const PALE = '#262626'; // the wash inside a leaf or a fruit, and
export const SHADE = '#525252'; // its darker half

/** Chance that falls the same way on every run */
export const chance = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ------------------------------------------------------------------ lines and places */

/** A chain of curves, for `curves` in tools.mjs */
export const chain = (segments) => ({ start: segments[0][0], by: segments.map(([, b, c, d]) => [...b, ...c, ...d]) });

/** The points along a chain, by their distance from its start, each with the direction there */
export function track(segments) {
  const pts = [];
  let run = 0;
  for (const s of segments)
    for (let i = pts.length ? 1 : 0; i <= 40; i++) {
      const p = bezier(s, i / 40);
      const last = pts[pts.length - 1]?.p;
      if (last) run += Math.hypot(p[0] - last[0], p[1] - last[1]);
      pts.push({ p, run });
    }
  const point = (d) => {
    const i = Math.max(1, pts.findIndex((q) => q.run >= Math.min(d, run)));
    const [a, b] = [pts[i - 1], pts[i]];
    const k = (Math.min(d, run) - a.run) / (b.run - a.run || 1);
    return { p: [0, 1].map((n) => a.p[n] + (b.p[n] - a.p[n]) * k), turn: (Math.atan2(b.p[1] - a.p[1], b.p[0] - a.p[0]) * 180) / Math.PI };
  };
  return { point, run, pts: pts.map((q) => q.p) };
}

/** What is taken already, as discs [x, y, radius] */
export function room() {
  const taken = [];
  return {
    free: (discs) => discs.every(([x, y, r]) => taken.every(([a, b, s]) => (x - a) ** 2 + (y - b) ** 2 > (r + s) ** 2)),
    take: (discs) => taken.push(...discs),
  };
}

/* ------------------------------------------------------------------ leaves */

/** A long narrow leaf, broadest past its middle, on a short stalk. `bend` is how far its middle vein
 *  stands off a straight line. */
export function leaf(p, turn, long, wide, bend) {
  const t = (turn * Math.PI) / 180;
  const put = (x, y) => [p[0] + x * Math.cos(t) - y * Math.sin(t), p[1] + x * Math.sin(t) + y * Math.cos(t)];
  const mid = (x) => bend * 4 * (x / long) * (1 - x / long);
  const from = long * 0.1;
  const edge = (s) => [put(long * 0.34, mid(long * 0.34) + s * wide * 0.52), put(long * 0.84, mid(long * 0.84) + s * wide * 0.86), put(long, 0)].flat();
  const back = [put(long * 0.66, mid(long * 0.66)), put(long * 0.33, mid(long * 0.33)), put(0, 0)].flat();
  const home = (s) => [put(long * 0.84, mid(long * 0.84) + s * wide * 0.86), put(long * 0.34, mid(long * 0.34) + s * wide * 0.52), put(from, mid(from))].flat();
  return {
    blade: { start: put(from, mid(from)), by: [edge(1), home(-1)], close: true },
    shade: { start: put(from, mid(from)), by: [edge(1), back] },
    discs: [0.4, 0.58, 0.76, 0.94].map((k, i) => [...put(long * k, mid(long * k)), wide * [0.4, 0.56, 0.52, 0.2][i] + 1.5]),
  };
}

/** Leaves on both sides of a branch between two distances from its start: large and small ones face each
 *  other and change sides, and the last lies along the tip. */
export function foliage(place, branch, { from, to, step, long, random, slim = 0.27 }) {
  const out = [];
  const grow = (d, side, size, spread) => {
    const { p, turn } = branch.point(d);
    for (const k of [1, 0.86, 0.72, 0.58]) {
      for (const more of [0, 9, -9, 17]) {
        const angle = turn + side * (spread + more);
        // the tip gives way to its weight a little, whichever way the leaf points
        const bend = size * k * (0.05 + random() * 0.07) * (Math.cos((angle * Math.PI) / 180) < 0 ? 1 : -1);
        const l = leaf(p, angle, size * k, size * k * slim, bend);
        if (!place.free(l.discs)) continue;
        place.take(l.discs);
        return out.push(l);
      }
    }
  };
  grow(to, 0, long * 0.8, 0);
  let side = random() < 0.5 ? 1 : -1;
  for (let d = to - step * 0.55; d > from; d -= step * (0.86 + random() * 0.3)) {
    const k = (d - from) / (to - from);
    const size = long * (0.74 + 0.34 * Math.sin(Math.PI * (0.15 + 0.7 * k))) * (0.92 + random() * 0.18);
    grow(d, side, size, 30 + random() * 16);
    grow(d - step * 0.12, -side, size * (0.5 + random() * 0.24), 38 + random() * 18);
    side = -side;
  }
  return out;
}

/* ------------------------------------------------------------------ the gold */

/** `lines`, then `leaves`, then `art`, as a mask over the gold. `fade`: how much of it is left at a place
 *  from left to right, [x, share] each. */
export function drawing([x, y, w, h], { lines, leaves, art, over = '', weight = 1.25, fade = [] }) {
  const stops = fade.map(([a, k]) => `<stop offset='${((a - fade[0][0]) / (fade[fade.length - 1][0] - fade[0][0])).toFixed(3)}' stop-opacity='${f(1 - k)}'/>`).join('');
  return svg(
    [x, y, w, h],
    `<defs>${gold('g', 'ivory', 118)}` +
      (stops ? `<linearGradient id='f' gradientUnits='userSpaceOnUse' x1='${fade[0][0]}' x2='${fade[fade.length - 1][0]}'>${stops}</linearGradient>` : '') +
      `<mask id='m' maskUnits='userSpaceOnUse' x='${x}' y='${y}' width='${w}' height='${h}'><g fill='none' stroke='#fff' stroke-width='${weight}' stroke-linejoin='round' stroke-linecap='round'>` +
      `<path d='${curves(lines)}'/><path d='${curves(leaves.map((l) => l.blade))}' fill='${PALE}'/><path d='${curves(leaves.map((l) => l.shade))}' fill='${SHADE}' stroke-width='${f(weight * 0.75)}'/>${art}` +
      (stops ? `<path d='M${x} ${y}H${fade[fade.length - 1][0]}V${y + h}H${x}Z' fill='url(#f)' stroke='none'/>` : '') +
      `${over}</g></mask></defs><path d='M${x} ${y}h${w}v${h}h${-w}Z' fill='url(#g)' mask='url(#m)'/>`,
  );
}
