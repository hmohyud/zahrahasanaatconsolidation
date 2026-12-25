/**
 * Gold for what surrounds the pages (styles/shell.css): the woven hem of the footer, and the small arch
 * over an open menu.
 */
import { f, at, ngon, svg, GOLD, gold, beads, heart, wires, turned, bezier } from './tools.mjs';

/** The hem of a tiraz cloth: two ribbons that link large and small rings, over and under in turn, between
 *  rows of beads. The large rings hold a rosette and a cross of leaves by turns. A repeating tile. */
function hem() {
  const [R, r, D, mid] = [9.4, 3.7, 17.5, 17];
  const lean = (Math.acos((R + r) / D) * 180) / Math.PI; // where a ribbon leaves a ring, straight for the next
  const width = 4 * D;
  /** One ribbon: over the large rings and under the small ones, or (side -1) the other way round */
  const ribbon = (side) => {
    const y = (v) => mid - side * v;
    const p = ([x, v]) => `${f(x)} ${f(y(v))}`;
    let d = '';
    for (const x of [0, 2 * D, 4 * D]) {
      const cut = 0.27; // how much of a crossing the ribbon underneath leaves open
      const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [inL, outL] = [at(R, 180 - lean, x), at(R, lean, x)];
      const [outS, inS] = [at(-r, 180 - lean, x - D), at(-r, lean, x + D)];
      const cross = R / (R + r);
      // from the small ring on the left up to the large one, over it, and down to the small one on the right
      d += `M${p(outS)}` + (side > 0 ? `L${p(mix(outS, inL, 1 - cross - cut / 2))}M${p(mix(outS, inL, 1 - cross + cut / 2))}` : '');
      d += `L${p(inL)}A${R} ${R} 0 0 ${side > 0 ? 1 : 0} ${p(outL)}`;
      d += (side < 0 ? `L${p(mix(outL, inS, cross - cut / 2))}M${p(mix(outL, inS, cross + cut / 2))}` : '') + `L${p(inS)}`;
      d += `A${r} ${r} 0 0 ${side > 0 ? 0 : 1} ${p(at(-r, 180 - lean, x + D))}`;
    }
    return d;
  };
  const petals = (x) => ngon(8, 1, 22.5).map((_, i) => `<path d='M0-1.6C1.6-3 1.5-4.7 0-5.8C-1.5-4.7-1.6-3 0-1.6Z' transform='translate(${f(x)} ${mid})rotate(${45 * i})'/>`).join('');
  const leaves = (x) => [0, 90, 180, 270].map((t) => `<path d='M0-1.2C2.7-2.6 2.4-4.8 0-6.2C-2.4-4.8-2.7-2.6 0-1.2Z' transform='translate(${f(x)} ${mid})rotate(${t})'/>`).join('');
  return svg(
    [0, 0, width, 2 * mid],
    `<g fill='none' stroke='#000'><path d='${ribbon(1)}${ribbon(-1)}' stroke-width='2'/><g stroke-width='.9'>${petals(0)}${petals(width)}${leaves(2 * D)}</g>` +
      `<path d='M0 .5H${f(width)}M0 ${2 * mid - 0.5}H${f(width)}'/><path d='M0 3.3H${f(width)}M0 ${f(2 * mid - 3.3)}H${f(width)}' stroke-width='1.5' stroke-linecap='round' stroke-dasharray='0 3.5'/></g>` +
      `<circle cx='${D}' cy='${mid}' r='1.1'/><circle cx='${3 * D}' cy='${mid}' r='1.1'/>`,
    width,
    2 * mid,
  );
}

/** A keel arch that rises from the upper line of an open menu to the name it belongs to. The strip between
 *  its feet covers that line */
function nameArch() {
  const half = [[22, 0.8], [23.2, 3.4, 25.6, 4.6, 28.4, 6], [33, 8.2, 34.6, 11.4, 35.4, 14.5]];
  const right = `C${half[1].map(f).join(' ')}C${half[2].map(f).join(' ')}`;
  const left = `M8.6 14.5C9.4 11.4 11 8.2 15.6 6C18.4 4.6 20.8 3.4 22 .8`;
  return svg([0, 0, 44, 15], `<path d='${left}${right}' fill='none' stroke='#000' stroke-width='1.1'/><path d='M9.5 13.5H34.5V15H9.5Z'/>`, 44, 15);
}

/* ------------------------------------------------------------------ search */

/** Relative curves, so that the file stays small */
const rel = () => {
  let [x, y] = [0, 0];
  const r1 = (v) => Math.round(v * 10) / 10;
  const n = (v) => f(v).replace(/^(-?)0\./, '$1.');
  const pair = (a) => `${n(r1(a[0]) - x)} ${n(r1(a[1]) - y)}`;
  const go = (a) => ([x, y] = [r1(a[0]), r1(a[1])]);
  const tidy = (s) => s.replace(/ -/g, '-');
  return {
    M: (a) => { const s = `m${pair(a)}`; go(a); return tidy(s); },
    Q: (c, a) => { const s = `q${pair(c)} ${pair(a)}`; go(a); return tidy(s); },
    C: (c, d, a) => { const s = `c${pair(c)} ${pair(d)} ${pair(a)}`; go(a); return tidy(s); },
    dot: (a) => { const s = `m${pair(a)}h0`; go(a); return tidy(s); },
  };
};
/** A cast net, thrown from the upper right corner (ax, ay) and just opening: A wide and B high, n meshes
 *  along its hem, `from` how near to the hand they begin, `caught` the mesh that holds something */
function net({ W = 960, H = 520, ax = 985, ay = -70, A = 885, B = 560, t0 = -7, t1 = 101, n = 27, k = 1.3, from = 0.15, caught = 10.5 } = {}) {
  const [light, middle, deep] = GOLD.dark;
  const rad = Math.PI / 180;
  const step = ((t1 - t0) * rad) / n;
  const q = 1 / (1 + (step * k) / 2); // each row of knots stands half a mesh nearer to the hand
  const rows = Math.ceil(Math.log(from) / Math.log(q));
  /** u runs along the hem, r from the hand (0) to the hem (1) */
  const at = (u, r) => {
    const t = t0 * rad + u * step;
    const v = (u * 23) / n;
    const e = 1 / Math.hypot(Math.cos(t) / A, Math.sin(t) / B);
    const billow = 1 + r * r * (0.05 * Math.sin(v * 0.62 + 0.4) + 0.028 * Math.sin(v * 1.37 + 2.2));
    return [ax - e * r * billow * Math.cos(t), ay + e * r * billow * Math.sin(t)];
  };
  const R = (j) => q ** (rows - j);
  const inside = ([x, y]) => x > -30 && x < W + 25 && y > -25 && y < H + 30;
  // two families of strands, leaning left and right, that cross at every knot
  let strands = '';
  const s = rel();
  const knots = [];
  for (const lean of [1, -1]) {
    for (let i = -Math.ceil(rows / 2) - 1; i <= n + Math.ceil(rows / 2) + 1; i++) {
      let open = false;
      for (let j = 0; j < rows; j++) {
        const u = i + (lean * (j - rows)) / 2;
        const [a, b] = [at(u, R(j)), at(u + lean / 2, R(j + 1))];
        if (u < -0.6 || u > n + 0.6 || (!inside(a) && !inside(b))) { open = false; continue; }
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        strands += (open ? '' : s.M(a)) + s.Q([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + len * 0.07], b);
        open = true;
        if (lean > 0 && R(j + 1) > 0.3 && j + 1 < rows && inside(b)) knots.push([b, R(j + 1)]);
      }
    }
  }
  const dots = (list) => { const d = rel(); return list.map(([a]) => d.dot(a)).join(''); };
  // the hem hangs in small bows from weight to weight
  let hem = '', bows = '';
  const [h, o] = [rel(), rel()];
  const weights = [];
  for (let i = 0; i <= n; i++) {
    const a = at(i, 1);
    if (inside(a)) weights.push([a, i % 5 === 2 ? 'a' : 'b']);
    if (i === n || (!inside(a) && !inside(at(i + 1, 1)))) continue;
    hem += h.M(a) + h.C(at(i + 0.3, 1.03), at(i + 0.7, 1.03), at(i + 1, 1));
    bows += o.M(at(i, 1.012)) + o.C(at(i + 0.3, 1.052), at(i + 0.7, 1.052), at(i + 1, 1.012));
    const mid = at(i + 0.5, 1.042);
    if (inside(mid)) weights.push([mid, 'c']);
  }
  const bead = ([[x, y], size]) => `<use href='#${size}' transform='translate(${f(x)} ${f(y)})${size === 'c' ? '' : `rotate(${Math.round(Math.atan2(y - ay, x - ax) / rad - 90)})`}'/>`;
  const paint =
    `<radialGradient id='g' gradientUnits='userSpaceOnUse' cx='${ax}' cy='${ay}' r='${A}'>` +
    [[0, deep, 0], [0.2, deep, 0.25], [0.42, middle, 0.5], [0.68, middle, 0.8], [0.85, light, 0.95], [1, middle, 1]].map(([at, c, a]) => `<stop offset='${at}' stop-color='${c}' stop-opacity='${a}'/>`).join('') +
    '</radialGradient>';
  const defs =
    `<g id='a'><circle cy='8' r='7.4'/><circle cy='8' r='4.700' stroke-width='1.500' stroke-linecap='round' stroke-dasharray='0 2.953'/><circle cy='8' r='1.500' fill='${light}' stroke='none'/><path d='M0 15.500V18M-2.200 22C-2.200 19.700 0 18 0 18C0 18 2.200 19.700 2.200 22A2.200 2.200 0 0 1-2.200 22Z'/></g>` +
    `<g id='b'><circle cy='3.700' r='3.200'/><circle cy='3.700' r='1.100' fill='${light}' stroke='none'/></g>` +
    `<circle id='c' r='1.700' fill='${light}' stroke='none'/>`;
  // what the net has caught
  const [cx, cy] = at(caught, R(rows - 2));
  const lobes = Array.from({ length: 8 }, (_, i) => `<path d='M0-3.400C3-5.500 3-9 0-11.200C-3-9-3-5.500 0-3.400Z' transform='rotate(${45 * i})'/>`).join('');
  const found = `<g transform='translate(${f(cx)} ${f(cy)})' stroke='${light}' stroke-width='1'><circle r='13.500' fill='${middle}' fill-opacity='.18'/>${lobes}<circle r='1.800' fill='${light}' stroke='none'/></g>`;
  const [near, far] = [knots.filter(([, r]) => r > 0.6), knots.filter(([, r]) => r <= 0.6)];
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}'><defs>${paint}${defs}</defs><g fill='none' stroke='url(#g)'><path d='${strands}'/><g stroke-linecap='round'><path d='${dots(near)}' stroke-width='2.800'/><path d='${dots(far)}' stroke-width='2'/></g><path d='${hem}' stroke-width='1.300'/><path d='${bows}' stroke-width='.8'/><g stroke='${middle}'>${weights.map(bead).join('')}</g>${found}</g></svg>`.replace(/(\.\d)00\b/g, '$1');
}

/* ------------------------------------------------------------------ site index */

const p = ([x, y]) => `${f(x)} ${f(y)}`;
/** The site index: one great roundel, and from it a band of lines which leave it one by one, each for a roundel
 *  or a bead of its own, ever smaller */
function branches() {
  const [, middle] = GOLD.ivory;
  const [cx, cy, R] = [930, 92, 134]; // the great roundel
  const band = [[955, 105], [770, 306], [480, 330], [70, 284]];
  const gap = 3.7; // from line to line
  const [above, below] = [20, 9];
  const step = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
  /** A place in the band and the direction there; `off` counts upwards from its middle */
  const along = (t, off) => {
    const [a, b] = [bezier(band, t - 1e-3), bezier(band, t + 1e-3)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { at: step(bezier(band, t), [-dir[1], dir[0]], off), dir };
  };
  let lines = '';
  const ends = [];
  const way = (i, side) => {
    const count = side > 0 ? above : below;
    const u = i / (count - 1); // from the outermost, which leaves first, to the innermost
    const leaves = side > 0 ? 0.2 + 0.76 * u ** 0.88 : 0.36 + 0.58 * u;
    const off = side * (count - i - 0.5) * gap;
    let begins = 0;
    while (Math.hypot(along(begins, off).at[0] - cx, along(begins, off).at[1] - cy) < R) begins += 0.002;
    const parts = 4;
    let from = along(begins, off);
    lines += `M${p(from.at)}`;
    for (let j = 1; j <= parts; j++) {
      const to = along(begins + ((leaves - begins) * j) / parts, off);
      const third = Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]) / 3;
      lines += `C${p(step(from.at, from.dir, third))} ${p(step(to.at, to.dir, -third))} ${p(to.at)}`;
      from = to;
    }
    // it ends under a long arc that falls to the left, or, every other one, half way up to it
    const { at: [x, y], dir } = from;
    const short = i % 2;
    const size = side > 0 ? (short ? 0.52 : 1) * (25 - 17.5 * u) : 4.4 - 2 * u;
    const ex = x - (side > 0 ? 102 - 30 * u - short * 2 : 58 - 12 * u + short * 14);
    const top = 34 + 196 * (1 - Math.max(0, ex) / 700) ** 1.15 + 9 * Math.sin(i * 1.9) + 2 * size;
    const ey = side > 0 ? (short ? y - (y - top) * 0.56 : top) : y + (short ? 20 : 33) - 9 * u;
    const reach = Math.hypot(ex - x, ey - y);
    const rise = Math.abs(ey - y);
    lines += `C${p(step([x, y], dir, reach * 0.6))} ${p([ex + reach * 0.03, ey + side * rise * (side > 0 ? 0.5 : 0.9)])} ${p([ex, ey])}`;
    ends.push([ex, ey - side * size, size]);
  };
  for (let i = 0; i < above; i++) way(i, 1);
  for (let i = 0; i < below; i++) way(i, -1);

  const petals = (n, d) => Array.from({ length: n }, (_, i) => `<path d='${d}' transform='rotate(${(360 * i) / n})'/>`).join('');
  const signs = [
    petals(8, 'M0-3C3-5 3-9 0-11.500C-3-9-3-5 0-3Z'),
    petals(4, 'M0-1.500C4.500-4.500 4-9.500 0-12C-4-9.500-4.500-4.500 0-1.500Z'),
    "<path d='M0-11.500L11.500 0L0 11.500L-11.500 0Z'/><path d='M8.100-8.100V8.100H-8.100V-8.100Z'/><circle r='3.500'/>",
    petals(8, 'M0 0C5-1 9-5 8.500-9'),
  ];
  const wash = `fill='${middle}' fill-opacity='.13'`;
  const solid = `fill='${middle}' stroke='none'`;
  let n = 0;
  const seal = ([x, y, r]) => {
    if (r < 5) return `<circle cx='${f(x)}' cy='${f(y)}' r='${f(Math.max(1.7, r * 0.7))}' ${solid}/>`;
    const inside = r < 10.5 ? `<circle r='${f(r * 0.32)}' ${solid}/>` : `<circle r='${f(r - 3)}' stroke-width='.8'/><use href='#s${n++ % 4}' transform='scale(${(r / 17.5).toFixed(2)})' stroke-width='${f(16.6 / r)}'/>`;
    return `<g transform='translate(${f(x)} ${f(y)})'><circle r='${f(r)}' ${wash}/>${inside}</g>`;
  };
  const great =
    `<g transform='translate(${cx} ${cy})'><circle r='${R}' ${wash} stroke-width='1.400'/><circle r='129' stroke-width='.8'/>${beads(122, 92, 3)}<circle r='115.500' stroke-width='.8'/><g stroke-width='1'>${wires(6, 5, 86, 1, 24)}</g>` +
    `<circle r='82' stroke-width='.8'/><circle r='78'/>${beads(71.5, 54, 3)}<circle r='65' stroke-width='.8'/>${turned(16, 'q')}${turned(16, 'r', 11.25)}<circle r='17'/>${beads(11.5, 12, 2.4)}<circle r='4.500' ${solid}/></g>`;
  const defs = `<defs>${gold('g', 'ivory', 120)}${heart('w')}${signs.map((s, i) => `<g id='s${i}'>${s}</g>`).join('')}<path id='q' d='M0-20C9-30 9-46 0-62C-9-46-9-30 0-20Z'/><path id='r' d='M0-40C4-46 4-54 0-61C-4-54-4-46 0-40Z' stroke-width='.8'/></defs>`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 960 380'>${defs}<g fill='none' stroke='url(#g)' stroke-width='1.100'><path d='${lines}'/>${ends.map(seal).join('')}${great}</g></svg>`.replace(/(\.\d)00\b/g, '$1');
}

/* ------------------------------------------------------------------ page not found */

/** The labyrinth of seven rings, known since antiquity: it has no forks and no dead ends. The one way in, however
 *  far it winds, arrives in the middle. */
function labyrinth() {
  const [light, middle] = GOLD.dark;
  const w = 36; // from way to way
  const half = w / 2 - 1.7; // from the middle of the way to its edge
  const ring = (k) => 90 + (7.5 - k) * w; // 1 is the outermost, 7 the innermost, and 8 runs round the middle
  const pieces = []; // the way, as parts of circles: [centre, radius, from, to], in degrees
  let course = -1; // 1 clockwise, -1 the other way
  // it comes in from the left, and bends into the third ring
  const q = 24;
  const door = -Math.sqrt((ring(3) + q) ** 2 - q * q);
  let place = 180 - (Math.atan2(q, -door) * 180) / Math.PI;
  pieces.push([[door, q], q, -90, place - 180]);
  /** Round a ring, and back `gap` degrees before the way in */
  const round = (k, gap) => {
    const end = course * (180 - gap);
    pieces.push([[0, 0], ring(k), place, end]);
    place = end;
  };
  /** In half a circle to another ring, which is walked the other way */
  const turn = (a, b) => {
    const outward = ring(b) > ring(a);
    const start = outward ? place + 180 : place;
    pieces.push([at((ring(a) + ring(b)) / 2, place), Math.abs(ring(a) - ring(b)) / 2, start, start + (outward ? -180 : 180) * course]);
    course = -course;
  };
  const order = [[3, 19.5], [2, 10.5], [1, 19.5], [4, 31], [7, 28], [6, 31], [5, 28]];
  order.forEach(([k, gap], i) => {
    round(k, gap);
    turn(k, (order[i + 1] || [8])[0]);
  });
  const last = place + 292 * course;
  pieces.push([[0, 0], ring(8), place, last]);

  /** A line along the way, `beside` its middle */
  const trace = (beside, more = []) =>
    `M-620 ${f(-beside)}L${p([door, -beside])}` +
    [...pieces, ...more]
      .map(([c, r, from, to]) => {
        const radius = f(r + beside * Math.sign(to - from));
        return `A${radius} ${radius} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${p(at(+radius, to, ...c))}`;
      })
      .join('');
  const thread = trace(0, [[at(ring(8) / 2, last), ring(8) / 2, last, last + 100 * course]]); // on to the flower
  const petals = Array.from({ length: 12 }, (_, i) => `<path d='M0-13C6-20 6-30 0-39C-6-30-6-20 0-13Z' transform='rotate(${30 * i})'/>`).join('');
  const fade = `<linearGradient id='f'><stop stop-color='#fff' stop-opacity='0'/><stop offset='.27' stop-color='#fff'/></linearGradient><mask id='m' maskUnits='userSpaceOnUse' x='-620' y='-350' width='964' height='700'><path d='M-620-350H344V350H-620Z' fill='url(#f)'/></mask>`;
  return svg(
    [-620, -350, 964, 700],
    `<defs>${gold('g', 'dark', 150)}${fade}</defs><g fill='none' stroke='url(#g)' stroke-width='1.3' mask='url(#m)'><path d='${trace(half)}'/><path d='${trace(-half)}'/>` +
      `<path d='${thread}' stroke='${middle}' stroke-width='2.6' stroke-linecap='round' stroke-dasharray='0 12' opacity='.7'/><g stroke='${light}' stroke-width='1.2'>${petals}<circle r='9'/><circle r='3.5' fill='${light}' stroke='none'/></g></g>`,
  );
}

export const variables = { 'orn-hem': hem(), 'orn-name-arch': nameArch() };
export const files = { 'search-net': net(), 'index-branches': branches(), labyrinth: labyrinth() };
