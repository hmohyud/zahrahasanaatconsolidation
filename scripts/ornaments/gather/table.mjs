/**
 * A great round table seen from one side: an inlaid top in perspective, running out of the picture.
 * Twenty places, each with a roundel of its own, and one strap that visits them all, over and under
 * itself, around a common centre. For "Vision" on the page of Humrahe Khair.
 *
 * It is worked out flat, the table's radius being 1 and its centre 0,0, and then looked at from a
 * balcony: `see` gives the place on the screen of a point of the table, or of one above it.
 */
import { f, svg, GOLD } from '../tools.mjs';

const PLACES = 20;
const SKIP = 7; // the strap goes from each place to the seventh after it, and so through all twenty
const RAD = Math.PI / 180;

/* ---- the eye ---- */
const SCALE = 680; // pixels to the table's radius, at its centre
const FAR = 3; // how far away the eye is, in the same radii
const TILT = 47 * RAD;
const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];
const see = ([x, y], up = 0) => {
  const k = (SCALE * FAR) / (FAR + y * COS - up * SIN);
  return [x * k, -(y * SIN + up * COS) * k];
};
/** How much smaller things look there than at the table's centre */
const nearness = (y) => FAR / (FAR + y * COS);

/* ---- shapes: rows of [letter, …points], turned into a path as they are seen ---- */
const path = (rows, place = (p) => p, up = 0) =>
  rows
    .map(([letter, ...pts]) => letter + pts.map((p) => see(place(p), up).map(f).join(' ')).join(' '))
    .join('')
    .replace(/ -/g, '-');
const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const poly = (pts, close = true) => [['M', pts[0]], ...pts.slice(1).map((p) => ['L', p]), ...(close ? [['Z']] : [])];
const K = 0.5523;
const circle = (r, [x, y] = [0, 0]) => [
  ['M', [x + r, y]],
  ['C', [x + r, y + r * K], [x + r * K, y + r], [x, y + r]],
  ['C', [x - r * K, y + r], [x - r, y + r * K], [x - r, y]],
  ['C', [x - r, y - r * K], [x - r * K, y - r], [x, y - r]],
  ['C', [x + r * K, y - r], [x + r, y - r * K], [x + r, y]],
  ['Z'],
];
const spin = (rows, a) => rows.map(([l, ...pts]) => [l, ...pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])]);
const round = (n, one, from = 0) => Array.from({ length: n }, (_, i) => spin(one, from + (2 * Math.PI * i) / n)).flat();
const star = (n, k, R) => Array.from({ length: n }, (_, i) => [['M', at(R, (2 * Math.PI * i) / n)], ['L', at(R, (2 * Math.PI * (i + k)) / n)]]).flat();

/** The shapes that close, and the lines that do not: across the ends of a line a tone would stop straight */
function sorted(rows) {
  const lines = [];
  for (const row of rows) row[0] === 'M' ? lines.push([row]) : lines[lines.length - 1].push(row);
  const closes = (line) => line[line.length - 1][0] === 'Z';
  return { shapes: lines.filter(closes).flat(), lines: lines.filter((l) => !closes(l)).flat() };
}

/** A petal along the first axis, from `a` to `b`, `w` wide */
const petal = (a, b, w) => [['M', [a, 0]], ['C', [a + (b - a) * 0.25, w], [a + (b - a) * 0.62, w], [b, 0]], ['C', [a + (b - a) * 0.62, -w], [a + (b - a) * 0.25, -w], [a, 0]], ['Z']];

/* ---- the roundels, each inside a circle of radius 1 ---- */
const ROUNDELS = [
  // an eight-petalled flower
  () => [...round(8, petal(0.24, 0.8, 0.2)), ...circle(0.17)],
  // two squares laid across each other
  () => [...poly([0, 1, 2, 3].map((i) => at(0.8, (i * Math.PI) / 2))), ...poly([0, 1, 2, 3].map((i) => at(0.8, (i * Math.PI) / 2 + Math.PI / 4))), ...circle(0.36), ...round(8, petal(0.08, 0.32, 0.07))],
  // a wheel of bent blades
  () => round(7, [['M', [0, 0]], ['C', [0.3, -0.22], [0.68, -0.12], [0.8, 0.16]], ['C', [0.62, 0.02], [0.32, 0.06], [0, 0]], ['Z']]),
  // five lobes, one within the other
  () => [0.8, 0.52].flatMap((R) => round(5, [['M', at(R * 0.62, -Math.PI / 5)], ['C', at(R * 1.28, -Math.PI / 5.2), at(R * 1.28, Math.PI / 5.2), at(R * 0.62, Math.PI / 5)]])).concat(circle(0.12)),
  // a twelve-pointed star
  () => [...star(12, 5, 0.82), ...circle(0.21)],
  // a shell, its ribs opening away from the middle of the table
  () => {
    const [n, foot] = [7, [-0.62, 0]];
    const end = (i) => [foot[0] + 1.24 * Math.cos((i / n - 0.5) * 1.7), 1.24 * Math.sin((i / n - 0.5) * 1.7) * 0.86];
    const ribs = Array.from({ length: n + 1 }, (_, i) => [['M', foot], ['L', end(i)]]).flat();
    const rim = Array.from({ length: n }, (_, i) => {
      const [a, b] = [end(i), end(i + 1)];
      const out = [(a[0] + b[0]) / 2 - foot[0], (a[1] + b[1]) / 2];
      const m = [foot[0] + out[0] * 1.14, out[1] * 1.14];
      return [['M', a], ['C', [a[0] + (m[0] - a[0]) * 0.8, a[1] + (m[1] - a[1]) * 0.8], [b[0] + (m[0] - b[0]) * 0.8, b[1] + (m[1] - b[1]) * 0.8], b]];
    }).flat();
    return [...ribs, ...rim];
  },
  // four loops, knotted
  () => [...round(4, [['M', [0.14, 0.14]], ['C', [0.5, 0.52], [0.86, 0.34], [0.8, 0]], ['C', [0.86, -0.34], [0.5, -0.52], [0.14, -0.14]], ['Z']]), ...circle(0.46)],
  // scales
  () => {
    const out = [];
    const s = 0.4;
    for (let row = -2; row <= 2; row++)
      for (let col = -3; col <= 2; col++) {
        const [x, y] = [row * s * 0.86 - 0.1, (col + (row % 2 ? 0.5 : 0) + 0.25) * s * 1.15];
        const h = s * 0.575;
        if (Math.hypot(x + s * 0.4, y) < 0.62) out.push(['M', [x, y - h]], ['C', [x + s * 0.72, y - h], [x + s * 0.72, y + h], [x, y + h]]);
      }
    return out;
  },
  // a palmette
  () => [
    ...petal(-0.3, 0.8, 0.17),
    ...[1, -1].flatMap((s) => [
      ['M', [-0.3, 0]], ['C', [0.05, 0.12 * s], [0.42, 0.24 * s], [0.52, 0.52 * s]], ['C', [0.3, 0.6 * s], [-0.05, 0.44 * s], [-0.3, 0]], ['Z'],
      ['M', [-0.36, 0]], ['C', [-0.2, 0.3 * s], [-0.08, 0.5 * s], [0.06, 0.74 * s]], ['C', [-0.3, 0.72 * s], [-0.5, 0.36 * s], [-0.36, 0]], ['Z'],
      ['M', [-0.4, 0]], ['C', [-0.5, 0.2 * s], [-0.6, 0.34 * s], [-0.68, 0.4 * s]],
    ]),
  ],
  // ten points, with a flower between
  () => [...star(10, 3, 0.82), ...round(10, petal(0.12, 0.42, 0.07))],
  // eight hearts, their points to a ring in the middle
  () => [
    ...round(8, [
      ['M', [0.3, 0]], ['C', [0.38, 0.09], [0.5, 0.25], [0.68, 0.235]], ['C', [0.85, 0.22], [0.86, 0.05], [0.7, 0]],
      ['C', [0.86, -0.05], [0.85, -0.22], [0.68, -0.235]], ['C', [0.5, -0.25], [0.38, -0.09], [0.3, 0]], ['Z'],
    ]),
    ...circle(0.19),
  ],
  // a woven ground
  () => {
    const out = [];
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const [x, y] = [i * 0.3, j * 0.3];
        if (Math.hypot(x, y) > 0.72) continue;
        const [a, b] = (i + j) % 2 ? [0.13, 0.055] : [0.055, 0.13];
        out.push(...poly([[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]));
      }
    return out;
  },
];
/** Which roundel stands at which place, going round from the right: no two alike side by side, and none
 *  twice in the part of the table that is seen */
const ORDER = [6, 1, 8, 11, 3, 0, 9, 2, 7, 4, 5, 10, 1, 6, 0, 3, 8, 2, 11, 4];

/* ---- the strap, in pieces: under every second one it meets, and at last under the centre ---- */
function strap(R, half, centre) {
  const ends = Array.from({ length: PLACES }, (_, i) => at(R, (2 * Math.PI * i) / PLACES));
  const lines = ends.map((a, i) => [a, ends[(i + SKIP) % PLACES]]);
  const long = Math.hypot(lines[0][1][0] - lines[0][0][0], lines[0][1][1] - lines[0][0][1]);
  const inner = R * Math.cos((Math.PI * SKIP) / PLACES); // how near the strap comes to the middle
  // how much further the outer edge runs than the inner one, at the tip where two straps meet
  const lean = half / Math.tan((Math.PI * (PLACES - 2 * SKIP)) / PLACES / 2);
  const edges = [];
  const bands = [];
  for (const [a, b] of lines) {
    const u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const on = (t, side) => [a[0] + u[0] * t - u[1] * half * side, a[1] + u[1] * t + u[0] * half * side];
    // where the others cross it: at the same places on every strap, from both its ends
    const crossings = Array.from({ length: SKIP - 1 }, (_, i) => {
      const turn = (Math.PI * (SKIP - 1 - i)) / PLACES;
      return { t: long / 2 - inner * Math.tan(turn), turn: 2 * turn };
    }).filter((c) => c.t < long / 2 - Math.sqrt(centre ** 2 - inner ** 2) + 3 * half);
    for (const back of [false, true]) {
      // under the first, over the second, and so on; the other way round from the other end
      const gaps = crossings.filter((_, i) => (i % 2 === 0) !== back);
      const put = (t, side) => (back ? on(long - t, side) : on(t, side));
      // the pieces of the edge nearer the middle of the table, and of the other
      const pieces = [1, -1].map((side) => {
        const end = long / 2 - Math.sqrt(centre ** 2 - (inner - side * half) ** 2);
        const cuts = [side * lean];
        for (const { t, turn } of gaps) {
          const [across, shift] = [(half * 1.55) / Math.sin(turn), (half * side) / Math.tan(turn)];
          cuts.push(t - shift - across, t - shift + across);
        }
        cuts.push(end);
        return Array.from({ length: cuts.length / 2 }, (_, i) => [cuts[2 * i], Math.min(cuts[2 * i + 1], end)]);
      });
      pieces[0].forEach(([a0, a1], i) => {
        const [b0, b1] = pieces[1][i];
        if (a1 > a0) edges.push(['M', put(a0, 1)], ['L', put(a1, 1)]);
        if (b1 > b0) edges.push(['M', put(b0, -1)], ['L', put(b1, -1)]);
        if (a1 > a0 && b1 > b0) bands.push(...poly([put(a0, 1), put(a1, 1), put(b1, -1), put(b0, -1)]));
      });
    }
  }
  return { edges, bands };
}

/* ---- the picture ---- */
const ring = (r, up = 0) => {
  // a circle seen in perspective is an ellipse, a little below where one expects its middle
  const [top, bottom] = [see([0, r], up)[1], see([0, -r], up)[1]];
  const far = FAR - up * SIN;
  return `<ellipse cy='${f((top + bottom) / 2)}' rx='${f((SCALE * FAR * r) / Math.sqrt(far * far - r * r * COS * COS))}' ry='${f((bottom - top) / 2)}'/>`;
};
/** Beads around a circle, larger where they are nearer, in three sizes */
function beads(r, n, size, from = 0) {
  const groups = [[], [], []];
  for (let i = 0; i < n; i++) {
    const p = at(r, from + (2 * Math.PI * i) / n);
    const near = nearness(p[1]);
    groups[near < 0.92 ? 0 : near < 1.1 ? 1 : 2].push(`M${see(p).map(f).join(' ')}h0`);
  }
  return groups.map((g, i) => `<path d='${g.join('').replace(/ -/g, '-')}' stroke-width='${f(size * [0.78, 1, 1.3][i])}'/>`).join('');
}

export function table(ground, box) {
  const [light, middle, deep] = GOLD[ground];
  const roundels = Array.from({ length: PLACES }, (_, i) => {
    const a = (2 * Math.PI * i) / PLACES;
    const [c, r] = [at(0.815, a), 0.106];
    const put = ([x, y]) => [c[0] + r * (x * Math.cos(a) - y * Math.sin(a)), c[1] + r * (x * Math.sin(a) + y * Math.cos(a))];
    const inside = sorted(ROUNDELS[ORDER[i]]());
    return { rim: path([...circle(1), ...circle(0.9)], put), wash: path(circle(1), put), shapes: path(inside.shapes, put), lines: path(inside.lines, put) };
  });
  // between two places a bud of three leaves, opening to the rim, over a small leaf that points to the middle
  const buds = Array.from({ length: PLACES }, (_, i) => {
    const a = (2 * Math.PI * (i + 0.5)) / PLACES;
    const leaf = (turn, l, w) => spin(spin(petal(0, l, w), turn).map(([c, ...pts]) => [c, ...pts.map(([x, y]) => [x + 0.842, y])]), a);
    return path([...leaf(0, 0.092, 0.016), ...leaf(0.42, 0.074, 0.01), ...leaf(-0.42, 0.074, 0.01), ...spin(petal(0.808, 0.716, 0.019), a)]);
  }).join('');
  const woven = strap(0.609, 0.0125, 0.348);
  const heart = path([...round(20, petal(0.152, 0.292, 0.021), Math.PI / 20), ...round(10, petal(0.055, 0.134, 0.021))]);
  const between = path(round(20, petal(0.215, 0.292, 0.011)));
  return svg(
    box,
    `<defs><linearGradient id='g' gradientUnits='userSpaceOnUse' x1='${f(box[0])}' y1='${f(box[1])}' x2='${f(box[0] + box[2])}' y2='${f(box[1] + box[3])}'>` +
      [[0, light], [0.3, middle], [0.52, light], [0.74, deep], [1, middle]].map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('') +
      `</linearGradient></defs><g fill='none' stroke='url(#g)' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'>` +
      `<g fill='${middle}' fill-opacity='.09' stroke='none'><path d='${roundels.map((r) => r.wash).join('')}'/></g>` +
      `<g stroke-width='.9'>${ring(1.13)}<g opacity='.7'>${ring(1.34)}</g><g opacity='.45'>${ring(1.66)}</g></g>${beads(1.13, 60, 3.4)}<g opacity='.7'>${beads(1.34, 40, 3.4)}</g>` +
      `${ring(1.012)}<g stroke-width='.8'>${ring(0.992)}${ring(0.944)}${ring(0.686)}${ring(0.638)}</g>${ring(0.95)}${ring(0.692)}` +
      `${beads(0.971, 120, 3.6)}${beads(0.665, 80, 3)}` +
      `<path d='${roundels.map((r) => r.rim).join('')}'/><g stroke-width='1'><path d='${roundels.map((r) => r.shapes).join('')}' fill='${middle}' fill-opacity='.14'/><path d='${roundels.map((r) => r.lines).join('')}'/></g><path d='${buds}' stroke-width='.9' fill='${middle}' fill-opacity='.13'/>` +
      `<path d='${path(woven.bands)}' fill='${middle}' fill-opacity='.13' stroke='none'/><path d='${path(woven.edges)}' stroke-width='1.1'/>` +
      `${ring(0.348)}<g stroke-width='.8'>${ring(0.308)}${ring(0.144)}</g>${beads(0.328, 80, 2.8)}<path d='${heart}' stroke-width='1' fill='${middle}' fill-opacity='.13'/><path d='${between}' stroke-width='.8'/>${ring(0.04)}</g>`,
  );
}
