/** Two streams, one light and one dark, meet at a point of land where carnations flower. They run on in one bed, side by side at
 *  first, curl into each other, and end as one: for the meetings of people of different ways. */
import { lengths } from '../arabesque.mjs';
import { Painting, branch, blade, strip, wood, on, add, beside, chance, last, mix, through, way, RAD } from './plants/paint.mjs';

const N = 260;
/** A line through some places, in N equal steps */
const evenly = (knots) => {
  const line = through(knots, 2);
  const run = lengths(line);
  let j = 1;
  return Array.from({ length: N + 1 }, (_, i) => {
    const s = (last(run) * i) / N;
    while (j < line.length - 1 && run[j] < s) j++;
    const t = (s - run[j - 1]) / (run[j] - run[j - 1] || 1);
    return [mix(line[j - 1][0], line[j][0], t), mix(line[j - 1][1], line[j][1], t)];
  });
};
const halfway = (p, q, t = 0.5) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
const between = (a, b, t) => a.map((p, i) => halfway(p, b[i], t));

/* ------------------------------------------------------------------ the water */

/** One water, in long strokes of the brush that run side by side from one bank to the other and end one after the other: `ends`, the
 *  share of its way each stroke goes. Its ripples are where two strokes meet, broken here and there; they begin at `calm` */
function strokes(paint, [a, b], { ends, wash, waves, swell, calm = 0 }, luck) {
  const K = ends.length;
  const edges = Array.from({ length: K + 1 }, (_, k) =>
    between(a, b, k / K).map((p, i) => (k % K ? add(p, [0, 1].map((c) => b[i][c] - a[i][c]), (swell / K) * Math.sin((i / N) * waves * 6.28 + k * 1.3)) : p)),
  );
  const whole = Math.round(N * Math.min(...ends) * 0.72);
  const washed = ends.map((end, k) => {
    const to = Math.round(N * end);
    const from = to * 0.72;
    // it thins out over the last part of its way
    const row = (side) => edges[k + side].slice(whole - 2, to + 1).map((p, i) => halfway(p, edges[k + 1 - side][i + whole - 2], 0.5 * Math.max(0, (i + whole - 2 - from) / (to - from)) ** 1.6));
    return strip(row(0), row(1));
  });
  paint.lay({ edge: [strip(a.slice(0, whole), b.slice(0, whole))] }, { wash, weight: 0 }).lay({ edge: washed }, { wash, weight: 0 });
  const fine = [];
  for (let k = 1; k < K; k++)
    for (let i = Math.round(N * calm * (1 - 0.12 * (k % 3)) + luck() * 16), to = N * Math.max(ends[k - 1], ends[k]); i < to; ) {
      const long = Math.round(mix(20, 50, luck()));
      const piece = edges[k].slice(i, Math.min(to, i + long) + 1);
      if (piece.length > 7) fine.push(piece);
      i += long + 3 + Math.round(luck() * 3);
    }
  paint.lay({ fine });
}

/** Where the waters touch, the dark one rises in curls and the light one goes round them */
function curls(paint, bed, list) {
  const height = (x) => bed[Math.max(0, bed.findIndex((p) => p[0] < x))][1];
  for (const { x, r } of list) {
    const c = [x, height(x) - r * 0.86];
    const spot = ([deg, k]) => add(c, way(deg * RAD, k * r));
    const around = (k, from, to) => Array.from({ length: 15 }, (_, i) => spot([mix(from, to, i / 14), k]));
    const under = Array.from({ length: 15 }, (_, i) => mix(x - r * 1.5, x + r * 1.5, i / 14)).map((q) => [q, height(q)]);
    paint.lay({ edge: [[around(1.5, 0, -180), under]] }, { weight: 0 });
    const st = branch([[58, 1.9], [30, 1.24], [-20, 0.92], [-90, 0.82], [180, 0.76], [100, 0.62], [30, 0.47], [-60, 0.36], [-170, 0.24]].map(spot), [r * 0.62, r * 0.27, r * 0.18, r * 0.09, 0.3]);
    const row = (s) => st.p.map((_, i) => beside(st, i, s * st.w[i]));
    const above = (line) => line.slice(Math.max(0, line.findIndex((p) => p[1] < height(p[0]))));
    paint.lay({ dusk: [strip(row(1), row(-1))], line: [above(row(1)), above(row(-1))], fine: [around(1.3, -24, -158), around(1.62, -46, -136)] });
  }
}

/** Before that the dark water has little waves, one arch in another, `step` apart along it and in `rows` across, each row over the
 *  gaps of the one before */
function wavelets(paint, [a, b], { rows, step, size, arches, end }, luck) {
  const wave = paint.motif((p) => p.lay({ fine: arches.map((k) => through([[-0.5, 0], [-0.32, -0.22], [0, -0.33], [0.32, -0.22], [0.5, 0]].map(([x, y]) => [x * size * k, y * size * k]), 1.5)) }));
  for (let row = 0; row < rows; row++)
    for (let i = Math.round((row % 2 ? 0.5 : 0) * step + luck() * 2); i < N * end - row * step * 0.3; i += step) {
      const t = (row + 0.74) / rows;
      const [p, q] = [i, i + 2].map((j) => halfway(a[j], b[j], t));
      paint.use(wave, { at: p, a: Math.atan2(p[1] - q[1], p[0] - q[0]), k: Math.round(mix(1, 0.6, i / (N * end)) * mix(0.95, 1.05, luck()) * 100) / 100 });
    }
}

/* ------------------------------------------------------------------ the land */

/** Stones as the painters pile them up: soft lumps, the light on their left */
function heap(paint, r) {
  const lump = ([x, y], k, flat, lean) => {
    const turn = (from, to, inner = 1, by = 0) => Array.from({ length: 17 }, (_, i) => { const t = mix(from, to, i / 16) * RAD; return [x + r * k * (Math.cos(t) * inner * (1 + 0.1 * Math.cos(3 * t + lean)) + by), y + r * k * (Math.sin(t) * flat * inner * (1 + 0.08 * Math.sin(2 * t + lean)) + by * 0.6)]; });
    paint.lay({ edge: [[turn(0, 360)]], dusk: [[turn(-40, 130), turn(130, -40, 0.78, -0.16)]] });
  };
  lump([-0.95 * r, 0.04 * r], 0.7, 0.72, 1);
  lump([0.1 * r, -0.3 * r], 1, 0.78, 2.4);
  lump([1.05 * r, 0.16 * r], 0.6, 0.74, 0.4);
  lump([-0.1 * r, 0.42 * r], 0.46, 0.7, 4);
}

/** A carnation from the side, its foot at 0, 0, facing right: petals with a cut edge, spread like a fan over a long cup */
function carnation(paint, r, { petals, spread }) {
  const cup = r * 0.66;
  const mouth = [cup * 0.86, 0];
  const outerFirst = Array.from({ length: petals }, (_, i) => i - (petals - 1) / 2).sort((a, b) => Math.abs(b) - Math.abs(a));
  for (const i of outerFirst) {
    const a = (petals > 1 ? i / (petals - 1) : 0) * spread * RAD;
    const half = (petals > 1 ? (spread / (petals - 1)) * 0.68 : spread) * RAD;
    const R = r * (1 - 0.14 * Math.abs(i / petals));
    const rim = Array.from({ length: 9 }, (_, j) => add(mouth, way(a + mix(-half, half, j / 8), R * (0.93 + 0.07 * Math.cos(((j - 4) / 4) * 1.4)) * (j % 2 ? 1.05 : 0.95))));
    const side = (s) => through([mouth, add(mouth, way(a + s * half * 0.62, R * 0.46)), s < 0 ? rim[0] : last(rim)], 1.5);
    const low = (s) => side(s).slice(0, Math.round(side(s).length * 0.42));
    paint.lay({
      edge: [[side(-1), ...rim.slice(1).map((p, j) => [rim[j], p]), [...side(1)].reverse()]],
      dusk: [strip(low(-1), low(1))],
      fine: [-0.44, 0.02, 0.46].map((k, j) => [add(mouth, way(a + k * half, R * (j % 2 ? 0.5 : 0.6))), add(mouth, way(a + k * half * 1.1, R * 0.82))]),
    });
  }
  const wall = (s) => through([[0, s * r * 0.06], [cup * 0.16, s * r * 0.15], [cup * 0.6, s * r * 0.17], [cup, s * r * 0.21]], 1.5);
  const lip = [[cup, r * 0.21], [cup * 0.86, r * 0.1], [cup * 1.05, 0], [cup * 0.86, -r * 0.1], [cup, -r * 0.21]];
  paint.lay({ edge: [[wall(1), ...lip.slice(1).map((p, j) => [lip[j], p]), [...wall(-1)].reverse()]], dusk: [[wall(1), [last(wall(1)), [cup * 0.86, 0]], [[cup * 0.86, 0], [0, 0]]]] });
}

/* ------------------------------------------------------------------ all of it */

function rivers(size, { seed, streams: { upper, upperInner, lowerInner, lower, bed, light, dark, waves, curl }, banks, stone, stones, tuft, tufts, plant }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  paint.fade = [[paint.box[0], 0], [paint.box[0] * 0.66, 1]];
  const [u, m, n, l] = [upper, [...upperInner, ...bed], [...lowerInner, ...bed], lower].map(evenly);
  strokes(paint, [u, m], { wash: 'pale', ...light }, luck);
  strokes(paint, [n, l], { wash: 'deep', ...dark }, luck);
  wavelets(paint, [n, l], waves, luck);
  const part = (line, to) => line.slice(0, Math.round(to * N) + 1);
  paint.lay({ line: [part(u, banks[0]), part(m, banks[1]), part(n, banks[2]), part(l, banks[3])] });
  curls(paint, m, curl);

  const lumps = paint.motif((p) => heap(p, stone));
  const grass = paint.motif((p) => p.lay({ line: [[-46, 0.62], [-22, 0.86], [2, 1], [24, 0.8], [50, 0.56]].map(([lean, long]) => through([[lean * 0.06, 0], add([lean * 0.06, 0], way((lean * 0.5 - 90) * RAD, long * tuft * 0.55)), add([lean * 0.06, 0], way((lean - 90) * RAD, long * tuft))], 2)) }));
  const { stems, r, leaves } = plant;
  const kinds = { open: { petals: 5, spread: 128 }, half: { petals: 3, spread: 62 }, bud: { petals: 1, spread: 13 } };
  const heads = Object.fromEntries(Object.entries(kinds).map(([k, look]) => [k, paint.motif((p) => carnation(p, r, look))]));
  const grown = stems.map((s) => ({ ...s, st: branch(s.way, s.wide) }));
  for (const { st, leaves: at = [] } of grown) {
    // the leaves stand in pairs, narrow and bent
    for (const [u, long] of at)
      for (const s of [1, -1]) {
        const { at: foot, a } = on(st, u);
        paint.lay(blade([foot, add(foot, way(a + s * 22 * RAD, long * 0.55)), add(foot, way(a + s * 50 * RAD, long))], long * 0.05));
      }
    paint.lay(wood(st));
  }
  for (const { st, head, k = 1 } of grown) paint.use(heads[head], { at: last(st.p), a: last(st.a), k });
  for (const [knots, wide] of leaves) paint.lay(blade(knots, wide));
  for (const [x, y, k = 1, a = 0] of tufts) paint.use(grass, { at: [x, y], k, a: a * RAD });
  for (const [x, y, k = 1, flip] of stones) paint.use(lumps, { at: [x, y], k, flip, a: flip ? Math.PI : 0 });
  return paint.svg();
}

const wide = rivers('wide', {
  seed: 2,
  streams: {
    upper: [[40, -206], [-40, -196], [-108, -150], [-178, -92], [-258, -62], [-345, -82], [-430, -112], [-520, -112], [-632, -146]],
    upperInner: [[40, -132], [-40, -128], [-90, -92], [-140, -44], [-196, -8]],
    lowerInner: [[40, 70], [-40, 66], [-110, 40], [-196, -8]],
    bed: [[-268, 4], [-350, -18], [-435, -46], [-525, -52], [-632, -90]],
    lower: [[40, 158], [-50, 152], [-130, 120], [-200, 78], [-276, 66], [-354, 46], [-440, 14], [-530, 2], [-632, -40]],
    light: { ends: [0.8, 0.9, 0.74, 0.96, 0.84, 0.99], waves: 17, swell: 0.42 },
    dark: { ends: [0.92, 0.8, 0.95, 0.76, 0.86], waves: 17, swell: 0.36, calm: 0.44 },
    waves: { rows: 5, step: 14, size: 32, arches: [1, 0.66, 0.3], end: 0.5 },
    curl: [{ x: -262, r: 16 }, { x: -330, r: 15 }, { x: -392, r: 12.5 }, { x: -444, r: 10 }],
  },
  banks: [0.88, 0.72, 0.42, 0.8],
  stone: 10,
  stones: [[-190, -5, 1.1], [-246, 72, 0.8], [-104, 134, 1], [-30, 66, 0.9, true]],
  tuft: 26,
  tufts: [[-126, -140, 1, -30], [-292, -66, 0.9], [-230, 72, 0.8, 10], [-84, 146, 0.9], [-410, -106, 0.7, -10], [2, 74]],
  plant: {
    r: 36,
    stems: [
      { way: [[-34, 62], [-50, 0], [-88, -50], [-124, -72]], wide: [2, 1.6, 1.3], head: 'open', leaves: [[0.3, 34], [0.62, 26]] },
      { way: [[-28, 62], [-30, -20], [-40, -86], [-56, -132]], wide: [2.2, 1.7, 1.3], head: 'half', leaves: [[0.36, 38], [0.66, 28]] },
      { way: [[-22, 62], [-12, 0], [-10, -50], [-2, -90]], wide: [2.2, 1.7, 1.3], head: 'open', leaves: [[0.4, 34]] },
      { way: [[-36, 62], [-56, 24], [-78, 4], [-104, -4]], wide: [1.8, 1.4, 1.1], head: 'bud', k: 0.8, leaves: [[0.4, 24]] },
    ],
    leaves: [[[[-30, 62], [-60, 30], [-104, 34]], 4], [[[-26, 62], [-4, 20], [20, 6]], 4], [[[-32, 62], [-44, 24], [-76, -4]], 3.6]],
  },
});

/* the small box: two flowers, three curls, and fewer ripples */
const small = rivers('small', {
  seed: 6,
  streams: {
    upper: [[22, -91], [-22, -85], [-56, -62], [-86, -37], [-126, -28], [-170, -42], [-222, -60], [-300, -70]],
    upperInner: [[22, -54], [-20, -52], [-46, -36], [-70, -14], [-94, 0]],
    lowerInner: [[22, 36], [-20, 34], [-54, 22], [-94, 0]],
    bed: [[-130, 6], [-172, -8], [-224, -28], [-300, -40]],
    lower: [[22, 82], [-24, 79], [-62, 62], [-96, 42], [-134, 36], [-176, 20], [-226, 0], [-300, -14]],
    light: { ends: [0.82, 0.94, 0.78, 0.99], waves: 11, swell: 0.36 },
    dark: { ends: [0.94, 0.8, 0.88], waves: 11, swell: 0.3, calm: 0.46 },
    waves: { rows: 4, step: 21, size: 20, arches: [1, 0.5], end: 0.5 },
    curl: [{ x: -126, r: 9 }, { x: -164, r: 8 }, { x: -198, r: 6.4 }],
  },
  banks: [0.88, 0.7, 0.42, 0.8],
  stone: 6,
  stones: [[-90, 1, 1.1], [-118, 39, 0.8], [-14, 34, 0.9, true]],
  tuft: 15,
  tufts: [[-62, -58, 1, -30], [-146, -32, 0.9], [-108, 41, 0.8, 10], [-46, 72, 0.9]],
  plant: {
    r: 22,
    stems: [
      { way: [[-15, 32], [-22, 0], [-40, -24], [-58, -33]], wide: [1.5, 1.2, 1], head: 'open', leaves: [[0.36, 19]] },
      { way: [[-11, 32], [-10, 0], [-13, -30], [-20, -56]], wide: [1.6, 1.3, 1], head: 'half', leaves: [[0.34, 21], [0.66, 16]] },
    ],
    leaves: [[[[-13, 32], [-28, 16], [-50, 16]], 2.6], [[[-9, 32], [0, 14], [12, 6]], 2.6]],
  },
});

export const files = { 'ending-rivers': wide, 'ending-rivers-small': small };
