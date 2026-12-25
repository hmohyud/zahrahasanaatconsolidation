/**
 * A palmette blossom that is still being painted. At the window's edge it is finished, in gold with all its
 * veins; in the middle it is drawn in ink; towards the words there is only the pencil, with the circles it was
 * planned by. The brush comes from the side of the words, and at the foot stands the shell that holds the gold.
 */
import { f } from '../tools.mjs';
import { body, dot, drawing, layers, mapped, oval, pen, set, track, wash } from './tools.mjs';

const BOX = [-90, 0, 700, 520];
const DASHES = " stroke-dasharray='7 4.5'";

/* ---- petals and leaves: drawn beside a curve, so t goes along it and s to its side */

const along = ([a, b, c, d], t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
const beside = (way, t, s) => {
  const [p, a, b] = [along(way, t), along(way, t - 1e-3), along(way, t + 1e-3)];
  const k = s / Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [p[0] - (b[1] - a[1]) * k, p[1] + (b[0] - a[0]) * k];
};
/** Colour that lies thick at `from` and is gone at `to` */
const fading = (id, d, from, to, tone) => {
  const [a, b] = [from, to].map((p) => p.map(f));
  return `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${a[0]}' y1='${a[1]}' x2='${b[0]}' y2='${b[1]}'><stop stop-opacity='${tone}'/><stop offset='1' stop-opacity='0'/></linearGradient><path d='${d}' stroke='none' fill='url(#${id})'/>`;
};
/** A petal around `way`, `w` wide on each side at its widest. `out` is the side its edge turns over on.
 *  The brush is at the one that is begun: its line is ink up to `begun`, and pencil from there on */
function petal(id, way, w, out = 1, { begun = 1, plain = false } = {}) {
  const wide = (t) => w * Math.sin(Math.PI * Math.min(1, Math.max(0, t)) ** 0.8) ** 0.85;
  const at = (t, s) => beside(way, t, wide(t) * s);
  const curves = plain ? 3 : 5;
  const edge = (s, from = 0.02, to = 1, n = curves) => track((t) => at(t, typeof s === 'function' ? s(t) : s), from, to, n);
  const closed = (a, b, from = 0.02, to = 1) => `${edge(a, from, to)}${edge(b, to, from).replace('M', 'L')}Z`;
  const outline = closed(1, -1);
  // the edge that turns over, from the middle of the petal to its tip
  const fold = (t) => out * (1 - 0.66 * Math.sin((Math.PI * Math.max(0, t - 0.3)) / 0.7));
  return {
    outline,
    at,
    gold:
      body(outline, 0.13, 1.4) + fading(id, outline, along(way, 0.04), along(way, 0.62), 0.4) + wash(closed(out * 0.99, fold, 0.3, 1), 0.34) + pen(edge(fold, 0.3, 0.99), 1) +
      pen((plain ? [[-0.5, 0.6], [0, 0.78], [0.45, 0.4]] : [[-0.62, 0.6], [-0.32, 0.78], [0, 0.84], [0.3, 0.62], [0.56, 0.36]]).map(([s, to]) => edge(out * s, 0.06, to, 3)).join(''), 0.7),
    ink: body(outline, 0.05, 1.3) + pen(edge(fold, 0.3, 0.99) + edge(0, 0.05, 0.7, 3), 0.8),
    pencil: pen(edge(1, 0.08) + edge(-1, 0.08), 0.8, DASHES),
    begun: wash(outline, 0.04) + pen(edge(out, 0.04, begun), 1.5) + pen(edge(-out, 0.04), 1.3) + pen(edge(out, begun + 0.03, 1, 3), 0.8, DASHES),
    tip: at(begun, out),
  };
}
/** Scales all over a petal, each row between the tips of the one below: the heart of the blossom, like a cone */
function scales({ at }, plain) {
  const [step, wide] = plain ? [0.132, 0.667] : [0.088, 0.5];
  let d = '';
  let seeds = '';
  for (let r = 0; r < 0.8 / step; r++) {
    const t = 0.06 + r * step;
    for (let c = -2; c <= 2; c++) {
      const s = (c + (r % 2 ? 0 : 0.5)) * wide;
      if (s > 1) continue;
      const p = (u, v) => at(t + u * step, s + v * wide).map(f).join(' ');
      const [l, r2] = [`${p(0, -0.5)}C${p(0.5, -0.52)} ${p(0.75, -0.2)} ${p(1, 0)}`, `C${p(0.75, 0.2)} ${p(0.5, 0.52)} ${p(0, 0.5)}`];
      if (!plain && s > -0.99 && s < 0.99) seeds += `M${p(0.2, 0)}L${p(0.62, 0)}`;
      d += s < -0.99 ? `M${p(1, 0)}${r2}` : s > 0.99 ? `M${l}` : `M${l}${r2}`;
    }
  }
  return pen(d, 0.9) + pen(seeds, 1.5);
}
/** Half a palmette, with its lobes on the side `out` of `way` */
function frond(id, way, w, out) {
  const d = (path) => mapped(path, ([t, s]) => beside(way, t / 100, (s * w * out) / 100));
  const outline = d('M0 6C6-5 8-74 21-80C33-85 41-62 37-38C42-76 51-94 61-83C69-74 70-50 65-30C71-56 82-64 90-44C96-29 100-10 101 12C91 3 84 10 70 20C50 32 20 30 0 11Z');
  return {
    outline,
    draw:
      body(outline, 0.13, 1.4) + fading(id, outline, along(way, 0), along(way, 0.7), 0.36) +
      pen(d('M2 9C30 1 60 4 96 6M9 5C15-10 21-34 23-62M14 4C22-8 28-26 31-54M36 3C46-6 55-28 58-64M42 3C52-4 60-20 64-50M63 4C73-1 81-16 85-40M69 4C78 0 86-12 91-28'), 0.75) +
      wash(d('M0 11C20 30 50 32 70 20C80 13 86 7 93 7C82 5 76 8 66 9C44 10 20 14 0 11Z'), 0.26),
  };
}
const mirrored = (way) => way.map(([x, y]) => [-x, y]);

/* ---- the painter's things */

/** A fine brush, its hair in a quill, lying along the x axis with its tip at 0, 0 */
function brush(to) {
  const d = (path) => mapped(path, to);
  const HAIR = 'M0 0C12-2 22-7.500 34-7C39-6.800 42-5.800 45-5.400V5.400C42 5.800 39 6.800 34 7C22 7.500 12 2 0 0Z';
  const QUILL = 'M43-5.400C54-5.600 66-6.400 78-7V7C66 6.400 54 5.600 43 5.400Z';
  const WOOD = 'M78-7C98-9.500 124-9.500 150-8C196-5.600 246-4 292-2.800C298-5 306-3.500 306 0C306 3.500 298 5 292 2.800C246 4 196 5.600 150 8C124 9.500 98 9.500 78 7Z';
  return {
    outline: d(HAIR + QUILL + WOOD),
    draw:
      body(d(HAIR), 0.12, 1.2) + wash(d('M0 0C10-2 18-6 27-7C24-3 24 3 27 7C18 6 10 2 0 0Z'), 0.7) + pen(d('M9 0C20-2 30-3.500 42-3M9 0C20 2 30 3.500 42 3M14 0H42'), 0.6) +
      body(d(QUILL), 0.1, 1.2) + pen(d('M47-5.500V5.500M50-5.600V5.600M53-5.600V5.600M69-6.500V6.500M72-6.700V6.700M75-6.800V6.800'), 0.9) +
      body(d(WOOD), 0.2, 1.3) + wash(d('M78 7C98 9.500 124 9.500 150 8C196 5.600 246 4 292 2.800V0.500C246 1 196 2 150 2.500C124 3 98 3 78 2Z'), 0.26) +
      pen(d('M100-9.200C103-5 103 5 100 9.200M105-9.400C108-5 108 5 105 9.400M262-3.600V3.600M266-3.500V3.500'), 0.9),
  };
}
/** Half a scallop shell with liquid gold in it, standing on the foot at x, y */
function shell(x, y, k = 1) {
  const d = (path) => mapped(path, set(x, y, 0, k));
  const n = 9;
  const on = (r, i, deep) => [r * 46 * Math.cos(Math.PI * (1 - i / n)), -27 + r * deep * Math.sin(Math.PI * (1 - i / n))].map(f).join(' ');
  const edge = (deep, out) => `M-46-27${Array.from({ length: n }, (_, i) => `Q${on(out, i + 0.5, deep)} ${on(1, i + 1, deep)}`).join('')}`;
  const [back, front] = [edge(-9, 1.12), edge(13, 1.14)];
  const bowl = `${front}C45-10 24 0 8 0H-8C-24 0-45-10-46-27Z`;
  const ribs = Array.from({ length: n - 1 }, (_, i) => {
    const u = 46 * Math.cos(Math.PI * (1 - (i + 1) / n));
    return `M${on(1, i + 1, 13)}C${f(u * 0.86)} -7 ${f(u * 0.4)} -4 ${f(u * 0.2)} -1`;
  }).join('');
  return {
    outline: d(`${back}Z`) + d(bowl),
    draw: pen(d(back), 1.2) + wash(d(`${back}Z`), 0.08) + body(d(oval(0, -26.5, 34, 6.4)), 0.6, 0.8) + body(d(bowl), 0.13, 1.3) + pen(d(ribs), 0.8) + body(d('M-15 0C-12-4 12-4 15 0Z'), 0.24, 1),
  };
}

/** From the back to the front: how each petal curves on the right, half its width, and what has been done on either side */
const PETALS = [
  { way: [[8, -40], [4, -190], [58, -318], [134, -282]], w: 36, left: 'begun', right: 'gold' },
  { way: [[10, -30], [48, -150], [126, -252], [210, -190]], w: 38, left: 'pencil', right: 'gold' },
  { way: [[0, -40], [0, -140], [0, -240], [0, -346]], w: 44, middle: 'ink' },
  { way: [[10, -16], [84, -66], [168, -138], [232, -66]], w: 34, left: 'pencil', right: 'gold' },
  { way: [[4, -12], [84, -52], [34, -160], [96, -216]], w: 35, left: 'ink', right: 'gold' },
];
/** The flower with its foot at x, y, and the place where the brush touches it. `plain` has fewer lines, for a small one */
function flower(x, y, turn, k, plain) {
  const to = set(x, y, turn, k);
  const part = (id, way, w, out, more) => petal(id, way.map(to), w * k, out, { ...more, plain });
  let touch;
  const petals = PETALS.flatMap(({ way, w, left, middle, right }, i) => {
    if (middle) {
      const p = part(`m${i}`, way, w);
      return [{ outline: p.outline, draw: p[middle] }];
    }
    const [l, r] = [part(`l${i}`, mirrored(way), w, -1, { begun: 0.66 }), part(`r${i}`, way, w, 1)];
    if (left === 'begun') touch = l.tip;
    return [{ outline: left === 'pencil' ? '' : l.outline, draw: l[left] }, { outline: r.outline, draw: r[right] }];
  });
  const heart = part('h', [[0, -4], [0, -64], [0, -120], [0, -188]], 34);
  // the cup under the petals: a small leaf on each side and one in front
  const side = [[4, 4], [22, -2], [36, -20], [62, -14]];
  const cup = [part('c0', mirrored(side), 8), part('c1', side, 8), part('c2', [[0, 12], [-1, -4], [1, -20], [0, -46]], 11.5)];
  // the pencil: the axis, and two of the circles the petals end on
  const arc = (r, from, till) => track((a) => to([r * Math.sin((a * Math.PI) / 180), -120 - r * Math.cos((a * Math.PI) / 180)]), from, till, plain ? 3 : 5);
  const line = [[0, 44], [0, -392]].map((p) => to(p).map(f).join(' '));
  return {
    touch,
    pencil: { outline: '', draw: pen(`M${line[0]}L${line[1]}`, 0.7, " stroke-dasharray='16 4 2 4'") + pen(arc(226, -118, 6), 0.7) + pen(arc(166, -128, -26), 0.6) },
    petals: [...petals, { outline: heart.outline, draw: body(heart.outline, 0.2, 1.4) + scales(heart, plain) }],
    cup: cup.map((c) => ({ outline: c.outline, draw: body(c.outline, 0.34, 1.2) })),
  };
}

export function painting() {
  const { touch, pencil, petals, cup } = flower(424, 412, -25, 1.14);
  const stem = 'M419 420C424 452 438 488 451 524H465C452 488 440 452 431 418Z';
  return drawing(
    BOX,
    layers('p', BOX, [
      pencil,
      ...petals,
      { outline: stem, draw: body(stem, 0.2, 1.3) },
      ...cup,
      frond('f', [[438, 470], [474, 424], [560, 432], [622, 476]], 62, 1),
      shell(286, 518),
      brush(set(touch[0], touch[1], 128)),
    ]),
  );
}
/** For a phone: the flower leans in from the right edge, beside the heading, and the brush lies over it */
export function paintingSmall() {
  const box = [0, 0, 290, 116];
  const { touch, petals, cup } = flower(236, 104, -40, 0.335, true);
  const stem = 'M234 106C250 116 270 114 292 108V103C272 109 252 110 239 102Z';
  return drawing(box, layers('p', box, [...petals, { outline: stem, draw: body(stem, 0.2, 1.1) }, ...cup, brush(set(touch[0], touch[1], 187, 0.44))]));
}
