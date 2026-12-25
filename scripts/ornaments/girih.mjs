/**
 * Star patterns (girih), whole in one place and coming undone in another. A tool for the drawings in
 * scripts/ornaments/girih-art.mjs; it draws nothing by itself.
 *
 *   const box = [0, 0, 672, 640];                                      the drawing: left, top, width, height
 *   const p = pattern({ tiling: 'ten', scale: 46, at: [640, 74], box });   lies flat, with a large star at 640,74
 *   const p = dome({ tiling: 'eight', columns: 14, at: [684, 316], r: 246, rings: [95, 806], box });    or around a point
 *   const value = from([672, 0], [680, 760]);                          whole in the upper right corner, gone down here
 *   svg(box, apart(p, { value }));                                     its pieces shrink to grains, or
 *   svg(box, drawn(p, { value }));                                     it goes back to the draughtsman's lines
 *
 * How such a pattern is made: the plane is laid with many-sided tiles; from the middle of every side two
 * lines run into the tile at the contact angle, and stop where they meet the lines from the next sides
 * ("polygons in contact", E. H. Hankin, 1925). The tiles then disappear and the stars stay. No star has six
 * points: in the only tile with six equal sides (in `ten`) two straps cross instead.
 *
 * `value` is how finished the pattern is at a point: 1 whole, 0 nothing. It is asked once for each star,
 * strap or piece, which is then drawn whole or not at all: nothing is ever cut through.
 *
 * For drawings of your own: plait() makes straps that go over and under along any lines, rosette() is one star
 * with its petals.
 */
import { at as polar, chords, cross, f, ngon, spin } from './tools.mjs';

/* ------------------------------------------------------------------ points and lines */

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const unit = (a) => add([0, 0], a, 1 / Math.hypot(...a));
const left = ([x, y]) => [-y, x];
const parallel = (u, v) => Math.abs(cross(u, v)) < 1e-6;
/** Where the line through p along u meets the line through q along v; on the same line, q itself */
const meet = (p, u, q, v) => (parallel(u, v) ? q : add(p, u, cross(sub(q, p), v) / cross(u, v)));
const area = (pts) => pts.reduce((s, p, i) => s + cross(p, pts[(i + 1) % pts.length]), 0) / 2;
/** Points are told apart by where they are, to a twentieth of a pixel */
const key = ([x, y]) => `${Math.round(x * 20 + 0.1237)},${Math.round(y * 20 + 0.3171)}`;

/** A closed outline, moved inwards by d */
export function inset(pts, d) {
  const v = area(pts) > 0 ? pts : [...pts].reverse();
  const sides = v.map((p, i) => {
    const u = unit(sub(v[(i + 1) % v.length], p));
    return { u, p: add(p, left(u), d) };
  });
  return sides.map((s, i) => {
    const before = sides[(i || v.length) - 1];
    return meet(before.p, before.u, s.p, s.u);
  });
}

/** Many runs of straight lines as one short path: tenths of a pixel, each point given from the one before */
export function runs(list, close = '') {
  let at = [0, 0];
  const n = (v) => f(v / 10).replace(/^(-?)0\./, '$1.');
  return list
    .map((pts) => {
      let start;
      const bends = pts.filter((p, i) => (!close && (i === 0 || i === pts.length - 1)) || !parallel(unit(sub(p, pts.at(i - 1))), unit(sub(pts[(i + 1) % pts.length], p))));
      const steps = bends.map((p) => {
        const to = p.map((v) => Math.round(v * 10));
        const [x, y] = [n(to[0] - at[0]), n(to[1] - at[1])];
        start ??= to;
        at = to;
        return x + (y[0] === '-' ? '' : ' ') + y;
      });
      if (close) at = start;
      return `m${steps.join(' ').replace(/ -/g, '-')}${close}`;
    })
    .join('');
}

/* ------------------------------------------------------------------ tilings */

const { sin, tan, SQRT2, SQRT1_2 } = Math;
const deg = Math.PI / 180;
const regular = (n, turn, c = [0, 0], side = 1) => ngon(n, side / (2 * sin((180 / n) * deg)), turn, ...c);

/** Each tiling: how it repeats (a, b), and its tiles for one repeat, all with sides of 1. `c` is a tile's
 *  centre, `n` the points of the star in it, `angle` the contact angle that suits it. The tile around a large
 *  star has a smaller one inside, `ring` from its centre: the stars get petals, and small stars between them. */
const TILINGS = {
  /** Eight-pointed stars in rows, as in most Fatimid woodwork */
  eight() {
    const p = 1 + SQRT2;
    return { angle: 67.5, a: [p, 0], b: [0, p], tiles: [{ points: regular(8, 22.5), c: [0, 0], n: 8, ring: 0.873 }, { points: regular(4, 0, [p / 2, p / 2]), c: [p / 2, p / 2] }] };
  },
  /** Ten-pointed stars and five-pointed ones between them */
  ten() {
    const near = 0.5 / tan(18 * deg) + 0.5 / tan(36 * deg);
    const a = polar(1 / sin(18 * deg) + 1, 18);
    const b = polar(1 / sin(18 * deg) + 1, 90);
    const c = mid(a, b);
    const u = unit(sub(b, a));
    const [w, h, tip] = [sin(72 * deg), 0.5, 0.5 + Math.cos(72 * deg)];
    const long = [[w, h], [0, tip], [-w, h], [-w, -h], [0, -tip], [w, -h]].map(([x, y]) => add(add(c, u, x), left(u), y));
    return { angle: 72, whole: true, a, b, tiles: [{ points: regular(10, 18), c: [0, 0], n: 10 }, ...[0, 36, 72, 108].map((d) => ({ points: regular(5, d, polar(near, d)), c: polar(near, d) })), { points: long, c }] };
  },
  /** Twelve-pointed stars, six around each */
  twelve() {
    const w = 1 / tan(15 * deg);
    const h = w / Math.sqrt(3);
    return { angle: 75, a: [w, 0], b: polar(w, 60), tiles: [{ points: regular(12, 15), c: [0, 0], n: 12, ring: 1.45 }, { points: regular(3, 270, polar(h, 30)), c: polar(h, 30) }, { points: regular(3, 90, [w, h]), c: [w, h] }] };
  },
  /** Twelve-pointed stars in rows, with a small knot of stars in the middle of each four */
  rows() {
    const w = 1 / tan(15 * deg);
    const c = [w / 2, w / 2];
    const corners = [0, 90, 180, 270].map((d) => [d, polar(0.5 + 0.5 / Math.sqrt(3), d, ...c)]);
    return { angle: 75, a: [w, 0], b: [0, w], tiles: [{ points: regular(12, 15), c: [0, 0], n: 12, ring: 1.45 }, { points: regular(4, 45, c), c }, ...corners.map(([d, p]) => ({ points: regular(3, d, p), c: p }))] };
  },
  /** Sixteen-pointed stars in rows, and an eight-pointed one in the middle of each four */
  sixteen() {
    const w = 1 / tan(11.25 * deg);
    const c = [w / 2, w / 2];
    const reach = w * (SQRT1_2 - 0.5); // from the middle to a side that a sixteen-sided tile shares
    const [p, q] = [(reach + 0.5) * SQRT1_2, (reach - 0.5) * SQRT1_2];
    const eight = [[p, -q], [p, q], [q, p], [-q, p], [-p, q], [-p, -q], [-q, -p], [q, -p]].map((v) => add(c, v));
    const h = w / 2 - 0.5 - p;
    const r = (h * h + q * q) / (2 * h);
    const wedges = [0, 90, 180, 270].map((d) => ({ points: [[p, -q], [p + h, 0], [p, q]].map((v) => add(c, spin(v, d))), c: add(c, spin([p + h - r, 0], d)) }));
    return { angle: 76, a: [w, 0], b: [0, w], tiles: [{ points: regular(16, 11.25), c: [0, 0], n: 16, ring: 2.05 }, { points: eight, c, n: 8, ring: 0.78 }, ...wedges] };
  },
};

/** The tiles that touch the box, at their size and place */
function lay({ a, b, tiles }, { scale, turn, at, box: [x0, y0, x1, y1] }) {
  const put = (p) => add(at, spin(add([0, 0], p, scale), turn));
  const [u, v] = [a, b].map((p) => sub(put(p), at));
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => [cross(sub(p, at), v), cross(u, sub(p, at))].map((n) => n / cross(u, v)));
  const [i0, i1, j0, j1] = [0, 1].flatMap((k) => [Math.floor(Math.min(...corners.map((c) => c[k]))) - 1, Math.ceil(Math.max(...corners.map((c) => c[k]))) + 1]);
  const out = [];
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++)
      for (const t of tiles) {
        const move = (p) => add(add(put(p), u, i), v, j);
        const points = t.points.map(move);
        if (points.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)) out.push({ ...t, points, c: move(t.c), ring: t.ring && t.ring * scale });
      }
  return out;
}

/** The same tiling with a smaller many-sided tile inside each large one, and a five-sided tile around every
 *  corner where three tiles met: this is what gives a star its petals */
function petalled(tiles) {
  const corners = new Map();
  const out = [];
  for (const t of tiles) {
    const n = t.points.length;
    const towards = (m) => add(t.c, unit(sub(m, t.c)), t.ring);
    const sides = t.points.map((p, i) => mid(p, t.points[(i + 1) % n]));
    if (t.ring) out.push({ points: sides.map(towards), c: t.c, n: t.n });
    t.points.forEach((p, i) => {
      const [before, after] = [sides[(i || n) - 1], sides[i]];
      const [u, v] = [unit(sub(after, p)), unit(sub(before, p))];
      const k = key(p);
      if (!corners.has(k)) corners.set(k, { p, full: 0, around: [] });
      corners.get(k).full += Math.acos(u[0] * v[0] + u[1] * v[1]);
      corners.get(k).around.push({ turn: Math.atan2(t.c[1] - p[1], t.c[0] - p[0]), points: t.ring ? [towards(after), towards(before)] : [t.c] });
    });
  }
  for (const { p, full, around } of corners.values()) if (full > 2 * Math.PI - 0.01) out.push({ points: around.sort((x, y) => x.turn - y.turn).flatMap((x) => x.points), c: p });
  return out;
}

/* ------------------------------------------------------------------ the pattern */

const middle = (points) => [0, 1].map((i) => points.reduce((s, p) => s + p[i], 0) / points.length);

/**
 * The pattern over a box. It is made of
 *   contacts  { p, over, under }: the middle of a tile's side, where two straps cross, and the directions of
 *             the one that lies on top there and of the one below it
 *   arms      { a, corner, b }: a strap from contact a, where it lies on top, around a corner, to contact b,
 *             where it goes under. Two arms leave every contact (from) and two arrive (to)
 *   faces     { points, arms, c, n }: the shapes between the straps; n is the points of a star, 0 for the others.
 *             `tile` is the outline of the tile that a shape was drawn in
 *   put, grow where a point of the pattern lies on the page, and how much larger things are there than they were
 *             given: on a flat pattern nothing changes, on a dome it does
 */
export function pattern({ tiling, scale, at = [0, 0], turn = 0, box: [x0, y0, x1, y1], angle, petals = true }) {
  const plan = TILINGS[tiling]();
  const more = 3 * scale;
  const laid = lay(plan, { scale, turn, at, box: [x0 - more, y0 - more, x1 + more, y1 + more] });
  const tiles = plan.whole || !petals ? laid : petalled(laid);
  const lean = angle || plan.angle;
  const contacts = new Map();
  const contact = (p) => {
    if (!contacts.has(key(p))) contacts.set(key(p), { p, from: [], to: [] });
    return contacts.get(key(p));
  };
  const faces = [];
  const around = new Map(); // the arms that bend around each corner of the tiles
  for (const t of tiles) {
    const n = t.points.length;
    const sides = t.points.map((p, i) => {
      const next = t.points[(i + 1) % n];
      return { m: mid(p, next), u: unit(sub(next, p)), end: key(next) };
    });
    const arms = sides.map(({ m, u, end }, i) => {
      const next = sides[(i + 1) % n];
      return { a: contact(m), corner: meet(m, spin(u, lean), next.m, spin(next.u, 180 - lean)), b: contact(next.m), end };
    });
    // where two arms would bend in the same point, two straps cross there instead, and part the star in two
    const i = arms.findIndex((arm) => arms.some((o) => o !== arm && Math.hypot(...sub(o.corner, arm.corner)) < 0.01));
    const halves = i < 0 ? [arms] : crossed(arms, i, contact);
    for (const half of halves) {
      for (const arm of half) around.set(arm.end, [...(around.get(arm.end) || []), arm]);
      const points = half.flatMap((arm) => [arm.a.p, arm.corner]);
      faces.push({ points, arms: half, tile: t.points, c: i < 0 ? t.c : middle(points), n: i < 0 ? t.n || (n === 5 ? 5 : 0) : 0 });
    }
  }
  for (const arms of around.values()) {
    const ring = [arms[0]];
    for (let next; (next = arms.find((arm) => arm.a === ring[ring.length - 1].b)) && next !== arms[0] && ring.length < arms.length; ) ring.push(next);
    if (ring[ring.length - 1].b !== arms[0].a) continue; // at the rim of the box
    const points = ring.flatMap((arm) => [arm.corner, arm.b.p]);
    faces.push({ points, arms: ring, c: middle(points), n: 0 });
  }
  // only what the box shows
  const seen = faces.filter(({ points }) => points.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1));
  for (const arm of new Set(seen.flatMap((face) => face.arms))) {
    arm.a.from.push(arm);
    arm.b.to.push(arm);
  }
  for (const c of contacts.values()) [c.over, c.under] = [c.from, c.to].map(([arm]) => arm && unit(sub(arm.corner, c.p)));
  return { contacts: [...contacts.values()].filter((c) => c.from.length || c.to.length), faces: seen, scale, put: (p) => p, grow: () => 1 };
}
/** Arm i of a tile and the one opposite cross: four straight arms, and a shape on either side of them */
function crossed(arms, i, contact) {
  const j = i + arms.length / 2;
  const x = contact(arms[i].corner);
  const [x1, y1] = [arms[i], arms[j]].map((arm) => ({ ...arm, corner: mid(arm.a.p, x.p), b: x }));
  const [x2, y2] = [arms[i], arms[j]].map((arm) => ({ ...arm, a: x, corner: mid(x.p, arm.b.p) }));
  return [[x1, y2, ...arms.slice(j + 1), ...arms.slice(0, i)], [x2, ...arms.slice(i + 1, j), y1]];
}

/**
 * The pattern wound around a point, as stars cover the stone domes of Cairo: `columns` of them stand side by side
 * all the way round, every star in its true shape, small near the middle and growing outwards (what the complex
 * exponential does to a plane). At `r` from the middle everything has the size it was given; `rings` are the
 * nearest and the farthest distance that is drawn. One column lies at `turn` degrees, clockwise from the right,
 * and there the pattern begins and ends: keep that place outside the box.
 */
export function dome({ tiling, columns, at, r, rings: [near, far], box, turn = 0 }) {
  const step = (2 * Math.PI * r) / columns;
  const { a } = TILINGS[tiling]();
  const flat = pattern({ tiling, scale: step / Math.hypot(...a), turn: -Math.atan2(a[1], a[0]) / deg, box: [0, -r * Math.log(far / r), columns * step, r * Math.log(r / near)] });
  const grow = ([, y]) => Math.exp(-y / r);
  return { ...flat, grow, put: (p) => polar(r * grow(p), turn + p[0] / r / deg, ...at), round: { columns, at, r, step, box } };
}

/** Lines as paths, one for each style. What several columns of a dome have in common is written once and turned. */
function paths({ put, grow, round }, layers) {
  const path = ({ style, lines, close }) => group(style, runs(lines, close));
  if (!round) return layers.map(path).join('');
  const { columns, at, r, step, box: [x0, y0, x1, y1] } = round;
  // a line that is straight on the flat pattern is bent on a dome: it gets points in between, as many as the eye needs
  const bent = (line, close) =>
    line.flatMap((p, i) => {
      const q = line[i + 1] || (close ? line[0] : p);
      const n = Math.ceil((Math.abs(q[0] - p[0]) / r) * Math.sqrt((r * Math.max(grow(p), grow(q))) / 4)) || 1;
      return Array.from({ length: n }, (_, k) => put(add(p, sub(q, p), k / n)));
    });
  const sets = new Map(); // the lines that the same columns have in common, layer by layer
  layers.forEach(({ lines, close }, layer) => {
    const same = new Map();
    for (const line of lines) {
      if (!line.map(put).some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)) continue;
      const column = Math.floor(middle(line)[0] / step + 0.5137);
      const place = line.map(([x, y]) => key([x - column * step, y])).sort().join(' ');
      same.set(place, [...(same.get(place) || []), { column, line }]);
    }
    for (const copies of same.values()) {
      const all = copies.length > 1 ? copies.map(({ column }) => column) : [];
      const id = all.join(' ');
      if (!sets.has(id)) sets.set(id, { all, layers: layers.map((l) => ({ ...l, lines: [] })) });
      sets.get(id).layers[layer].lines.push(bent(copies[0].line, close));
    }
  });
  return [...sets.values()].map(({ all: [first, ...others], layers: set }, i) => {
    const drawing = set.map(path).join('');
    if (!others.length) return drawing;
    return `<g id='c${i}'>${drawing}</g>` + others.map((column) => `<use href='#c${i}' transform='rotate(${((360 * (column - first)) / columns).toFixed(3)} ${at.map(f).join(' ')})'/>`).join('');
  }).join('');
}

/* ------------------------------------------------------------------ straps */

/** The line along the edge of a strap that crosses at c, on the side where p is, or on the far side */
const edge = (c, direction, width, p, far = 1) => [add(c.p, left(direction), (far * Math.sign(cross(direction, sub(p, c.p))) * width) / 2), direction];

/** The edges of every strap: whole where it lies on top, stopping at the strap it goes under. Where only one
 *  of its two arms is there it ends, cut flush with the strap below it. */
function strapEdges(contacts, width) {
  const sides = (way) =>
    [1, -1].map((side) => way.slice(1).map((p, i) => {
      const u = unit(sub(p, way[i]));
      return [add(way[i], left(u), (side * width) / 2), u];
    }));
  const under = ({ corner, b }) => edge(b, b.over, width, corner);
  return contacts.flatMap(({ p, from, under: below }) => {
    const [x, y] = from.filter((arm) => arm.strap);
    if (y) return sides([x.b.p, x.corner, y.corner, y.b.p]).map(([k, l, m]) => [meet(...k, ...under(x)), meet(...k, ...l), meet(...l, ...m), meet(...m, ...under(y))]);
    if (!x) return [];
    const end = edge({ p }, below, width, x.corner, -1);
    const [one, two] = sides([x.b.p, x.corner, p]).map(([k, l]) => [meet(...k, ...under(x)), meet(...k, ...l), meet(...l, ...end)]);
    return [[...one, ...two.reverse()]];
  });
}

/** Straps along lines of your own, for runs(): `ways` are runs of points, closed where they end as they began.
 *  Each goes over and under in turn wherever it crosses another or itself; `first` 1 turns that round. */
export function plait(ways, width = 6, first = 0) {
  const strands = ways.map((points) => ({ points, closed: key(points[0]) === key(points[points.length - 1]), passes: [] }));
  const parts = strands.flatMap((strand) => strand.points.slice(1).map((p, i) => ({ strand, i, a: strand.points[i], d: sub(p, strand.points[i]) })));
  parts.forEach((p, n) => {
    for (const q of parts.slice(n + 1)) {
      const [t, u] = [q.d, p.d].map((d) => cross(sub(q.a, p.a), d) / cross(p.d, q.d));
      if (![t, u].every((k) => k > 1e-6 && k < 1 - 1e-6)) continue;
      const one = { c: add(p.a, p.d, t), along: p.i + t, other: unit(q.d) };
      const two = { c: one.c, along: q.i + u, other: unit(p.d), twin: one };
      one.twin = two;
      p.strand.passes.push(one);
      q.strand.passes.push(two);
    }
  });
  for (const { passes } of strands) {
    passes.sort((a, b) => a.along - b.along);
    const known = passes.findIndex((pass) => pass.twin.under !== undefined); // a crossing that an earlier strand has settled
    const turn = known < 0 ? first : known + (passes[known].twin.under ? 0 : 1);
    passes.forEach((pass, i) => (pass.under = (i + turn) % 2 === 1));
  }
  return strands.flatMap(({ points, closed, passes }) =>
    [width / 2, -width / 2].flatMap((side) => {
      const n = points.length - 1;
      const sides = points.slice(1).map((p, i) => [add(points[i], left(unit(sub(p, points[i]))), side), unit(sub(p, points[i]))]);
      const bends = points.map((p, i) => {
        if (!closed && i % n === 0) return add(p, left(sides[i && n - 1][1]), side);
        return meet(...sides[(i || n) - 1], ...sides[i % n]);
      });
      const lines = [[bends[0]]];
      for (let i = 0; i < n; i++) {
        const [a, u] = sides[i];
        for (const { c, other } of passes.filter((pass) => pass.under && Math.floor(pass.along) === i)) {
          const [near, far] = [-1, 1].map((k) => meet(a, u, add(c, left(other), (k * Math.sign(cross(other, u)) * width) / 2), other));
          lines[lines.length - 1].push(near);
          lines.push([far]);
        }
        lines[lines.length - 1].push(bends[i + 1]);
      }
      if (closed && lines.length > 1) lines[0] = [...lines.pop(), ...lines[0].slice(1)];
      return lines;
    }),
  );
}

/** One star with its petals around 0,0: `n` points (an even number) that reach to `r`, the petals closed at `rim`.
 *  Two straps draw it, each going around every other petal. */
export function rosette({ n, r, rim, width = 4.4, line = 1.2, turn = 0 }) {
  const lean = 180 / n;
  const [half, base] = [r * sin(lean * deg), r * Math.cos(lean * deg)]; // half a petal's width, and where its sides become parallel
  const all = Array.from({ length: n }, (_, k) => turn + (360 * k) / n);
  const notch = (a) => polar(half / sin(2 * lean * deg), a); // the inner corners of the star
  const beside = (a, d) => [half, -half].map((h) => add(polar(d, a), left(polar(1, a)), h));
  const cap = (a) => { const [one, two] = beside(a, rim - half * 0.7); return [two, polar(rim, a), one]; };
  const strap = (first) => all.filter((_, k) => k % 2 === first).flatMap((a) => [notch(a - 2 * lean), ...cap(a)]);
  const petal = (a) => { const [one, two] = beside(a, base); return [notch(a), two, ...cap(a), one]; };
  const inside = (pts) => inset(pts, width / 2 + 2);
  return (
    group("fill-opacity='.24'", runs([inside(all.flatMap((a) => [notch(a), polar(r, a + lean)]))], 'z')) +
    group("fill-opacity='.07'", runs(all.map((a) => inside(petal(a))), 'z')) +
    group(inked(line), runs(plait([strap(0), strap(1)].map((way) => [...way, way[0]]), width))) +
    group(inked(0.8), chords(n, n / 2 - 1, (half / sin(2 * lean * deg)) * 0.66, turn + lean))
  );
}

/* ------------------------------------------------------------------ coming undone */

/** How finished the pattern is, falling from 1 at a point to 0 at `reach` from it, along x and along y.
 *  With `bend` 2 the end is a quarter circle, with less it runs straighter across the corner. */
export const from = ([x0, y0], [rx, ry], bend = 1.5) => ([x, y]) => 1 - (Math.abs((x - x0) / rx) ** bend + Math.abs((y - y0) / ry) ** bend) ** (1 / bend);

const dot = ([x, y], r) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}'/>`;
const group = (style, d) => (d ? `<path ${style} d='${d}'/>` : '');
const inked = (width) => `fill='none' stroke='#000' stroke-width='${width}'`;
const KINDS = [
  { is: (n) => n >= 8, wash: 0.24 }, // the large stars
  { is: (n) => n === 5, wash: 0.16 }, // the small ones between them
  { is: (n) => !n, wash: 0.06 }, // petals and the rest
];

/** The shapes above `whole` are finished, and the straps around them are there */
function finish({ faces, put }, value, whole) {
  for (const face of faces) {
    face.value = value(put(face.c));
    face.done = face.value > whole;
    if (face.done) for (const arm of face.arms) arm.strap = true;
  }
}
/** The wash in the finished shapes, and a small star in the heart of the large ones */
function inlay({ faces }, width) {
  const done = faces.filter((face) => face.done);
  const hearts = done.filter((face) => face.n >= 8).flatMap(({ c, n, arms }) => {
    const tips = arms.map(({ a }) => add(c, sub(a.p, c), 0.3));
    return tips.map((p, i) => [p, tips[(i + n / 2 - 1) % n]]);
  });
  return [
    ...KINDS.map(({ is, wash }) => ({ style: `fill-opacity='${wash}'`, lines: done.filter((face) => is(face.n)).map((face) => inset(face.points, width / 2 + 2.4)), close: 'z' })),
    { style: inked(0.8), lines: hearts },
  ];
}

/** The pattern comes apart: past the straps its pieces lie alone, each smaller than the one before, down to
 *  grains. `whole` is the value down to which the straps hold, `last` the one where the last grain lies. */
export function apart(p, { value, width = 6, line = 1.25, whole = 0.5, last = 0.05 }) {
  finish(p, value, whole);
  const loose = p.faces.filter((face) => !face.done && face.value > last).map((face) => ({ ...face, k: Math.min(0.9, ((face.value - last) / (whole - last)) ** 0.8) }));
  const isGrain = ({ k, n, c }) => k * p.scale * p.grow(c) < (n ? 5 : 9);
  const pieces = loose.filter((piece) => !isGrain(piece));
  return (
    paths(p, [
      { style: inked(line), lines: strapEdges(p.contacts, width) },
      ...KINDS.map(({ is, wash }) => ({
        style: `fill-opacity='${wash}' stroke='#000' stroke-width='${line}'`,
        lines: pieces.filter(({ n }) => is(n)).map(({ points, c, k }) => inset(points, width / 2 + 0.4).map((q) => add(c, sub(q, c), k))),
        close: 'z',
      })),
      ...inlay(p, width),
    ]) + loose.filter(isGrain).map(({ c, k }) => dot(p.put(c), Math.max(1.1, k * p.scale * p.grow(c) * 0.16))).join('')
  );
}

/** Single lines, joined into runs, down the middle of where the straps would be. They end at the edge of a strap */
function joined(arms) {
  const isLine = (arm) => arm.line && !arm.strap;
  const ends = (arm, first) => (first ? [arm.a, arm.a.from, arm.a.under] : [arm.b, arm.b.to, arm.b.over]);
  const isWorked = (c) => [...c.from, ...c.to].some((arm) => arm.strap);
  const next = (arm, first) => {
    const [c, both] = ends(arm, first);
    return isWorked(c) ? undefined : both.find((o) => o !== arm && isLine(o));
  };
  const stop = (arm, first, width) => {
    const [c, , across] = ends(arm, first);
    return isWorked(c) ? meet(arm.corner, unit(sub(c.p, arm.corner)), ...edge(c, across, width, arm.corner)) : c.p;
  };
  return (width) => {
    const left = new Set([...arms].filter(isLine));
    const out = [];
    while (left.size) {
      const [start] = left;
      let [arm, first] = [start, true];
      for (let before; (before = next(arm, first)) && before !== start; first = !first) arm = before; // back to where the line begins
      const run = [stop(arm, first, width)];
      for (;;) {
        left.delete(arm);
        run.push(arm.corner);
        const on = next(arm, !first);
        if (!on || !left.has(on)) break;
        [arm, first] = [on, !first];
      }
      run.push(stop(arm, !first, width));
      out.push(run);
    }
    return out;
  };
}

/** The pattern goes back to how it is drawn, whole stars at a time: straps and inlay, single lines, the tiles
 *  dotted, circles and radii, an open arc, points. `steps` are the values at which each of these begins (1 leaves
 *  it out). */
export function drawn(p, { value, width = 6, line = 1.25, fine = 0.75, steps = {} }) {
  const { contacts, faces, put, grow } = p;
  const { whole, lines, tiles, circles, arcs, points } = { whole: 0.6, lines: 0.42, tiles: 0.35, circles: 0.27, arcs: 0.2, points: 0.1, ...steps };
  const stars = faces.filter((face) => face.n >= 8);
  const petals = (star) => faces.filter((face) => !face.n && face.arms.some((arm) => star.arms.includes(arm)));
  finish(p, value, whole);
  for (const star of stars) {
    star.petals = petals(star);
    const { c, arms } = star;
    star.inner = Math.hypot(...sub(arms[0].a.p, c));
    star.outer = Math.max(...star.petals.flatMap((petal) => petal.arms.map(({ a }) => Math.hypot(...sub(a.p, c)))));
    if (star.done) finish({ faces: star.petals, put }, () => 1, 0);
    if (star.value > lines) for (const petal of star.petals) for (const arm of petal.arms) arm.line = true;
  }
  const between = (low, high = whole) => stars.filter((star) => star.value > low && star.value <= high);
  const compass = between(circles);
  const turned = ({ c, arms, outer }, k) => [c, outer, Math.atan2(arms[0].corner[1] - c[1], arms[0].corner[0] - c[0]) / deg + (360 * k) / arms.length];
  const radii = compass.flatMap((star) => star.arms.slice(star.arms.length / 2).map((_, k) => [0, star.arms.length / 2].map((half) => { const [c, r, a] = turned(star, k + half); return polar(r, a, ...c); })));
  const guides = compass.flatMap(({ c, outer }) => between(points, circles).filter((star) => Math.hypot(...sub(star.c, c)) < outer * 2.1).map((star) => [add(c, unit(sub(star.c, c)), outer), star.c]));
  const open = between(arcs, circles).map(({ c, outer }) => {
    const near = [...stars].filter((star) => star.value > circles).sort((x, y) => Math.hypot(...sub(x.c, c)) - Math.hypot(...sub(y.c, c)))[0];
    const a = Math.atan2(near.c[1] - c[1], near.c[0] - c[0]) / deg;
    const [from, to] = [a - 200, a + 40].map((d) => put(polar(outer, d, ...c)).map(f).join(' '));
    const r = f(outer * grow(c));
    return `M${from}A${r} ${r} 0 1 1 ${to}`;
  });
  const around = new Set(between(tiles).flatMap((star) => [star, ...faces.filter((face) => face.tile && !face.done && face.arms.some((arm) => star.petals.some((petal) => petal.arms.includes(arm))))]).map((face) => face.tile));
  const work = compass.flatMap(({ c, inner, outer }) => [inner, outer].map((r) => dot(put(c), r * grow(c)))).join('') + (radii.length || open.length ? `<path d='${runs([...radii, ...guides].map((l) => l.map(put)))}${open.join('')}'/>` : '');
  return (
    (work && `<g ${inked(fine)} opacity='.85'>${work}</g>`) +
    paths(p, [
      { style: `${inked(1)} stroke-linecap='round' stroke-dasharray='.1 3.4'`, lines: [...around], close: 'z' },
      { style: inked(line), lines: [...strapEdges(contacts, width), ...joined(new Set(faces.flatMap((face) => face.arms)))(width)] },
      ...inlay(p, width),
    ]) +
    between(points).map(({ c }) => dot(put(c), 2.2)).join('') +
    between(points, lines).flatMap(({ arms }) => arms.map(({ a }) => dot(put(a.p), 1.4))).join('')
  );
}
