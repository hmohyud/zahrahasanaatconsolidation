/**
 * The Centre, "Our approach": an old quarter seen from above, lanes between houses and in every house a court.
 * Some of the courts are the centres; one way leads through the lanes from each to the next and out to the words,
 * where the quarter thins out into single walls. One unit is one pixel.
 */
import { f, svg } from '../tools.mjs';
import { brief } from './drawing.mjs';
import { add, dice, inside, len, mix, range, sheet, sub, toward, unit } from './tools.mjs';

const [WALL, THIN, HAIR] = [1.15, 0.75, 0.5];
const middle = (q) => [0, 1].map((k) => q.reduce((s, p) => s + p[k], 0) / q.length);
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const area = (q) => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
const line = (...q) => `M${q.map((p) => p.join(' ')).join('L')}`;
const poly = (q) => `${line(...q)}Z`;
/** Every side of a four-sided plot moved inwards */
const within = (q, by) => {
  const c = middle(q);
  const sides = q.map((a, i) => {
    const d = unit(sub(q[(i + 1) % 4], a));
    const n = [-d[1], d[0]];
    const s = (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1] > 0 ? 1 : -1;
    return [add(a, n, s * (Array.isArray(by) ? by[i] : by)), d];
  });
  return sides.map(([a, d], i) => {
    const [b, e] = sides[(i + 3) % 4];
    return add(a, d, ((b[0] - a[0]) * e[1] - (b[1] - a[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0]));
  });
};

/**
 * Ground is divided as an old town divides itself: first by streets, then by lanes, then by the walls neighbours
 * share. `streets`: where the first cuts fall and how wide they are; `keep`: places whose plot stays large.
 */
const divide = (whole, roll, keep, streets) => {
  const plots = [];
  const cut = (q, deep) => {
    const kept = keep.find((p) => inside(q, p));
    const size = area(q);
    if (size < (kept ? 7600 : roll(1500, 3100))) return void plots.push({ q, kept });
    const [w, h] = [len(sub(q[1], q[0])) + len(sub(q[2], q[3])), len(sub(q[3], q[0])) + len(sub(q[2], q[1]))];
    const across = streets[deep]?.across ?? w > h;
    const [a, b, c, d] = across ? q : [q[1], q[2], q[3], q[0]];
    const t = streets[deep]?.at ?? roll(0.34, 0.66);
    const [t0, t1] = [t + roll(-0.07, 0.07), t + roll(-0.07, 0.07)];
    const gap = streets[deep]?.wide ?? (size > 24000 ? 7.5 : size > 10000 && roll() < 0.6 ? 5 : 0);
    const [k0, k1] = [gap / 2 / len(sub(b, a)), gap / 2 / len(sub(c, d))];
    const back = (v) => (across ? v : [v[3], v[0], v[1], v[2]]);
    cut(back([a, between(a, b, t0 - k0), between(d, c, t1 - k1), d]), deep + 1);
    cut(back([between(a, b, t0 + k0), b, c, between(d, c, t1 + k1)]), deep + 1);
  };
  cut(whole, 0);
  return plots;
};

/** The lanes between the houses: which place in them is nearest, and the shortest way that keeps its distance from the walls */
const lanesOf = (box, walls) => {
  const CELL = 2;
  const [cols, rows] = [Math.ceil(box[2] / CELL), Math.ceil(box[3] / CELL)];
  const taken = sheet(box, CELL);
  walls.forEach((q) => taken.take(q));
  const spot = (i) => [box[0] + ((i % cols) + 0.5) * CELL, box[1] + (Math.floor(i / cols) + 0.5) * CELL];
  const free = range(cols * rows).map((i) => taken.free([spot(i)]));
  // how far from the nearest wall, up to four cells
  let edge = free.map((v) => (v ? 4 : 0));
  range(3).forEach((n) => { edge = edge.map((v, i) => (v > n + 1 && [1, -1, cols, -cols].some((k) => edge[i + k] === n) ? n + 1 : v)); });
  const nearest = (p) => free.reduce((best, v, i) => { const d = v ? len(sub(spot(i), p)) : Infinity; return d < best[0] ? [d, i] : best; }, [Infinity, -1])[1];
  const leg = (from, to) => {
    const [cost, came] = [new Float64Array(cols * rows).fill(Infinity), new Int32Array(cols * rows).fill(-1)];
    const open = [[0, from]];
    cost[from] = 0;
    while (open.length) {
      const [c, i] = open.splice(open.reduce((m, v, k) => (v[0] < open[m][0] ? k : m), 0), 1)[0];
      if (i === to) break;
      if (c > cost[i]) continue;
      for (const [k, d] of [[1, 1], [-1, 1], [cols, 1], [-cols, 1], [cols + 1, 1.42], [cols - 1, 1.42], [1 - cols, 1.42], [-cols - 1, 1.42]]) {
        const j = i + k;
        if (!free[j] || Math.abs((j % cols) - (i % cols)) > 1) continue;
        const next = c + d * (1 + (4 - edge[j]) * 0.9);
        if (next < cost[j]) { cost[j] = next; came[j] = i; open.push([next, j]); }
      }
    }
    const path = [];
    for (let i = to; i !== -1; i = came[i]) path.push(spot(i));
    return path.reverse();
  };
  return { spot, nearest, leg };
};

/* Small things that come again and again are written once and only moved: that keeps the file small */
const ring = (r) => `m${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const petals = (n, r, deep) => {
  const p = range(n * 2).map((i) => toward((i * 180) / n).map((v) => v * (i % 2 ? r * deep : r)));
  return `m${p[0].map(f).join(' ')}${range(n).map((i) => `q${[...sub(p[i * 2 + 1], p[i * 2]), ...sub(p[(i * 2 + 2) % (n * 2)], p[i * 2])].map(f).join(' ')}`).join('')}z`;
};
const star = (r, inner) => {
  const p = range(16).map((i) => toward(i * 22.5).map((v) => v * (i % 2 ? r * inner : r)));
  return `m${p[0].map(f).join(' ')}${p.slice(1).map((q, i) => `l${sub(q, p[i]).map(f).join(' ')}`).join('')}z`;
};
const TREES = [3.4, 4.8, 6.4].map((r) => petals(7, r * 0.84, 1.5));
const BASINS = [3, 4.4].map((r) => star(r, 0.62));
const POOL = star(9.5, 0.76) + ring(4);
const DOMES = [9, 13].map((r) => ring(r) + ring(2.4) + range(12).map((i) => { const [a, b] = [toward(i * 30 + 15).map((v) => v * 3.4), toward(i * 30 + 15).map((v) => v * r)]; return `M${a.map(f).join(' ')}l${sub(b, a).map(f).join(' ')}`; }).join(''));

/**
 * `centres` and `out`, where the way ends, are places on the sheet; `full` says for any place how much of the
 * quarter has been drawn there, from 0 to 1; beyond `plain` no more than walls and courts.
 */
const draw = ({ box, seed, bend, whole, streets, centres, full, plain = -Infinity, out }) => {
  const roll = dice(seed);
  const layers = new Map(); // one path for each way of drawing
  const pen = (look, d) => layers.set(look, (layers.get(look) || '') + d);
  const [HOUSE, FAINT, BATH, CENTRE] = [[WALL, 0.15], [THIN, 0.07], [THIN, 0.22], [1.6, 0.42]].map(([w, o]) => `stroke-width='${w}' fill='#000' fill-opacity='${o}'`);
  const [LINES, FINE] = [THIN, HAIR].map((w) => `stroke-width='${w}'`);
  const dots = (d) => `stroke-width='${d}'`;
  const at = ([x, y]) => `M${f(x)} ${f(y)}`;

  /** A house: rooms round a court. `done` 0…1: how much of it there is */
  const home = (q, done, bare) => {
    if (done < 0.2) {
      // no more than a corner of its walls
      const i = Math.floor(roll(0, 4));
      return pen(FINE, brief(line(between(q[i], q[(i + 3) % 4], roll(0.3, 0.7)), q[i], between(q[i], q[(i + 1) % 4], roll(0.4, 1)))));
    }
    const wide = Math.sqrt(area(q));
    const court = within(q, range(4).map(() => wide * roll(0.2, 0.32)));
    pen(done > 0.55 ? HOUSE : FAINT, brief(done > 0.36 ? poly(q) + poly(court) : poly(q)));
    if (done < 0.5 || bare) return;
    const c = middle(court);
    const kind = roll();
    if (kind < 0.36) pen(BATH, at(c) + TREES[wide > 46 ? 1 : 0]);
    else if (kind < 0.55) pen(LINES, at(c) + BASINS[wide > 46 ? 1 : 0]);
    else if (kind < 0.68) pen(FINE, brief(range(3).map((i) => line(between(court[0], court[3], (i + 1) / 4), between(court[1], court[2], (i + 1) / 4))).join('')));
    // the walls between the rooms, from the corners of the court
    const i = Math.floor(roll(0, 2));
    pen(FINE, brief(range(4).map((k) => line(court[k], between(q[k], q[(k + (i === k % 2 ? 3 : 1)) % 4], 0.24)) + (roll() < 0.4 ? line(between(court[k], court[(k + 1) % 4], 0.5), between(q[k], q[(k + 1) % 4], 0.5)) : '')).join('')));
  };
  /** A bath, its dome seen from above */
  const bath = (q) => {
    pen(HOUSE, brief(poly(q)));
    const dome = DOMES[area(q) > 1900 ? 1 : 0].split('M');
    const c = middle(q);
    pen(BATH, at(c) + dome[0].replace('zm', `z${at(c)}m`));
    pen(FINE, dome.slice(1).map((d) => { const [x, y] = d.split('l')[0].split(' ').map(Number); return `${at(add(c, [x, y]))}l${d.split('l')[1]}`; }).join(''));
  };
  /** A garden behind a low wall */
  const garden = (q) => {
    const bed = within(q, Math.sqrt(area(q)) * 0.2);
    pen(LINES, brief(poly(q)));
    pen(BATH, range(6).map((n) => at(between(between(bed[0], bed[1], (n % 3) / 2), between(bed[3], bed[2], (n % 3) / 2), n > 2 ? 1 : 0)) + TREES[Math.floor(roll(0, 2))]).join(''));
  };
  /** One of the centres: a wide court with a pool and trees, an arcade on all its sides */
  const centre = (q) => {
    const wide = Math.sqrt(area(q));
    const [inner, arcade] = [within(q, wide * 0.17), within(q, wide * 0.24)];
    const c = middle(inner);
    pen(CENTRE, brief(poly(q) + poly(inner)));
    pen(BATH, at(c) + POOL.replace('zm', `z${at(c)}m`));
    const trees = [];
    for (const corner of arcade) {
      const p = between(corner, c, 0.32);
      if (len(sub(p, c)) > 17 && trees.every((t) => len(sub(t, p)) > 12)) trees.push(p);
    }
    pen(BATH, trees.map((t) => at(t) + TREES[1]).join(''));
    pen(dots(2.3), arcade.map((a, i) => { const b = arcade[(i + 1) % 4]; const n = Math.round(len(sub(b, a)) / 8); return range(n).map((k) => `${at(between(a, b, k / n))}h0`).join(''); }).join(''));
    pen(FINE, brief(range(4).map((k) => range(3).map((i) => line(between(inner[k], inner[(k + 1) % 4], i / 3 + 0.02), between(q[k], q[(k + 1) % 4], 0.17 + (i / 3) * 0.66))).join('')).join('')));
  };

  // where on the unbent ground a place of the sheet lies
  const ground = (p) => range(12).reduce((g) => add(g, sub(p, bend(g))), p);
  const kept = centres.map(ground);
  const plots = divide(whole, roll, kept, streets)
    .map((p) => ({ ...p, ground: within(p.q.map(bend), -0.8), q: within(p.q.map(bend), 0.9) }))
    .map((p) => ({ ...p, c: middle(p.q) }))
    .map((p) => ({ ...p, done: p.kept ? 1 : full(p.c) + roll(-0.15, 0.15) }))
    .filter(({ done, c }) => done > 0.05 && c[0] > box[0] - 40 && c[0] < box[0] + box[2] + 40 && c[1] > box[1] - 50 && c[1] < box[1] + box[3] + 50);
  for (const { q, c, done, ...p } of plots) {
    const lot = done > 0.75 && c[0] > plain && area(q) < 3000 ? roll() : 1;
    if (p.kept) centre(q);
    else if (lot < 0.06) bath(q);
    else if (lot < 0.13) garden(q);
    else home(q, done, c[0] < plain);
  }

  // the way: past a door of every centre, then out to the words
  const lanes = lanesOf(box, plots.map((p) => p.ground));
  let last = null;
  const doors = kept.map((k) => plots.find((p) => p.kept === k)?.q).filter(Boolean).map((q) => {
    const sides = q.map((a, i) => between(a, q[(i + 1) % 4], 0.5)).map((m) => { const cell = lanes.nearest(m); return { cell, off: len(sub(lanes.spot(cell), m)) }; });
    const best = sides.reduce((a, b) => { const v = (s) => s.off * 6 + (last === null ? 0 : len(sub(lanes.spot(s.cell), lanes.spot(last)))); return v(b) < v(a) ? b : a; });
    return (last = best.cell);
  });
  const steps = [...doors, lanes.nearest(out)];
  const lane = steps.slice(1).flatMap((c, i) => lanes.leg(steps[i], c));
  // rounded a little in the lanes, more and more in the open
  const walk = lane.map((p, i) => {
    const n = Math.min(i, lane.length - 1 - i, 4 + Math.round(Math.max(0, 0.95 - full(p)) * 22));
    return middle(lane.slice(i - n, i + n + 1));
  });
  let gap = 0;
  pen(dots(2.9), walk.filter((p, i) => i && (gap += len(sub(p, walk[i - 1]))) >= 7.5 && (gap -= 7.5) >= 0).map((p) => `${at(p)}h0`).join(''));
  return svg(box, `<g fill='none' fill-rule='evenodd' stroke='#000' stroke-linejoin='round' stroke-linecap='round'>${[...layers].map(([look, d]) => `<path ${look} d='${d.replace(/ -/g, '-')}'/>`).join('')}</g>`);
};

export const quarter = (seed = 13) => draw({
  box: [-300, -60, 1060, 820],
  seed,
  // no quarter is square to the world: it lies aslant, and its lanes bend
  bend: ([x, y]) => [x + 0.16 * y + 15 * Math.sin(y / 120 + 0.6) + 7 * Math.sin(y / 47), y - 0.2 * x + 20 * Math.sin(x / 140 + 1.1) + 6 * Math.sin(x / 49 + 2)],
  whole: [[-440, -60], [820, -60], [820, 1000], [-440, 1000]],
  streets: [{ across: false, at: 0.27, wide: 15 }, { wide: 11 }, { wide: 9 }],
  centres: [[215, 470], [360, 410], [185, 330], [350, 270], [195, 105], [318, 160], [440, 95]],
  full: ([x, y]) => (430 + 110 * Math.exp(-(((y - 130) / 80) ** 2)) - 0.0011 * Math.max(0, y - 380) ** 2 - x) / 200,
  plain: -30,
  out: [744, 118],
});
/** One column: the quarter lies along the foot, higher at the right, and the way climbs out of it to the words */
export const quarterPhone = (seed = 9) => draw({
  box: [0, 0, 960, 300],
  seed,
  bend: ([x, y]) => [x + 0.14 * y + 9 * Math.sin(y / 60 + 0.6), y - 0.13 * x + 14 * Math.sin(x / 130 + 1.6) + 5 * Math.sin(x / 47) + 40],
  whole: [[-120, -60], [1060, -60], [1060, 440], [-120, 440]],
  streets: [{ across: true, at: 0.36, wide: 13 }, { across: false, at: 0.62, wide: 11 }, { wide: 9 }],
  centres: [[730, 130], [590, 235], [470, 120], [385, 235], [290, 135], [215, 235], [80, 262]],
  full: ([x, y]) => (y - 52 - 150 * Math.exp(-((x / 150) ** 2)) - 14 * Math.sin(x / 60)) / 110 + 0.3,
  out: [34, 8],
});
