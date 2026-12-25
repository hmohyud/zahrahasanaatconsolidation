/** Sugar cane: thick jointed canes lean in side by side, an eye at every ring, under long blades; one is cut and shows its marrow. */
import { Painting, shape, put, branch, blade, strip, on, add, beside, chance, mix, way } from './paint.mjs';

const EYE = shape([[0, 0], [14, 26], [44, 34], [78, 20], [100, 0]]);

/** `joint`: how long the lowest joint is; towards the top they grow shorter. `cut`: the end is a clean slanting cut */
function cane(paint, { way: knots, wide, joint, cut }, luck) {
  const st = branch(knots, wide);
  const n = st.p.length - 1;
  const at = (d) => Math.max(0, Math.min(n, Math.round((d / st.total) * n)));
  // a ring around the cane at a place, bowed because the cane is round
  const ring = (i, k = 1, bow = 0.26) => Array.from({ length: 9 }, (_, j) => {
    const s = j / 4 - 1;
    return add(beside(st, i, s * st.w[i] * k), way(st.a[i], bow * st.w[i] * Math.sqrt(1 - s * s)));
  });
  const joints = [];
  for (let d = -joint * luck(), k = 0; d < st.total; k++) {
    let long = joint * mix(1, 0.62, d / st.total) * mix(0.92, 1.08, luck());
    if (st.total - d - long < joint * 0.3) long = st.total - d; // no stump of a joint at the end
    joints.push([Math.max(0, d), d + long, k]);
    d += long;
  }
  for (const [from, to, k] of joints) {
    const [a, b] = [at(from), at(to)];
    if (b - a < 2) continue;
    // each joint is waisted in its middle
    const row = (s) => st.p.slice(a, b + 1).map((_, i) => beside(st, a + i, s * st.w[a + i] * (0.95 + 0.12 * ((2 * i) / (b - a) - 1) ** 4)));
    const [left, right] = [row(-1), row(1)];
    const down = Math.cos(st.a[(a + b) >> 1]) >= 0 ? 1 : -1;
    const [foot, head] = [ring(a, 1.07), ring(b, 1.07)];
    paint.lay({ edge: [[left, head, [...right].reverse(), [...foot].reverse()]], dusk: [strip(row(down * 0.3), row(down * 0.9))], fine: b - a > 10 ? [row(down * -0.45).slice(2, -5)] : [] });
    // the ring itself, the row of dots above it, and an eye on one side and the other
    if (!from) continue;
    paint.lay({ edge: [strip(ring(a, 1.14), ring(Math.min(n, a + Math.max(2, at(st.w[a] * 0.3))), 1.14))] }, { wash: 'deep' });
    const dots = ring(Math.min(n, a + at(st.w[a] * 0.72)), 0.86).filter((_, i) => i % 2 === 1);
    paint.lay({ dots: dots.map((p) => [...p, 0.75]) });
    const s = k % 2 ? 0.42 : -0.42;
    paint.lay(put(EYE, { at: beside(st, a + at(st.w[a] * 0.45), s * st.w[a]), a: st.a[a] + s * 0.4, size: st.w[a] * 0.86 }), { wash: 'faint' });
  }
  if (cut) {
    const { at: middle, a, w } = on(st, 1);
    const round = (k, size = 32) => Array.from({ length: size + 1 }, (_, i) => {
      const t = (i / size) * 2 * Math.PI;
      const [x, y] = [Math.cos(t) * w * 0.74 * k, Math.sin(t) * w * 1.07 * k];
      return add(middle, [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
    });
    paint.lay({ edge: [[round(1)]] }, { wash: 'deep' }).lay({ edge: [[round(0.8)]] }, { wash: 'faint', weight: 0.8 });
    const dots = [];
    for (const [k, m] of [[0.62, 11], [0.36, 6], [0.06, 1]]) for (let i = 0; i < m; i++) dots.push([...round(k, m)[i], w > 10 ? 0.85 : 0.65]);
    paint.lay({ dots });
  }
}

/** The green top of a cane: every leaf wraps it with a sheath before it leaves it, the lower ones over the upper ones */
function top(paint, { way: knots, wide, leaves }) {
  const st = branch(knots, wide);
  const n = st.p.length - 1;
  for (const { u, s, way: rest, wide: broad, turn, long = 0.42 } of leaves) {
    const end = Math.round(u * n);
    const from = Math.max(0, Math.round((u - long) * n));
    const foot = beside(st, end, s * st.w[end] * 0.35);
    blade([foot, ...rest], broad, { turn, foot: 0.62 }).forEach((p, i) => paint.lay(p, { wash: i ? 'deep' : 'pale' }));
    const row = (k) => st.p.slice(from, end + 1).map((_, i) => beside(st, from + i, k * (st.w[from + i] + 1.4)));
    // its rim slants up to the side the leaf takes
    const rim = [beside(st, end, st.w[end] + 1.4), add(beside(st, end, s * st.w[end] * 0.5), way(st.a[end], st.w[end] * 0.9)), beside(st, end, -st.w[end] - 1.4)];
    const down = Math.cos(st.a[(from + end) >> 1]) >= 0 ? 1 : -1;
    paint.lay({ edge: [[row(1), rim.slice(0, 2), rim.slice(1), row(-1).reverse()]], dusk: [strip(row(down * 0.25), row(down * 0.92))], fine: [row(-down * 0.4).slice(3), row(down * 0.1).slice(1)] });
  }
}

function canes(size, { seed, canes: all }) {
  const luck = chance(seed);
  const paint = new Painting(size);
  for (const c of all) {
    cane(paint, c, luck);
    if (c.top) top(paint, c.top);
  }
  return paint.svg();
}

export const caneWide = () =>
  canes('wide', {
    seed: 3,
    canes: [
      {
        way: [[50, -10], [-20, -62], [-84, -106]],
        wide: [12, 9],
        joint: 52,
        top: {
          way: [[-78, -102], [-116, -130], [-146, -160]],
          wide: [8.6, 6, 2.4],
          leaves: [
            { u: 1, s: -1, way: [[-168, -186], [-206, -204], [-252, -208]], wide: 5 },
            { u: 0.84, s: 1, way: [[-128, -178], [-100, -200], [-50, -200], [20, -164]], wide: 8.5 },
            { u: 0.7, s: -1, way: [[-176, -170], [-290, -188], [-440, -146], [-596, -62]], wide: 9.6, turn: 0.62 },
            { u: 0.4, s: -1, way: [[-180, -146], [-272, -126], [-356, -70], [-398, -4]], wide: 9 },
          ],
        },
      },
      {
        way: [[50, 88], [-50, 32], [-146, -14]],
        wide: [14.5, 11],
        joint: 62,
        top: {
          way: [[-138, -10], [-180, -30], [-220, -54]],
          wide: [10.6, 7.4, 2.6],
          leaves: [
            { u: 1, s: 1, way: [[-236, -74], [-258, -90], [-288, -96]], wide: 4.6 },
            { u: 0.74, s: -1, way: [[-262, -56], [-350, -46], [-440, 8], [-500, 72]], wide: 9.6, turn: 0.68 },
            { u: 0.5, s: 1, way: [[-196, -76], [-226, -96], [-246, -98]], wide: 6 },
            { u: 0.34, s: -1, way: [[-236, -20], [-300, 22], [-340, 92], [-350, 160]], wide: 9 },
            { u: 0.12, s: -1, way: [[-186, 14], [-216, 60], [-214, 128]], wide: 8, turn: 0.5, long: 0.1 },
          ],
        },
      },
      { way: [[60, 176], [-40, 138], [-132, 92]], wide: [17, 15.5], joint: 74, cut: true },
    ],
  });

export const caneSmall = () =>
  canes('small', {
    seed: 5,
    canes: [
      {
        way: [[24, -2], [-10, -28], [-40, -46]],
        wide: [6.6, 5],
        joint: 28,
        top: {
          way: [[-37, -44], [-56, -56], [-70, -68]],
          wide: [4.8, 3.4, 1.4],
          leaves: [
            { u: 0.86, s: 1, way: [[-60, -76], [-40, -84], [-14, -82], [16, -64]], wide: 4.8 },
            { u: 0.8, s: -1, way: [[-90, -76], [-146, -80], [-214, -60], [-286, -22]], wide: 5.6, turn: 0.6 },
            { u: 0.4, s: -1, way: [[-94, -58], [-136, -46], [-168, -16], [-178, 14]], wide: 5 },
          ],
        },
      },
      {
        way: [[24, 48], [-16, 26], [-54, 8]],
        wide: [8, 6.4],
        joint: 34,
        top: {
          way: [[-50, 10], [-70, 0], [-88, -12]],
          wide: [6.2, 4.4, 1.6],
          leaves: [
            { u: 1, s: 1, way: [[-98, -24], [-112, -30], [-130, -30]], wide: 3.2 },
            { u: 0.56, s: -1, way: [[-96, 4], [-114, 18], [-122, 40]], wide: 4.8 },
            { u: 0.2, s: -1, way: [[-62, 24], [-71, 48], [-62, 80]], wide: 4.8, turn: 0.5, long: 0.16 },
          ],
        },
      },
      { way: [[30, 88], [-8, 70], [-38, 52]], wide: [8.6, 8], joint: 40, cut: true },
    ],
  });
