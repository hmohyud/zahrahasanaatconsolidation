/**
 * Columns under one beam, seen from the front. No two are alike: the first mosques of Cairo were built
 * with the columns of many older buildings, and bases and blocks of different heights brought them all to
 * one line. For "Unity through service" on the page of Humrahe Khair, where the beam carries the words.
 *
 * Each part is drawn around x = 0, downwards from y = 0. It gives `shape` (closed, with a faint wash),
 * `line`, `fine` and `dots` (beads).
 */
import { f, svg, ngon, GOLD } from '../tools.mjs';
import { RAD, at, sheen, through, parts, path, dots, ring, behind } from './lines.mjs';

const UP = 286; // from the ground to the beam
const APART = 142;

/* ---- shapes */
const slab = (y, r, h) => `M${f(-r)} ${f(y)}H${f(r)}V${f(y + h)}H${f(-r)}Z`;
const torus = (y, r, h) => `M${f(-r)} ${f(y)}H${f(r)}A${f(h / 2)} ${f(h / 2)} 0 0 1 ${f(r)} ${f(y + h)}H${f(-r)}A${f(h / 2)} ${f(h / 2)} 0 0 1 ${f(-r)} ${f(y)}Z`;
/** A path of M, L, C, Q, H and A in absolute numbers, and the same again on the other side of x = 0 */
const both = (d) =>
  d +
  d.replace(/([MLCQHA])([^A-Z]*)/g, (_, c, v) => {
    const n = v.match(/-?[\d.]+/g).map(Number);
    if (c === 'A') return `A${n[0]} ${n[1]} 0 ${n[3]} ${1 - n[4]} ${-n[5]} ${n[6]}`;
    return c + n.map((k, i) => (c === 'H' || i % 2 === 0 ? -k : k)).join(' ');
  });
const row = (r, y, n) => Array.from({ length: n }, (_, i) => [r * Math.sin((-64 + (128 * i) / (n - 1)) * RAD), y]);
const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step + 1.001) }, (_, i) => a + i * step);

/** Something turned on a lathe. `profile` goes down its right-hand side; on() is a point of its surface,
 *  `a` degrees to the right of the middle */
function turned(profile) {
  const side = through(profile, 2);
  const [top, foot] = [profile[0][1], profile[profile.length - 1][1]];
  const R = (y) => {
    const i = Math.max(1, side.findIndex((p) => p[1] >= y));
    const [a, b] = [side[i - 1], side[i]];
    return y >= foot ? side[side.length - 1][0] : a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1);
  };
  const on = (a, y) => [R(y) * Math.sin(a * RAD), y];
  const down = (a, from = top, to = foot) => path(range(from, to, (to - from) / 14).map((y) => on(a, y)), 7);
  return {
    on,
    down,
    outline: path(side) + `H${f(-side[side.length - 1][0])}` + path(side.map(([x, y]) => [-x, y]).reverse()).replace(/^M/, 'L') + 'Z',
    /** Fine lines where it turns away from the light, which comes from the left */
    shade: (from = top, to = foot) => [24, 41, 54, 65, 75, 84].map((a) => down(a, from, to)).join('') + down(-78, from, to),
  };
}
/** Leaves standing side by side around it: closed at the top, or at the foot when `to` lies below `from` */
const tongues = (t, angles, wide, from, to) =>
  angles.map((a) => {
    const rise = to - from;
    const [p, q, tip] = [t.on(a - wide, from), t.on(a + wide, from), t.on(a, to)];
    const [r, s] = [t.on(a - wide, to - rise * 0.3), t.on(a + wide, to - rise * 0.3)];
    return `M${[p, r].flat().map(f).join(' ').replace(/^(\S+ \S+) /, '$1L')}Q${[...t.on(a - wide * 0.8, to - rise * 0.1), ...tip].map(f).join(' ')}Q${[...t.on(a + wide * 0.8, to - rise * 0.1), ...s].map(f).join(' ')}L${q.map(f).join(' ')}`;
  }).join('');
/** A line that winds inwards from the top of a circle, clockwise with dir = 1 */
const volute = ([x, y], r, turns, dir) => path(range(0, 1, 1 / (turns * 24)).map((t) => at(r * (1 - t) ** 1.15 + 1.6 * t, -90 + dir * 360 * turns * t, [x, y])), 4);
const mirrored = (body) => body + `<g transform='scale(-1 1)'>${body}</g>`;

/* ---- shafts, from y = 0 to h, r1 wide at the top and r2 at the foot */
const SHAFTS = {
  plain: (t, h) => ({ fine: t.shade(0, h) }),
  fluted: (t, h) => ({ fine: flutes(t, 6, h - 6) }),
  ringed: (t, h) => {
    const y = h * 0.6;
    return { fine: t.shade(0, y - 9) + flutes(t, y + 14, h - 6, 5), shape: torus(y - 9, 16.4, 5) + torus(y - 3, 17.6, 7) + torus(y + 5, 16.6, 5) };
  },
  twisted: (t, h) => {
    const turn = 0.021 * 360;
    const d = range(-720, 720, 60).flatMap((a0) => [0, 16].map((w) => range(4, h - 4, 1.5).map((y) => [a0 + w + turn * y * 0.42, y]).filter(([a]) => Math.abs(a) <= 90)));
    return { fine: d.filter((l) => l.length > 3).map((l) => path(l.map(([a, y]) => t.on(a, y)), 5)).join('') };
  },
  net: (t, h) => {
    const slope = 2.5;
    const winding = (dir) => range(-1440, 1440, 60).map((a0) => range(5, h - 5, 1.5).map((y) => [a0 + dir * slope * (y - h / 2), y]).filter(([a]) => Math.abs(a) <= 90)).filter((l) => l.length > 3);
    const eyes = [];
    for (let k = -40; k <= 40; k++) for (let j = -3; j <= 3; j++) if ((k + j) % 2) eyes.push([j * 30, h / 2 + (k * 30) / slope]);
    return {
      fine: [...winding(1), ...winding(-1)].map((l) => path(l.map(([a, y]) => t.on(a, y)), 5)).join(''),
      dots: eyes.filter(([a, y]) => Math.abs(a) < 80 && y > 9 && y < h - 9).map(([a, y]) => t.on(a, y)),
    };
  },
  zigzag: (t, h) => {
    const bend = (y, k) => [-90, -60, -30, 0, 30, 60, 90].map((a, i) => t.on(a, y + (i % 2 ? k : 0)));
    return { fine: range(8, h - 16, 13).flatMap((y) => [0, 4]. map((d) => `M${bend(y + d, 8).map((p) => p.map(f).join(' ')).join('L')}`)).join('') };
  },
  eight: (t, h) => {
    const [a, b] = [t.on(24.5, 12), t.on(24.5, h - 12)];
    const face = (x1, x2, k) => `M${f(x1)} ${f(16)}Q${f(x1)} 9 ${f((x1 + x2) / 2)} 5Q${f(x2)} 9 ${f(x2)} 16L${f(x2 * k)} ${f(h - 16)}Q${f(x2 * k)} ${f(h - 9)} ${f(((x1 + x2) / 2) * k)} ${f(h - 5)}Q${f(x1 * k)} ${f(h - 9)} ${f(x1 * k)} ${f(h - 16)}Z`;
    const k = b[0] / a[0];
    return { fine: face(-a[0] + 1.6, a[0] - 1.6, k) + face(a[0] + 1.4, t.on(68, 12)[0], k) + face(-t.on(68, 12)[0], -a[0] - 1.4, k) };
  },
};
function flutes(t, from, to, n = 7) {
  const step = 154 / n;
  return range(-(n - 1) / 2, (n - 1) / 2, 1).map((k) => {
    const [a, b] = [k * step - step * 0.38, k * step + step * 0.38];
    const [p, q, r, s] = [t.on(a, from), t.on(b, from), t.on(b, to), t.on(a, to)];
    const w = [(q[0] - p[0]) / 2, (r[0] - s[0]) / 2];
    return `M${p.map(f).join(' ')}A${f(w[0])} ${f(Math.min(4, w[0]))} 0 0 1 ${q.map(f).join(' ')}L${r.map(f).join(' ')}A${f(w[1])} ${f(Math.min(4, w[1]))} 0 0 1 ${s.map(f).join(' ')}Z`;
  }).join('');
}
/** Two thin shafts that cross each other twice in the middle and stand on as before */
function twin(h) {
  const m = h / 2;
  const swing = (y) => 8.4 * (Math.abs(y - m) > 30 ? 1 : Math.cos(((30 - Math.abs(y - m)) / 30) * Math.PI));
  const one = (s) => range(0, h, 1.5).map((y) => [-s * swing(y), y]);
  const edge = (s, k) => {
    const l = one(s);
    const other = (y) => s * swing(y);
    // above the middle the first lies on top, below it the second
    return parts(l.map(([x, y]) => [x + k * 5.6, y, x]), ([x, y]) => Math.abs(x - other(y)) > 6 || (y < m) === (s > 0) || Math.abs(y - m) > 32);
  };
  return { line: [1, -1].flatMap((s) => [1, -1].flatMap((k) => edge(s, k))).map((l) => path(l, 4)).join(''), fine: [1, -1].flatMap((s) => [[2, m - 34], [m + 34, h - 2]].map(([a, b]) => [2.6, 4.2].map((d) => `M${f(s * 8.4 + d)} ${f(a)}V${f(b)}`).join(''))).join('') };
}

/* ---- capitals: how high, and the drawing */
const CAPITALS = {
  bell: [64, (id) => {
    const t = turned([[32, 12], [24, 20], [18, 34], [15.6, 50], [15.6, 58]]);
    const front = tongues(t, [-66, -33, 0, 33, 66], 13, 57, 25);
    return ink({ shape: `M-35 0H35V5L32 12H-32L-35 5Z${t.outline}${torus(58, 16, 6)}`, fine: `M-34 5H34M-13 0L-12 12M13 0L12 12${front}`, dots: row(23.5, 19, 9) }) + behind(`${id}a`, front, ink({ fine: tongues(t, [-49, -16.5, 16.5, 49], 9, 57, 29) }));
  }],
  acanthus: [68, (id) => {
    // from the front to the back: a leaf in the middle, two beside it, two higher ones, two at the corners
    const rows = [[0, 62, 20, 27], [19.6, 62, 18, 26, 4], [10.2, 62, 20, 38, 1], [26.4, 58, 16, 27, 6]];
    const [front, ...others] = rows.map((l, i) => (i ? both(leaf(...l)) : leaf(...l)));
    // two stems rise between the leaves and wind up under the block
    const stems = `M17.5 46C17 30 18 11 27.5 11${volute([27.5, 19.4], 8.4, 1.7, 1)}M15.5 46C15.6 30 15 13.6 8 13.6${volute([8, 19], 5.4, 1.4, -1)}`;
    const inner = mirrored(ink({ line: stems, fine: 'M31 60C28 44 27.4 36 24 29', dots: [[27.5, 19.4], [8, 19]] }));
    return (
      ink({ shape: `M-37 0H37V4L33 9H-33L-37 4Z${front}${torus(62, 16, 6)}`, fine: `M-36 4H36${veins(...rows[0])}` }) +
      ink({ shape: ngon(8, 3.7).map(([x, y]) => ring(1.8, [x, y + 7])).join('') }) +
      behind(`${id}0`, front, others.reduceRight((back, leaves, i) => ink({ shape: leaves, fine: both(veins(...rows[i + 1])) }) + behind(`${id}${i + 1}`, leaves, back), inner))
    );
  }],
  basket: [62, () => {
    const t = turned([[34, 11], [34, 24], [31, 38], [24, 50], [16, 57]]);
    return ink({ shape: `M-37 0H37V6L34 11H-34L-37 6Z${t.outline}${torus(57, 16, 5)}`, fine: `M-36 6H36${weave(t, 13, 55)}` });
  }],
  stalactite: [62, () => {
    const levels = [[57, 15.8], [43, 21], [27.5, 28.5], [12, 35.5]];
    const arch = (i, a, half, k = 1) => {
      const [[y1, w1], [y2, w2]] = [levels[i], levels[i + 1]];
      const top = y1 + (y2 - y1) * k;
      const x = (w, d) => w * Math.sin(Math.max(-90, Math.min(90, a + d * half * k)) * RAD);
      const w = (t) => w1 + (w2 - w1) * t * k;
      return `M${f(x(w1, -1))} ${f(y1)}C${f(x(w(0.6), -1))} ${f(y1 + (top - y1) * 0.62)} ${f(x(w(0.9), -0.45))} ${f(y1 + (top - y1) * 0.8)} ${f(x(w(1), 0))} ${f(top)}C${f(x(w(0.9), 0.45))} ${f(y1 + (top - y1) * 0.8)} ${f(x(w(0.6), 1))} ${f(y1 + (top - y1) * 0.62)} ${f(x(w1, 1))} ${f(y1)}`;
    };
    const tiers = [[-67.5, -22.5, 22.5, 67.5], [-90, -45, 0, 45, 90], [-67.5, -22.5, 22.5, 67.5]];
    const edge = both(`M15.8 57C17 51 19 47 21 43C23 38 26 33 28.5 27.5C31 22 33.5 17 35.5 12`);
    return ink({
      shape: slab(0, 39, 6) + slab(6, 36, 6) + torus(57, 16, 5),
      line: edge + tiers.map((l, i) => l.map((a) => arch(i, a, 22.5)).join('')).join(''),
      fine: tiers.map((l, i) => l.map((a) => arch(i, a, 22.5, 0.62)).join('')).join(''),
    });
  }],
  volutes: [58, () => {
    const t = turned([[16, 37], [15.6, 52]]);
    const egg = (x) => `M${f(x - 4)} 22V26.5C${f(x - 4)} 32.4 ${f(x + 4)} 32.4 ${f(x + 4)} 26.5V22`;
    return (
      ink({ shape: `${slab(0, 36, 6)}M-13.4 19.4Q0 25 13.4 19.4C15 25 15 30 13 33H-13C-15 30 -15 25 -13.4 19.4Z${torus(33, 14.6, 4)}${t.outline}${torus(52, 16, 6)}`, line: `M-26.5 6.6H26.5${[-9, 0, 9].map(egg).join('')}`, fine: `M-26 10H26M-15 16.6Q0 21.6 15 16.6${tongues(t, [-60, -30, 0, 30, 60], 12, 51, 38.5)}`, dots: [[-4.5, 24.6], [4.5, 24.6]] }) +
      mirrored(ink({ line: volute([26.5, 20.8], 14.2, 2.1, 1), fine: volute([26.5, 20.8], 10.8, 1.6, 1), dots: [[26.5, 20.8]] }))
    );
  }],
  cushion: [62, () => ink({
    shape: `M-35 0H35V5L31.5 10H-31.5L-35 5ZM-31.5 10H31.5V30C31.5 45 23 53 16 57H-16C-23 53 -31.5 45 -31.5 30Z${torus(57, 16, 5)}`,
    line: `${ring(12.4, [0, 31.4])}${petals(8, 2.8, 10.8, [0, 31.4])}`,
    fine: `M-34 5H34M-27.6 13.6H27.6V29A27.6 25 0 0 1 -27.6 29Z${ring(15.2, [0, 31.4])}${both('M25.6 15.6C20 15.6 16 17 13.6 20M25.6 15.6C25.8 21 24 26 20 28.6')}`,
    dots: [[0, 31.4], [-22.4, 18.8], [22.4, 18.8]],
  })],
  cup: [64, () => {
    const t = turned([[34, 10], [28, 18], [21, 32], [16.6, 48], [15.6, 58]]);
    const cuts = range(-81, 81, 18);
    const rim = cuts.slice(1).map((a, i) => { const [p, q] = [t.on(cuts[i], 20), t.on(a, 20)]; const w = (q[0] - p[0]) / 2; return `M${p.map(f).join(' ')}A${f(w)} ${f(Math.min(6, w * 1.2))} 0 0 1 ${q.map(f).join(' ')}`; }).join('');
    return ink({ shape: `${torus(0, 34, 6)}${slab(6, 33, 4)}${t.outline}${torus(58, 16, 6)}`, line: rim, fine: cuts.map((a) => t.down(a, 20, 57)).join('') });
  }],
  palmette: [64, () => {
    const fan = (c, leaves) => leaves.map(([a, l, w]) => drop(c, a, 3, l, w)).join('');
    const one = fan([0, 42], [[0, 26, 4.8], [28, 24.5, 4.4], [-28, 24.5, 4.4], [56, 20, 3.8], [-56, 20, 3.8], [85, 14, 3], [-85, 14, 3]]);
    const half = fan([17, 43], [[20, 25, 4.2], [-6, 16, 3.2], [45, 11.5, 2.8]]);
    return ink({
      shape: `M-36 0H36V5L33 11H-33L-36 5ZM-33 11H33C32 32 19 42 16 58H-16C-19 42 -32 32 -33 11Z${torus(58, 16, 6)}`,
      line: one + both(half) + both('M2.4 57C3 50 8 50 12 47C14 45.6 15.6 44.4 17 43'),
      fine: 'M-35 5H35M0 57V45',
      dots: [[0, 42]],
    });
  }],
  steps: [56, () => {
    const niches = (y, r, h, n) => { const w = (2 * r) / n; return range(0, n - 1, 1).map((i) => { const x = -r + i * w + 1.2; const v = w - 2.4; return `M${f(x)} ${f(y + h)}V${f(y + h * 0.55)}Q${f(x)} ${f(y + h * 0.3)} ${f(x + v / 2)} ${f(y)}Q${f(x + v)} ${f(y + h * 0.3)} ${f(x + v)} ${f(y + h * 0.55)}V${f(y + h)}`; }).join(''); };
    return ink({ shape: `${slab(0, 38, 6)}${slab(6, 35, 14)}${slab(20, 28, 13)}${slab(33, 21, 12)}${slab(45, 17, 5)}${torus(50, 16, 6)}`, fine: `${niches(9, 34, 11, 7)}${niches(22.5, 27, 10.5, 5)}${niches(35.5, 20, 9.5, 3)}` });
  }],
};
/** An acanthus leaf, its tip bent over: three pointed lobes on each side */
const LOBES = [[1.05, 0.02, 0.98, 0.2, 0.56, 0.24], [1.3, 0.24, 1.3, 0.42, 0.7, 0.48], [1.3, 0.46, 1.24, 0.66, 0.72, 0.72], [1, 0.7, 0.86, 1, 0, 1]];
const onLeaf = (x, y, w, h, lean) => (u, v) => `${f(x + (u * w) / 2 + lean * v * v)} ${f(y - h * v)}`;
function leaf(x, y, w, h, lean = 0) {
  const p = onLeaf(x, y, w, h, lean);
  const start = [0.46, 0];
  const up = LOBES.map(([a, b, c, d, e, g]) => `C${p(a, b)} ${p(c, d)} ${p(e, g)}`).join('');
  const down = LOBES.map(([a, b, c, d], i) => `C${p(-c, d)} ${p(-a, b)} ${p(...(i ? [-LOBES[i - 1][4], LOBES[i - 1][5]] : [-start[0], 0]))}`).reverse().join('');
  return `M${p(...start)}${up}${down}Z`;
}
function veins(x, y, w, h, lean = 0) {
  const p = onLeaf(x, y, w, h, lean);
  return `M${p(0, 0.04)}L${p(0, 0.7)}` + [1, -1].map((s) => `M${p(s * 0.22, 0.03)}Q${p(s * 0.26, 0.2)} ${p(s * 0.72, 0.17)}M${p(s * 0.14, 0.16)}Q${p(s * 0.2, 0.42)} ${p(s * 0.92, 0.4)}M${p(s * 0.09, 0.34)}Q${p(s * 0.16, 0.64)} ${p(s * 0.88, 0.63)}`).join('') + `M${p(-0.56, 0.86)}Q${p(0, 0.66)} ${p(0.56, 0.86)}`;
}
/** A drop-shaped leaf from r1 to r2, `a` degrees to the right of straight up */
function drop(c, a, r1, r2, w) {
  const p = (r, off) => at(r, a - 90 + off, c).map(f).join(' ');
  const turn = (w / (r2 * 0.78)) / RAD;
  return `M${p(r1, 0)}C${p(r1 + (r2 - r1) * 0.35, -turn * 0.5)} ${p(r2 * 0.86, -turn * 1.5)} ${p(r2, 0)}C${p(r2 * 0.86, turn * 1.5)} ${p(r1 + (r2 - r1) * 0.35, turn * 0.5)} ${p(r1, 0)}Z`;
}
const petals = (n, r1, r2, c) => range(0, n - 1, 1).map((i) => drop(c, (360 * i) / n + 180 / n, r1, r2, 3)).join('');
/** Basketwork: straps winding both ways, over and under */
function weave(t, from, to) {
  const [step, wide, k] = [36, 13, 3.1];
  const out = [];
  for (const dir of [1, -1])
    for (let i = -14; i <= 14; i++)
      for (const e of [-wide / 2, wide / 2]) {
        const l = range(from, to, 0.8).map((y) => [i * step + e + dir * k * (y - from), y]);
        const seen = parts(l, ([a, y]) => {
          if (Math.abs(a) > 90) return false;
          const u = (a + dir * k * (y - from)) / step;
          const j = Math.round(u);
          return Math.abs(u - j) * step > wide / 2 || (i + j + (dir > 0 ? 0 : 1)) % 2 === 0;
        });
        out.push(...seen.filter((s) => s.length > 2).map((s) => path(s.map(([a, y]) => t.on(a, y)), 5)));
      }
  return out.join('');
}

/* ---- what lies between a capital and the beam, and what the shafts stand on */
const BLOCKS = {
  none: [0, () => ''],
  bracket: [26, () => ink({ shape: 'M-58 0H58C58 7 53 10 47 10C40 10 40 18 31 18H27V26H-27V18H-31C-40 18 -40 10 -47 10C-53 10 -58 7 -58 0Z', fine: 'M-53 3H53M-26 18H26', dots: [[0, 11], [-12, 11], [12, 11], [-24, 10], [24, 10]] })],
  block: [34, () => ink({ shape: 'M-37 0H37V6L32 11V26L28 34H-28L-32 26V11L-37 6Z', fine: 'M-36 6H36M-27 14H27V25H-27ZM0 14L13 19.5L0 25L-13 19.5Z', dots: [[0, 19.5], [-20, 19.5], [20, 19.5]] })],
};
const BASES = {
  attic: [32, () => ink({ shape: `${torus(0, 17.4, 5)}M-17 5H17C16 10 18 14 21 15H-21C-18 14 -16 10 -17 5Z${torus(15, 22.4, 9)}${slab(24, 28, 8)}`, fine: 'M-20 19.5H22M20 22H25M8 7H17' })],
  bell: [48, () => {
    const t = turned([[16, 5], [16.8, 14], [21, 27], [28, 36]]);
    return ink({ shape: `${torus(0, 16.6, 5)}${t.outline}${slab(36, 31, 12)}`, fine: `${tongues(t, [-66, -33, 0, 33, 66], 13, 7, 33)}M-31 39.5H31` });
  }],
  pedestal: [74, () => ink({ shape: `${torus(0, 17.4, 5)}${torus(5, 20.6, 8)}M-29 13H29V18L25 23H-25L-29 18Z${slab(23, 25, 36)}M-25 59H25L30 65V74H-30V65Z`, line: `${ring(9.6, [0, 41])}${petals(8, 2.6, 8.4, [0, 41])}`, fine: `M-28 18H28M-20 28H20V54H-20ZM-30 65H30`, dots: [[0, 41], ...[-15, 15].flatMap((x) => [[x, 32.5], [x, 49.5]])] })],
  stairs: [26, () => ink({ shape: `${torus(0, 17.4, 6)}${slab(6, 20, 6)}${slab(12, 25.5, 7)}${slab(19, 31, 7)}`, fine: 'M10 3H18' })],
  bulb: [46, () => {
    const t = turned([[15.6, 5], [22, 11], [25.4, 20], [22, 30], [17.4, 36]]);
    return ink({ shape: `${torus(0, 16.4, 5)}${t.outline}${slab(36, 28, 10)}`, fine: `${tongues(t, [-68, -34, 0, 34, 68], 14, 35, 10)}M-28 39.5H28` });
  }],
  chamfer: [38, () => ink({ shape: `${torus(0, 17.4, 5)}M-18 5H18L28 15V38H-28V15Z`, fine: 'M-28 15H28M-9 5L-11.6 15V38M9 5L11.6 15V38M0 19L6 26.5L0 34L-6 26.5ZM19.8 19L24 26.5L19.8 34L15.6 26.5ZM-19.8 19L-24 26.5L-19.8 34L-15.6 26.5Z', dots: [[0, 26.5]] })],
};
const ink = ({ shape, line, fine, dots: spots }) =>
  (shape ? `<path d='${shape}' class='s'/>` : '') + (line ? `<path d='${line}'/>` : '') + (fine ? `<path d='${fine}' class='f'/>` : '') + (spots?.length ? `<path d='${dots(spots)}' class='d'/>` : '');

function column(id, [capital, shaft, base, block]) {
  const [[c, drawCapital], [b, drawBase], [i, drawBlock]] = [CAPITALS[capital], BASES[base], BLOCKS[block]];
  const h = UP - i - c - b;
  const t = turned([[14.4, 0], [15.4, h * 0.4], [16.2, h]]);
  const body = shaft === 'twin' ? twin(h) : { ...SHAFTS[shaft](t, h), outline: t.outline };
  const down = (y, body) => (y ? `<g transform='translate(0 ${f(y)})'>${body}</g>` : body);
  return drawBlock() + down(i, drawCapital(id)) + down(i + c, ink({ ...body, shape: (body.outline || '') + (body.shape || '') })) + down(UP - b, drawBase());
}

/** The beam, 48 high, on top of y = 0: two strands twisted into one, beads in the eyes between them */
function beam(w) {
  const [half, high, thick, mid] = [23, 7.4, 3.1, -21];
  const start = 50 + high + thick + half / 2; // where they first cross
  const first = start - half / 2;
  const y = (s, x) => mid + s * high * Math.sin(((x - start) / half) * Math.PI);
  const edges = [1, -1].flatMap((s) => [1, -1].map((k) => [s, k])).flatMap(([s, k]) => {
    const l = range(first, w + 10, 1.5).map((x) => {
      const m = (Math.cos(((x - start) / half) * Math.PI) * s * high * Math.PI) / half;
      const n = Math.hypot(1, m);
      return [x - (k * thick * m) / n, y(s, x) + (k * thick) / n, x];
    });
    return parts(l, ([px, py]) => Math.abs(py - y(-s, px)) > thick + 1.1 || Math.round((px - start) / half) % 2 === (s > 0 ? 0 : 1));
  });
  const eyes = range(first, w + 10, half).map((x) => [x, mid]);
  const loop = [high - thick, high + thick].map((r) => `M${f(first)} ${f(mid - r)}A${f(r)} ${f(r)} 0 0 0 ${f(first)} ${f(mid + r)}`).join('');
  const long = (a) => `M6 ${a}H${w}`;
  return ink({
    shape: `M${w + 5}-48H0V-43L6-38V0H${w + 5}M${f(12)} -33H42V-9H12Z`,
    line: loop + edges.filter((l) => l.length > 3).map((l) => path(l, 5)).join('') + petals(8, 2.8, 9.4, [27, -21]),
    fine: `M0-43H${w}${long(-38)}${long(-34.6)}${long(-7.4)}${long(-4)}M48-34.6V-7.4`,
    dots: [[27, -21], ...eyes],
  });
}

const ROW = [
  ['bell', 'twisted', 'stairs', 'block'],
  ['acanthus', 'fluted', 'attic', 'none'],
  ['cushion', 'twin', 'pedestal', 'none'],
  ['basket', 'ringed', 'bulb', 'bracket'],
  ['stalactite', 'eight', 'chamfer', 'none'],
  ['volutes', 'net', 'bell', 'block'],
  ['palmette', 'plain', 'attic', 'bracket'],
  ['steps', 'zigzag', 'pedestal', 'none'],
  ['cup', 'plain', 'chamfer', 'block'],
];

export function columns(ground) {
  const w = APART * ROW.length - 8;
  const box = [0, -50, w, UP + 50];
  return svg(
    box,
    `<style>.s{fill:${GOLD[ground][1]};fill-opacity:.09}.f{stroke-width:.75}.d{stroke-width:2.6}</style><defs>${sheen('b', ground, box)}${sheen('g', ground, [-90, -60, 150, UP + 60])}</defs><g fill='none' stroke='url(#g)' stroke-width='1.15' stroke-linecap='round' stroke-linejoin='round'>` +
      `<g stroke='url(#b)'>${beam(w)}<path d='M14 ${UP - 0.6}H${w}'/></g>` +
      ROW.map((parts, i) => `<g transform='translate(${64 + APART * i} 0)'>${column(`c${i}`, parts)}</g>`).join('') +
      '</g>',
  );
}
