/**
 * Straps that go over and under one another, as in carved and inlaid strapwork: their edges, cut wherever they
 * pass below. A strand is the line a strap runs along: { points, closed }.
 */
import { at, cross } from '../tools.mjs';
import { add, around, clamp, dist, dot, firstOf, grains, mix, mul, pathOf, range, sub, unit } from './kit.mjs';

/** a strand with straight sides, k points to each */
export const polygon = (corners, k = 120) => ({ closed: true, corners, k, points: corners.flatMap((p, i) => range(k, (j) => mix(p, corners[(i + 1) % corners.length], j / k))) });

/** a line beside a strand, d to the right of the way it runs; along straight sides it has true corners */
function beside({ points, corners, closed, k }, d) {
  const shifted = (p, way) => [p[0] - way[1] * d, p[1] + way[0] * d];
  if (!corners) {
    const n = points.length;
    const point = (i) => points[closed ? (i + n) % n : clamp(i, 0, n - 1)];
    return points.map((p, i) => shifted(p, unit(sub(point(i + 1), point(i - 1)))));
  }
  const sides = corners.map((p, i) => {
    const way = unit(sub(corners[(i + 1) % corners.length], p));
    return [shifted(p, way), way];
  });
  // each side begins where it meets the one before
  const met = sides.map(([q, t], i) => {
    const [o, u] = sides.at(i - 1);
    return add(o, mul(u, cross(sub(q, o), t) / cross(u, t)));
  });
  return polygon(met, k).points;
}

/** every place p where strands cross: which two (a, b), and how far along each (ta, tb) */
function crossings(strands) {
  const found = [];
  const steps = strands.map(({ points, closed }) => points.map((p, i) => [p, points[(i + 1) % points.length]]).slice(0, closed ? undefined : -1));
  const apart = (p, q, r, s, i) => Math.max(r[i], s[i]) < Math.min(p[i], q[i]) || Math.min(r[i], s[i]) > Math.max(p[i], q[i]);
  for (let a = 0; a < steps.length; a++) for (let b = a; b < steps.length; b++) steps[a].forEach(([p, q], i) => {
    for (let j = a === b ? i + 2 : 0; j < steps[b].length; j++) {
      if (a === b && strands[a].closed && !i && j === steps[b].length - 1) continue; // the last step of a ring joins its first
      const [r, s] = steps[b][j];
      if (apart(p, q, r, s, 0) || apart(p, q, r, s, 1)) continue;
      const [d1, d2] = [sub(q, p), sub(s, r)];
      const den = cross(d1, d2);
      if (Math.abs(den) < 1e-12) continue;
      const [t, u] = [cross(sub(r, p), d2) / den, cross(sub(r, p), d1) / den];
      if (t >= 0 && t < 1 && u >= 0 && u < 1) found.push({ p: mix(p, q, t), a, ta: i + t, b, tb: j + u });
    }
  });
  return found;
}

/** Who lies on top at each crossing, so that every strand goes over, under, over, under. Gives for each the place
 *  p, the strand `on` top and how far along it (t), the one `under` it and how far along that (tu) */
export function weave(strands) {
  const found = crossings(strands);
  const visits = strands.map((_, k) => found.flatMap((x, i) => [x.a === k && { i, t: x.ta, first: true }, x.b === k && { i, t: x.tb, first: false }].filter(Boolean)).sort((m, n) => m.t - n.t));
  const firstOnTop = []; // of the two at a crossing
  const over = ({ i, first }) => (firstOnTop[i] === undefined ? undefined : firstOnTop[i] === first);
  const done = new Set();
  const follow = (k) => {
    if (done.has(k)) return;
    done.add(k);
    // from a crossing that is decided already, if there is one
    const start = Math.max(0, visits[k].findIndex((v) => over(v) !== undefined));
    const way = [...visits[k].slice(start), ...visits[k].slice(0, start)];
    const begin = way.length ? over(way[0]) ?? true : true;
    way.forEach((v, m) => {
      const want = m % 2 ? !begin : begin;
      if ((over(v) ?? want) !== want) throw new Error('these strands cannot go over and under by turns');
      firstOnTop[v.i] = want === v.first;
    });
    for (const { i } of way) [found[i].a, found[i].b].forEach(follow);
  };
  strands.forEach((_, k) => follow(k));
  return found.map(({ p, a, ta, b, tb }, i) => (firstOnTop[i] ? { p, on: a, t: ta, under: b, tu: tb } : { p, on: b, t: tb, under: a, tu: ta }));
}

/** the parts of a row for which keep(point, place along it) is true, cut exactly where that changes */
function parts(points, keep, closed) {
  const p = closed ? [...points, points[0]] : points;
  const kept = p.map(keep);
  const runs = kept[0] ? [[]] : [];
  p.forEach((q, i) => {
    if (i && kept[i] !== kept[i - 1]) {
      let [lo, hi] = [0, 1];
      for (let k = 0; k < 18; k++) {
        const m = (lo + hi) / 2;
        if (keep(mix(p[i - 1], q, m), i - 1 + m) === kept[i - 1]) lo = m;
        else hi = m;
      }
      const edge = mix(p[i - 1], q, (lo + hi) / 2);
      if (kept[i]) runs.push([edge]);
      else runs[runs.length - 1].push(edge);
    }
    if (kept[i]) runs[runs.length - 1].push(q);
  });
  // a ring that is kept across its start is one part there, not two
  if (closed && runs.length > 1 && kept[0]) runs[0] = [...runs.pop(), ...runs[0].slice(1)];
  return runs;
}

/** The edges of straps `w` wide along the strands, cut where they pass under another, with `gap` left clear beside
 *  it: all the parts, as rows of points. `lines`: how far from the middle the drawn lines lie, [0] for a cord. */
export function straps(strands, w, { gap = 1.1, lines = [w / 2, -w / 2], reach = 3 } = {}) {
  const woven = weave(strands);
  const near = reach * w; // from a crossing: as far as the strap on top can hide anything
  /** the piece of a strand on both sides of a place t */
  const piece = ({ points, closed }, t) => {
    const n = points.length;
    const walk = (i, step) => {
      const out = [];
      for (let l = 0; l < near && out.length < n && (closed || (i >= 0 && i < n)); i += step) {
        out.push(points[(i + n) % n]);
        if (out.length > 1) l += dist(...out.slice(-2));
      }
      return out;
    };
    return [...walk(Math.floor(t), -1).reverse(), ...walk(Math.floor(t) + 1, 1)];
  };
  const away = (p, line) =>
    line.slice(1).reduce((least, b, i) => {
      const [a, ab] = [line[i], sub(b, line[i])];
      return Math.min(least, dist(p, add(a, mul(ab, clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1), 0, 1)))));
    }, Infinity);
  return strands.flatMap((strand, k) => {
    const n = strand.points.length;
    const along = (a, b) => (strand.closed ? Math.min(Math.abs(a - b) % n, n - (Math.abs(a - b) % n)) : Math.abs(a - b));
    const above = woven.filter((x) => x.under === k).map((x) => ({ ...x, line: piece(strands[x.on], x.t) }));
    const hidden = (p, i) =>
      above.some((x) => {
        if (dist(p, x.p) >= near) return false;
        if (x.on === k && along(i, x.t) < along(i, x.tu)) return false; // it crosses itself: this is the pass on top
        return away(p, x.line) < w / 2 + gap;
      });
    return lines.flatMap((d) => parts(beside(strand, d), (p, i) => !hidden(p, i), strand.closed));
  });
}

/** two strands that wind about each other round a ring, `high` to each side of it; n points to a wave */
const winding = (r, high, waves, n, length = waves * n) => [1, -1].map((s) => range(length, (i) => at(r + s * high * Math.sin((i / n) * 2 * Math.PI), (360 * i) / n / waves - 90)));
/** the straps of two such strands: those of the first wave, as a path */
export const plait = (r, high, waves, w, more) => pathOf(firstOf(straps(winding(r, high, waves, 60).map((points) => ({ closed: true, points })), w, more), waves));
/** a whole ring of broad straps, light on a toned ground, with a grain in every eye; ids: `id` and 1 or 2 */
export const braid = (id, r, high, waves, w, each) =>
  `<g stroke='#000' stroke-width='${w}'>${around(`${id}1`, waves, `<path d='${pathOf(winding(r, high, waves, 30, 31))}'/>`, { each })}</g>` +
  `<g stroke-width='1.1'>${around(`${id}2`, waves, `<path d='${plait(r, high, waves, w)}'/>`, { each })}</g>${grains(r, 2 * waves, 2.8, 90 / waves)}`;
