/** The toothbrush tree: a twig of it, the bark cut back and the end frayed to a brush, and the shoots it is cut from, with their
 *  thick leaves in pairs and small round berries. */
import { Painting, shape, put, branch, strip, wood, on, add, beside, chance, mix, through, way, RAD } from './paint.mjs';

const LEAF = shape([[0, 2], [9, 3.4], [20, 14], [40, 25], [64, 26], [88, 13], [100, 0]], { veins: [[[24, 2], [36, 10], [46, 20]], [[46, 2], [60, 10], [68, 18]]] });

/** The twig: bark with long wrinkles and the stumps of cut shoots, then bare wood, then its fibres */
function twig(paint, { way: knots, wide, bare, brush, stumps }, luck) {
  const st = branch(knots, [wide, wide * 0.92]);
  const n = st.p.length - 1;
  st.w = st.w.map((w, i) => w * (1 + 0.05 * Math.sin(i * 0.21) + 0.035 * Math.sin(i * 0.5 + 1)));
  const end = Math.round(n * (1 - bare / st.total));
  const down = Math.cos(st.a[n >> 1]) >= 0 ? 1 : -1;
  const row = (from, to, s) => st.p.slice(from, to + 1).map((_, i) => beside(st, from + i, s * st.w[from + i]));
  const ring = (i, k, bow) => Array.from({ length: 9 }, (_, j) => add(beside(st, i, (j / 4 - 1) * st.w[i] * k), way(st.a[i], bow * st.w[i] * Math.sqrt(1 - (j / 4 - 1) ** 2))));

  // the bare wood comes apart in fibres, without an end of its own: they run along it and open like a brush
  const { a } = on(st, 1);
  const fibre = (side, start, long, spread) => {
    const i = Math.round(mix(end, n, start));
    const along = st.p.slice(i, n + 1).map((_, j) => beside(st, i + j, side * st.w[i + j]));
    const foot = along[along.length - 1];
    const turn = (k) => a + (side * spread * k + mix(-5, 5, luck())) * RAD;
    const elbow = add(foot, way(turn(0.4), long * 0.45));
    return through([along[0], along[along.length >> 1], foot, elbow, add(elbow, way(turn(1.1), long * 0.55))].filter((p, j, all) => !j || Math.hypot(p[0] - all[j - 1][0], p[1] - all[j - 1][1]) > 1));
  };
  const m = Math.round(wide * 1.25);
  const each = (fn) => Array.from({ length: m }, (_, i) => fn(((i + 0.5 + mix(-0.3, 0.3, luck())) / m) * 2 - 1, i));
  const outer = [0.86, -0.86].map((side) => fibre(side, 0, brush * 0.86, 22));
  paint.lay({ line: each((side) => fibre(side * 0.8, 0.98, brush * mix(0.9, 1.1, luck()), 30)) }, { weight: 0.85 });
  paint.lay({ edge: [strip(row(end - 1, n, 0.86), row(end - 1, n, -0.86))], dusk: [strip(row(end, n, down * 0.3), row(end, n, down * 0.84))] }, { wash: 'faint', weight: 0 });
  paint.lay({ line: outer }, { weight: 1 });
  paint.lay({ fine: each((side) => fibre(side * 0.84, mix(0.1, 0.7, luck()), brush * mix(0.7, 1, luck()), 24)) });

  const fine = [];
  for (const s of [-0.62, -0.3, 0.04, 0.36, 0.66]) {
    // wrinkles that begin and end anywhere
    for (let i = Math.round(luck() * 12); i < end - 8; ) {
      const to = Math.min(end - 3, i + Math.round(mix(12, 34, luck())));
      if (to - i > 5) fine.push(st.p.slice(i, to).map((_, j) => beside(st, i + j, (s + 0.05 * Math.sin((i + j) * 0.3)) * st.w[i + j])));
      i = to + Math.round(mix(5, 16, luck()));
    }
  }
  paint.lay({ edge: [[row(0, end, 1), ring(end, 1, 0.3).reverse(), row(0, end, -1).reverse()]], dusk: [strip(row(0, end, down * 0.3), row(0, end, down * 0.92))], fine });
  paint.lay({ edge: [strip(ring(end - 1, 1, 0.3), ring(end, 0.98, 0.5))] }, { wash: 'deep' });
  for (const [u, s] of stumps) {
    const { at, a: to } = on(st, u, s);
    const knot = branch([add(at, way(to - s * 0.9, -wide * 0.5)), add(at, way(to + s * 0.7, wide * 0.55))], [wide * 0.42, wide * 0.32]);
    paint.lay(wood(knot));
    const top = on(knot, 1);
    const oval = (k) => Array.from({ length: 17 }, (_, i) => add(add(top.at, way(top.a, Math.cos((i / 8) * Math.PI) * wide * 0.16 * k)), way(top.a + Math.PI / 2, Math.sin((i / 8) * Math.PI) * wide * 0.34 * k)));
    paint.lay({ edge: [[oval(1)]] }, { wash: 'faint' }).lay({ fine: [oval(0.5)] });
  }
}

/** Berries on a loose spray: it sets out in the direction `a` and hangs */
function spray(paint, berry, { at, a, long, n }, luck) {
  const start = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const elbow = add(at, way(start, long * 0.34));
  const st = branch([at, elbow, add(elbow, way(mix(start, Math.PI / 2, 0.75), long * 0.66))], [1, 0.7]);
  const line = [st.p];
  const balls = [];
  for (let i = 0; i < n; i++) {
    const { at: foot, a: to } = on(st, mix(0.3, 1, i / (n - 1)));
    const s = i === n - 1 ? 0 : i % 2 ? 1 : -1;
    const turn = to + s * mix(50, 66, luck()) * RAD;
    const end = add(foot, way(turn, (s ? mix(0.2, 0.1, i / n) : 0.05) * long));
    line.push([foot, end]);
    balls.push({ at: end, a: turn });
  }
  paint.lay({ line }, { weight: 1 });
  balls.forEach((b) => paint.use(berry, b));
}

function miswak(size, { seed, leaf: long, berry: round, twig: stick, shoots }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  const o = { at: [0, 0], a: 0 };
  const leaves = [paint.motif((p) => p.lay(put(LEAF, { ...o, size: long, bend: 0.24 }))), paint.motif((p) => p.lay(put(LEAF, { ...o, size: long, bend: -0.16, wide: 0.82 })))];
  const berry = paint.motif((p) => {
    const loop = (k, dx = 0) => Array.from({ length: 13 }, (_, i) => [round * (0.5 + dx) + Math.cos((i / 6) * Math.PI) * round * 0.5 * k, Math.sin((i / 6) * Math.PI) * round * 0.5 * k]);
    p.lay({ edge: [[loop(1)]], dots: [[round * 0.92, 0, 0.6]] }, { weight: 1 });
  });
  const draw = ({ way: knots, wide, step, from = 0.1, sprays = [], k: scale = 1 }) => {
    const st = branch(knots, wide);
    const hung = [];
    let i = 0;
    for (let d = st.total * from; d < st.total - step * 0.3; d += step * mix(0.92, 1.08, luck())) {
      const u = d / st.total;
      for (const s of [1, -1]) {
        const { at, a } = on(st, u, s * 0.6);
        // a spray takes the place of the lower leaf
        if (sprays.includes(i >> 1) && Math.sin(a + (s * Math.PI) / 2) > 0) {
          hung.push({ at, a: a + s * 0.95 });
          i++;
          continue;
        }
        const k = Math.round(scale * mix(0.86, 1.06, luck()) * mix(1, 0.62, Math.max(0, u - 0.55) / 0.45) * 100) / 100;
        paint.use(leaves[(i++ >> 1) % 2], { at, a: a + s * mix(58, 34, u) * mix(0.88, 1.12, luck()) * RAD, k, flip: s < 0 });
      }
    }
    const { at, a } = on(st, 1);
    paint.use(leaves[0], { at, a, k: Math.round(56 * scale) / 100 });
    hung.forEach((h, j) => spray(paint, berry, { ...h, long: long * scale * [1.7, 1.45, 1.3][j % 3], n: [13, 11, 9][j % 3] }, luck));
    paint.lay(wood(st));
  };
  shoots.filter((s) => !s.front).forEach(draw);
  twig(paint, stick, luck);
  shoots.filter((s) => s.front).forEach(draw);
  return paint.svg();
}

export const miswakWide = () =>
  miswak('wide', {
    seed: 6,
    leaf: 54,
    berry: 8.5,
    twig: { way: [[40, -34], [-90, 14], [-228, 84]], wide: 16, bare: 56, brush: 46, stumps: [[0.34, -1], [0.62, 1]] },
    shoots: [
      { way: [[34, -90], [-60, -132], [-190, -148], [-330, -112], [-460, -114], [-580, -146]], wide: [4.6, 3.2, 2, 1], step: 58, from: 0.12, sprays: [1, 3, 6] },
      { way: [[34, 44], [-20, 74], [-76, 122], [-96, 158]], wide: [3.4, 2.4, 1.2], step: 44, from: 0.22, k: 0.84 },
    ],
  });

export const miswakSmall = () =>
  miswak('small', {
    seed: 3,
    leaf: 30,
    berry: 5.6,
    twig: { way: [[22, -22], [-34, -3], [-88, 17]], wide: 8.4, bare: 27, brush: 23, stumps: [[0.3, -1], [0.62, 1]] },
    shoots: [
      { way: [[18, -44], [-34, -62], [-100, -60], [-170, -42], [-226, -46], [-280, -62]], wide: [2.7, 1.9, 1.3, 0.8], step: 33, from: 0.12, k: 0.92, sprays: [1, 4] },
      { way: [[18, 22], [-10, 36], [-36, 60], [-44, 80]], wide: [2, 1.5, 0.9], step: 24, from: 0.24, k: 0.76 },
    ],
  });
