/**
 * For the pages about food, medicine and wellness, each drawing made for one place on one of them
 * (styles/looks/care.css says where it stands):
 *
 *   pot     a great cooking pot of inlaid brass, seen from one side and a little from above, and its steam:
 *           a bundle of gold wires that part one after another, each into a scroll
 *   herbs   three healing plants as in an Arabic herbal, roots and all: fennel, chamomile and a seedling.
 *           Their roots are plaited together, because health is bound up with everything else in a family
 *   pond    water lilies on a pond, from above. Four rings open on it, around a flower, a bud, a leaf and a fallen
 *           petal, and run into each other, as the four streams of the page do
 *
 * herbs-low and pond-low are the same for a phone, composed for the strip under the words.
 *
 * They are drawn without colour and used as masks, so the gold is that of the ground they lie on.
 */
import { f, bezier, curves, svg, LEAF } from './tools.mjs';

const rad = Math.PI / 180;

/* ------------------------------------------------------------------ lines */

/** The curve fn(t) from a to b in n smooth pieces, as curves() writes them */
function trace(fn, a, b, n, close = false) {
  const d = (b - a) / n;
  const slope = (t) => {
    const [l, r] = [t - d / 60, t + d / 60].map((v) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), v)));
    return [0, 1].map((i) => (fn(r)[i] - fn(l)[i]) / (r - l));
  };
  const by = Array.from({ length: n }, (_, i) => {
    const [s, t] = [a + i * d, a + (i + 1) * d];
    const [p, q, u, v] = [fn(s), fn(t), slope(s), slope(t)];
    return [p[0] + (u[0] * d) / 3, p[1] + (u[1] * d) / 3, q[0] - (v[0] * d) / 3, q[1] - (v[1] * d) / 3, ...q];
  });
  return { start: fn(a), by, close };
}

/** Pieces of a drawing, moved and bent by map([x, y]) */
const bend = (shapes, map, n = 1) =>
  shapes.map(({ start, by, close }) => {
    let from = start;
    const pieces = by.flatMap((p) => {
      const c = [from, p.slice(0, 2), p.slice(2, 4), p.slice(4)];
      from = c[3];
      return trace((t) => map(bezier(c, t)), 0, 1, n).by;
    });
    return { start: map(start), by: pieces, close };
  });
/** A shape written as LEAF is: its first point, then curves */
const shape = ([start, ...by], close = true) => ({ start, by, close });
const straight = (a, b) => ({ start: a, by: [[1 / 3, 1 / 3, 2 / 3, 2 / 3, 1, 1].map((k, i) => a[i % 2] + (b[i % 2] - a[i % 2]) * k)] });
const circle = (r, n = 4) => trace((a) => [r * Math.cos(a), r * Math.sin(a)], 0, 2 * Math.PI, n, true);

/** A line through many points [x, y, direction, length so far]: at(s, o) is the place s along it and o to the right of it */
function along(points) {
  const len = points[points.length - 1][3];
  const spot = (s) => {
    const v = Math.max(0, Math.min(len, s));
    let [i, j] = [0, points.length - 1];
    while (j - i > 1) {
      const m = (i + j) >> 1;
      if (points[m][3] <= v) i = m;
      else j = m;
    }
    const k = (v - points[i][3]) / (points[j][3] - points[i][3]);
    return points[i].map((n, d) => n + (points[j][d] - n) * k);
  };
  const at = (s, o = 0) => {
    const [x, y, a] = spot(s);
    return [x - Math.sin(a) * o, y + Math.cos(a) * o];
  };
  return { len, at, way: (s) => spot(s)[2] / rad, line: (o = 0, step = 34) => trace((s) => at(s, o), 0, len, Math.ceil(len / step)) };
}
const level = Infinity; // the radius of a bend where it is still, or again, a straight line
/**
 * A line drawn in one movement: from a point, in a direction (degrees, 0 to the right, -90 up), through moves of
 * [degrees to turn, radius at first, radius at last]. How sharply it bends changes evenly along each move, which
 * is what makes it look drawn by a hand.
 */
function pen([x, y], heading, moves) {
  let way = heading * rad;
  const points = [[x, y, way, 0]];
  for (const [turn, first, last] of moves) {
    const [k0, k1] = [Math.sign(turn) / first, Math.sign(turn) / last];
    const len = (2 * turn * rad) / (k0 + k1);
    const n = Math.ceil(len);
    const from = way;
    const facing = (s) => from + k0 * s + ((k1 - k0) * s * s) / (2 * len);
    for (let i = 1; i <= n; i++) {
      const middle = facing(((i - 0.5) * len) / n);
      x += (Math.cos(middle) * len) / n;
      y += (Math.sin(middle) * len) / n;
      way = facing((i * len) / n);
      points.push([x, y, way, points[points.length - 1][3] + len / n]);
    }
  }
  return along(points);
}
/** The same for a curve fn(t), t from 0 to 1 */
function drawn(fn, n = 300) {
  const points = [];
  for (let i = 0; i <= n; i++) {
    const [[x, y], [a, b], [c, d]] = [fn(i / n), fn(Math.max(0, i - 0.5) / n), fn(Math.min(n, i + 0.5) / n)];
    const last = points[i - 1];
    let way = Math.atan2(d - b, c - a);
    while (last && way - last[2] > Math.PI) way -= 2 * Math.PI;
    while (last && last[2] - way > Math.PI) way += 2 * Math.PI;
    points.push([x, y, way, last ? last[3] + Math.hypot(x - last[0], y - last[1]) : 0]);
  }
  return along(points);
}
/** The moves of a scroll that leaves its stem and winds in: to the left (-1) or right (1), its first radius, its half turns */
const scroll = (side, r, halves = 4, q = 0.66) => [[side * 40, r * 3.4, r], ...Array.from({ length: halves }, (_, k) => [side * 180, r * q ** k, r * q ** (k + 1)])];

/* ------------------------------------------------------------------ in black, for a mask */

const ease = (t) => t * t * (3 - 2 * t);
/** A round dot at each point, for a thick line with round ends */
const dots = (points) => {
  const [xy, by] = [points.map((p) => p.map((n) => Math.round(n * 10) / 10)), (n) => (n < 0 ? '' : ' ') + f(n)];
  return xy.map(([x, y], i) => (i ? `m${f(x - xy[i - 1][0])}${by(y - xy[i - 1][1])}h0` : `M${f(x)}${by(y)}h0`)).join('');
};
const lines = (list, more = '') => `<path d='${curves(list)}'${more}/>`;
const drawing = (box, body, defs = '') => svg(box, `<defs>${defs}</defs><g fill='none' stroke='#000' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'>${body}</g>`);

/* ------------------------------------------------------------------ the cooking pot */

const TILT = 13 * rad; // how far it is seen from above
/** Its outline from under the lip to the foot: distance from the middle, height; 1 is half its width */
const PROFILE = [
  [[0.79, -0.045], [0.75, -0.09], [0.72, -0.13], [0.725, -0.185]],
  [[0.725, -0.185], [0.735, -0.27], [0.86, -0.3], [0.94, -0.42]],
  [[0.94, -0.42], [1.0, -0.51], [1.02, -0.62], [1.0, -0.74]],
  [[1.0, -0.74], [0.97, -0.9], [0.86, -1.04], [0.66, -1.13]],
];
/** Places on it, by the way down its side, measured along the metal, and the angle around it from the front */
function vessel(cx, cy, size) {
  const steps = PROFILE.flatMap((c) => Array.from({ length: 60 }, (_, i) => bezier(c, i / 60)));
  const down = [0];
  for (let i = 1; i < steps.length; i++) down.push(down[i - 1] + Math.hypot(steps[i][0] - steps[i - 1][0], steps[i][1] - steps[i - 1][1]));
  const foot = down[down.length - 1];
  const side = (l) => {
    const m = Math.min(foot, Math.max(0, l));
    const i = Math.max(1, down.findIndex((d) => d >= m));
    const k = (m - down[i - 1]) / (down[i] - down[i - 1]);
    return [0, 1].map((j) => steps[i - 1][j] + (steps[i][j] - steps[i - 1][j]) * k);
  };
  const see = (r, h, u) => [cx + size * r * Math.sin(u), cy + size * (r * Math.cos(u) * Math.sin(TILT) - h * Math.cos(TILT))];
  /** The angle at which the metal turns away from the eye */
  const edge = (l) => {
    const [a, b] = [side(l - 0.01), side(l + 0.01)];
    return Math.acos(Math.max(-1, Math.min(1, (-Math.tan(TILT) * (b[0] - a[0])) / (a[1] - b[1]))));
  };
  return { foot, side, see, edge, on: (l, u) => see(...side(l), u) };
}

function pot() {
  const [W, H] = [660, 1150];
  const v = vessel(262, 868, 300);
  const [line, fine, leaves, wash, beads, grains] = [[], [], [], [], [], []];
  // the window's edge cuts it on the left: what lies beyond is left out
  const OUT = -12;
  const inside = ([x]) => x > OUT;
  const start = (l) => Math.max(-v.edge(l), Math.asin(Math.max(-1, (OUT - v.see(0, 0, 0)[0]) / (300 * v.side(l)[0]))));
  const around = (l) => trace((u) => v.on(l, u), start(l), v.edge(l), 5);
  const front = (r, h) => trace((u) => v.see(r, h, u), -Math.PI / 2, Math.PI / 2, 4);
  const ring = (r) => trace((u) => v.see(r, 0, u), -Math.PI, Math.PI, 8, true);

  // the lip, a flat ring with beads, and the thickness of its metal
  line.push(ring(0.87), ring(0.765), front(0.875, -0.045), straight(v.see(0.87, 0, Math.PI / 2), v.see(0.875, -0.045, Math.PI / 2)));
  fine.push(front(0.875, -0.03));
  beads.push(...Array.from({ length: 84 }, (_, i) => v.see(0.817, 0, (i / 42) * Math.PI)));

  // the neck, in flutes
  const [top, foot, flutes] = [0.075, 0.2, 64];
  fine.push(around(top), around(foot), around(foot + 0.016));
  const flute = [{ start: [-0.8, 1], by: [[-0.8, 0.8, -0.8, 0.6, -0.8, 0.35], [-0.8, -0.05, 0.8, -0.05, 0.8, 0.35], [0.8, 0.6, 0.8, 0.8, 0.8, 1]] }];
  for (let i = 0; i < flutes; i++) {
    const u = ((2 * i + 1) / flutes - 1) * Math.PI;
    if (Math.abs(u) < 1.5) fine.push(...bend(flute, ([x, y]) => v.on(top + 0.012 + y * (foot - top - 0.02), u + (x * Math.PI) / flutes)));
  }

  /* the inlay: two straps plaited around large and small roundels, between rules with grains, and a fringe
     below. On this band 1 is half its height, s runs around the pot from the front, t up. */
  const [middle, half, units, turned] = [0.475, 0.158, 17, -0.16];
  const r = v.side(middle)[0];
  const place = ([s, t]) => v.on(middle - t * half, turned + (s * half) / r);
  const seen = (s) => Math.abs(turned + (s * half) / r) < v.edge(middle) - 0.02;
  const step = (Math.PI * r) / half / units; // from a large roundel to the small one next to it
  const [big, small, strap] = [0.735, 0.25, 0.052];
  const lean = Math.asin((big + small) / step); // of the straps where they cross
  const gap = (strap + 0.05) / Math.sin(2 * lean); // left open where one goes under the other
  for (const t of [0.93, 1.07, -0.93, -1.07]) line.push(around(middle - t * half));
  for (const l of [middle - half, middle + half]) for (let i = 0; i < 150; i++) if (Math.abs(i / 75 - 1) * Math.PI < v.edge(l) - 0.02 && (i / 75 - 1) * Math.PI > start(l)) grains.push(v.on(l, (i / 75 - 1) * Math.PI));
  for (let k = -units; k <= units; k++) {
    const large = k % 2 === 0;
    const R = large ? big : small;
    const reach = (step * R) / (big + small); // from its middle to where the straps cross
    if (!seen(k * step - reach) || !seen(k * step + reach)) continue;
    const put = ([x, y]) => place([k * step + x, y]);
    if (!inside(put([reach, 0]))) continue;
    for (const side of [1, -1]) {
      for (const o of [strap, -strap]) {
        line.push(...bend([trace((a) => [(R + o) * Math.sin(a), side * (R + o) * Math.cos(a)], -lean, lean, 2)], put));
        for (const way of [1, -1]) {
          const along = (m) => [way * ((R + o) * Math.sin(lean) + Math.cos(lean) * m), side * ((R + o) * Math.cos(lean) - Math.sin(lean) * m)];
          line.push(...bend([straight(along(0), along(reach * Math.cos(lean) - (way === side ? 0 : gap)))], put));
        }
      }
    }
    const both = (leaf, map) => [1, -1].forEach((m) => leaves.push(...bend(leaf, ([x, y]) => put(map([x, y]).map((n, i) => (i ? n : m * n))))));
    beads.push(put([0, 0]));
    if (large) {
      // a flower in the roundel, and a drop between two leaves below it
      const petal = [shape([[0.15, 0], [0.24, -0.15, 0.42, -0.13, 0.53, 0], [0.42, 0.13, 0.24, 0.15, 0.15, 0]])];
      wash.push(...bend([circle(0.6)], put));
      line.push(...bend([circle(0.6)], put));
      for (let i = 0; i < 8; i++) leaves.push(...bend(petal, ([x, y]) => put([Math.cos((i + 0.5) * 45 * rad) * x - Math.sin((i + 0.5) * 45 * rad) * y, Math.sin((i + 0.5) * 45 * rad) * x + Math.cos((i + 0.5) * 45 * rad) * y])));
      leaves.push(...bend([shape([[0, -1.3], [0.2, -1.42, 0.23, -1.68, 0, -1.95], [-0.23, -1.68, -0.2, -1.42, 0, -1.3]])], put));
      both([shape([[0, -1.27], [0.1, -1.17, 0.3, -1.18, 0.4, -1.36], [0.3, -1.42, 0.12, -1.4, 0, -1.27]])], (p) => p);
      fine.push(...bend([straight([0, -1.07], [0, -1.27]), straight([0, -1.42], [0, -1.74])], put));
      grains.push(put([0, -2.08]));
    } else {
      // split leaves springing from the small roundel, up and down, and a bud below
      const lying = ([x, y]) => [x * 0.86 - y * 0.44 + 0.02, 0.31 + x * 0.5 + y * 0.72];
      for (const m of [1, -1]) both([shape(LEAF.edge)], (p) => [lying(p)[0], m * lying(p)[1]]);
      leaves.push(...bend([shape([[0, -1.2], [0.12, -1.28, 0.12, -1.42, 0, -1.55], [-0.12, -1.42, -0.12, -1.28, 0, -1.2]])], put));
      fine.push(...bend([straight([0, -1.07], [0, -1.2])], put));
      grains.push(put([0, -1.66]));
    }
  }

  // its sides, and the metal between them, which darkens as it turns away
  const side = trace((l) => v.on(l, v.edge(l)), 0.09, v.foot - 0.02, 7);
  line.push(side, trace((l) => v.on(l, -v.edge(l)), 0.09, 0.42, 3));
  const under = Math.asin((side.start[0] - 262) / (0.875 * 300)); // where the neck comes out from under the lip
  const metal = { ...trace((u) => v.see(0.875, -0.045, u), -under, under, 4), close: true };
  metal.by.push(...straight(metal.by[3].slice(4), side.start).by, ...side.by, ...straight(side.by[6].slice(4), [OUT, H]).by, ...straight([OUT, H], [OUT, 960]).by, ...straight([OUT, 960], metal.start).by);

  /* the steam. A strand keeps its place in the bundle, which gathers over the pot, until it leaves on
     its own way, most of them into a scroll: [strand, how far along it leaves, its moves from there] */
  const steam = [];
  const eyes = [];
  const bundle = (from, moves, { strands, wide, waist, body, gather }, parts) => {
    const stem = pen(from, -90, moves);
    const width = (s) => (s < gather ? wide + (waist - wide) * ease(s / gather) : waist + (body - waist) * ease(Math.min(1, (s - gather) / gather)));
    for (const [strand, leaves, own] of parts) {
      const o = (2 * strand) / (strands - 1) - 1;
      const along = (s) => stem.at(s, o * width(s));
      const end = stem.len * leaves;
      steam.push(trace(along, 0, end, Math.ceil(end / 36)));
      const [p, q] = [along(end - 1), along(end)];
      const curl = pen(q, Math.atan2(q[1] - p[1], q[0] - p[0]) / rad, own);
      steam.push(curl.line(0, 24));
      eyes.push(curl.at(curl.len));
    }
  };
  bundle([250, 890], [[-24, level, 95], [-24, 95, level], [46, level, 78], [56, 78, 84], [30, 84, level], [-26, level, 124], [-36, 124, level], [-14, level, 170], [-14, 170, level], [34, level, 130], [30, 130, level], [-24, level, 130]], { strands: 11, wide: 92, waist: 18, body: 29, gather: 150 }, [
    [0, 0.2, scroll(-1, 34)], [10, 0.265, scroll(1, 32)], [1, 0.33, scroll(-1, 62)], [9, 0.39, scroll(1, 50)], [2, 0.47, scroll(-1, 42)],
    [8, 0.44, [[66, level, 96], [-44, 130, 60], [-180, 27, 18], [-180, 18, 12], [-180, 12, 8]]],
    [3, 0.65, scroll(-1, 40)], [7, 0.62, scroll(1, 38)], [4, 0.84, scroll(-1, 28, 3)], [6, 0.8, scroll(1, 28, 3)], [5, 1, scroll(-1, 20, 3)],
  ]);
  bundle([452, 890], [[-10, 260, 240], [34, 200, 200]], { strands: 3, wide: 20, waist: 6, body: 8, gather: 60 }, [[0, 0.5, scroll(-1, 20, 3)], [2, 0.7, scroll(1, 26, 3)], [1, 1, scroll(-1, 14, 3)]]);

  const soft = (id, from, to, stops) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' ${from[1] === to[1] ? `x1='${from[0]}' x2='${to[0]}'` : `x1='0' y1='${from[1]}' x2='0' y2='${to[1]}'`}>${stops.map(([o, a]) => `<stop offset='${o}' stop-opacity='${a}'/>`).join('')}</linearGradient>`;
  // in two layers, for the steam rises (styles/looks/moments.css)
  const brass = drawing(
    [0, 0, W, H],
    `${lines([metal], ` fill='url(#m)' stroke='none'`)}${lines(wash, ` fill='#000' fill-opacity='.1' stroke='none'`)}${lines(line)}${lines(fine, ` stroke-width='.8'`)}${lines(leaves, ` stroke-width='.9' fill='#000' fill-opacity='.2'`)}` +
      `<path d='${dots(beads)}' stroke-width='3.4'/><path d='${dots(grains)}' stroke-width='2.3'/>`,
    soft('m', [0, 0], [565, 0], [[0, 0.03], [0.6, 0.05], [1, 0.18]]),
  );
  const rising = drawing([0, 0, W, H], `<g stroke='url(#s)' stroke-width='1.1'>${lines(steam)}<path d='${dots(eyes)}' stroke-width='4.4'/></g>`, soft('s', [0, 905], [0, 770], [[0, 0], [1, 1]]));
  return { brass, rising };
}

/* ------------------------------------------------------------------ the healing plants */

/** Points around a middle, turned by an angle in degrees */
const turned = (at, angle) => {
  const [c, s] = [Math.cos(angle * rad), Math.sin(angle * rad)];
  return ([x, y]) => [at[0] + x * c - y * s, at[1] + x * s + y * c];
};
/** One curve from a to b that sets out towards `by` */
const sweep = (a, by, b) => ({ start: a, by: [[...[0, 1].map((i) => a[i] + (by[i] - a[i]) * 0.67), ...[0, 1].map((i) => b[i] + (by[i] - b[i]) * 0.67), ...b]] });
const step = ([x, y], angle, far) => [x + Math.cos(angle * rad) * far, y + Math.sin(angle * rad) * far];
const inside = ([x, y], outline) => outline.reduce((odd, a, i) => {
  const b = outline[(i + 1) % outline.length];
  return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd;
}, false);
/** The pieces of the curve fn(t), t from a to b, that nothing hides */
function visible(fn, a, b, hidden, grain = 160, piece = 20) {
  const out = [];
  let from = null;
  for (let i = 0; i <= grain + 1; i++) {
    const t = a + ((b - a) * i) / grain;
    const free = i <= grain && !hidden(fn(t));
    if (free && from === null) from = i;
    if (!free && from !== null) {
      if (i - 1 - from > 2) out.push(trace(fn, a + ((b - a) * from) / grain, a + ((b - a) * (i - 1)) / grain, Math.ceil((i - 1 - from) / piece)));
      from = null;
    }
  }
  return out;
}

/** An umbel at the end of a stem: rays that open like a fan, at the end of each a smaller fan with seeds of gold */
function umbel(ink, stem, size, rays, seeds, lean = 0) {
  const place = turned(stem.at(stem.len), stem.way(stem.len) + 90 + lean);
  // every second ray is nearer to the eye, and seems shorter
  for (let i = 0; i < 2 * rays - 1; i++) {
    const near = i % 2;
    const a = (i / (rays - 1) - 1) * 72 * rad;
    const far = size * (near ? 0.74 : 1);
    const end = [far * 1.06 * Math.sin(a), -far * (0.46 + 0.54 * Math.cos(a))];
    const by = [end[0] * 0.3, end[1] * 0.56];
    ink.hair.push(sweep(place([0, 0]), place(by), place(end)));
    const way = Math.atan2(end[0] - by[0], by[1] - end[1]) * 0.86;
    const count = near ? Math.max(2, seeds - 2) : seeds;
    for (let j = 0; j < count; j++) {
      const v = (2 * j) / (count - 1) - 1;
      const reach = (b, k) => [end[0] + Math.sin(b) * k * size * (near ? 0.085 : 0.12), end[1] - Math.cos(b) * k * size * (near ? 0.085 : 0.12)];
      const to = place(reach(way + v * 76 * rad, 1 - 0.16 * v * v));
      ink.hair.push(sweep(place(end), place(reach(way + v * 30 * rad, 0.55)), to));
      ink.seeds.push(to);
    }
  }
}

/** A leaf as fine as hair: side leaves in pairs along a rib, each with threads of its own, all bending to the tip */
function frond(ink, rib, from, pairs, reach, threads = 3) {
  ink.hair.push(rib.line());
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const s = from + (rib.len * 0.96 - from) * t ** 0.9;
    const long = reach * (0.3 + 0.7 * Math.sin(Math.PI * (0.32 + 0.64 * t)));
    for (const side of [1, -1]) {
      const vein = pen(rib.at(s), rib.way(s) + side * (54 - 18 * t), [[-side * 20, long * 1.6, long * 6]]);
      ink.hair.push(vein.line(0, 60));
      for (let j = 0; j < threads; j++) {
        const u = vein.len * (0.3 + (0.5 * j) / Math.max(1, threads - 1));
        const far = long * (0.44 - 0.15 * (j / threads));
        for (const m of [1, -1]) {
          const a = vein.way(u) + m * 36;
          ink.hair.push(sweep(vein.at(u), step(vein.at(u), a, far * 0.55), step(vein.at(u), a - m * 16, far)));
        }
      }
    }
  }
}

/**
 * A chamomile flower at the end of its stem, in space: a dome of seeds in a ring of petals, seen from the side
 * (tilt 0) up to from above (90); `hang` says how far the petals have dropped. What is nearer hides what is behind.
 */
function daisy(ink, stem, size, { tilt, petals, hang, foot = 2, lean = 0, turn = 0 }, behind = () => false) {
  const place = turned(stem.at(stem.len), stem.way(stem.len) + 90 + lean);
  const [c, s] = [Math.cos(tilt * rad), Math.sin(tilt * rad)];
  const [disc, dome, long, wide] = [size * 0.36, size * 0.42, size * 0.66, size * 0.13];
  const flat = ([x, y, z]) => place([x, y * s - z * c]);
  const round = (a, y) => [disc * Math.sin(a), y * Math.cos(a)];
  const middle = Array.from({ length: 40 }, (_, i) => (i / 20) * Math.PI).map((a) => place(round(a, Math.cos(a) < 0 ? Math.hypot(disc * s, dome * c) : disc * s)));
  const nearer = [middle];
  const half = [[[0, -0.5], [0.3, -0.85], [0.55, -1.05], [0.8, -0.95]], [[0.8, -0.95], [0.94, -0.86], [1.02, -0.4], [0.965, 0]]];
  const around = Array.from({ length: petals }, (_, i) => ((i + turn) / petals) * 2 * Math.PI).sort((a, b) => Math.cos(b) - Math.cos(a));
  for (const a of around) {
    const reach = long * (1 + 0.05 * Math.sin(a * 7));
    const put = ([u, v]) => flat([(disc + u * reach) * Math.sin(a) + v * wide * Math.cos(a), (disc + u * reach) * Math.cos(a) - v * wide * Math.sin(a), -hang * reach * u ** 1.6]);
    const edge = (t) => {
      const back = t > 0.5;
      const k = Math.min(1.9999, (back ? 1 - t : t) * 4);
      const [u, v] = bezier(half[Math.floor(k)], k % 1);
      return put([u, back ? -v : v]);
    };
    const hidden = (p) => nearer.some((q) => inside(p, q));
    ink.petals.push(...visible(edge, 0, 1, hidden));
    ink.veins.push(...visible((u) => put([u, 0]), 0.2, 0.76, hidden, 40, 40));
    nearer.push(Array.from({ length: 40 }, (_, i) => edge(i / 39)));
  }
  const seeds = Math.round(Math.min(46, 1.4 * size));
  for (let i = 0; i < seeds; i++) {
    const [r, a] = [Math.sqrt((i + 0.5) / seeds), i * 137.508 * rad];
    const p = [disc * 0.94 * r * Math.sin(a), disc * 0.94 * r * Math.cos(a), dome * Math.sqrt(1 - r * r)];
    if ((p[1] * c) / disc ** 2 + (p[2] * s) / dome ** 2 > 0.12 / size) ink.grains.push(flat(p));
  }
  return strap(ink, stem, (t) => foot * (1 - t) + 0.5, (p) => behind(p) || nearer.some((q) => inside(p, q)));
}

/** A smooth leaf along its rib */
function blade(ink, rib, wide) {
  const half = (s) => wide * Math.sin(Math.PI * Math.min(1, s / rib.len) ** 1.25) ** 0.75;
  const edge = (t) => (t < 1 ? rib.at(t * rib.len, half(t * rib.len)) : rib.at((2 - t) * rib.len, -half((2 - t) * rib.len)));
  ink.petals.push({ ...trace(edge, 0, 1, 5), by: [...trace(edge, 0, 1, 5).by, ...trace(edge, 1, 2, 5).by], close: true });
  ink.veins.push(trace((s) => rib.at(s), 0, rib.len * 0.86, 2));
}

/** A root or stem with two edges, growing thinner; what passes over it hides it. Says which points lie on it. */
function strap(ink, path, width, hidden = () => false) {
  const middle = Array.from({ length: Math.ceil(path.len / 2) }, (_, i) => [...path.at(i * 2), width((i * 2) / path.len) / 2]);
  for (const m of [1, -1]) ink.stems.push(...visible((s) => path.at(s, (m * width(s / path.len)) / 2), 0, path.len, hidden, Math.ceil(path.len / 1.5), 22));
  return ([x, y]) => middle.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 0.4);
}

/** Roots that cross: at each crossing the one that went over the last time goes under, and leaves a gap. [path, width] each */
function plait(ink, roots, gap) {
  const dots = roots.map(([path]) => Array.from({ length: Math.ceil(path.len / 2) + 1 }, (_, i) => path.at(i * 2)));
  const meet = [];
  dots.forEach((a, i) => dots.slice(i + 1).forEach((b, n) => {
    for (let k = 1; k < a.length; k++) for (let m = 1; m < b.length; m++) {
      const [p, q, u, v] = [a[k - 1], a[k], b[m - 1], b[m]];
      if (Math.abs(p[0] - u[0]) > 5 || Math.abs(p[1] - u[1]) > 5) continue;
      const side = (o, r, w) => (r[0] - o[0]) * (w[1] - o[1]) - (r[1] - o[1]) * (w[0] - o[0]);
      if (side(p, q, u) * side(p, q, v) <= 0 && side(u, v, p) * side(u, v, q) < 0) meet.push({ at: p, pair: [[i, k * 2], [i + 1 + n, m * 2]] });
    }
  }));
  const last = roots.map(() => 0);
  const over = roots.map(() => []);
  for (const { at, pair } of meet.sort((a, b) => b.at[0] - a.at[0])) {
    const [[i, a], [j, b]] = last[pair[0][0]] > last[pair[1][0]] ? [pair[1], pair[0]] : pair;
    [last[i], last[j]] = [1, -1];
    over[j].push({ at, by: dots[i].slice(Math.max(0, a / 2 - 16), a / 2 + 16), wide: roots[i][1](a / roots[i][0].len) / 2 + gap });
  }
  roots.forEach(([path, width], i) => strap(ink, path, width, (p) => over[i].some((c) => Math.hypot(p[0] - c.at[0], p[1] - c.at[1]) < 26 && c.by.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < c.wide))));
  /** Is this point on one of them, or right beside it? */
  return (p) => dots.some((d, i) => d.some((q, k) => Math.hypot(p[0] - q[0], p[1] - q[1]) < roots[i][1]((k * 2) / roots[i][0].len) / 2 + 2));
}

/** Fennel: a foot of ribbed sheaths, a tall stem with two branches, umbels of seed, and leaves like hair */
function fennel(ink, [x, y, k], [rays, seeds, pairs]) {
  const moves = (...list) => list.map(([turn, a, b]) => [turn, a * k, b * k]);
  const thick = k ** 0.6;
  const swell = (t) => bezier([[9, 0], [23, 14], [17, 44], [4, 78]], t).map((n) => n * k);
  const sheath = (m) => (t) => [x + k * t + (Math.sin(m * 1.25) / Math.sin(1.25)) * swell(t)[0], y - swell(t)[1] - (1 - Math.cos(m * 1.25)) * 3 * k * (1 - t)];
  ink.stems.push(trace(sheath(1), 0, 1, 4), trace(sheath(-1), 0, 1, 4));
  for (const m of [-0.72, -0.36, 0, 0.36, 0.72]) ink.hair.push(trace(sheath(m), 0.03, 0.62 + 0.3 * Math.abs(m), 3));
  const main = pen([x + k, y - 78 * k], -87, moves([-13, level, 230], [11, 230, level]));
  const onMain = strap(ink, main, (t) => (7 - 3.4 * t) * thick);
  const right = pen(main.at(main.len * 0.2, 3 * k), -46, moves([12, level, 260], [-50, 150, 120]));
  strap(ink, right, (t) => (3.8 - 1.4 * t) * thick, onMain);
  const left = pen(main.at(main.len * 0.34, -3 * k), -128, moves([-12, level, 90], [44, 60, 50]));
  ink.stems.push(left.line());
  umbel(ink, main, 88 * k, rays, seeds);
  umbel(ink, right, 56 * k, rays - 3, seeds - 1, 8);
  umbel(ink, left, 30 * k, Math.max(5, rays - 6), Math.max(3, seeds - 2));
  frond(ink, pen([x - 4 * k, y - 72 * k], -152, moves([-20, 150, 150], [-32, 170, 110])), 36 * k, pairs - 1, 31 * k);
  frond(ink, pen([x + 4 * k, y - 74 * k], -44, moves([20, 260, 200], [40, 150, 90])), 42 * k, pairs, 37 * k);
}

/** Chamomile: one flower open, one past its prime, one still young */
function chamomile(ink, [x, y, k]) {
  const moves = (...list) => list.map(([turn, a, b]) => [turn, a * k, b * k]);
  const foot = 4.4 * k ** 0.6;
  const main = pen([x, y], -93, moves([-10, level, 230], [20, 230, level]));
  const onMain = daisy(ink, main, 40 * k, { tilt: 38, petals: 15, hang: 0.42, turn: 0.2, foot });
  daisy(ink, pen(main.at(main.len * 0.3), -58, moves([18, 160, 120], [-48, 90, 60])), 33 * k, { tilt: 13, petals: 13, hang: 0.8, lean: 6, turn: 0.5, foot: foot / 2 }, onMain);
  daisy(ink, pen(main.at(main.len * 0.42), -130, moves([-16, 120, 90], [44, 70, 60])), 28 * k, { tilt: 56, petals: 13, hang: 0.2, lean: -8, foot: foot / 2 }, onMain);
  frond(ink, pen(main.at(main.len * 0.16), -150, moves([-26, 110, 80])), 15 * k, 4, 24 * k, 2);
  frond(ink, pen(main.at(main.len * 0.62), -38, moves([30, 74, 60])), 10 * k, 4, 17 * k, 2);
}

/** A seedling: its first two leaves open, and between them the next ones, already like those of the grown plants */
function seedling(ink, [x, y, k]) {
  const moves = (...list) => list.map(([turn, a, b]) => [turn, a * k, b * k]);
  const stem = pen([x, y], -86, moves([-14, level, 52], [16, 52, level]));
  strap(ink, stem, (t) => (3 - 1.6 * t) * k ** 0.6);
  const tip = stem.at(stem.len);
  blade(ink, pen(tip, -128, moves([-34, 60, 50], [16, 60, 40])), 7.5 * k);
  blade(ink, pen(tip, -50, moves([30, 60, 50], [-18, 60, 40])), 7 * k);
  frond(ink, pen(tip, -98, moves([-14, 120, 100])), 11 * k, 4, 12 * k, 2);
  frond(ink, pen(tip, -72, moves([18, 84, 66])), 9 * k, 3, 10 * k, 2);
}

/* ---- the roots that go down through the edge of the section into the ground of the next one ---- */

/** A smooth way through points (a centripetal Catmull-Rom curve) that sways a little from side to side, as roots do */
function wander(points, sway = 0, turns = 3) {
  const p = [[0, 1].map((k) => 2 * points[0][k] - points[1][k]), ...points, [0, 1].map((k) => 2 * points[points.length - 1][k] - points[points.length - 2][k])];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const out = [points[0]];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = p.slice(i - 1, i + 3);
    const t1 = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
    const t2 = t1 + Math.sqrt(Math.hypot(c[0] - b[0], c[1] - b[1]));
    const t3 = t2 + Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1]));
    for (let k = 1; k <= 24; k++) {
      const t = t1 + ((t2 - t1) * k) / 24;
      const [A, B, C] = [mix(a, b, t / t1), mix(b, c, (t - t1) / (t2 - t1)), mix(c, d, (t - t2) / (t3 - t2))];
      out.push(mix(mix(A, B, t / t2), mix(B, C, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)));
    }
  }
  const measured = (list) => {
    let far = 0;
    return list.map((q, i) => {
      const [a, b] = [list[Math.max(0, i - 1)], list[Math.min(list.length - 1, i + 1)]];
      if (i) far += Math.hypot(q[0] - list[i - 1][0], q[1] - list[i - 1][1]);
      return [q[0], q[1], Math.atan2(b[1] - a[1], b[0] - a[0]), far];
    });
  };
  const line = measured(out);
  const len = line[line.length - 1][3];
  return along(measured(line.map(([x, y, a, s]) => {
    const o = sway * Math.sin((2 * Math.PI * turns * s) / len) * Math.min(1, s / 40);
    return [x - Math.sin(a) * o, y + Math.cos(a) * o];
  })));
}
/** Roots, each { way, wide, sway, turns, hairs }: what is named first lies in front. `taken` is what lies in front of all of them */
function into(ink, roots, taken) {
  const before = [];
  for (const { way, wide, thin = 0.7, sway = 3, turns = 3, hairs = [40, 30], from = 0.1 } of roots) {
    const path = wander(way, sway, turns);
    const width = (t) => (wide - thin) * Math.max(0, 1 - t) ** 0.8 + thin;
    const hidden = (p) => taken(p) || before.some((b) => b(p));
    strap(ink, path, width, hidden);
    const middle = Array.from({ length: Math.ceil(path.len / 3) }, (_, i) => [...path.at(i * 3), width((i * 3) / path.len) / 2 + 2]);
    // rings on the skin of the thick ones
    if (wide > 8) for (let s = 14; s < path.len * 0.42; s += 9 + s * 0.045) {
      const [r, side] = [width(s / path.len) / 2, Math.round(s) % 2 ? 1 : -1];
      ink.hair.push(...visible((t) => path.at(s + 1.6 * Math.sin(Math.PI * t), side * r * (1 - 1.15 * t)), 0, 1, hidden, 12, 12));
    }
    const [gap, far] = hairs;
    let side = 1;
    for (let s = path.len * from; s < path.len * 0.94; s += gap * (0.8 + 0.4 * Math.abs(Math.sin(s)))) {
      const l = far * (1 - 0.45 * (s / path.len)) * (0.75 + 0.25 * Math.sin(s * 1.7));
      const hair = pen(path.at(s, (side * width(s / path.len)) / 2), path.way(s) + side * 52, [[-side * 30, l * 1.4, l * 1.1], [side * 34, l * 0.9, l * 0.7]]);
      if (!hidden(hair.at(hair.len)) && !hidden(hair.at(1))) {
        ink.hair.push(...visible(hair.at, 0, hair.len, hidden, 60, 30));
        ink.seeds.push(hair.at(hair.len));
      }
      side = -side;
    }
    const [end, a] = [path.at(path.len), path.way(path.len)];
    ink.seeds.push(step(end, a, 7), step(end, a, 14));
    before.push(([x, y]) => middle.some(([m, n, r]) => Math.abs(x - m) < 12 && Math.hypot(x - m, y - n) < r));
  }
}
const DEEP = [
  { way: [[906, 398], [908, 450], [904, 520], [884, 596], [838, 668], [768, 724], [682, 756], [590, 762], [512, 742]], wide: 13, sway: 5, turns: 4, hairs: [44, 34], from: 0.16 },
  { way: [[703, 410], [699, 500], [712, 556], [702, 624], [664, 690], [634, 762], [598, 822]], wide: 6, sway: 4, turns: 3, hairs: [38, 28], from: 0.24 },
  { way: [[905, 534], [874, 566], [816, 584], [752, 616], [676, 626], [600, 660], [530, 652], [470, 672]], wide: 6, sway: 4, turns: 4, hairs: [40, 26] },
  { way: [[893, 566], [930, 616], [988, 648], [1032, 706], [1120, 744]], wide: 6.5, sway: 4, turns: 3, hairs: [40, 30] },
  { way: [[848, 652], [838, 706], [858, 760], [846, 826], [866, 862]], wide: 5, sway: 4, turns: 2, hairs: [36, 26] },
  { way: [[984, 438], [989, 500], [1022, 566], [1064, 584], [1120, 632]], wide: 4, sway: 3, turns: 2, hairs: [38, 26] },
  { way: [[712, 552], [668, 572], [612, 566], [548, 590], [492, 584], [436, 600]], wide: 3.6, sway: 4, turns: 3, hairs: [38, 24] },
  { way: [[557, 410], [553, 494], [564, 540], [552, 586], [536, 618]], wide: 3.2, sway: 3, turns: 2, hairs: [34, 22], from: 0.36 },
  { way: [[760, 728], [728, 778], [736, 820], [716, 858]], wide: 3.8, sway: 3, turns: 2, hairs: [32, 22] },
  { way: [[1000, 662], [980, 716], [1000, 768], [984, 812]], wide: 3.6, sway: 3, turns: 2, hairs: [32, 22] },
];
const SHALLOW = [
  { way: [[906, 398], [908, 450], [902, 516], [876, 580], [824, 632], [756, 664], [684, 672], [622, 656]], wide: 12, sway: 5, turns: 3, hairs: [42, 30], from: 0.18 },
  { way: [[703, 410], [699, 494], [712, 546], [698, 604], [716, 660], [700, 728]], wide: 5.6, sway: 4, turns: 3, hairs: [36, 26], from: 0.26 },
  { way: [[904, 528], [872, 556], [816, 566], [752, 590], [684, 588], [612, 606], [556, 596]], wide: 5.6, sway: 4, turns: 3, hairs: [38, 24] },
  { way: [[889, 552], [922, 596], [972, 620], [1030, 668], [1120, 690]], wide: 6, sway: 4, turns: 3, hairs: [38, 26] },
  { way: [[838, 620], [826, 668], [844, 712], [832, 758]], wide: 4.6, sway: 3, turns: 2, hairs: [32, 22] },
  { way: [[984, 438], [989, 500], [1026, 556], [1120, 590]], wide: 4, sway: 3, turns: 2, hairs: [36, 24] },
  { way: [[557, 410], [553, 494], [562, 536], [536, 574], [488, 584]], wide: 3.2, sway: 3, turns: 2, hairs: [30, 20], from: 0.4 },
];

/**
 * The three side by side, and their roots: the fennel's runs along the foot to the words, the chamomile's joins it,
 * then the seedling's. Each plant is [x, y, size]; `fine` is how many rays, seeds and side leaves the fennel has.
 */
function herbs({ box, plants, fine, depth, swing, waves, ends, rootlets, deep }) {
  const ink = { stems: [], hair: [], petals: [], veins: [], seeds: [], grains: [] };
  fennel(ink, plants[0], fine);
  chamomile(ink, plants[1]);
  seedling(ink, plants[2]);

  const size = plants[0][2];
  const first = plants[0][0] - 70 * size;
  const root = ([x, y, k], end, phase, part) => {
    const begin = x - 60 * k ** 0.7;
    const run = (px) => {
      const u = (first - px) / (first - ends[0]);
      const joined = ease(Math.max(0, Math.min(1, (u - 0.22) / 0.2)));
      const wave = Math.sin(2 * Math.PI * (waves * u - u * u) + phase(joined));
      return depth - 9 * size * Math.sin(u * 7) + swing * (1 - 0.7 * Math.max(0, u) ** 1.4) * wave + part * size * Math.max(0, u - 0.72) ** 2;
    };
    const down = [[x, y], [x, y + 34 * k], [begin + 38 * k, run(begin) + 38 * k * (run(begin + 1) - run(begin))], [begin, run(begin)]];
    const run2 = (t) => begin + ((end - begin) * (t - 0.13)) / 0.87;
    return drawn((t) => (t < 0.13 ? bezier(down, t / 0.13) : [run2(t), run(run2(t))]), 700);
  };
  const [thick, thick1, thick2] = plants.map(([, , k]) => k ** 0.6);
  const roots = [
    [root(plants[0], ends[0], () => 0, 60), (t) => (6 * (1 - t) ** 0.7 + 0.5) * thick + 12 * size * Math.max(0, 1 - t / 0.05) ** 2],
    [root(plants[1], ends[1], (joined) => Math.PI * (1 - joined / 3), 420), (t) => (4 * (1 - t) ** 0.7 + 0.5) * thick1],
    [root(plants[2], ends[2], () => (4 / 3) * Math.PI, -900), (t) => (2.6 * (1 - t) ** 0.7 + 0.5) * thick2],
  ];
  const taken = plait(ink, roots, 1.2 + 1.4 * thick);
  // one more to the other side, out of the picture
  const away = pen([plants[0][0] + 7 * size, plants[0][1] + 4 * size], 62, [[-58, 60, 90], [44, 70, 90], [-40, 90, 80], [30, 90, 120]].map(([turn, a, b]) => [turn, a * size, b * size]));
  strap(ink, away, (t) => (4.4 - 2 * t) * thick, taken);
  for (const [n, t, side, far] of rootlets) {
    const path = n < 3 ? roots[n][0] : away;
    const hair = pen(path.at(path.len * t, side * 2), path.way(path.len * t) + side * 58, [[-side * 30, far * 1.4, far * 1.1], [side * 34, far * 0.9, far * 0.7]]);
    ink.hair.push(...visible(hair.at, 0, hair.len, taken, 60, 30));
    ink.seeds.push(hair.at(hair.len));
  }
  if (deep) into(ink, deep, taken);

  return drawing(
    [0, 0, ...box],
    `${lines(ink.stems)}${lines(ink.hair, ` stroke-width='.8'`)}${lines(ink.petals, ` stroke-width='1' fill='#000' fill-opacity='.1'`)}${lines(ink.veins, ` stroke-width='.6'`)}` +
      `<path d='${dots(ink.seeds)}' stroke-width='2.6'/><path d='${dots(ink.grains)}' stroke-width='2'/>`,
  );
}

/* ------------------------------------------------------------------ the pond */

/** Nothing on the water is quite round */
const wobble = (a, seed) => 1 + 0.009 * Math.sin(2 * a + seed) + 0.006 * Math.sin(3 * a + 2.3 * seed);

/** Rings on the water around a point, fainter the wider they are; those named in `grains` are rows of grains */
function rings([x, y], radii, strength, seed, grains = []) {
  const far = radii[radii.length - 1];
  return radii
    .map((r, i) => {
      const at = (a) => [x + r * wobble(a, seed + i * 0.4) * Math.cos(a), y + r * wobble(a, seed + i * 0.4) * Math.sin(a)];
      const line = grains.includes(i) ? ` stroke-width='2.3' stroke-dasharray='0 7.4'` : ` stroke-width='1.2'`;
      return lines([trace(at, 0, 2 * Math.PI, r > 150 ? 12 : 8, true)], ` stroke-opacity='${f(strength * (1 - 0.72 * (r / far)))}'${line}`);
    })
    .join('');
}

/** The leaf of a water lily: a disc with a slit to its stalk, a rim, and veins that part before they reach it */
function pad([x, y], r, slit, seed, veins) {
  const s = slit * rad;
  const at = (q, a) => [x + r * q * wobble(a, seed) * Math.cos(s + a), y + r * q * wobble(a, seed) * Math.sin(s + a)];
  const edge = (q, gap) => trace((a) => at(q, a), gap, 2 * Math.PI - gap, 10);
  const rim = edge(1, 0.2);
  const heart = at(0.06, 0);
  const leaf = { start: heart, by: [[...at(0.55, 0.02), ...at(0.98, 0.04), ...rim.start], ...rim.by, [...at(0.98, -0.04), ...at(0.55, -0.02), ...heart]], close: true };
  const drawnOn = [edge(0.93, 0.24)];
  const between = (2 * Math.PI - 0.5) / (veins - 1);
  for (let i = 0; i < veins; i++) {
    const v = 0.25 + between * i;
    const fork = 0.6 + 0.06 * Math.sin(i * 2.7 + seed);
    drawnOn.push(sweep(at(0.08, v), at(fork * 0.5, v + 0.05 * Math.sin(i * 1.9 + seed)), at(fork, v)));
    for (const m of [1, -1]) drawnOn.push(sweep(at(fork, v), at(fork + 0.17, v + m * between * 0.1), at(0.93, v + m * between * 0.27)));
  }
  return lines([leaf], ` fill='url(#p)'`) + lines(drawnOn, ` stroke-width='.8' stroke-opacity='.8'`);
}

/** One cupped petal, `steep` degrees out of the water and bending by `curl` on its way: the point u along it (0 to 1), v across (-1 to 1) */
function petal(from, length, width, steep, curl) {
  const middle = [[from, 0, 0]];
  for (let k = 1; k <= 24; k++) {
    const e = (steep + curl * (k / 24 - 0.4)) * rad;
    const [r, z] = middle[k - 1];
    middle.push([r + (length / 24) * Math.cos(e), z + (length / 24) * Math.sin(e), e]);
  }
  return (u, v) => {
    const k = Math.min(23.999, u * 24);
    const [p, q] = [middle[Math.floor(k)], middle[Math.floor(k) + 1]];
    const [r, z, e] = p.map((m, i) => m + (q[i] - m) * (k % 1));
    // widest at its middle, and from there evenly to a point
    const t = Math.max(0, (u - 0.5) / 0.5);
    const w = width * (u < 0.5 ? 0.34 + 0.66 * Math.sin((u / 0.5) * (Math.PI / 2)) : Math.cos(t * (Math.PI / 2)) ** 1.15);
    const cup = 0.4 * w * v * v;
    return [v * w, r - Math.sin(e) * cup, z + Math.cos(e) * cup];
  };
}
/** Its edge and its veins, as seen through a map from space to the paper */
function petalLines(put, see) {
  const side = (v, from, to, parts) => trace((u) => see(put(u, v)), from, to, parts);
  const [there, back] = [side(-1, 0, 1, 5), trace((u) => see(put(1 - u, 1)), 0, 1, 5)];
  return (
    lines([{ start: there.start, by: [...there.by, ...back.by], close: true }], ` fill='url(#q)'`) +
    lines([-0.5, 0, 0.5].map((v) => side(v, 0.12, 0.9 - 0.3 * Math.abs(v), 2)), ` stroke-width='.7' stroke-opacity='.7'`)
  );
}

/**
 * A water lily in space, seen from almost above (tilt 90 is straight above), painted from its farthest petal to
 * its nearest. Each whorl is [petals, how steep they stand, length, width, curl], from the outside in, and its petals
 * stand in the gaps of the one before.
 */
function lily(at, angle, size, tilt, whorls, open = true) {
  const place = turned(at, angle);
  const [c, s] = [Math.cos(tilt * rad), Math.sin(tilt * rad)];
  const flat = ([x, y, z]) => place([x, y * s - z * c]);
  const pieces = [];
  whorls.forEach(([count, steep, long, wide, curl = 26], n) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + (n % 2) / 2 + 0.06 * Math.sin(i * 5 + n)) / count) * 2 * Math.PI;
      const round = ([x, r, z]) => [r * Math.sin(a) + x * Math.cos(a), r * Math.cos(a) - x * Math.sin(a), z];
      const put = petal(size * (open ? 0.1 : 0.03), size * long * (1 + 0.05 * Math.sin(i * 3.1 + n * 1.7)), size * wide, steep, curl);
      const [, y, z] = round(put(0.6, 0));
      pieces.push([y * c + z * s, petalLines(put, (p) => flat(round(p)))]);
    }
  });
  if (open) {
    // the disc in the middle with its rays, and the threads around it, each with its grain
    const [r, up] = [size * 0.16, size * 0.1];
    const ray = (i, q, h) => flat([r * q * Math.cos((i / 30) * 2 * Math.PI), r * q * Math.sin((i / 30) * 2 * Math.PI), up * h]);
    const threads = Array.from({ length: 30 }, (_, i) => [ray(i, 1.05, 0.8), ray(i, 1.72 + 0.16 * Math.sin(i * 2.3), 1.5)]);
    const rays = Array.from({ length: 14 }, (_, i) => [0.3, 0.82].map((q) => flat([q * r * Math.cos(i * 0.4488), q * r * Math.sin(i * 0.4488), up])));
    pieces.push([
      size * 0.3,
      lines(threads.map(([p, q]) => straight(p, q)), ` stroke-width='.8'`) +
        `<path d='${dots(threads.map((t) => t[1]))}' stroke-width='2.5'/>` +
        lines([trace((a) => flat([r * Math.cos(a), r * Math.sin(a), up]), 0, 2 * Math.PI, 6, true)], ` fill='#222'`) +
        lines(rays.map(([p, q]) => straight(p, q)), ` stroke-width='.8'`),
    ]);
  }
  return pieces.sort((a, b) => a[0] - b[0]).map((p) => p[1]).join('');
}

const OPEN = [[8, 3, 1, 0.205], [8, 20, 0.89, 0.195], [8, 38, 0.74, 0.165], [6, 57, 0.54, 0.145]];
const CLOSED = [[5, 83, 1, 0.3, 84], [5, 84, 1.05, 0.27, 84]];
/** A bud on its stalk, which bends out of the water at `at` */
function bud(at, way, size) {
  const stalk = pen(at, way, [[34, size * 0.91, size * 0.91]]);
  return lines([1.6, -1.6].map((o) => stalk.line(o))) + lily(stalk.at(stalk.len), way + 88, size, 24, CLOSED, false);
}
/** A petal that has fallen on the water */
function fallen(at, way, length) {
  const place = turned(at, way);
  return petalLines(petal(length * -0.5, length, length * 0.24, 6, 40), ([x, y, z]) => place([x, -y - z * 0.4]));
}
/** Drops of water on a leaf: [x, y, radius] each */
const drops = (list) => lines(list.map(([x, y, r]) => trace((a) => [x + r * Math.cos(a), y + r * Math.sin(a)], 0, 2 * Math.PI, 4, true)), ` fill='#555' stroke-width='1'`);

/** The surface: whatever floats on it, in this order; `shores` are the edges towards which it fades, each [x, y, wide, high, the way it fades] */
function water([W, H], things, shores) {
  const ways = { right: `x2='1' y2='0'`, down: `x2='0' y2='1'`, up: `x1='0' y1='1' x2='0' y2='0'` };
  const fade = ([x, y, w, h, way]) => `<path fill='url(#${way})' d='M${x} ${y}h${w}v${h}h${-w}Z'/>`;
  return svg(
    [0, 0, W, H],
    `<defs><radialGradient id='p'><stop stop-color='#111'/><stop offset='1' stop-color='#2e2e2e'/></radialGradient><linearGradient id='q'><stop stop-color='#1c1c1c'/><stop offset='1' stop-color='#303030'/></linearGradient>` +
      [...new Set(shores.map((s) => s[4]))].map((way) => `<linearGradient id='${way}' ${ways[way]}><stop/><stop offset='1' stop-opacity='0'/></linearGradient>`).join('') +
      `<mask id='o' maskUnits='userSpaceOnUse' x='0' y='0' width='${W}' height='${H}'><g fill='none' stroke='#fff' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'>${things.join('')}</g>${shores.map(fade).join('')}</mask></defs><rect width='${W}' height='${H}' mask='url(#o)'/>`,
  );
}

/** Seen from above: four rings open, around a lily, a bud, a leaf and a fallen petal, and run into each other */
const pond = () =>
  water(
    [760, 760],
    [
      rings([556, 366], [138, 160, 185, 213, 244, 278, 315, 355, 398, 444, 492], 0.95, 0.4, [2, 6]),
      rings([326, 510], [50, 64, 80, 99, 122, 150], 0.8, 1.7, [2]),
      rings([404, 210], [22, 33, 47, 64, 85, 110], 0.8, 2.9, [3]),
      rings([166, 398], [40, 51, 65, 83, 106], 0.72, 4.1, [2]),
      pad([708, 204], 126, 152, 0.6, 19),
      pad([680, 570], 108, 208, 2.1, 17),
      pad([474, 574], 58, 325, 3.3, 13),
      pad([326, 510], 38, 40, 1.2, 11),
      pad([556, 684], 42, 285, 4.4, 11),
      drops([[728, 176, 5.5], [741, 190, 3], [716, 160, 2.2], [664, 600, 4.4], [652, 590, 2.4], [676, 612, 1.8], [488, 590, 2.6]]),
      lily([556, 366], -16, 124, 66, OPEN),
      bud([404, 210], -150, 66),
      fallen([166, 398], -64, 70),
    ],
    [[0, 0, 190, 760, 'right'], [0, 0, 760, 60, 'down'], [0, 700, 760, 60, 'up']],
  );
/** The same for a phone, along the foot of the section: closer together, and the leaves below the flower */
const pondLow = () =>
  water(
    [480, 240],
    [
      rings([352, 122], [92, 107, 125, 146, 170, 197, 228, 262, 300], 0.95, 0.4, [2, 5]),
      rings([178, 186], [32, 42, 54, 69, 88], 0.8, 1.7, [2]),
      rings([222, 84], [15, 23, 33, 46, 62], 0.8, 2.9, [2]),
      rings([126, 112], [28, 36, 46, 60, 78], 0.72, 4.1, [2]),
      pad([458, 214], 62, 214, 2.1, 13),
      pad([266, 214], 27, 325, 3.3, 9),
      pad([178, 186], 23, 40, 1.2, 9),
      drops([[446, 236, 3], [438, 229, 1.8]]),
      lily([352, 122], -16, 80, 66, OPEN),
      bud([222, 84], -150, 40),
      fallen([126, 112], -64, 46),
    ],
    [[0, 0, 130, 240, 'right'], [0, 0, 480, 56, 'down']],
  );

const HERBS = {
    box: [1100, 525],
    plants: [[905, 392, 1], [702, 398, 1], [556, 402, 1]],
    fine: [13, 6, 7],
    depth: 470,
    swing: 17,
    waves: 5.4,
    ends: [24, 96, 190],
    // [the root they leave: 0 to 2 or, on the other side, 3; how far along; to its right (1) or left (-1); length]
    rootlets: [
      [0, 0.055, 1, 34], [0, 0.1, -1, 40], [0, 0.135, 1, 26], [0, 0.2, -1, 30], [0, 0.31, 1, 22], [0, 0.45, -1, 24], [0, 0.6, 1, 20], [0, 0.72, -1, 18], [0, 0.86, 1, 16],
      [1, 0.05, -1, 34], [1, 0.085, 1, 24], [1, 0.16, 1, 22], [1, 0.38, 1, 20], [1, 0.62, -1, 18],
      [2, 0.05, -1, 20], [2, 0.09, 1, 16], [2, 0.4, 1, 16], [2, 0.7, 1, 14],
      [3, 0.16, 1, 30], [3, 0.34, -1, 22], [3, 0.52, 1, 26], [3, 0.74, -1, 18],
    ],
};

const thePot = pot();

export const files = {
  pot: thePot.brass,
  'pot-steam': thePot.rising,
  herbs: herbs(HERBS),
  // where the next section lies on sand, the roots go on into it: the same drawing, higher by the depth of the roots
  'herbs-deep': herbs({ ...HERBS, box: [1100, 525 + 350], deep: DEEP }),
  'herbs-deep-short': herbs({ ...HERBS, box: [1100, 525 + 250], deep: SHALLOW }),
  // for one column: smaller plants, close together, on a shorter plait
  'herbs-low': herbs({
    box: [400, 205],
    plants: [[318, 154, 0.4], [213, 156, 0.52], [122, 157, 0.72]],
    fine: [10, 5, 5],
    depth: 180,
    swing: 10,
    waves: 2.9,
    ends: [5, 22, 56],
    rootlets: [[0, 0.07, 1, 15], [0, 0.14, -1, 16], [0, 0.3, 1, 12], [0, 0.62, -1, 12], [1, 0.08, -1, 15], [1, 0.36, 1, 12], [2, 0.1, 1, 11], [2, 0.5, -1, 10], [3, 0.2, 1, 14], [3, 0.5, -1, 11]],
  }),
  pond: pond(),
  'pond-low': pondLow(),
};
