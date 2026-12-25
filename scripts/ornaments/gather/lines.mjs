/** Lines for the single pieces: smooth curves through points, lines beside them, and gaps in them */
import { f, GOLD } from '../tools.mjs';

export const RAD = Math.PI / 180;
export const at = (r, deg, [x, y] = [0, 0]) => [x + r * Math.cos(deg * RAD), y + r * Math.sin(deg * RAD)];
export const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** One sheen of gold across a whole drawing, box = [x, y, width, height] */
export const sheen = (id, ground, [x, y, w, h]) => {
  const [light, middle, deep] = GOLD[ground];
  const stops = [[0, light], [0.28, middle], [0.5, light], [0.74, deep], [1, middle]];
  return `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${f(x)}' y1='${f(y)}' x2='${f(x + w)}' y2='${f(y + h)}'>${stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')}</linearGradient>`;
};

/** Points close together on a smooth curve through the given ones (a centripetal Catmull-Rom curve) */
export function through(points, step = 4) {
  const p = [mix(points[1], points[0], 2), ...points, mix(points[points.length - 2], points[points.length - 1], 2)];
  const out = [points[0]];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const t1 = Math.sqrt(apart(a, b));
    const t2 = t1 + Math.sqrt(apart(b, c));
    const t3 = t2 + Math.sqrt(apart(c, d));
    const n = Math.max(2, Math.round(apart(b, c) / step));
    for (let k = 1; k <= n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const [A, B, C] = [mix(a, b, t / t1), mix(b, c, (t - t1) / (t2 - t1)), mix(c, d, (t - t2) / (t3 - t2))];
      out.push(mix(mix(A, B, t / t2), mix(B, C, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)));
    }
  }
  return out;
}
/** The same line with its sudden bends worn away; its ends stay */
export function relax(line, rounds = 60) {
  let l = line;
  for (let k = 0; k < rounds; k++) l = l.map((p, i) => (i === 0 || i === l.length - 1 ? p : mix(p, mix(l[i - 1], l[i + 1], 0.5), 0.7)));
  return l;
}
const slopes = (line) =>
  line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const l = apart(a, b) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
/** The same line, `d` to its right-hand side (a number, or how far at each part 0 to 1 of its length) */
export const beside = (line, d) => {
  const s = slopes(line);
  return line.map(([x, y], i) => {
    const k = typeof d === 'function' ? d(i / (line.length - 1)) : d;
    return [x - s[i][1] * k, y + s[i][0] * k];
  });
};
/** Points on a line, `gap` apart, each with the line's direction there in degrees */
export function along(line, gap, from = 0) {
  const s = slopes(line);
  const out = [];
  let next = from;
  let run = 0;
  for (let i = 1; i < line.length; i++) {
    const l = apart(line[i - 1], line[i]);
    while (l && run + l >= next) {
      const [x, y] = mix(line[i - 1], line[i], (next - run) / l);
      out.push([x, y, Math.atan2(s[i][1], s[i][0]) / RAD]);
      next += gap;
    }
    run += l;
  }
  return out;
}
/** The parts of a line for which `keep` says yes */
export function parts(line, keep) {
  const out = [[]];
  for (const p of line) {
    if (keep(p)) out[out.length - 1].push(p);
    else if (out[out.length - 1].length) out.push([]);
  }
  return out.filter((run) => run.length > 1);
}
/** Outside all of these circles [x, y, r] */
export const outside = (circles) => (p) => circles.every((c) => apart(p, c) > c[2]);

/** A close row of points as one smooth path, with a curve for every `every` of them */
export function path(line, every = 7, close = false) {
  const s = slopes(line);
  const spots = [];
  for (let i = 0; i < line.length - 1; i += every) spots.push(i);
  if (line.length - 1 - spots[spots.length - 1] < every / 2 && spots.length > 1) spots.pop();
  spots.push(line.length - 1);
  let [px, py] = line[0].map((v) => +f(v));
  let d = `M${f(px)} ${f(py)}`;
  const rel = (x, y) => `${f(x - px)} ${f(y - py)}`;
  for (let k = 1; k < spots.length; k++) {
    const [i, j] = [spots[k - 1], spots[k]];
    let l = 0;
    for (let q = i; q < j; q++) l += apart(line[q], line[q + 1]) / 3;
    const [a, b] = [line[i], line[j]];
    d += `c${rel(a[0] + s[i][0] * l, a[1] + s[i][1] * l)} ${rel(b[0] - s[j][0] * l, b[1] - s[j][1] * l)} ${rel(...b)}`;
    [px, py] = b.map((v) => +f(v));
  }
  return (d + (close ? 'z' : '')).replace(/ -/g, '-');
}
/** Beads: points drawn with a round line end */
export const dots = (points) => points.map(([x, y]) => `M${f(x)} ${f(y)}h0`).join('').replace(/ -/g, '-');
export const ring = (r, [x, y] = [0, 0]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;
/** What stands behind the closed paths `front` is only drawn outside them. The paths must not overlap */
export const behind = (id, front, body) => `<clipPath id='${id}'><path d='M-2000-2000H4000V4000H-2000Z${front}' clip-rule='evenodd'/></clipPath><g clip-path='url(#${id})'>${body}</g>`;
export const put = ([x, y], turn, body, k = 1) => `<g transform='translate(${f(x)} ${f(y)})${turn ? `rotate(${f(turn)})` : ''}${k === 1 ? '' : `scale(${k})`}'>${body}</g>`;
