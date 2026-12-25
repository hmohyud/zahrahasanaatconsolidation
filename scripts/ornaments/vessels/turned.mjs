/**
 * Round vessels, turned on the wheel. A profile of [radius, height] steps becomes a body seen a little from
 * above (`k` over 0: how round its rings look) or from below (under 0). Angles run from the front, 0, to the
 * right, 90; `t` counts the profile's steps.
 */
import { chain, dots, EDGE, fit, lerp, mirrored, path, rad, range, sheet, smooth, stops, use } from './shapes.mjs';

export function vessel({ x, y, k, profile }) {
  const p = chain(profile);
  const c = Math.sqrt(1 - k * k);
  /** the screen place of any point at radius r and height z */
  const free = (r, z, angle) => [x + r * Math.sin(rad(angle)), y - c * z + k * r * Math.cos(rad(angle))];
  const put = (angle, t) => free(...p(t), angle);
  /** the angle at which the wall turns away from the eye, 0 where none of it is seen to turn */
  const edge = (t) => {
    const [dr, dz] = p.slope(t);
    const v = Math.abs(dz) < 1e-9 ? 2 * Math.sign(dr * k) : ((k / c) * dr) / dz;
    return v >= 1 ? 0 : v <= -1 ? 180 : (Math.acos(v) * 180) / Math.PI;
  };
  /** the place on the profile at a height, looked for between two others */
  const at = (z, a, b) => {
    const up = p(b)[1] > p(a)[1];
    let [low, high] = [a, b];
    for (let i = 0; i < 50; i++) {
      const m = (low + high) / 2;
      if (p(m)[1] < z === up) low = m;
      else high = m;
    }
    return (low + high) / 2;
  };
  /** the right-hand outline between two places, each step of the profile in n pieces */
  const outline = (a, b, n = 2) => {
    const parts = [];
    for (let i = Math.floor(a); i < Math.ceil(b); i++) {
      const [t0, t1] = [Math.max(a, i + 1e-4), Math.min(b, i + 1 - 1e-4)];
      const points = [];
      for (let j = 0; j <= 600; j++) {
        const t = lerp(t0, t1, j / 600);
        const angle = edge(t);
        if (angle > 0 && angle < 180) points.push(put(angle, t));
        else if (points.length) break; // it has closed at the front
      }
      if (points.length > 2) parts.push(smooth(points, n));
    }
    return { start: parts[0].start, by: parts.flatMap((q, i) => (i ? [q.start, ...q.by] : q.by)) };
  };
  /** the front of a ring at any radius and height */
  const ringAt = (r, z) => ({ start: free(r, z, -90), by: [{ arc: [r, Math.abs(k) * r, 0, k > 0 ? 0 : 1, ...free(r, z, 90)] }] });
  /** the part of a ring around the wall itself that is seen */
  const ring = (t) => {
    const [r] = p(t);
    const to = edge(t);
    return { start: put(-to, t), by: [{ arc: [r, Math.abs(k) * r, to > 90 ? 1 : 0, k > 0 ? 0 : 1, ...put(to, t)] }] };
  };
  /** The right half of the body between two places as one closed shape: up its outline, along the front of
   *  its mouth, down the middle, along the front of its foot */
  const half = (a, b, n = 2) => {
    const side = outline(a, b, n);
    const [foot, mouth] = [p(a)[0], p(b)[0]];
    const top = side.by.at(-1).slice(-2);
    const flat = Math.abs(k);
    const lip = Math.abs(top[0] - x) < 0.5 ? [] : [{ arc: [mouth, mouth * flat, 0, k > 0 ? 1 : 0, x, top[1] + k * mouth] }];
    return { start: side.start, by: [...side.by, ...lip, [x, side.start[1] + k * foot], { arc: [foot, foot * flat, 0, k > 0 ? 0 : 1, ...side.start] }], close: true };
  };
  return { x, y, k, c, p, free, put, edge, at, outline, ring, ringAt, half };
}

/** n beads around a radius and height, as far to either side as `to` */
export const beading = (v, r, z, n, to = 76) => dots(range(n, (i) => v.free(r, z, lerp(-to, to, i / (n - 1)))));
/** A band standing out from the wall, r from the axis, between two heights */
export const collar = (v, r, z0, z1) => {
  const [a, b, c, e] = [v.free(r, z0, -90), v.free(r, z1, -90), v.free(r, z1, 90), v.free(r, z0, 90)];
  const front = (sweep, to) => ({ arc: [r, Math.abs(v.k) * r, 0, sweep, ...to] });
  return [{ start: a, by: [b, front(v.k > 0 ? 0 : 1, c), e, front(v.k > 0 ? 1 : 0, a)], close: true }];
};
/** The wall between two rings, as a closed shape with straight sides: it needs the body's clip, and where the
 *  body swells between them, `swell` as much room at the sides */
export const belt = (v, low, high, swell = 0) => {
  const [a, b] = [v.ring(low), v.ring(high)];
  const [c, e] = [a, b].map((ring) => ring.by[0].arc.slice(-2));
  const [r] = v.p(high);
  const beside = (s, ...points) => (swell ? points.map(([x, y]) => [x + s * swell, y]) : []);
  return [{ start: a.start, by: [...a.by, ...beside(1, c, e), e, { arc: [r, Math.abs(v.k) * r, b.by[0].arc[2], v.k > 0 ? 1 : 0, ...b.start] }, ...beside(-1, b.start, a.start)], close: true }];
};
/** A line down the wall at one angle */
export const rib = (v, angle, a, b, n) => fit((t) => v.put(angle, t), a, b, n);

/** Something on the right of the axis at x, and its mirror image on the left */
export const both = (x, id, body) => `<g id='${id}'>${body}</g>${mirrored(id, x)}`;

/** A body as a closed shape, or its right half with the `axis` at x: covers what is behind it, with its edge
 *  around it. `clip-path='url(#<id>)'` then keeps things on its wall. */
export function solid(id, shape, axis) {
  const all = use(`${id}h`) + (axis === undefined ? '' : mirrored(`${id}h`, axis));
  return {
    defs: path([shape], { id: `${id}h` }) + `<clipPath id='${id}'>${all}</clipPath>`,
    art: `<g stroke-width='${2 * EDGE}'>${all}</g><g fill='#000' stroke='none'>${all}</g>`,
  };
}
/** Turns it away from the light, which comes from the left: over the body `id`, r to either side of the axis,
 *  from the height y0 down to y1. Goes with SHADE. */
export const shade = (id, x, r, y0, y1) => sheet([x - r, y0, 2 * r, y1 - y0], { fill: 'url(#shade)', 'clip-path': `url(#${id})` });
export const SHADE = `<linearGradient id='shade'>${stops([[0, 0.1], [0.2, 0.02], [0.45, 0], [0.75, 0.08], [1, 0.26]])}</linearGradient>`;
