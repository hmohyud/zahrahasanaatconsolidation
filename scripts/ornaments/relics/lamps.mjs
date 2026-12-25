/**
 * A great ring of glass lamps, as they hung in Cairo's mosques, seen from close by and a little from above.
 * Its centre lies behind the window's edge: it comes in from there, turns beside the words and goes back into
 * the depth, its lamps smaller and smaller. The ring is openwork, crossing arches between roundels, with a
 * crest of leaves; from it hang lamps and, between them, ostrich eggs. Everything stands at its true distance;
 * it is drawn from near to far, and a line stops where it would pass behind something drawn before it.
 */
import { bezier, curves, f, svg } from '../tools.mjs';
import { axis, between, rad, range, shown, smooth } from './tools.mjs';

const [W, H] = [1440, 620];
// in half widths of the ring: how far the eye is from its centre and how high above it, how tall the ring and its crest are
const [AWAY, ABOVE, TALL, CREST] = [2.3, 0.4, 0.085, 0.132];
const [X, Y, ZOOM] = [1510, -68, 1270]; // on the page: the ring's centre, the height of the eye, the size of 1 at distance 1
const LENGTH = 180 / Math.PI; // degrees round the ring to a length of 1
const STEP = 180 / 13; // from a lamp to an egg, in degrees round the ring; 90 is straight in front of the eye
const [FIRST, SECOND] = [104.35, 104.35 + 2 * STEP]; // the two nearest lamps; so turned, a far one stands just behind a leaf
const TURN = 180 - Math.asin(1 / AWAY) * LENGTH; // from here on the ring shows its inner side

const distance = (a, r = 1) => AWAY - r * Math.sin(rad(a));
const size = (a) => ZOOM / distance(a);
/** A point of the ring: a degrees round it, z above its lower edge, r from its centre */
const see = (a, z, r = 1) => [X + (ZOOM * r * Math.cos(rad(a))) / distance(a, r), Y + (ZOOM * (ABOVE - z)) / distance(a, r)];

/* ------------------------------------------------------------------ drawing */

/** The outlines of what stands on the page already, and whether a point is seen beside them */
const front = [];
const within = ([x, y], shape) => {
  let odd = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = [shape[i], shape[j]];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd;
  }
  return odd;
};
const seen = (p) => p && p[0] < W + 4 && p[1] > -4 && !front.some((s) => within(p, s));

/** A page: lines by their weight, washes, and flames, which are solid gold */
const sheet = () => ({ bold: [], fine: [], thin: [], pearl: [], wash: [], deep: [], metal: [], flame: [] });
const draw = (page, weight, ...lines) => page[weight].push(...lines.flatMap((l) => shown(l, seen)).map((l) => smooth(l)).filter(Boolean));
const fill = (page, weight, ...lines) => page[weight].push(...lines.map((l) => ({ ...smooth(l, 0.25, 25), close: true })));
const straight = (page, weight, ...lines) =>
  page[weight].push(
    ...lines
      .map(([a, b]) => range(Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))).map((t) => [between(a[0], b[0], t), between(a[1], b[1], t)]))
      .flatMap((l) => shown(l, seen))
      .map((l) => `M${l[0].map(f).join(' ')}L${l[l.length - 1].map(f).join(' ')}`),
  );

/** Shapes of a few curves, given their right half: v goes up from 0 to 1, u to both sides */
const both = (...half) => [...half, ...half.map((c) => c.map(([u, v]) => [-u, v]).reverse()).reverse()];
const KEEL = both([[1, 0], [1, 0.5], [0.62, 0.76], [0, 1]]);
const DROP = both([[0, 0], [0.75, 0.04], [0.75, 0.45], [0, 1]]);
const ROUND = both([[0, -1], [0.55, -1], [1, -0.55], [1, 0]], [[1, 0], [1, 0.55], [0.55, 1], [0, 1]]);
const LEAF = both([[0.13, 0], [0.13, 0.08], [0.2, 0.09], [0.26, 0.09]], [[0.26, 0.09], [0.52, 0.09], [0.52, 0.5], [0.21, 0.46]], [[0.21, 0.46], [0.4, 0.62], [0.24, 0.84], [0, 1]]);
const points = (shape) => shape.flatMap((c, i) => range(10).slice(i ? 1 : 0).map((t) => bezier(c, t)));
/** Draws a shape where `to` puts it: by its own curves if all of it is seen and they keep to it, else by its points */
function put(page, weight, shape, to) {
  const moved = shape.map((c) => c.map(to));
  const near = ([x, y], q) => q && Math.hypot(x - q[0], y - q[1]) < 0.3;
  const keeps = (c, i) => c.every(Boolean) && [0.25, 0.5, 0.75].every((t) => near(bezier(c, t), to(bezier(shape[i], t))));
  if (points(shape).every((p) => seen(to(p))) && moved.every(keeps)) page[weight].push({ start: moved[0][0], by: moved.map(([, b, c, d]) => [...b, ...c, ...d]) });
  else draw(page, weight, points(shape).map(to));
}
/** The eight lines of a star, from every point of a circle to the third after it, as [u, v] */
const STAR = range(7, 0, 7).map((i) => [i, i + 3].map((n) => [Math.sin(rad(45 * n)), Math.cos(rad(45 * n))]));

/* ------------------------------------------------------------------ what hangs */

/** A lamp: a wide neck, a round body, a small foot. It hangs from a knob by four strings of beads. */
function lamp(page, a, near) {
  const [x, y] = see(a, 0);
  const s = size(a);
  const { on, lathe } = axis(x, ABOVE / distance(near ? FIRST : a), 40);
  const p = (r, h) => [r * s, y + h * s];
  const ring = (r, h, from = 0, to = 360) => range(Math.round((to - from) / 5), from, to).map((d) => on(r * s, d, y + h * s));
  const flat = (w, h, low) => ([u, v]) => [x + u * w * s, y + (low - v * h) * s];
  const neck = lathe([p(0.033, 0.18), p(0.034, 0.152), p(0.05, 0.136), p(0.064, 0.112)]);
  const body = lathe([p(0.001, 0.2435), p(0.046, 0.2425), p(0.061, 0.225), p(0.061, 0.209)], [p(0.061, 0.209), p(0.061, 0.194), p(0.05, 0.184), p(0.033, 0.18)]);
  const foot = lathe([p(0.032, 0.276), p(0.031, 0.268), p(0.016, 0.262), p(0.014, 0.248)], [p(0.014, 0.248), p(0.0135, 0.244), p(0.0135, 0.24), p(0.0135, 0.236)]);
  /** Draws a part and the near half of the circle it stands on, then what is on its side; what comes later passes behind it */
  const stand = (part, sole, weight, ornament) => {
    draw(page, 'bold', ...part.sides);
    draw(page, weight, sole);
    ornament();
    if (near) fill(page, 'wash', [...part.shape, ...[...sole].reverse()]);
    front.push([...part.shape, ...[...sole].reverse()]);
  };
  /** A place on the side of a part: i steps of d degrees from its middle, w degrees and h high to each side */
  const side = (part, i, d, w, h, middle) => ([u, v]) => part.skin(i * d + u * w, y + (middle - v * h) * s);

  if (seen([x, y + 0.111 * s])) put(page, 'flame', DROP, flat(0.0105, 0.038, 0.112));
  put(page, 'fine', ROUND, flat(0.011, 0.0145, 0.0305));
  straight(page, 'fine', [[x, y], [x, y + 0.016 * s]]);
  straight(page, near ? 'pearl' : 'thin', ...[45, -45, 135, -135].map((d) => [[x, y + 0.045 * s], on(0.062 * s, d, y + 0.112 * s)]));
  draw(page, 'bold', ring(0.064, 0.112));
  draw(page, 'thin', ring(0.0585, 0.1125));
  if (near) fill(page, 'deep', ring(0.0585, 0.1125));
  front.push(ring(0.064, 0.112));

  stand(neck, ring(0.0335, 0.18, -90, 90), 'fine', () => {
    draw(page, 'thin', ring(0.0625, 0.1155, -88, 88));
    for (const i of near ? [-2, -1, 0, 1, 2] : []) {
      put(page, 'fine', KEEL, side(neck, i, 30, 12.5, 0.044, 0.1735));
      put(page, 'thin', DROP, side(neck, i, 30, 6, 0.022, 0.162));
    }
  });
  stand(body, body.sides.map((side) => side[0]), 'bold', () => {
    draw(page, 'thin', ...(near ? [0.1905, 0.193, 0.2275, 0.23] : [0.194, 0.226]).map((h) => range(60, -89, 89).map((d) => body.skin(d, y + h * s))));
    for (const i of near ? [-1, 0, 1] : []) {
      put(page, 'fine', ROUND, side(body, i, 48, 15.5, 0.0152, 0.2102));
      straight(page, 'thin', ...STAR.map((l) => l.map(side(body, i, 48, 12.5, 0.0122, 0.2102))));
    }
  });
  stand(foot, ring(0.032, 0.276, -90, 90), 'bold', () => near && draw(page, 'thin', ring(0.0312, 0.2705, -84, 84)));
}

/** An ostrich egg on its cord, with a small cap at both ends and a drop */
function egg(page, a) {
  const [x, y] = see(a, 0);
  const s = size(a);
  const { lathe } = axis(x, ABOVE / distance(a), 40);
  const p = (r, h) => [r * s, y + h * s];
  const to = (w, h, low) => ([u, v]) => [x + u * w * s, y + (low - v * h) * s];
  const shell = lathe([p(0.001, 0.104), p(0.013, 0.104), p(0.0235, 0.09), p(0.0235, 0.074)], [p(0.0235, 0.074), p(0.0235, 0.054), p(0.012, 0.037), p(0.001, 0.037)]);
  put(page, 'fine', ROUND, to(0.0042, 0.0042, 0.022));
  straight(page, 'fine', [[x, y], [x, y + 0.037 * s]]);
  draw(page, 'fine', ...[0.046, 0.0975].map((h) => range(30, -89, 89).map((d) => shell.skin(d, y + h * s))));
  draw(page, 'bold', [...shell.sides[0], ...[...shell.sides[1]].reverse(), shell.sides[0][0]]);
  put(page, 'fine', DROP, to(0.007, 0.02, 0.127));
  if (a < TURN) fill(page, 'wash', shell.shape);
  front.push(shell.shape);
}

const chains = [];
/** A chain to the ring from high above its centre: rods with a ball between them. `halo`: what is behind it keeps clear of it */
function chain(a, halo) {
  const [[x, y], top] = [see(a, CREST + 0.004), Y + (ZOOM * (ABOVE - 2)) / AWAY];
  const end = [x + ((X - x) * (y + 4)) / (y - top), -4];
  chains.push({ near: distance(a) < 2, d: `M${f(x)} ${f(y)}L${end.map(f).join(' ')}` });
  if (halo) front.push([[x - 4, y], [end[0] - 4, -4], [end[0] + 4, -4], [x + 4, y]]);
}

/* ------------------------------------------------------------------ the ring */

// between two roundels stand six openings under arches that cross: [i, z], i openings from the middle, z above the ring's edge
const [SILL, SPRING, RISE] = [0.007, 0.036, 0.037];
const WIDTH = (STEP - 4.7) / 6; // of an opening, in degrees
const arch = (i, shape = KEEL) => shape.map((c) => c.map(([u, v]) => [i + u, SPRING + v * RISE]));
const ARCHES = [...[-2, -1, 0, 1, 2].map((i) => arch(i)), arch(-3, KEEL.slice(0, 1)), arch(3, KEEL.slice(1))];
const POSTS = range(6, -3, 3).map((i) => [[i, SILL], [i, Math.abs(i) === 3 ? SPRING + RISE : SPRING]]);
/** One opening: up its left side to where two arches cross, down its right side */
const opening = (i) => {
  const mix = (a, b) => a.map((v, n) => between(v, b[n], 0.62)); // so far along an arch the next one crosses it
  const [a, b, c, d] = KEEL[0].map(([u, v]) => [u, SPRING + v * RISE]);
  const [ab, bc, cd] = [mix(a, b), mix(b, c), mix(c, d)];
  const side = [a, ab, mix(ab, bc), mix(mix(ab, bc), mix(bc, cd))];
  return [[i, SILL], ...side.map(([u, z]) => [i + 1 - u, z]), ...[...side].reverse().map(([u, z]) => [i + u, z]), [i + 1, SILL]];
};

/** Drawn once, large for the near side and small for the far one, and shown many times */
const model = (shape, k, w, h) => {
  const to = ([u, v]) => [u * w * k, -v * h * k];
  return { start: to(shape[0][0]), by: shape.map((c) => c.slice(1).flatMap(to)) };
};
const lines = (list, k, w, h) => list.map((l) => l.map(([u, v], i) => `${i ? 'L' : 'M'}${f(u * w * k)} ${f(-v * h * k)}`).join('')).join('');
const [WIDE, HIGH, R] = [STEP / 4 / LENGTH, CREST - TALL, 0.0305];
const INNER = DROP.map((c) => c.map(([u, v]) => [u * 0.18, 0.26 + v * 0.46]));
const MODELS = {
  leaf: { k: 1000, w: 0.9, d: (k) => curves([model(LEAF, k, WIDE, HIGH), model(INNER, k, WIDE, HIGH)]) },
  bud: { k: 430, w: 0.8, d: (k) => curves([model(LEAF, k, WIDE, HIGH)]) },
  star: { k: 1000, w: 0.8, d: (k) => curves([model(ROUND, k, R, R), model(ROUND, k, R * 0.84, R * 0.84)]) + lines(STAR, k, R * 0.84, R * 0.84) },
  eye: { k: 430, w: 0.8, d: (k) => curves([model(ROUND, k, R, R), model(ROUND, k, R * 0.8, R * 0.8)]) },
  bay: { k: 430, w: 0.7, d: (k) => curves(ARCHES.map((a) => model(a, k, WIDTH / LENGTH, 1))) + lines(POSTS, k, WIDTH / LENGTH, 1) },
};
const copies = [];
/** Shows a model a degrees round the ring, z above its lower edge, turned and shortened as the ring is there */
function show(id, a, z, r) {
  const { k } = MODELS[id];
  const [[x0, y0], [x1, y1], o] = [see(a - 0.5, z, r), see(a + 0.5, z, r), see(a, z, r)];
  const n = (v) => String(Math.round(v * 1000) / 1000).replace('0.', '.');
  copies.push(`<use href='#${id}' transform='matrix(${n(((x1 - x0) * LENGTH) / k)} ${n(((y1 - y0) * LENGTH) / k)} 0 ${n(ZOOM / distance(a, r) / k)} ${o.map(f).join(' ')})'/>`);
}

/** A stretch of the ring, seen from outside (r = 1) or inside: its crest, its edges, and what is cut into it */
function band(page, from, to, r) {
  const near = r === 1;
  const along = (z, q = r) => range(Math.round((to - from) * 3), from, to).map((a) => see(a, z, q));
  // all that repeats round the ring; where the ring turns, and all is seen from its edge, there is no room for it
  const every = (step, room) => range(400, -200, 200).map((i) => FIRST + step * i).filter((a) => a > from && a < to && Math.abs(a - TURN) > room).sort((a, b) => distance(a) - distance(b));
  for (const a of every(STEP / 4, 2.5)) {
    const leaf = ([u, v]) => see(a + (u * STEP) / 4, between(TALL, CREST, v));
    if (points(LEAF).map(leaf).every(seen)) show(near ? 'leaf' : 'bud', a, TALL, 1);
    else put(page, 'fine', LEAF, leaf);
    front.push(points(LEAF).map(leaf));
  }
  draw(page, 'bold', along(0), along(TALL));
  draw(page, 'thin', along(0.007), along(TALL - 0.007));
  if (near) straight(page, 'bold', [see(TURN, 0), see(TURN, TALL)]);
  else draw(page, 'thin', along(TALL, 1));

  // a roundel over every lamp and every egg, a bay between two of them
  for (const a of every(STEP, 6)) show(near ? 'star' : 'eye', a, TALL / 2, r);
  const openings = [];
  for (const a of every(STEP, near ? 0 : 6)) {
    if (near && a + STEP > TURN) continue;
    const at = ([i, z]) => see(a + STEP / 2 + WIDTH * i, z, r);
    if (!near && [...ARCHES.flatMap(points), ...POSTS.flat()].every((p) => seen(at(p)))) {
      show('bay', a + STEP / 2, 0, r);
      continue;
    }
    for (const l of ARCHES) put(page, near ? 'fine' : 'thin', l, at);
    straight(page, near ? 'fine' : 'thin', ...POSTS.map((l) => l.map(at)));
    const text = (list) => list.map((p) => at(p).map(f).join(' ')).join(' ');
    for (const o of range(5, -3, 2).map(opening)) openings.push(`M${text([o[0]])}L${text([o[1]])}C${text(o.slice(2, 5))}C${text(o.slice(6, 9))}L${text([o[9]])}z`);
  }
  if (near) {
    fill(page, 'metal', [...along(0), ...along(TALL).reverse()]);
    page.metal.push(...openings);
  }
  // low down the leaves stand close: nothing is seen between them
  front.push([...along(0), ...along(near ? between(TALL, CREST, 0.45) : TALL).reverse()]);
}

export function lamps() {
  const [first, page] = [sheet(), sheet()];
  lamp(first, FIRST, true);
  egg(page, FIRST + STEP);
  lamp(sheet(), SECOND, true); // a copy of the first; here only for what it covers
  band(page, 90, TURN, 1);
  chain(FIRST, true);
  chain(SECOND, true);
  lamp(page, SECOND + 2 * STEP);
  // what is farther off would only just peep out under the ring's near side: it ends there. The next two would be hidden
  front.push([...range(60, 90, TURN - 8).map((a) => see(a, 0)), [see(TURN - 8, 0)[0], H], [W + 99, H]]);
  for (const i of [5, 7, 9]) egg(page, SECOND + i * STEP);
  for (const i of [6, 8]) lamp(page, SECOND + i * STEP);
  band(page, TURN, 270, 0.975);
  for (const i of [2, 6]) chain(SECOND + i * STEP); // the one between would run along the second lamp's

  const path = (list) => curves(list.filter((l) => l.start)) + list.filter((l) => !l.start).join('');
  const stroke = (list, w, more = '') => (list.length ? `<path d='${path(list)}' stroke-width='${w}'${more}/>` : '');
  const wash = (list, how) => (list.length ? `<path d='${path(list)}'${how}/>` : '');
  const all = (p) =>
    wash(p.wash, " fill-opacity='.08'") + wash(p.metal, " fill-opacity='.1' fill-rule='evenodd'") + wash(p.deep, " fill-opacity='.14'") + wash(p.flame, '') +
    `<g fill='none' stroke='#000'>${stroke(p.bold, 1.25)}${stroke(p.fine, 0.9)}${stroke(p.thin, 0.65)}${stroke(p.pearl, 1.9, " stroke-dasharray='0 3.3'")}</g>`;
  const rods = (near, k) => {
    const d = chains.filter((c) => c.near === near).map((c) => c.d).join('');
    return `<path d='${d}' stroke-width='${f(k)}' stroke-dasharray='${f(26 * k)} ${f(7 * k)}'/><path d='${d}' stroke-width='${f(3 * k)}' stroke-dasharray='0 ${f(33 * k)}' stroke-dashoffset='${f(3.5 * k)}'/>`;
  };
  const k = size(SECOND) / size(FIRST);
  const [p, q] = [see(FIRST, 0), see(SECOND, 0)];
  return svg(
    [0, 0, W, H],
    `<defs>${Object.entries(MODELS).map(([id, m]) => `<path id='${id}' d='${m.d(m.k)}' stroke-width='${m.w}'/>`).join('')}</defs>` +
      `<g stroke-linejoin='round' stroke-linecap='round'><g id='lamp'>${all(first)}</g><use href='#lamp' transform='translate(${f(q[0] - p[0] * k)} ${f(q[1] - p[1] * k)})scale(${k.toFixed(3)})'/>` +
      `${all(page)}<g fill='none' stroke='#000'>${copies.join('')}${rods(true, 1)}${rods(false, 0.7)}</g></g>`,
  );
}
