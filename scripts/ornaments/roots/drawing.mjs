/**
 * A drawing made from front to back: every closed shape hides what is drawn after it, with a little air
 * around it, as an engraver leaves it. Shapes are written as SVG paths (M L H V C Q Z, absolute or relative).
 */
import { f } from '../tools.mjs';
import { inside, len, mix, sheet, sub } from './tools.mjs';

const TAKES = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4 };
/** A path as strokes of straight pieces [x, y] and curves [x1, y1, x2, y2, x, y] */
export function read(d) {
  const strokes = [];
  let [x, y, now] = [0, 0, null];
  for (const [, letter, rest] of d.matchAll(/([MLHVCQZ])([^MLHVCQZ]*)/gi)) {
    const kind = letter.toUpperCase();
    const from = letter === kind ? () => [0, 0] : () => [x, y];
    if (kind === 'Z') {
      now.close = true;
      [x, y] = now.start;
      continue;
    }
    const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || []).map(Number);
    for (let i = 0; i < n.length; i += TAKES[kind]) {
      const [a, b] = from();
      const v = n.slice(i, i + TAKES[kind]).map((q, k) => q + (kind === 'V' || (kind !== 'H' && k % 2) ? b : a));
      if (kind === 'M' && !i) {
        now = { start: v, by: [], close: false };
        strokes.push(now);
      } else if (kind === 'H') now.by.push([v[0], y]);
      else if (kind === 'V') now.by.push([x, v[0]]);
      else if (kind === 'Q') now.by.push([mix(x, v[0], 2 / 3), mix(y, v[1], 2 / 3), mix(v[2], v[0], 2 / 3), mix(v[3], v[1], 2 / 3), v[2], v[3]]);
      else now.by.push(v);
      [x, y] = now.by.length ? now.by[now.by.length - 1].slice(-2) : now.start;
    }
  }
  return strokes;
}

/** A place on a piece, and the part of it between two places */
const at = (a, s, t) => {
  if (s.length === 2) return [mix(a[0], s[0], t), mix(a[1], s[1], t)];
  const u = 1 - t;
  return [0, 1].map((i) => u ** 3 * a[i] + 3 * u * u * t * s[i] + 3 * u * t * t * s[2 + i] + t ** 3 * s[4 + i]);
};
const part = (a, s, t0, t1) => {
  if (s.length === 2) return at(a, s, t1);
  const blossom = (p, q, r) => [0, 1].map((i) => {
    const b = [a[i], s[i], s[2 + i], s[4 + i]];
    return [r, q, p].reduce((c, t) => c.slice(1).map((v, k) => mix(c[k], v, t)), b)[0];
  });
  return [...blossom(t0, t0, t1), ...blossom(t0, t1, t1), ...blossom(t1, t1, t1)];
};

/** One step of a path, from the pen's place `a` to the end of `q`, in as few letters as possible */
const step = (a, q) => {
  const v = q.map((n, k) => f(n - a[k % 2]));
  if (q.length === 6) return `c${v.join(' ')}`;
  return v[1] === '0' ? `h${v[0]}` : v[0] === '0' ? `v${v[1]}` : `l${v.join(' ')}`;
};
const tenths = (v) => v.map((n) => Math.round(n * 10) / 10);

/** The same path in as few letters as possible */
export const brief = (d) => read(d).map(({ start, by, close }) => {
  let a = tenths(start);
  return `M${a.join(' ')}${by.map((q) => { const [from, to] = [a, tenths(q)]; a = to.slice(-2); return step(from, to); }).join('')}${close ? 'z' : ''}`;
}).join('').replace(/ -/g, '-');

/** `box`: x, y, width, height; nothing outside it is drawn. `bold`: how much stronger every line is. `least`: how long a scrap of
 *  a line must be to stay, when things that stand before it hide the rest of it on both sides */
export function drawing(box, bold = 1, least = 0) {
  const CELL = 0.4;
  const taken = sheet(box, CELL);
  const ink = new Map(); // by weight
  const washes = []; // from front to back: { d, fill, outline, box, seen }
  const edges = [box[0], box[0] + box[2], box[1], box[1] + box[3]];
  let [x0, x1, y0, y1] = edges;
  /** From now on only what lies between these (left, right, top, foot): the opening one looks through */
  const look = (opening = edges) => ([x0, x1, y0, y1] = opening.map((v, i) => Math[i % 2 ? 'min' : 'max'](v, edges[i])));

  /** Piece by piece, what is still to be seen of it */
  const stroke = ({ start, by, close }, weight, air) => {
    const pieces = close && len(sub(start, (by[by.length - 1] || start).slice(-2))) > 0.05 ? [...by, start] : by;
    let a = start;
    let pen = null; // where the last piece ended, if it was seen to its end
    let d = '';
    let run = { d: '', long: 0, cut: false }; // what is seen of it without a break; `cut`: it comes out from behind something
    const keep = (cut) => {
      if (!(cut && run.cut && run.long < least)) d += run.d;
      run = { d: '', long: 0, cut };
    };
    const go = (p) => {
      const r = tenths(p);
      if (!pen || len(sub(pen, r)) > 0.05) run.d += `M${f(r[0])} ${f(r[1])}`;
      pen = r;
    };
    const outline = [start];
    for (const s of pieces) {
      const b = s.slice(-2);
      const n = Math.max(2, Math.ceil((s.length === 2 ? len(sub(b, a)) : len(sub(s.slice(0, 2), a)) + len(sub(s.slice(2, 4), s.slice(0, 2))) + len(sub(b, s.slice(2, 4)))) / 0.6));
      let open = null;
      for (let i = 0; i <= n; i++) {
        const p = at(a, s, i / n);
        if (i) outline.push(p);
        const seen = p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && taken.free([p]);
        if (seen && open === null) open = i / n;
        if (open !== null && (!seen || i === n)) {
          const end = seen ? 1 : (i - 1) / n;
          if (end > open) {
            go(at(a, s, open));
            const q = tenths(part(a, s, open, end));
            run.d += step(pen, q);
            run.long += len(sub(q.slice(-2), pen));
            pen = q.slice(-2);
          }
          if (!seen) pen = null;
          open = null;
        }
        if (!seen) keep(true);
      }
      a = b;
    }
    keep(false);
    if (weight && d) ink.set(weight, (ink.get(weight) || '') + d.replace(/ -/g, '-'));
    return { outline, take: () => { taken.take(outline); if (air) for (const [x, y] of outline) taken.take([[x - air, y - air], [x + air, y - air], [x + air, y + air], [x - air, y + air]]); } };
  };

  /**
   * One thing on the sheet: a path in a small frame of its own, and `map`, which says where on the sheet a point of it
   * comes to lie. `weight` of the line (0: none), `fill` strength of the gold in it, `air` around it; `open`: it hides nothing.
   * A wash that fades: `fill` as { from, to, a, b }, two places on the sheet and the strength at each, or { from, r, a, b }, a circle.
   * `light`: the number of the light that it belongs to. It is not in the picture, but in that light's own (see `lit`);
   * `dim`: how strong the wash is before.
   */
  const put = (d, { map = (p) => p, weight = 1, fill = 0, air = 0.8, open = false, light = 0, dim = typeof fill === 'number' ? 0.05 : 0 } = {}) => {
    const move = (v) => v.flatMap((_, i) => (i % 2 ? [] : map([v[i], v[i + 1]])));
    const strokes = (typeof d === 'string' ? read(d) : d).map((p) => ({ start: move(p.start), by: p.by.map(move), close: p.close }));
    const done = strokes.map((p) => stroke(p, weight, air));
    if (!open) strokes.forEach((p, i) => p.close && done[i].take());
    strokes.forEach((p, i) => {
      if (!fill && (open || !p.close)) return;
      const { outline } = done[i];
      const [xs, ys] = [0, 1].map((k) => outline.map((q) => q[k]));
      const wash = { fill, outline, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], seen: !!fill, light, dim };
      if (wash.box[2] < edges[0] || wash.box[0] > edges[1] || wash.box[3] < edges[2]) return;
      let a = tenths(p.start);
      wash.d = `M${a.join(' ')}${p.by.map((q) => { const [from, to] = [a, tenths(q)]; a = to.slice(-2); return step(from, to); }).join('')}z`;
      if (fill) washes.forEach((w) => (w.seen ||= meet(w, wash)));
      washes.push(wash);
    });
  };
  const meet = (a, b) => a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]
    && (a.outline.some((p) => inside(b.outline, p)) || b.outline.some((p) => inside(a.outline, p)));

  /** The washes are painted from back to front as shades of grey in a mask, black where a nearer thing covers them */
  const painted = (id, list) => {
    const runs = [];
    for (const { d, fill } of list.reverse()) {
      const last = runs[runs.length - 1];
      if (last?.fill === fill) last.d += d;
      else runs.push({ d, fill });
    }
    const grey = (fill) => `#${Math.round(fill * 255).toString(16).padStart(2, '0').repeat(3)}`;
    const fades = [];
    const paint = (fill) => {
      if (typeof fill === 'number') return grey(fill);
      const kind = fill.r ? 'radial' : 'linear';
      const [[ax, ay], [bx, by]] = [fill.from, fill.to || fill.from].map(tenths);
      const where = fill.r ? `cx='${ax}' cy='${ay}' r='${f(fill.r)}'` : `x1='${ax}' y1='${ay}' x2='${bx}' y2='${by}'`;
      return `url(#f${id}${fades.push(`<${kind}Gradient id='f${id}${fades.length + 1}' gradientUnits='userSpaceOnUse' ${where}><stop stop-color='${grey(fill.a)}'/><stop offset='1' stop-color='${grey(fill.b)}'/></${kind}Gradient>`)})`;
    };
    const shapes = runs.map((r) => `<path d='${r.d.replace(/ -/g, '-')}' fill='${paint(r.fill)}' stroke='none'/>`).join('');
    return `${fades.join('')}<mask id='w${id}'>${shapes}</mask>` +
      `<path d='M${box[0]} ${box[1]}h${box[2]}v${box[3]}h${-box[2]}z' fill='#000' stroke='none' mask='url(#w${id})'/>`;
  };
  /** The drawing without its lights: where one will be there is a trace of gold */
  const picture = () => painted('', washes.filter((w) => w.seen).map((w) => (w.light ? { ...w, fill: w.dim } : w))) +
    [...ink].map(([weight, d]) => `<path d='${d}' stroke-width='${f(weight * bold)}'/>`).join('');
  /** Its lights alone, and in black what stands before them. (`WHERE=1 node scripts/ornaments.mjs` prints the place of each, in
   *  hundredths of the sheet, for styles/looks/moments.css) */
  const lit = () => {
    const mine = washes.filter((w) => w.light && w.fill);
    if (process.env.WHERE) for (const w of mine) console.log(w.light, w.box.map((v, i) => f(((v - box[i % 2]) / box[2 + (i % 2)]) * 100)).join(' '));
    return painted('', washes.filter((w, i) => (w.light ? w.fill : mine.some((m) => washes.indexOf(m) > i && meet(m, w)))).map((w) => (w.light ? w : { ...w, fill: 0 })));
  };
  return { put, look, picture, lit };
}

/** A place for a small frame: put at a point, so large, turned by so many degrees, mirrored */
export const placed = (x, y, { k = 1, turn = 0, flip = false } = {}) => {
  const [c, s] = [Math.cos((turn * Math.PI) / 180) * k, Math.sin((turn * Math.PI) / 180) * k];
  return ([p, q]) => [x + (flip ? -p : p) * c - q * s, y + (flip ? -p : p) * s + q * c];
};

/** Shapes that many drawings need */
export const rect = (x0, y0, x1, y1) => `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
export const round = (r, x = 0, y = 0) => {
  const k = r * 0.5523;
  return `M${x + r} ${y}C${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r}C${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y}C${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r}C${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y}Z`;
};
/** The keel arch of Fatimid Cairo: round shoulders, then almost straight to its point. Its foot at `y`, its sides to `spring` */
export const keel = (x, y, w, spring, rise = 0.62) => {
  const [l, r, top] = [x - w / 2, x + w / 2, spring - w * rise];
  return `M${l} ${y}V${spring}C${l} ${spring - w * rise * 0.52} ${x - w * 0.31} ${top + w * 0.17} ${x} ${top}C${x + w * 0.31} ${top + w * 0.17} ${r} ${spring - w * rise * 0.52} ${r} ${spring}V${y}Z`;
};
