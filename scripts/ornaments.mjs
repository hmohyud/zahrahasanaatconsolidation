#!/usr/bin/env node
/**
 * Draws the site's gold ornaments and writes them to styles/ornaments.css as CSS variables, so the
 * pages load no extra files for them. Run it after changing anything here:
 *
 *   node scripts/ornaments.mjs            writes styles/ornaments.css
 *   node scripts/ornaments.mjs --preview <folder>   also writes each drawing as an .svg to look at
 *
 * The motifs come from the arts of Fatimid Cairo, one kind for each part of the site, so no section
 * repeats another. They are drawn from scratch as geometry; where they go, and how faint, is in the
 * ORNAMENTS section of styles/globals.css.
 *
 *   lattice   twelve-pointed stars, as on carved wooden screens and minbars   (a repeating tile)
 *   rosette   one star of the lattice inside rings, as on illuminated pages
 *   keel      the ribbed shell over the entrance of the al-Aqmar mosque, 519/1125
 *   merlon    the stepped crenellations along the top of a mosque's walls      (a repeating tile)
 *   braid     the plaited border woven into tiraz cloth                        (a repeating tile)
 *   roundel   goldsmiths' filigree: rings of beads and curled wire around a star
 *   rim       the edge of the same work, as wide as a page
 *   vine      a coiling stem with split leaves, as on carved wooden doors and beams
 *   fan       a corner of the keel arch's shell, for the corners of frames and boxes
 *   lozenge   a small lozenge between two beads, for dividers and under titles
 *   arch      a keel arch to look through: a mask for a photo, and the gilded line around it with a
 *             boss in each spandrel, as on the street front of al-Aqmar
 *   medal     five medallions for the margin beside a heading, as in illuminated Qur'an manuscripts:
 *             1 a lobed rosette, 2 an almond, 3 a palmette, 4 two squares interlaced, 5 a drop
 *
 * Tiles are drawn as plain shapes (alpha only) and take their gold from the CSS around them, so the
 * shine runs across a whole band instead of starting again in every tile. The others carry their own
 * gold, light on dark grounds and deep on ivory.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

/* ------------------------------------------------------------------ geometry */

export const f = (n) => {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};
export const at = (r, deg, cx = 0, cy = 0) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
export const line = (pts, close = false) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + (close ? 'Z' : '');
export const ngon = (n, R, turn = 0, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => at(R, turn + (360 * i) / n, cx, cy));
/** Every k-th point of n around a circle, joined */
export const chords = (n, k, R, turn = 0) => ngon(n, R, turn).map((a, i, p) => line([a, p[(i + k) % n]])).join('');

export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const spin = ([x, y], deg) => {
  const t = (deg * Math.PI) / 180;
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
};

/** "Polygons in contact" (E. H. Hankin, 1925): two lines enter a polygon from the middle of each side,
 *  at the contact angle, and stop where each meets the line from the next side. On the right tiling
 *  this draws the star patterns of Islamic geometric art. */
export function starsIn(pts, angle) {
  const n = pts.length;
  const area = pts.reduce((s, p, i) => s + cross(p, pts[(i + 1) % n]), 0);
  const v = area < 0 ? [...pts].reverse() : pts;
  const next = (i) => v[(i + 1) % n];
  const mid = v.map((p, i) => [(p[0] + next(i)[0]) / 2, (p[1] + next(i)[1]) / 2]);
  const along = v.map((p, i) => {
    const d = [next(i)[0] - p[0], next(i)[1] - p[1]];
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l];
  });
  const out = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const u = spin(along[i], angle);
    const w = spin([-along[j][0], -along[j][1]], -angle);
    const den = cross(u, w);
    if (Math.abs(den) < 1e-9) continue;
    const t = cross([mid[j][0] - mid[i][0], mid[j][1] - mid[i][1]], w) / den;
    out.push([mid[i], [mid[i][0] + u[0] * t, mid[i][1] + u[1] * t], mid[j]]);
  }
  return out;
}

/** The tiling of twelve-sided, six-sided and square tiles (4.6.12), side s, over the box 0..w, 0..h.
 *  Gives every tile that touches the box, and the distance between the twelve-sided ones. */
export function tiling(s, w, h) {
  const a = s * (3 + Math.sqrt(3));
  const R = s / (2 * Math.sin(Math.PI / 12));
  const reach = (s * (2 + Math.sqrt(3))) / 2 + (s * Math.sqrt(3)) / 2;
  const row = (a * Math.sqrt(3)) / 2;
  const tiles = [];
  const add = (sides, r, turn, x, y) => {
    if (x + r > 0 && x - r < w && y + r > 0 && y - r < h) tiles.push(ngon(sides, r, turn, x, y));
  };
  for (let r = -2; r * row < h + 2 * a; r++) {
    for (let c = -2; c * a < w + 2 * a; c++) {
      const x = c * a + (r % 2 ? a / 2 : 0);
      const y = r * row;
      add(12, R, 15, x, y);
      for (const d of [0, 60, 120]) add(4, s / Math.SQRT2, d + 45, ...at(a / 2, d, x, y));
      for (const d of [30, 90]) add(6, s, d + 30, ...at(reach, d, x, y));
    }
  }
  return { tiles, a };
}

/** Straight lines as one path, each drawn once, joined into runs so the file stays small */
export function strokes(runs) {
  const seen = new Set();
  const key = (p) => `${f(p[0])},${f(p[1])}`;
  return runs
    .filter((r) => {
      const k = [key(r[0]), key(r[2])].sort().join('|') + key(r[1]);
      return seen.has(k) ? false : seen.add(k);
    })
    .map((r) => line(r))
    .join('');
}

/* ------------------------------------------------------------------ gold */

export const GOLD = {
  dark: ['#f6e2b0', '#cfae58', '#9d7c33'], // light, middle and deep gold on green and near-black
  ivory: ['#d3b264', '#b08a34', '#8a6a16'], // and on ivory, where the light gold would vanish
};
/** A slanting sheen, light to deep and back */
export function gold(id, ground, angle = 135) {
  const [light, middle, deep] = GOLD[ground];
  const t = ((angle - 90) * Math.PI) / 180;
  const [x, y] = [Math.cos(t) / 2, Math.sin(t) / 2];
  const stops = [
    [0, light],
    [0.28, middle],
    [0.5, light],
    [0.72, deep],
    [1, middle],
  ];
  return (
    `<linearGradient id='${id}' x1='${f(0.5 - x)}' y1='${f(0.5 - y)}' x2='${f(0.5 + x)}' y2='${f(0.5 + y)}'>` +
    stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('') +
    '</linearGradient>'
  );
}
export const svg = (box, body, w, h) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box.map(f).join(' ')}'${w ? ` width='${f(w)}' height='${f(h)}'` : ''}>${body}</svg>`;

/** Granulation: a ring of n beads (a dotted circle, so the ring costs one line) */
export const beads = (r, n, size) => `<circle r='${f(r)}' stroke-width='${size}' stroke-linecap='round' stroke-dasharray='0 ${((2 * Math.PI * r) / n).toFixed(3)}'/>`;

/* ------------------------------------------------------------------ the ornaments */

const ANGLE = 66; // the contact angle: the point of every star

/** Twelve-pointed stars, drawn as straps with a line down each edge. A repeating tile. */
function lattice() {
  const s = 26;
  const { a } = tiling(s, 1, 1);
  const w = a;
  const h = a * Math.sqrt(3);
  const { tiles } = tiling(s, w, h);
  const d = strokes(tiles.flatMap((t) => starsIn(t, ANGLE)));
  // a small star at the heart of each large one (the twelve-sided tiles sit at the corners and centre)
  const heart = [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]]
    .map(([x, y]) => `<path d='${chords(12, 5, 15.5)}' transform='translate(${f(x)} ${f(y)})'/>`)
    .join('');
  return svg(
    [0, 0, w, h],
    `<defs><path id='p' d='${d}' fill='none' stroke-linejoin='round'/><mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='${f(w)}' height='${f(h)}'>` +
      `<use href='#p' stroke='#fff' stroke-width='4.2'/><use href='#p' stroke='#000' stroke-width='2.3'/></mask></defs>` +
      `<rect width='${f(w)}' height='${f(h)}' mask='url(#m)'/><g fill='none' stroke='#000' stroke-width='.8'>${heart}</g>`,
    w,
    h,
  );
}

/** One star of the lattice and its neighbours, in rings, dissolving at the rim */
function rosette(ground) {
  const s = 58;
  const R = 300;
  const { a } = tiling(s, 1, 1);
  const { tiles } = tiling(s, 2 * a, 2 * a * Math.sqrt(3));
  const centre = [a, a * Math.sqrt(3)];
  const near = tiles.map((t) => t.map(([x, y]) => [x - centre[0], y - centre[1]])).filter((t) => t.some(([x, y]) => Math.hypot(x, y) < 250));
  const d = strokes(near.flatMap((t) => starsIn(t, ANGLE)));
  const box = `x='-${R}' y='-${R}' width='${2 * R}' height='${2 * R}'`;
  return svg(
    [-R, -R, 2 * R, 2 * R],
    `<defs>${gold('g', ground)}<radialGradient id='h'><stop offset='.5' stop-color='#fff'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient>` +
      `<path id='p' d='${d}' fill='none' stroke-linejoin='round'/><clipPath id='c'><circle r='246'/></clipPath>` +
      `<mask id='m' maskUnits='userSpaceOnUse' ${box}><circle r='${R}' fill='url(#h)'/></mask>` +
      `<mask id='s' maskUnits='userSpaceOnUse' ${box}><use href='#p' stroke='#fff' stroke-width='6'/><use href='#p' stroke='#333' stroke-width='4.4'/></mask></defs>` +
      `<g mask='url(#m)'><rect ${box} fill='url(#g)' mask='url(#s)' clip-path='url(#c)'/><g fill='none' stroke='url(#g)'><path d='${chords(12, 5, 34)}'/><circle r='40' stroke-width='.8'/>` +
      `<circle r='246' stroke-width='1.4'/><circle r='253' stroke-width='.8'/>${beads(268, 48, 6)}${beads(268, 96, 2.6)}<circle r='283' stroke-width='.8'/><circle r='290' stroke-width='1.4'/></g></g>`,
  );
}

/** A keel arch: round shoulders running up almost straight to a point */
const keelHalf = (k) => {
  const [w, h] = [300 * k, 330 * k];
  return [
    [[w, 0], [w, -h * 0.42], [w * 0.72, -h * 0.66], [w * 0.36, -h * 0.84]],
    [[w * 0.36, -h * 0.84], [w * 0.2, -h * 0.92], [w * 0.06, -h * 0.97], [0, -h]],
  ];
};
export const bezier = ([a, b, c, d], t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
export const curve = ([a, b, c, d]) => `M${f(a[0])} ${f(a[1])}C${[b, c, d].map(([x, y]) => `${f(x)} ${f(y)}`).join(' ')}`;

/** The ribbed shell over al-Aqmar's entrance, its ribs running from a star medallion to a scalloped rim.
 *  The drawing ends at the springing line, so it stands on whatever lies below it. */
function keel(ground) {
  const hub = 52;
  const ribs = 25;
  const rim = (i) => {
    const u = i / (ribs - 1);
    const half = u <= 0.5 ? u * 2 : (1 - u) * 2;
    const [p1, p2] = keelHalf(0.9);
    const p = half <= 0.72 ? bezier(p1, half / 0.72) : bezier(p2, (half - 0.72) / 0.28);
    return u <= 0.5 ? p : [-p[0], p[1]];
  };
  const pts = Array.from({ length: ribs }, (_, i) => rim(i));
  const lines = pts.map(([x, y]) => {
    const l = Math.hypot(x, y);
    return line([[(x * hub) / l, (y * hub) / l], [x, y]]);
  });
  const scallops = pts.slice(1).map((b, i) => {
    const a = pts[i];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const k = 1.02 + 16 / Math.hypot(...m);
    return `M${f(a[0])} ${f(a[1])}Q${f(m[0] * k)} ${f(m[1] * k)} ${f(b[0])} ${f(b[1])}`;
  });
  const arch = (k, w) => {
    const d = keelHalf(k).map(curve).join('');
    return `<g stroke-width='${w}'><path d='${d}'/><path d='${d}' transform='scale(-1 1)'/></g>`;
  };
  return svg(
    [-352, -388, 704, 388],
    `<defs>${gold('g', ground)}</defs><g fill='none' stroke='url(#g)' stroke-linecap='round'>${arch(1, 1.4)}${arch(1.045, 0.8)}${arch(1.13, 1.7)}` +
      `<path d='${lines.join('')}' stroke-width='1'/><path d='${scallops.join('')}' stroke-width='1.2'/>` +
      `<circle r='${hub}' stroke-width='1.5'/><circle r='${hub - 7}' stroke-width='.8'/><path d='${chords(12, 5, hub - 7)}' stroke-width='.8'/></g>`,
  );
}

/** A quarter of the shell, its ribs fanning out from a corner */
function fan(ground) {
  const R = 120;
  const n = 7;
  const rays = Array.from({ length: n }, (_, i) => (90 * i) / (n - 1));
  const lines = rays.slice(1, -1).map((d) => line([at(26, d), at(R - 12, d)])).join('');
  const caps = rays.slice(1).map((d, i) => {
    const [a, b, m] = [at(R - 12, rays[i]), at(R - 12, d), at(R + 2, (rays[i] + d) / 2)];
    return `M${f(a[0])} ${f(a[1])}Q${f(m[0])} ${f(m[1])} ${f(b[0])} ${f(b[1])}`;
  });
  const arc = (r) => `M${r} 0A${r} ${r} 0 0 1 0 ${r}`;
  return svg(
    [0, 0, R + 12, R + 12],
    `<defs>${gold('g', ground, 225)}</defs><g fill='none' stroke='url(#g)' stroke-width='1.1'><path d='${lines}'/><path d='${caps.join('')}' stroke-width='1.3'/>` +
      `<path d='${arc(26)}${arc(20)}'/><path d='${arc(R + 8)}' stroke-width='.7'/></g><g fill='url(#g)'>${rays.map((d) => at(R + 3, d)).map(([x, y]) => `<circle cx='${f(x)}' cy='${f(y)}' r='1.5'/>`).join('')}</g>`,
  );
}

/** Curled wire: two scrolls meeting in a heart, about 28 wide and 26 tall, standing on y = 0 */
const HEART = 'M0 0C9 3 14 10 12.5 17C11 23 3.5 23 3.5 17.5C3.5 13.5 8.5 13 9 16.5';
const heart = (id) => `<g id='${id}'><path d='${HEART}'/><path d='${HEART}' transform='scale(-1 1)'/></g>`;
/** `wedges` × `each` hearts around a circle. With `lift`, every other one is turned to face the first. */
function wires(wedges, each, r, k, lift = 0) {
  const id = `w${wedges}`;
  const one = Array.from({ length: each }, (_, i) => {
    const turned = lift && i % 2;
    return `<use href='#w' transform='rotate(${f((360 * i) / (wedges * each))})translate(0 ${f(turned ? r + lift : r)})scale(${k} ${turned ? -k : k})'/>`;
  }).join('');
  return `<g id='${id}'>${one}</g>` + Array.from({ length: wedges - 1 }, (_, i) => `<use href='#${id}' transform='rotate(${f((360 * (i + 1)) / wedges)})'/>`).join('');
}

/** Goldsmiths' work: rings of beads and curled wire around a star */
function roundel(ground) {
  const points = 12;
  const ray = line([[0, -84], [9, -50], [0, -30], [-9, -50]], true);
  return svg(
    [-250, -250, 500, 500],
    `<defs>${gold('g', ground)}${heart('w')}</defs><g fill='none' stroke='url(#g)' stroke-width='1.3'>` +
      `<circle r='247.5' stroke-width='.8'/>${beads(240, 144, 4.4)}<circle r='233'/>` +
      `<g stroke='${GOLD[ground][1]}' stroke-width='1.4'>${wires(11, 4, 201, 1.1, 28)}</g><circle r='197'/>${beads(191, 144, 3)}<circle r='185' stroke-width='.8'/>` +
      `<g stroke='${GOLD[ground][1]}' stroke-width='.95'>${wires(6, 2, 106, 2.55)}</g>${beads(173, 24, 3.4)}${beads(173, 12, 7)}` +
      `<circle r='98'/>${beads(92, 72, 3)}<circle r='86' stroke-width='.8'/><path id='r' d='${ray}'/>` +
      Array.from({ length: points - 1 }, (_, i) => `<use href='#r' transform='rotate(${30 * (i + 1)})'/>`).join('') +
      `<circle r='27'/>${beads(21, 20, 2.6)}<circle r='15' stroke-width='.8'/><circle r='5' fill='${GOLD[ground][1]}' stroke='none'/></g>`,
  );
}

/** The rim of the same work, drawn to be as wide as a page */
function rim(ground) {
  return svg(
    [-700, -700, 1400, 1400],
    `<defs>${gold('g', ground)}${heart('w')}</defs><g fill='none' stroke='url(#g)' stroke-width='1.2'>` +
      `<circle r='697'/><circle r='692' stroke-width='.7'/>${beads(682, 420, 5)}<circle r='672' stroke-width='.7'/><circle r='667'/>` +
      `<g stroke='${GOLD[ground][1]}'>${wires(12, 8, 606, 1.55, 55)}</g>` +
      `<circle r='600'/><circle r='595' stroke-width='.7'/>${beads(587, 420, 3.6)}<circle r='579' stroke-width='.7'/>` +
      `<g stroke='${GOLD[ground][0]}' stroke-width='.9' opacity='.7'>${wires(8, 6, 545, 1.2)}</g>${beads(536, 48, 6)}</g>`,
  );
}

/** A vine with split leaves, coiling in on itself: the arabesque of Fatimid carved wood. Each leaf is
 *  drawn once, lying along a straight stem, and wound onto the coil, which keeps its shape while bending
 *  it to follow; every turn is smaller than the last, and its leaves with it. */
export const LEAF = {
  // a half-palmette, from the stem at 0 to its tip at 1: three lobes on its back, one long curve in front
  edge: [[0.1, 0.035], [0.04, 0.11, 0.09, 0.22, 0.19, 0.22], [0.26, 0.22, 0.3, 0.2, 0.31, 0.16], [0.31, 0.26, 0.38, 0.35, 0.47, 0.335], [0.54, 0.32, 0.57, 0.28, 0.56, 0.23], [0.63, 0.37, 0.88, 0.37, 1, 0.15], [0.88, 0.245, 0.74, 0.2, 0.65, 0.12], [0.56, 0.045, 0.42, 0.015, 0.31, 0.05], [0.24, 0.072, 0.16, 0.065, 0.1, 0.035]],
  veins: [
    [[0.16, 0.065], [0.13, 0.11, 0.14, 0.16, 0.19, 0.175]],
    [[0.24, 0.08], [0.33, 0.1, 0.4, 0.18, 0.45, 0.275]],
    [[0.34, 0.065], [0.5, 0.06, 0.6, 0.27, 0.85, 0.235]],
  ],
  // the small leaf that fills the other side
  bud: [[0, 0.02], [0.05, 0.09, 0.13, 0.13, 0.22, 0.115], [0.3, 0.1, 0.36, 0.13, 0.4, 0.19], [0.43, 0.12, 0.39, 0.05, 0.3, 0.035], [0.2, 0.02, 0.1, 0.045, 0, 0.02]],
};
/** Curves given as absolute points, written as short relative ones */
export function curves(list) {
  let [px, py] = [0, 0];
  const n = (v) => f(v).replace(/^(-?)0\./, '$1.');
  const step = (x, y) => `${n(x - px)} ${n(y - py)}`;
  const near = (v) => Math.round(v * 10) / 10;
  return list
    .map(({ start, by, close }) => {
      let d = `m${step(near(start[0]), near(start[1]))}`;
      [px, py] = start.map(near);
      const home = [px, py];
      for (const [x1, y1, x2, y2, x, y] of by) {
        d += `c${step(x1, y1)} ${step(x2, y2)} ${step(near(x), near(y))}`;
        [px, py] = [near(x), near(y)];
      }
      if (close) [px, py] = home;
      return d + (close ? 'z' : '');
    })
    .join('')
    .replace(/^m/, 'M')
    .replace(/ -/g, '-');
}
/** The coil: a stem that comes in along a straight line, winds inwards `turns` times, and its leaves */
export function coil({ c, r0, a0, dir, tighten, turns, leaves, lead = 0, from = 0.12, width = 0.02, first = 1 }) {
  const start = [r0 * Math.cos(a0), r0 * Math.sin(a0)];
  const pull = [-tighten * start[0] - dir * start[1], -tighten * start[1] + dir * start[0]];
  const put = (theta, w) => {
    if (theta < 0) return [0, 1].map((i) => c[i] + start[i] * Math.exp(w) + pull[i] * theta);
    const r = r0 * Math.exp(-tighten * theta + w);
    const a = a0 + dir * theta;
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  };
  const trace = (part, theta, size, side, close) => {
    const p = (x, y) => put(theta + x * size, side * y * size);
    return { start: p(...part[0]), by: part.slice(1).map((q) => [0, 2, 4].flatMap((i) => p(q[i], q[i + 1]))), close };
  };
  const end = turns * 2 * Math.PI;
  const step = (2 * Math.PI) / leaves;
  const size = step * 1.12;
  const edges = [];
  const veins = [];
  for (let i = 0, t = from - lead; t + size * 0.8 < end; i++, t += step) {
    const side = i % 2 ? -first : first;
    edges.push(trace(LEAF.edge, t, size, side, true), trace(LEAF.bud, t + step * 0.32, size, -side, true));
    for (const v of LEAF.veins) veins.push(trace(v, t, size, side));
  }
  // the stem: two edges drawing together
  const parts = Math.ceil((end + lead) / 0.4);
  const along = Array.from({ length: parts + 1 }, (_, i) => -lead + ((end + lead) * i) / parts);
  const taper = (t) => width * (1 - 0.4 * Math.max(0, t / end));
  const stem = [1, -1].map((side) => {
    const at0 = (t) => put(t, side * taper(t));
    const slope = (t) => [0, 1].map((i) => (at0(t + 1e-3)[i] - at0(t - 1e-3)[i]) / 2e-3);
    return {
      start: at0(along[0]),
      by: along.slice(1).map((t, i) => {
        const a = along[i];
        const third = (t - a) / 3;
        const [p, q, u, v] = [at0(a), at0(t), slope(a), slope(t)];
        return [p[0] + u[0] * third, p[1] + u[1] * third, q[0] - v[0] * third, q[1] - v[1] * third, ...q];
      }),
    };
  });
  return { edges: curves(edges), veins: curves(veins), stem: curves(stem), put, end };
}
/** The palmette a vine ends in, from its foot at 0,0 towards the right */
const PALMETTE = 'M46 0C38-10 29-10 25-7C31-19 24-29 14-26C8-24 7-15 10-8C4-16-6-16-7-9C-7-4-3-1 0 0';
function arabesque(ground) {
  const tighten = 0.115;
  const a0 = 0.7;
  const v = coil({ c: [256, 232], r0: 214, a0, dir: 1, tighten, turns: 1.9, leaves: 6.5, lead: 0.75, from: 0.02, first: -1 });
  const [cx, cy] = v.put(v.end, 0);
  const heading = ((a0 + v.end + Math.PI / 2 + Math.atan(tighten)) * 180) / Math.PI;
  const body = `fill='${GOLD[ground][1]}' fill-opacity='.16'`;
  return svg(
    [0, 0, 540, 530],
    `<defs>${gold('g', ground)}</defs><g fill='none' stroke='url(#g)' stroke-linejoin='round' stroke-linecap='round' stroke-width='1.3'>` +
      `<path d='${v.edges}' ${body}/><path d='${v.veins}' stroke-width='.8'/><path d='${v.stem}'/>` +
      `<g transform='translate(${f(cx)} ${f(cy)})rotate(${f(heading)})scale(.9)' ${body}><path d='${PALMETTE}'/><path d='${PALMETTE}' transform='scale(1 -1)'/><path d='M2 0H34M3-2C9-7 14-13 17-20M3 2C9 7 14 13 17 20' stroke-width='.8'/></g></g>`,
  );
}

/** A lozenge between two beads, for dividers and under titles */
const lozenge = (ground) => svg([-24, -8, 48, 16], `<g fill='${GOLD[ground][1]}'><path d='M0-7L7 0L0 7L-7 0Z'/><circle cx='-16' r='1.9'/><circle cx='16' r='1.9'/></g>`);

/** Stepped merlons, one to a tile, and the gilded line that follows them a little outside */
const STEP = { w: 5, h: 8, n: 4, top: 10, gap: 16 };
const MERLON = { w: STEP.top + 2 * STEP.w * (STEP.n - 1) + STEP.gap, h: STEP.h * STEP.n + 5 };
function merlonTop(outside = 0) {
  const left = Array.from({ length: STEP.n }, (_, i) => {
    const x = STEP.gap / 2 + STEP.w * i - outside;
    return [[x, MERLON.h - STEP.h * i - (i ? outside : 0)], [x, MERLON.h - STEP.h * (i + 1) - outside]];
  }).flat();
  return [...left, ...[...left].reverse().map(([x, y]) => [MERLON.w - x, y])];
}
const merlonTile = (body) => svg([0, 0, MERLON.w, MERLON.h], body, MERLON.w, MERLON.h);
const merlon = () => merlonTile(`<path d='${line(merlonTop(), true)}'/>`);
const merlonLine = () => merlonTile(`<path d='${line(merlonTop(3.5))}' fill='none' stroke='#000'/>`);

/** Two strands plaited over and under, between rules, with a bead in each eye. A repeating tile. */
function braid() {
  const [wave, mid] = [36, 12];
  const strand = (sign, overAtEven) => {
    const runs = [[]];
    for (let x = -1; x <= wave + 1; x += 0.5) {
      const k = Math.round(x / (wave / 2)); // the strands cross at every half wave
      const under = (k % 2 === 0) !== overAtEven;
      if (under && Math.abs(x - (k * wave) / 2) < 2.6) runs.push([]);
      else runs[runs.length - 1].push([x, mid + sign * 7.2 * Math.sin((2 * Math.PI * x) / wave)]);
    }
    return runs.filter((r) => r.length > 1).map((r) => line(r)).join('');
  };
  return svg(
    [0, 0, wave, 24],
    `<g fill='none' stroke='#000'><path d='${strand(1, true)}${strand(-1, false)}' stroke-width='1.5'/><path d='M0 1H${wave}M0 23H${wave}'/></g><circle cx='9' cy='12' r='1.7'/><circle cx='27' cy='12' r='1.7'/>`,
    wave,
    24,
  );
}

/** A keel arch on straight legs, 400 by 300, or `out` further out all round */
function opening(out = 0) {
  const spring = 176;
  const grow = ([x, y]) => [x * (1 + out / 200), y * (1 + (out * 1.4) / 176)];
  const right = [
    [[200, 0], [200, -66], [176, -102], [126, -126]].map(grow),
    [[126, -126], [84, -146], [30, -152], [0, -176]].map(grow),
  ];
  const at = ([x, y], s) => `${f(200 + s * x)} ${f(spring + y)}`;
  const up = ([, b, c, d]) => `C${at(b, -1)} ${at(c, -1)} ${at(d, -1)}`;
  const down = ([a, b, c]) => `C${at(c, 1)} ${at(b, 1)} ${at(a, 1)}`;
  return `M${f(-out)} 300V${spring}${up(right[0])}${up(right[1])}${down(right[1])}${down(right[0])}V300`;
}
const arch = () => svg([0, 0, 400, 300], `<path d='${opening()}Z'/>`).replace("<svg ", "<svg preserveAspectRatio='none' ");
function archLine(ground) {
  const boss = (x) =>
    `<g transform='translate(${x} 27)'><circle r='19'/><circle r='15.5' stroke-width='.7'/>${beads(11.2, 18, 2)}<path d='${line(Array.from({ length: 16 }, (_, i) => at(i % 2 ? 3.2 : 7.6, i * 22.5)), true)}' stroke-width='.8'/></g>`;
  return svg(
    [-12, -18, 424, 318],
    `<defs>${gold('g', ground, 120)}</defs><g fill='none' stroke='url(#g)' stroke-width='1.3'><path d='${opening(4)}'/><path d='${opening(8.5)}' stroke-width='.7'/>${boss(22)}${boss(378)}</g>`,
  );
}

/* ---- medallions for the margin, standing around 0,0 in a box 120 by 206 ---- */

/** Fine stems above and below, with a leaf bud and a bead: the finials of a marginal medallion */
const finials = (top, bottom) =>
  [1, -1]
    .map(
      (s) =>
        `<g transform='translate(0 ${f(s > 0 ? -top : bottom)})scale(1 ${s})'><path d='M0 0V-12M0-12C-5-17-4-23 0-28C4-23 5-17 0-12ZM0-28V-40' stroke-width='.9'/><circle cy='-43' r='1.5' fill='url(#g)' stroke='none'/><circle cx='-6' cy='-9' r='1.1' fill='url(#g)' stroke='none'/><circle cx='6' cy='-9' r='1.1' fill='url(#g)' stroke='none'/></g>`,
    )
    .join('');
export const turned = (n, d, from = 0) => Array.from({ length: n }, (_, i) => `<use href='#${d}' transform='rotate(${f(from + (360 * i) / n)})'/>`).join('');
const medal = (ground, [top, bottom], body, defs = '') =>
  svg([-60, -103, 120, 206], `<defs>${gold('g', ground)}${defs}</defs><g fill='none' stroke='url(#g)' stroke-width='1.3' stroke-linejoin='round' stroke-linecap='round'>${body}${finials(top, bottom)}</g>`);
export const tint = (ground, o = 0.14) => `fill='${GOLD[ground][1]}' fill-opacity='${o}'`;

/** 1: eight lobes around an eight-petalled flower */
function medalRosette(ground) {
  const lobes = Array.from({ length: 8 }, (_, i) => {
    const [a, b] = [at(39, i * 45 - 22.5), at(39, i * 45 + 22.5)];
    return `${i ? '' : `M${f(a[0])} ${f(a[1])}`}A17.5 17.5 0 0 1 ${f(b[0])} ${f(b[1])}`;
  }).join('');
  return medal(
    ground,
    [46.5, 46.5],
    `<path d='${lobes}Z' ${tint(ground)}/><circle r='34' stroke-width='.8'/>${beads(29.5, 32, 2.3)}<circle r='25'/>${turned(8, 'p')}<circle r='4.5' fill='url(#g)' stroke='none'/>`,
    `<path id='p' d='M0-7C-6-12-6-18 0-23C6-18 6-12 0-7Z' stroke-width='1'/>`,
  );
}
/** 2: an almond, with a small tree of leaves inside */
function medalAlmond(ground) {
  const almond = (h, w) => {
    const [a, b, c] = [f(w * 0.5), f(h * 0.7), f(h * 0.36)];
    return `M0 ${-h}C${a}-${b} ${w}-${c} ${w} 0C${w} ${c} ${a} ${b} 0 ${h}C-${a} ${b}-${w} ${c}-${w} 0C-${w}-${c}-${a}-${b} 0 ${-h}Z`;
  };
  const leaf = 'M0 0C1-9 8-15 19-17C18-6 11 2 0 0Z';
  const pair = (y, k) => `<g transform='translate(0 ${y})scale(${k})'><path d='${leaf}'/><path d='${leaf}' transform='scale(-1 1)'/></g>`;
  return medal(
    ground,
    [56, 56],
    `<path d='${almond(56, 34)}' ${tint(ground)}/><path d='${almond(48.5, 28.5)}' stroke-width='.8'/><g stroke-width='1' ${tint(ground, 0.24)}><path d='M0 37V-16' fill='none'/>${pair(29, 0.78)}${pair(13, 1.05)}${pair(-3, 0.8)}<path d='M0-15C-6-21-5-29 0-37C5-29 6-21 0-15Z'/></g>`,
  );
}
/** 3: a palmette: a leaf between two pairs of half-palmettes, tied over two scrolls */
function medalPalmette(ground) {
  const inner = 'M0 10C9 2 13-9 13-21C13-32 23-38 30-32C36-26 31-18 25-21C29-10 20 8 0 17';
  const outer = 'M0 20C14 16 25 7 30-4C34-12 44-13 47-6C49 0 44 5 39 2C38 14 22 25 0 28';
  const scroll = 'M4 33C12 32 16 37 22 39C29 41 33 34 28 31C25 29 22 33 25 35';
  return medal(
    ground,
    [48, 40],
    `<g ${tint(ground, 0.18)}>${[1, -1].map((s) => `<g transform='scale(${s} 1)'><path d='${inner}'/><path d='${outer}'/><path d='${scroll}' fill='none'/></g>`).join('')}<path d='M0 12C-12-4-11-30 0-48C11-30 12-4 0 12Z'/></g>` +
      `<path d='M0 8V-32M0-2C4-8 6-14 6-21M0-2C-4-8-6-14-6-21' stroke-width='.8'/><path d='M-5 29.5H5M-5 33H5M0 33V40' stroke-width='1.1'/>`,
  );
}
/** 4: two squares laid across each other in a ring of beads */
function medalSquares(ground) {
  const squares = [0, 45].map((t) => line(ngon(4, 36, t), true)).join('');
  const inner = [0, 45].map((t) => line(ngon(4, 30.5, t), true)).join('');
  return medal(
    ground,
    [50, 50],
    `<circle r='50'/>${beads(45, 48, 2.3)}<circle r='40.5' stroke-width='.8' ${tint(ground)}/><path d='${squares}'/><path d='${inner}' stroke-width='.8'/>${turned(8, 'k', 22.5)}<circle r='9.5' stroke-width='.9'/>${beads(5.6, 10, 1.8)}<circle r='2' fill='url(#g)' stroke='none'/>`,
    `<path id='k' d='M0-11L4-15.5L0-20.5L-4-15.5Z' stroke-width='.8'/>`,
  );
}
/** 5: a drop, point upwards, filled with curled wire */
function medalDrop(ground) {
  const drop = (k, y = 0) => `M0 ${f(-56 * k + y)}C${f(6 * k)} ${f(-34 * k + y)} ${f(36 * k)} ${f(-18 * k + y)} ${f(36 * k)} ${f(12 * k + y)}A${f(36 * k)} ${f(36 * k)} 0 0 1 ${f(-36 * k)} ${f(12 * k + y)}C${f(-36 * k)} ${f(-18 * k + y)} ${f(-6 * k)} ${f(-34 * k + y)} 0 ${f(-56 * k + y)}Z`;
  return medal(
    ground,
    [52, 52],
    `<g transform='translate(0 4)'><path d='${drop(1)}' ${tint(ground)}/><path d='${drop(0.86, 1.6)}' stroke-width='.8'/><g transform='translate(0 13)' stroke-width='1'>${beads(17, 24, 2)}${turned(6, 'w')}<circle r='3' fill='url(#g)' stroke='none'/></g><path d='M0-8V-26M0-14C4-18 5-22 4-27M0-14C-4-18-5-22-4-27' stroke-width='.8'/></g>`,
    `<g id='w'><path d='M0-4C-4-7-4-12 0-14C4-12 4-7 0-4Z'/><path d='M0-20C5-19 8-22 6-25C5-27 2-26 3-24M0-20C-5-19-8-22-6-25C-5-27-2-26-3-24' stroke-width='.8'/></g>`,
  );
}

/* ------------------------------------------------------------------ out */

const ART = {
  'orn-lattice': lattice(),
  'orn-braid': braid(),
  'orn-merlon': merlon(),
  'orn-merlon-line': merlonLine(),
  'orn-rosette': rosette('ivory'),
  'orn-rosette-dark': rosette('dark'),
  'orn-keel': keel('dark'),
  'orn-fan': fan('ivory'),
  'orn-fan-dark': fan('dark'),
  'orn-roundel': roundel('dark'),
  'orn-rim': rim('dark'),
  'orn-vine': arabesque('dark'),
  'orn-lozenge': lozenge('ivory'),
  'orn-lozenge-dark': lozenge('dark'),
  'orn-arch': arch(),
  'orn-arch-line': archLine('ivory'),
  'orn-medal-1': medalRosette('ivory'),
  'orn-medal-2': medalAlmond('ivory'),
  'orn-medal-3': medalPalmette('ivory'),
  'orn-medal-4': medalSquares('ivory'),
  'orn-medal-5': medalDrop('ivory'),
};

const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const css = `/* The site's gold ornaments. Written by scripts/ornaments.mjs: change that and run it again, not this. */
:root {
${Object.entries(ART)
  .map(([name, s]) => `  --${name}: ${uri(s)};`)
  .join('\n')}
}
`;
// other scripts import the drawing tools above without writing anything
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(path.join(here, '..', 'styles', 'ornaments.css'), css);

  const preview = process.argv.indexOf('--preview');
  if (preview > 0) {
    const dir = path.resolve(process.argv[preview + 1]);
    mkdirSync(dir, { recursive: true });
    for (const [name, s] of Object.entries(ART)) writeFileSync(path.join(dir, `${name}.svg`), s);
  }
  for (const [name, s] of Object.entries(ART)) console.log(`${name.padEnd(18)} ${(s.length / 1024).toFixed(1)} KB`);
  console.log(`styles/ornaments.css ${(css.length / 1024).toFixed(0)} KB`);
}
