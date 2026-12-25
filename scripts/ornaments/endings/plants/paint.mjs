/**
 * What the plants at the ends of the stories (this folder) are painted with: a mask of whites and greys over one sheet of gold. White is
 * a line of gold, a grey is a faint wash of it. What is laid on later hides what is behind it, and the page shows through both.
 *
 * 0, 0 is where the right edge of the window meets the line between the story and what follows it; everything comes in from there.
 *
 * What is laid on are pieces, made of rows of close points:
 *   edge    closed outlines, each a list of lines that meet in crisp corners: a line around a pale wash
 *   shade   outlines of the parts in shadow; the line around them is a vein or a fold
 *   dusk    the same without a line
 *   line, fine   open lines, and thin ones such as the veins of a leaf
 *   glint   lines of light, where the page shows through
 *   dots    [x, y, radius] each
 */
import { f, gold } from '../../tools.mjs';
import { add, beside, chance, last, mix, path, ribbon, stem, through, way, winding, RAD } from '../../arabesque.mjs';

const WASH = { faint: '#1c1c1c', pale: '#262626', deep: '#525252', dark: '#7c7c7c', rich: '#b4b4b4' };
/** The two drawings: the box, the weight of a line, and how much of the gold is left at a place from left to right, [x, share] each */
const SIZES = {
  wide: { box: [-640, -232, 652, 420], weight: 1.25, fade: [[-640, 0.2], [-460, 1]] },
  small: { box: [-300, -104, 308, 200], weight: 1.1, fade: [[-300, 0.3], [-215, 1]] },
};

/** Open lines; one of two points is straight */
const rows = (lines, tol) => {
  const straight = lines.filter((l) => l.length === 2).map(([a, b]) => `M${Math.round(a[0] * 4)} ${Math.round(a[1] * 4)}l${Math.round((b[0] - a[0]) * 4)} ${Math.round((b[1] - a[1]) * 4)}`.replace(/ -/g, '-'));
  const bent = lines.filter((l) => l.length > 2);
  return straight.join('') + (bent.length ? path(bent, false, tol) : '');
};

export class Painting {
  /** `tol`: how far a curve may stand off the points it is laid through */
  constructor(size, tol = 0.3) {
    Object.assign(this, SIZES[size], { size, tol, body: '', motifs: '' });
  }
  /** Draws something once, around 0, 0 and facing right, to be used in several places. Motifs are called A, B, C and so on:
   *  small letters are the gold, its fading and the mask */
  motif(draw) {
    const own = new Painting(this.size, this.tol);
    draw(own);
    const id = String.fromCharCode(65 + (this.motifs.match(/<g id/g) || []).length);
    this.motifs += `<g id='${id}'>${own.body}</g>`;
    return id;
  }
  /** `flip` turns it round like a page */
  use(id, { at: [x, y], a = 0, k = 1, flip = false }) {
    const [across, down, turn] = [Math.round(x * 4), Math.round(y * 4), Math.round(a / RAD)];
    const size = k === 1 && !flip ? '' : `scale(${`${k}${flip ? ` ${-k}` : ''}`.replace(/0\./g, '.')})`;
    this.body += turn || size ? `<use href='#${id}' transform='translate(${across} ${down})${turn ? `rotate(${turn})` : ''}${size}'/>` : `<use href='#${id}' x='${across}' y='${down}'/>`;
    return this;
  }
  /** Lays pieces on, all at once: they must not lie over each other. `wash` is the tone inside their edges */
  lay(pieces, { wash = 'pale', weight = this.weight } = {}) {
    const all = [pieces].flat(Infinity);
    const of = (part) => all.flatMap((p) => p[part] || []);
    const draw = (d, look = '') => (this.body += d && `<path d='${d}'${look}/>`);
    const w = (px) => ` stroke-width='${f(px * 4)}'`;
    const closed = (list) => list.map((edge) => path(edge, true, this.tol)).join('');
    const own = weight === this.weight ? '' : w(weight);
    draw(closed(of('edge')), (wash === 'pale' ? '' : ` fill='${WASH[wash]}'`) + own);
    draw(closed(of('dusk')), ` fill='${WASH.deep}' stroke='none'`);
    draw(closed(of('shade')), ` fill='${WASH.deep}'${w(weight * 0.75)}`);
    if (of('fine').length) draw(rows(of('fine'), this.tol), ` fill='none'${w(0.8)}`);
    if (of('line').length) draw(rows(of('line'), this.tol), ` fill='none'${own}`);
    if (of('glint').length) draw(rows(of('glint'), this.tol), ` fill='none' stroke='#000'${own}`);
    const sizes = {};
    for (const [x, y, r] of of('dots')) (sizes[f(r * 8)] ||= []).push(`M${Math.round(x * 4)} ${Math.round(y * 4)}h0`);
    for (const [size, dots] of Object.entries(sizes)) draw(dots.join(''), ` stroke-width='${size}'`);
    return this;
  }
  /** Hides everything that lies inside an outline so far, and `more` around it */
  hide(outline, more) {
    this.body += `<path d='${path(outline, true, 0.5)}' fill='#000' stroke='#000' stroke-width='${f(more * 8)}'/>`;
    return this;
  }
  svg() {
    const [x, y, w, h] = this.box;
    const [from, to] = [this.fade[0][0], last(this.fade)[0]];
    const stops = this.fade.map(([a, k]) => `<stop offset='${f((a - from) / (to - from))}' stop-opacity='${f(1 - k)}'/>`).join('');
    return (
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${this.box.join(' ')}'><defs>${gold('g', 'ivory', 118)}` +
      `<linearGradient id='f' gradientUnits='userSpaceOnUse' x1='${from}' x2='${to}'>${stops}</linearGradient>${this.motifs}` +
      `<mask id='m' maskUnits='userSpaceOnUse' x='${x}' y='${y}' width='${w}' height='${h}'>` +
      `<g transform='scale(.25)' fill='${WASH.pale}' stroke='#fff' stroke-width='${f(this.weight * 4)}' stroke-linejoin='round' stroke-linecap='round'>${this.body}</g>` +
      `<path d='M${x} ${y}H${to}V${y + h}H${x}Z' fill='url(#f)'/></mask></defs><path d='M${x} ${y}h${w}v${h}h${-w}Z' fill='url(#g)' mask='url(#m)'/></svg>`
    );
  }
}

/* ------------------------------------------------------------------ shapes: drawn once, along a straight line 100 long */

const DONE = new Map();
const smooth = (knots) => {
  if (!DONE.has(knots)) DONE.set(knots, through(knots.map(([x, y]) => [x * 10, y * 10]), 12).map(([x, y]) => [x / 1000, y / 1000]));
  return DONE.get(knots);
};
const mirrored = (knots) => {
  const key = `${JSON.stringify(knots)}~`;
  if (!DONE.has(key)) DONE.set(key, [...knots].reverse().map(([x, y]) => [x, -y]));
  return DONE.get(key);
};
/** A leaf or a petal from one half of its edge, foot to tip. Its other half lies in shadow, unless `flat`. `veins` on both sides */
export const shape = (half, { veins = [], spine = [[0, 0], [50, 0], [100, 0]], flat = false, other } = {}) => ({ half, back: other ? [...other].reverse().map(([x, y]) => [x, -y]) : mirrored(half), veins, spine, flat });

/** The same shape somewhere on the sheet: `at` a place, in the direction `a` (radians), `size` long, its middle bent by `bend` radians */
export function put({ half, back, veins, spine, flat }, place) {
  const on = winding({ side: 1, ...place });
  const lay = (knots, s = 1) => smooth(knots).map(([u, v]) => on(u, s * v));
  const middle = lay(spine);
  return { edge: [[lay(half), lay(back)]], shade: flat ? [] : [[middle, lay(back)]], fine: [...(flat ? [middle] : []), ...veins.flatMap((v) => [lay(v), lay(v, -1)])] };
}
/** Every point of some pieces moved by `fn` */
export const moved = (pieces, fn) =>
  [pieces].flat(Infinity).map(({ edge = [], shade = [], fine = [], line = [], dots = [] }) => ({
    edge: edge.map((e) => e.map((l) => l.map(fn))),
    shade: shade.map((e) => e.map((l) => l.map(fn))),
    fine: fine.map((l) => l.map(fn)),
    line: line.map((l) => l.map(fn)),
    dots: dots.map(([x, y, r]) => [...fn([x, y]), r]),
  }));

/* ------------------------------------------------------------------ flowers, in space */

/** A flower stands around an axis that points on the sheet in the direction `a`. `tilt` is how far the viewer has gone around it:
 *  at 0 he looks into it, at 90 he sees it from the side, at 180 from behind. Gives the place on the sheet, and how near it is, for
 *  a point at `p`, `q` across the axis and `z` along it */
export const view = ({ at, a = 0, tilt = 0, r }) => {
  const [c, s, ca, sa] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD), Math.cos(a), Math.sin(a)];
  return (p, q, z) => {
    const [e, n] = [(p * c + z * s) * r, q * r];
    return [at[0] + e * ca - n * sa, at[1] + e * sa + n * ca, z * c - p * s];
  };
};
/** `n` petals, the farthest first: each a piece, how near it is, and whether its outside shows. `rise`: how steeply a petal climbs
 *  along the axis at its foot, in its middle and at its tip, in degrees. `from`: where the first one stands. `long`: of each */
export function petals(kind, n, look, { rise = [40, 20, 0], from = 0, long = () => 1, foot = 0.06, lift = 0 } = {}) {
  const see = view(look);
  const slope = (u) => (u < 0.5 ? mix(rise[0], rise[1], u * 2) : mix(rise[1], rise[2], u * 2 - 1)) * RAD;
  // how far out and how high the middle of a petal is
  const arc = [[0, 0]];
  for (let i = 1; i <= 40; i++) arc.push([arc[i - 1][0] + Math.cos(slope((i - 0.5) / 40)) / 40, arc[i - 1][1] + Math.sin(slope((i - 0.5) / 40)) / 40]);
  const mid = (u) => {
    const x = Math.min(39.999, Math.max(0, u * 40));
    const i = Math.floor(x);
    return [mix(arc[i][0], arc[i + 1][0], x - i), mix(arc[i][1], arc[i + 1][1], x - i)];
  };
  return Array.from({ length: n }, (_, i) => {
    const t = (from + (360 * i) / n) * RAD;
    const k = long(i);
    const flat = put(kind, { at: [0, 0], a: 0, size: 1 });
    let near = 0;
    let count = 0;
    const [piece] = moved(flat, ([u, v]) => {
      const [out, up] = mid(u);
      const [x, y, d] = see((foot + out * k) * Math.cos(t) - v * k * Math.sin(t), (foot + out * k) * Math.sin(t) + v * k * Math.cos(t), up * k + lift);
      near += d;
      count++;
      return [x, y];
    });
    const area = piece.edge[0].flat().reduce((sum, p, j, all) => sum + p[0] * all[(j + 1) % all.length][1] - p[1] * all[(j + 1) % all.length][0], 0);
    return { piece, near: near / count, outside: area > 0 };
  }).sort((a, b) => a.near - b.near);
}

/* ------------------------------------------------------------------ wood */

/** A stem as a piece: `wide` is half its width from foot to tip, two numbers or more */
export const branch = (knots, wide) => {
  const st = stem(through(knots), wide);
  return { ...st, edge: [ribbon(st)] };
};
/** The same with corners that stay corners, only a little rounded, and a knot of wood at each: the way of a twig that has changed
 *  its mind every spring */
export const crooked = (corners, wide, { soft = 10, knot = 0.35 } = {}) => {
  const line = [corners[0]];
  const inner = corners.slice(1, -1);
  inner.forEach((b, i) => {
    const [from, to] = [corners[i], corners[i + 2]].map((p) => add(b, way(Math.atan2(p[1] - b[1], p[0] - b[0]), Math.min(soft, Math.hypot(p[0] - b[0], p[1] - b[1]) / 2))));
    for (let k = 0; k <= 6; k++) line.push([0, 1].map((n) => (1 - k / 6) ** 2 * from[n] + 2 * (1 - k / 6) * (k / 6) * b[n] + (k / 6) ** 2 * to[n]));
  });
  line.push(last(corners));
  const st = stem(line, wide);
  for (const b of inner) st.w = st.w.map((w, i) => w * (1 + knot * Math.exp(-((Math.hypot(st.p[i][0] - b[0], st.p[i][1] - b[1]) / (4 + 1.6 * w)) ** 2))));
  return { ...st, edge: [ribbon(st)] };
};
/** The outline of the strip between two rows that run side by side */
export const strip = (one, two) => [one, [last(one), last(two)], [...two].reverse()];
/** A stem for laying on, the side that looks down in shadow where it is thick enough for it. `fine`: what is engraved on it */
export const wood = (st, fine = []) => {
  const end = st.w.findIndex((w) => w < 1.7);
  const n = end < 0 ? st.p.length : end;
  if (n < 12) return { edge: st.edge, fine };
  const down = Math.cos(st.a[Math.floor(n / 2)]) >= 0 ? 1 : -1;
  const row = (share) => st.p.slice(0, n).map((_, i) => beside(st, i, down * st.w[i] * mix(share, 1, (i / n) ** 3)));
  return { edge: st.edge, dusk: [strip(row(0.2), row(0.94))], fine };
};
/** A long blade, as grasses have them, one side in shadow. Where it turns over (`turn`, 0 to 1) its darker under side comes to
 *  light: the second piece */
export function blade(knots, wide, { turn = 1, foot = 0.45 } = {}) {
  const st = stem(through(knots), wide);
  const n = st.p.length - 1;
  st.w = st.w.map((_, i) => {
    const u = i / n;
    return wide * mix(foot, 1, Math.min(1, u / 0.3) ** 0.7) * (1 - Math.max(0, (u - 0.3) / 0.7) ** 1.7) * (turn < 1 ? 0.07 + (0.93 * Math.abs(u - turn)) / Math.hypot(u - turn, 0.05) : 1) + 0.1;
  });
  const at = Math.round(turn * n);
  const row = (from, to, s) => st.p.slice(from, to + 1).map((_, i) => beside(st, i + from, s * st.w[i + from]));
  const part = (from, to) => ({ edge: [strip(row(from, to, 1), row(from, to, -1))] });
  const down = Math.cos(st.a[n >> 1]) >= 0 ? 1 : -1;
  const front = { ...part(0, at), dusk: [strip(row(0, at, 0), row(0, at, down * 0.92))], fine: [st.p.slice(0, at + 1)] };
  return turn < 1 ? [front, { ...part(at, n), fine: [st.p.slice(at, n + 1)] }] : [front];
}
/** The place `u` (0 to 1) along a stem, on its side `s` (1 right of its way, -1 left), and the direction there */
export const on = (st, u, s = 0) => {
  const i = Math.round(u * (st.p.length - 1));
  return { at: beside(st, i, s * st.w[i]), a: st.a[i], w: st.w[i], i };
};
export { add, beside, chance, last, mix, through, way, RAD };
