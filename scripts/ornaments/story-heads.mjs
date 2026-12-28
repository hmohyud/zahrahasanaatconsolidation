/**
 * The gold behind the title of a story without a photo (lib/ornament.ts: GROWN; styles/looks/headers.css: .page-hero--vine).
 * It is always the vine of the stories, in smaller and smaller coils towards the words. But each time it comes out of
 * something else, or bears something else, and that says what the story is about:
 *
 *   vine      as it is (headers.mjs): someone's own way
 *   planted   it grows out of a jar on the ground: a loan, a trade, a beginning
 *   written   a reed pen writes it: learning
 *   housed    it climbs up beside a doorway with the light on: a home, a hand in need
 *   flowering chamomile in its coils: medicine, the camps
 *   entwined  two vines, each with leaves of its own, wound round each other: gatherings of faiths, serving together
 *   bearing   it hangs in from above, heavy with grapes: food
 */
import { f, svg } from './tools.mjs';
import { add, at, deg, mix, spline, heading, stem, draw, moved, wire, sheen, split, winding, leaf, tendril, keel, shift, piece, poly, LEAFGREEN } from './headers.mjs';

const FAR = '#164b3c', NEAR = '#205f4d', DEEP = '#103a2e';
const BOX = [0, 0, 440, 365];
const back = (segments) => [...segments].reverse().map((c) => [...c].reverse());
const range = (n) => Array.from({ length: n }, (_, i) => i);
const turn = (p, t) => heading(p, t) / deg;
const rope = (pts, n = 10) => { const p = spline(pts); return through(p, 0, 1, n); };
function through(p, a, b, n) {
  const slope = (t) => { const e = (b - a) * 1e-4; const [u, v] = [p(t - e), p(t + e)]; return [(v[0] - u[0]) / (2 * e), (v[1] - u[1]) / (2 * e)]; };
  const s = (b - a) / n;
  return range(n).map((i) => { const [x, y] = [a + i * s, a + (i + 1) * s]; return [p(x), add(p(x), slope(x), s / 3), add(p(y), slope(y), -s / 3), p(y)]; });
}
/** One sheet: everything in one gold, a little heavier where it is shown small, on a phone */
const sheet = (body, [x1, y1, x2, y2] = [0, 80, 400, 365], defs = '') =>
  svg(BOX, `<style>.f{fill:none;stroke-width:.7}.s{fill:url(#g);stroke:none}@media(max-width:300px){.m{stroke-width:2.2}.f{stroke-width:1}}</style><defs>${sheen('g', x1, y1, x2, y2)}${defs}</defs><g class='m' fill='${LEAFGREEN}' stroke='url(#g)' stroke-width='1.3' stroke-linejoin='round' stroke-linecap='round'>${body}</g>`);

/** A vine: its stem, a coil in each circle with a leaf or `heart` in the middle, and the leaves on its outer side:
 *  `outer` [which stretch, how far along it, side, spread, size] (stretch -1 is the root) */
function vine({ root, circles, first, start, outer, heart, thick = [3.1, 0.8], rings = 3 }) {
  const { line, turns, ends } = winding(root, circles, first, start);
  const width = (t) => mix(thick[0], thick[1], t);
  const behind = [], front = [];
  const on = (p, t, side, spread, size, fill) => split(p(t), turn(p, t) + side * spread, size, side, fill);
  const place = (i, u) => (i < 0 ? ends[0] * u : mix(ends[i], ends[i + 1], u));
  for (const [i, u, side, spread, size] of outer) behind.push(on(line, place(i, u), side, spread, size, FAR));
  turns.forEach(({ r, hand, coil }, i) => {
    const s = r / 98;
    const w = width(ends[i + 1]);
    if (r <= 14) return front.push(on(line, 0.995, hand, 8, 2 * r, NEAR));
    const own = heart && heart({ i, r, hand, coil, s });
    if (r > 30 && !own?.bare) front.push(on(coil, 0.2, hand, 34, 66 * s, NEAR), on(coil, 0.56, -hand, 30, 60 * s, FAR));
    if (!own) front.push(on(coil, 0.6, hand, 30, 58 * s, NEAR));
    front.push(`<path d='${draw([stem(coil, 0, 1, (t) => w * mix(0.85, 0.4, t), r > 30 ? 9 : 6)])}'/>`, own ? own.body : split(coil(0.985), turn(coil, 0.985) - hand * 10, 112 * s, hand, NEAR, 138));
  });
  const stalk = `<path d='${draw([stem(line, 0, 0.9999, width, 34)])}'/>`;
  const bound = turns.slice(0, rings).map((_, i) => { const t = ends[i + 1]; const [x, y] = line(t); const w = width(t); return `<rect x='-3' y='${f(-w - 2.2)}' width='6' height='${f(2 * w + 4.4)}' rx='1.6' transform='translate(${f(x)} ${f(y)})rotate(${f(turn(line, t))})'/>`; }).join('');
  return behind.join('') + front.join('') + stalk + bound;
}

/* ------------------------------------------------------------------ planted */

/** A jar of glazed earthenware: its outline right and left of its middle, and its bands, which bend with it */
function jar(x, foot, k) {
  const prof = spline([[25, 0], [27, 8], [22, 13], [34, 34], [52, 66], [55, 92], [42, 116], [27, 128], [24, 142], [31, 152]]);
  const at0 = (t, s) => { const [a, b] = prof(t); return [x + s * a * k, foot - b * k]; };
  const wide = (h) => { let [lo, hi] = [0, 1]; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (prof(m)[1] < h) lo = m; else hi = m; } return prof(lo)[0]; };
  const dip = 0.17;
  const hoop = (h) => { const w = wide(h) * k; return `M${f(x - w)} ${f(foot - h * k)}a${f(w)} ${f(w * dip)} 0 0 0 ${f(2 * w)} 0`; };
  const side = (s) => through((t) => at0(t, s), 0, 1, 12);
  const w0 = 25 * k, w1 = 31 * k, top = foot - 152 * k;
  const curveTo = (s) => { const d = draw([piece(s)]).replace(/^M[^c]*/, ''); return d; };
  const body = `M${f(x - w0)} ${f(foot)}${curveTo(side(-1))}a${f(w1)} ${f(w1 * dip)} 0 0 0 ${f(2 * w1)} 0${curveTo(back(side(1)))}a${f(w0)} ${f(w0 * dip)} 0 0 1 ${f(-2 * w0)} 0z`;
  // on its shoulder a row of upright leaves, between two pairs of lines
  const petals = range(9).map((i) => { const a = (-80 + 20 * i) * deg; const p = (h, d = 0) => { const w = wide(h); const c = a + d; return [x + Math.sin(c) * w * k, foot - h * k + Math.cos(c) * w * dip * k]; };
    const d = 0.155; const [l, r, t] = [p(62, -d), p(62, d), p(92)]; const [l2, r2] = [p(80, -d * 1.12), p(80, d * 1.12)];
    return `M${l.map(f).join(' ')}Q${l2.map(f).join(' ')} ${t.map(f).join(' ')}Q${r2.map(f).join(' ')} ${r.map(f).join(' ')}M${p(65).map(f).join(' ')}L${p(82).map(f).join(' ')}`; }).join('');
  const ear = (s) => { const a = [x + s * 29 * k, foot - 141 * k]; const b = [x + s * 50 * k, foot - 105 * k]; const o = 26 * k * s; return `<path d='M${a.map(f).join(' ')}C${f(a[0] + o)} ${f(a[1] - 8 * k)} ${f(b[0] + o * 0.9)} ${f(b[1] - 14 * k)} ${b.map(f).join(' ')}L${f(b[0] - s * 5 * k)} ${f(b[1] - 7 * k)}C${f(b[0] + o * 0.45)} ${f(b[1] - 18 * k)} ${f(a[0] + o * 0.6)} ${f(a[1] + 1 * k)} ${f(a[0] - s * 1 * k)} ${f(a[1] + 7 * k)}z'/>`; };
  const mouth = `<ellipse cx='${f(x)}' cy='${f(top)}' rx='${f(w1)}' ry='${f(w1 * dip)}' fill='${DEEP}'/>`;
  const hoops = [54, 58, 97, 101].map((h) => hoop(h)).join('');
  const thin = [18, 22, 128, 131].map((h) => hoop(h)).join('');
  const drops = range(8).map((i) => { const a = (-70 + 20 * i) * deg; const h = 44; const w = wide(h); const [px, py] = [x + Math.sin(a) * w * k, foot - h * k + Math.cos(a) * w * dip * k]; return `<circle class='s' cx='${f(px)}' cy='${f(py)}' r='${f(2.1 * k * Math.max(0.5, Math.cos(a)))}'/>`; }).join('');
  return { behind: ear(-1) + ear(1) + mouth, front: `<path d='${body}' fill='${NEAR}'/><path d='${hoops}' fill='none'/><path class='f' d='${thin}${petals}'/>${drops}` };
}
function planted() {
  const [x, foot, k] = [92, 352, 1.02];
  const { behind, front } = jar(x, foot, k);
  const ground = `<path class='f' d='M-6 ${foot + 2.5}H440M-6 ${foot + 6}H330'/>`;
  const grown = vine({
    root: [[90, 214], [88, 196], [84, 172]],
    circles: [[164, 128, 86], [286, 189, 50.4], [345.5, 251, 35.5], [364, 303, 19.7], [390.5, 322, 13]],
    first: 1, start: 158,
    outer: [[-1, 0.62, -1, 40, 52], [0, 0.12, -1, 34, 64], [0, 0.36, -1, 34, 55], [0, 0.6, -1, 32, 58], [0, 0.82, -1, 34, 44], [1, 0.3, 1, 34, 42], [1, 0.66, 1, 34, 36], [2, 0.4, -1, 34, 30], [3, 0.45, 1, 34, 18]],
  });
  // a second shoot, still short, on the jar's other side
  const p = spline([[80, 214], [66, 186], [40, 172], [18, 184], [14, 206]]);
  const shoot = split(p(0.42), turn(p, 0.42) + 44, 44, 1, FAR) + split(p(0.62), turn(p, 0.62) - 40, 34, -1, FAR) + `<path d='${draw([stem(p, 0, 1, (t) => mix(2, 0.8, t), 8)])}'/>` + split(p(0.99), turn(p, 0.99), 46, -1, NEAR, 110);
  return sheet(ground + behind + shoot + grown + front, [0, 40, 400, 365]);
}

/* ------------------------------------------------------------------ written */

/** A reed pen from its nib at n to where it goes out of the picture, r thick */
function reed(n, to, r) {
  const L = Math.hypot(to[0] - n[0], to[1] - n[1]);
  const a = Math.atan2(to[1] - n[1], to[0] - n[0]) / deg;
  const cut = 62, knots = [150, 156, 288, 294];
  const ring = (d, o = 0) => `M${f(d)} ${f(-r)}q${f(4)} ${f(r)} 0 ${f(2 * r)}`;
  return `<g transform='translate(${n.map(f).join(' ')})rotate(${f(a)})'>` +
    `<path d='M0 -1.6C16 -2.6 34 ${f(-r * 0.62)} 52 ${f(-r * 0.86)}C58 ${f(-r)} 64 ${f(-r)} 70 ${f(-r)}H${f(L)}V${f(r)}H40C26 ${f(r * 0.9)} 12 4.4 1.6 1.8z' fill='${NEAR}'/>` +
    `<path d='M8 -1.4C24 -1.6 44 ${f(-r * 0.55)} ${cut + 14} ${f(-r * 0.52)}C${cut + 4} ${f(-r * 0.1)} ${cut + 4} ${f(r * 0.3)} ${cut - 6} ${f(r * 0.5)}C40 ${f(r * 0.44)} 20 2.4 8 1z' fill='${DEEP}'/>` +
    `<path class='f' d='M0 0H40M${cut + 24} ${f(r * 0.5)}H${f(L)}M${cut + 40} ${f(r * 0.72)}H${f(L)}'/><path d='${knots.filter((d) => d < L - 4).map((d) => ring(d)).join('')}' fill='none'/><path class='f' d='${[102, 106, 220, 224].map((d) => ring(d)).join('')}'/></g>`;
}
function written() {
  const nib = [112, 296];
  const pen = reed(nib, [-24, -26], 11.5);
  const grown = vine({
    root: [nib, [132, 302.5]],
    circles: [[201, 240, 88], [317, 293, 39.5], [371, 315.5, 19], [399.5, 326, 11]],
    first: -1, start: 122,
    outer: [[0, 0.1, 1, 24, 30], [0, 0.42, 1, 34, 58], [0, 0.66, 1, 32, 46], [0, 0.82, 1, 34, 44], [1, 0.36, -1, 34, 34], [1, 0.72, -1, 34, 28], [2, 0.45, 1, 34, 19]],
    thick: [2.6, 0.8],
  });
  // what it has written so far, on ruled lines
  const rules = `<path class='f' d='M-6 345H440' stroke-opacity='.8'/>`;
  const q = spline([nib, [98, 312], [66, 328], [34, 320], [20, 296], [36, 278], [56, 288]]);
  const before = split(q(0.3), turn(q, 0.3) + 40, 40, 1, FAR) + split(q(0.52), turn(q, 0.52) - 40, 44, -1, FAR) + `<path d='${draw([stem(q, 0, 1, (t) => mix(2.4, 0.9, t), 10)])}'/>` + split(q(0.99), turn(q, 0.99), 30, 1, NEAR, 120);
  return sheet(rules + before + grown + pen, [0, 40, 400, 365]);
}

/* ------------------------------------------------------------------ housed */

function housed() {
  const [x, w, h, y, foot] = [66, 70, 92, 196, 354];
  const arch = (d, lift = 0) => { const [W, H] = [w + d, h + d * 1.25]; const up = back(shift(keel(W, H), x, y, 1)); const l = shift(keel(W, H), x, y, -1); return `M${f(x - W)} ${foot}V${y}${draw([piece(l)]).replace(/^M[^c]*/, '')}${draw([piece(up)]).replace(/^M[^c]*/, '')}V${foot}`; };
  // the shell in its head
  const rim = (u) => { const segs = keel(w - 7, h - 9); const s = Math.abs(u) * 2; const i = Math.min(1, Math.floor(s)); const [a, b, c, d] = segs[1 - i] ? back(shift(segs, 0, 0))[i] : segs[0]; const t = s - i, v = 1 - t; const p = [0, 1].map((k) => v ** 3 * a[k] + 3 * v * v * t * b[k] + 3 * v * t * t * c[k] + t ** 3 * d[k]); return [x + Math.sign(u || 1) * p[0], y + p[1]]; };
  const us = range(15).map((i) => -1 + i / 7);
  const ribs = us.slice(1, -1).map((u) => { const [a, b] = rim(u); const d = Math.atan2(b - y, a - x); return `M${f(x + 15 * Math.cos(d))} ${f(y + 15 * Math.sin(d))}L${f(a)} ${f(b)}`; }).join('');
  const lobes = us.slice(1).map((u, i) => { const [p, q] = [rim(us[i]), rim(u)]; const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; const d = Math.atan2(m[1] - y, m[0] - x); return `M${p.map(f).join(' ')}Q${f(m[0] + 9 * Math.cos(d))} ${f(m[1] + 9 * Math.sin(d))} ${q.map(f).join(' ')}`; }).join('');
  const inner = w - 13;
  const lamp = `<path class='f' d='M${x} ${y}V214M${x} 214L${x - 11} 233M${x} 214L${x + 11} 233'/><path d='M${x - 13} 231Q${x - 9} 242 ${x - 5} 247Q${x - 18} 252 ${x - 17} 264Q${x - 15} 277 ${x - 5} 280L${x - 8} 287H${x + 8}L${x + 5} 280Q${x + 15} 277 ${x + 17} 264Q${x + 18} 252 ${x + 5} 247Q${x + 9} 242 ${x + 13} 231Q${x} 235 ${x - 13} 231z' fill='${NEAR}'/><path class='f' d='M${x - 5} 247Q${x} 249 ${x + 5} 247M${x - 17} 261Q${x} 267 ${x + 17} 261M${x - 16} 268Q${x} 274 ${x + 16} 268'/>`;
  const door = `<path d='${arch(16)}' fill='${FAR}'/><path d='${arch(8)}' fill='none' class='f'/><path d='${arch(0)}' fill='${DEEP}'/>` +
    `<path d='M${x - inner} ${foot}V${y}H${x + inner}V${foot}z' fill='url(#l)'/><path class='f' d='${ribs}'/><path d='M${x - 15} ${y}a15 15 0 0 1 30 0${lobes}M${x - w} ${y}H${x + w}M${x - w} ${y + 6}H${x + w}' fill='none'/>` +
    `<path class='f' d='M${x - inner} ${y + 6}V${foot}M${x + inner} ${y + 6}V${foot}'/>${lamp}`;
  const step = `<path d='M-6 ${foot}H${x + w + 30}V${foot + 6}H440' fill='none'/>`;
  const grown = vine({
    root: [[174, 368], [170, 330], [166, 290]],
    circles: [[240, 224, 78], [344.5, 283.5, 42.2], [395, 319, 19.6], [420, 333, 9]],
    first: 1, start: 160,
    outer: [[-1, 0.36, -1, 40, 40], [-1, 0.75, 1, 42, 40], [0, 0.14, -1, 34, 58], [0, 0.36, -1, 34, 62], [0, 0.6, -1, 32, 54], [0, 0.82, -1, 34, 40], [1, 0.34, 1, 34, 36], [1, 0.72, 1, 34, 30], [2, 0.45, -1, 34, 18]],
  });
  // a branch goes up over the arch
  const p = spline([[166, 292], [160, 236], [150, 176], [116, 122], [66, 84], [20, 62], [-14, 60]]);
  const leaves = [[0.3, -1, 46], [0.4, 1, 48], [0.52, -1, 42], [0.62, 1, 50], [0.74, -1, 40], [0.84, 1, 44]].map(([t, s, z]) => split(p(t), turn(p, t) + s * 40, z, s, FAR)).join('');
  const over = leaves + `<path d='${draw([stem(p, 0.05, 1, (t) => mix(2.4, 1.4, t), 12)])}'/>`;
  return sheet(door + step + over + grown, [0, 60, 420, 365], `<radialGradient id='l' gradientUnits='userSpaceOnUse' cx='${x}' cy='258' r='104'><stop offset='0' stop-color='#fbeecb' stop-opacity='.62'/><stop offset='.4' stop-color='#cfae58' stop-opacity='.3'/><stop offset='1' stop-color='#cfae58' stop-opacity='.04'/></radialGradient>`);
}

/* ------------------------------------------------------------------ flowering */

/** Chamomile seen from above: two rows of narrow petals round a head of fine grains */
function daisy(x, y, r, n = 17, from = 0, tilt = 1) {
  const petal = (a, k, wide, fill) => { const [bx, by] = [r * 0.3, 0]; const w = r * wide; const L = r * k; return `<path transform='rotate(${f(a)})' d='M${f(bx)} ${f(-w * 0.45)}C${f(L * 0.55)} ${f(-w * 1.15)} ${f(L * 0.92)} ${f(-w)} ${f(L)} ${f(-w * 0.28)}Q${f(L * 0.95)} 0 ${f(L)} ${f(w * 0.28)}C${f(L * 0.92)} ${f(w)} ${f(L * 0.55)} ${f(w * 1.15)} ${f(bx)} ${f(w * 0.45)}z' fill='${fill}'/>`; };
  const s = 360 / n;
  const rows = r > 20 ? range(n).map((i) => petal(from + s * (i + 0.5), 1, 0.17, FAR)).join('') : '';
  const front = range(n).map((i) => petal(from + s * i, r > 20 ? 0.93 : 1, 0.17, NEAR)).join('') + (r > 30 ? range(n).map((i) => `<path class='f' d='M${f(r * 0.4)} 0H${f(r * 0.78)}' transform='rotate(${f(from + s * i)})'/>`).join('') : '');
  // the head: grains along a spiral, as they stand in nature
  const seeds = Math.round(r > 30 ? 46 : r > 20 ? 26 : 9);
  const g = range(seeds).map((i) => { const q = at(r * 0.27 * Math.sqrt((i + 0.5) / seeds), i * 137.508); return `<circle cx='${f(q[0])}' cy='${f(q[1])}' r='${f(r > 30 ? 1.25 : r > 20 ? 1.1 : 0.9)}'/>`; }).join('');
  return `<g transform='translate(${f(x)} ${f(y)})${tilt !== 1 ? `scale(1 ${tilt})` : ''}'>${rows}${front}<circle r='${f(r * 0.33)}'/><g class='s'>${g}</g></g>`;
}
/** Its leaf is cut as fine as a feather */
function feather(from, dir, size, bend) {
  const p = (t) => { const a = (dir + bend * t * 0.5) * deg; return add(from, [Math.cos(a), Math.sin(a)], size * t); };
  const ribs = range(6).flatMap((i) => { const t = 0.22 + 0.125 * i; const l = size * 0.4 * (1 - 0.72 * Math.abs(t - 0.42) ** 0.9); return [1, -1].map((s) => { const a = turn(p, t) + s * 42; const q = p(t + (s > 0 ? 0 : 0.05)); return through(moved(wire(l, 0.1), q[0], q[1], 1, a, 1), 0, 1, 2); }); });
  return `<path d='${draw([through(p, 0, 1, 4), ...ribs])}' fill='none'/>`;
}
function flowering() {
  const { line, ends } = winding([[74, 380], [70, 340], [58, 300]], [[126, 212, 98], [259, 281, 52], [338, 313.5, 33.4], [388, 330, 19]], 1, 150);
  const grown = vine({
    root: [[74, 380], [70, 340], [58, 300]],
    circles: [[126, 212, 98], [259, 281, 52], [338, 313.5, 33.4], [388, 330, 19]],
    first: 1, start: 150, outer: [], rings: 0, thick: [2.6, 0.7],
    heart: ({ r, hand, coil }) => {
      const [x, y] = [coil(1)[0], coil(1)[1]];
      const c = add([x, y], [0, 0]);
      const mid = [0, 1].map((k) => (coil(1)[k] + coil(0.5)[k]) / 2); void mid;
      const k = r / 98;
      const fs = r > 30 ? [[0.16, 1, 52], [0.34, -1, 46], [0.5, 1, 44], [0.66, -1, 36]].map(([t, s, z]) => feather(coil(t), turn(coil, t) + s * hand * 46, z * Math.max(k, 0.55), s * hand * 40)).join('') : '';
      return { bare: true, body: fs + daisy(c[0] - 0, c[1], 46 * Math.max(k, 0.3), r > 60 ? 16 : r > 40 ? 13 : 11, 8) };
    },
  });
  const place = (i, u) => (i < 0 ? ends[0] * u : mix(ends[i], ends[i + 1], u));
  const out = [[-1, 0.4, -1, 56], [-1, 0.72, 1, 40], [0, 0.1, -1, 52], [0, 0.3, -1, 56], [0, 0.52, -1, 54], [0, 0.74, -1, 46], [1, 0.3, 1, 38], [1, 0.66, 1, 34], [2, 0.4, -1, 28]].map(([i, u, s, z]) => feather(line(place(i, u)), turn(line, place(i, u)) + s * 42, z, -s * 30)).join('');
  // three more, not all open, on stalks of their own
  const stalk = (t, pts) => { const p = spline([line(t), ...pts]); return [`<path d='${draw([stem(p, 0, 1, () => 1.1, 5)])}'/>`, p(1), turn(p, 1)]; };
  const [s1, p1] = stalk(place(0, 0.2), [[12, 110], [22, 70]]);
  const [s2, p2] = stalk(place(0, 0.62), [[214, 92], [236, 66]]);
  const [s3, p3] = stalk(place(1, 0.93), [[318, 226], [330, 200]]);
  return sheet(out + s1 + s2 + s3 + grown + daisy(p1[0], p1[1], 30, 15, 0, 0.94) + daisy(p2[0], p2[1], 22, 13, 5) + daisy(p3[0], p3[1], 14, 11, 0), [0, 40, 400, 365]);
}

/* ------------------------------------------------------------------ entwined */

/** Two curves that cross, woven: at every other crossing, counted along the first, the first is drawn over the second */
function crossings(p, q, n = 900) {
  const [P, Q] = [p, q].map((c) => range(n + 1).map((i) => c(i / n)));
  const out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const [a, b, c, d] = [P[i], P[i + 1], Q[j], Q[j + 1]];
    if (Math.abs(a[0] - c[0]) > 4 || Math.abs(a[1] - c[1]) > 4) continue;
    const side = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) out.push([i / n, j / n]);
  }
  return out;
}
const laid = (p, w, a, b, n) => `<path d='${draw([stem(p, a, b, w, n)])}'/>`;
/** a short piece of a stem laid over what is under it, its two ends open */
const over = (p, w, t, d) => { const edge = (v) => through((u) => { const a = heading(p, u); return add(p(u), [Math.sin(a), -Math.cos(a)], v * w(u)); }, t - d, t + d, 2); return `<path d='${draw([stem(p, t - d, t + d, (u) => w(u) + 1.6, 2)])}' stroke='none' fill='#16503f'/><path d='${draw([stem(p, t - d, t + d, w, 2)])}' stroke='none'/><path d='${draw([edge(1), edge(-1)])}' fill='none'/>`; };
function entwined() {
  // the first comes up at the left and closes a ring; its leaves are split
  const [ax, ay, ar] = [106, 206, 94];
  const root = spline([[52, 384], [46, 344], [30, 300], at(ar, 152, ax, ay)]);
  const ringA = (u) => { const q = 152 + 640 * u; const k = u < 0.42 ? 1 : 1 - 0.7 * ((u - 0.42) / 0.58) ** 0.92; return at(ar * k, q, ax, ay); };
  const one = (t) => (t < 0.14 ? root(t / 0.14) : ringA((t - 0.14) / 0.86));
  const wa = (t) => mix(3.3, 1.2, t);
  // the second comes up between them, closes its ring through the first one and goes on along the foot; its leaves are plain
  const B = { root: [[212, 386], [196, 346], [160, 292]], circles: [[226, 214, 75], [321.5, 285, 44], [376, 319, 20.2], [403, 332, 10]], first: 1, start: 163 };
  const { line: two, turns, ends } = winding(B.root, B.circles, B.first, B.start);
  const wb = (t) => mix(3, 0.8, t);
  const place = (i, u) => (i < 0 ? ends[0] * u : mix(ends[i], ends[i + 1], u));
  const behind = [], front = [];
  for (const [t, s, z] of [[0.07, -1, 50], [0.2, -1, 66], [0.265, -1, 70], [0.33, -1, 62]]) behind.push(split(one(t), turn(one, t) + s * 36, z, s, FAR));
  const pair = (p, t, s, z, fill) => leaf({ from: p(t), dir: turn(p, t) + s * 52, size: z, bend: -s * 34, wide: [0.19, 0.19], fill }) + leaf({ from: p(t + 0.006), dir: turn(p, t) + s * 14, size: z * 0.66, bend: -s * 20, wide: [0.19, 0.19], fill });
  for (const [i, u, s, z] of [[-1, 0.35, 1, 34], [0, 0.46, -1, 46], [0, 0.62, -1, 44], [0, 0.78, -1, 38], [0, 0.92, -1, 30], [1, 0.3, 1, 32], [1, 0.62, 1, 28], [2, 0.42, -1, 20]]) behind.push(pair(two, place(i, u), s, z, FAR));
  front.push(split(one(0.997), turn(one, 0.997) + 4, 86, 1, NEAR, 128));
  turns.forEach(({ r: rr, hand, coil }, i) => {
    if (rr < 12) return front.push(leaf({ from: two(0.995), dir: turn(two, 0.995), size: 17, bend: 40, wide: [0.2, 0.2], fill: NEAR }));
    const k = rr / 75; const w = wb(ends[i + 1]);
    const c = (t) => coil(t * 0.93);
    if (rr > 30) front.push(pair(c, 0.3, hand, 36 * k, NEAR), pair(c, 0.62, -hand, 30 * k, NEAR));
    front.push(`<path d='${draw([stem(c, 0, 1, (t) => w * mix(0.85, 0.4, t), 8)])}'/>`);
    const [x, y] = c(1); const d = turn(c, 1);
    front.push([-1, 1, 0].map((s) => leaf({ from: [x, y], dir: d + s * 38, size: (s ? 34 : 44) * Math.max(k, 0.4), bend: hand * 24 + s * 26, wide: [0.21, 0.21], fill: NEAR })).join(''));
  });
  const weave = crossings(one, two).sort((a, b) => a[0] - b[0]);
  const woven = weave.map(([s, t], i) => (i % 2 ? over(one, wa, s, 0.013) : over(two, wb, t, 0.016))).join('');
  const bound = [1, 2].map((i) => { const t = ends[i]; const [x, y] = two(t); const w = wb(t); return `<rect x='-3' y='${f(-w - 2.2)}' width='6' height='${f(2 * w + 4.4)}' rx='1.6' transform='translate(${f(x)} ${f(y)})rotate(${f(turn(two, t))})'/>`; }).join('');
  return sheet(behind.join('') + laid(two, wb, 0, 0.9999, 34) + laid(one, wa, 0, 1, 34) + woven + front.join('') + bound, [0, 80, 400, 365]);
}

/* ------------------------------------------------------------------ bearing */

/** A bunch of grapes: rows of globes, the nearest last, each with its light */
function bunch(x, y, r, rows, lean = 0) {
  const out = [];
  let i = 0;
  rows.forEach((n, k) => range(n).forEach((j) => {
    const px = x + (j - (n - 1) / 2) * r * 1.78 + (k % 2 ? 0.2 : -0.15) * r + lean * k * r;
    const py = y + r + k * r * 1.5 + Math.abs(j - (n - 1) / 2) * -r * 0.22;
    out.push([px, py, r * (0.98 - 0.02 * ((i++ * 7) % 5)), Math.abs(j - (n - 1) / 2)]);
  }));
  out.sort((a, b) => b[3] - a[3] || a[1] - b[1]);
  return out.map(([a, b, q]) => `<circle cx='${f(a)}' cy='${f(b)}' r='${f(q)}' fill='${NEAR}'/>${q > 5 ? `<path class='f' d='M${f(a - q * 0.62)} ${f(b - q * 0.1)}a${f(q * 0.64)} ${f(q * 0.64)} 0 0 1 ${f(q * 0.5)} ${f(-q * 0.52)}'/>` : ''}`).join('');
}
/** A vine leaf: five lobes, each with its rib */
function palm(x, y, size, dir, fill) {
  const lobes = [[0, 1, 0.19], [-48, 0.8, 0.2], [48, 0.8, 0.2], [-104, 0.52, 0.24], [104, 0.52, 0.24]];
  const [ox, oy] = [x, y];
  const pts = [];
  const seq = [[-104, 0.52], [-76, 0.4], [-48, 0.82], [-24, 0.5], [0, 1], [24, 0.5], [48, 0.82], [76, 0.4], [104, 0.52]];
  void lobes;
  const p = (a, k) => at(size * k, dir + a, ox, oy);
  let d = `M${p(180, 0.02).map(f).join(' ')}Q${p(-136, 0.36).map(f).join(' ')} ${p(-104, 0.56).map(f).join(' ')}`;
  for (let i = 1; i < seq.length; i += 2) { const [[a0], [a1, k1], [a2, k2]] = [seq[i - 1], seq[i], seq[i + 1]]; d += `Q${p(mix(a0, a1, 0.62), k1 * 1.42).map(f).join(' ')} ${p(a1, k1).map(f).join(' ')}Q${p(mix(a1, a2, 0.38), k1 * 1.5).map(f).join(' ')} ${p(a2, k2).map(f).join(' ')}`; }
  d += `Q${p(136, 0.36).map(f).join(' ')} ${p(180, 0.02).map(f).join(' ')}z`;
  void pts;
  const veins = [[0, 0.9], [-48, 0.72], [48, 0.72], [-104, 0.44], [104, 0.44]].map(([a, k]) => { const [s, e] = [p(0, 0.02), p(a, k)]; const side = [-1, 1].map((q) => { const m = [0, 1].map((c) => mix(s[c], e[c], 0.5)); const e2 = at(size * k * 0.24, dir + a + q * 38, m[0], m[1]); return `M${m.map(f).join(' ')}L${e2.map(f).join(' ')}`; }).join(''); return `M${s.map(f).join(' ')}L${e.map(f).join(' ')}${size > 40 ? side : ''}`; }).join('');
  return `<path d='${d}' fill='${fill}'/><path class='f' d='${veins}'/>`;
}
function bearing() {
  const main = spline([[-30, 40], [30, 30], [92, 52], [150, 40], [206, 20], [262, 30], [314, 34], [360, 22], [404, 26]]);
  const w = (t) => mix(4.2, 0.9, t);
  const parts = [];
  const stalk = (t, to, k = 1) => { const a = main(t); const p = spline([a, [mix(a[0], to[0], 0.5) + 6 * k, mix(a[1], to[1], 0.45)], to]); parts.push(`<path d='${draw([stem(p, 0, 1, () => 1.3 * k, 4)])}'/>`); };
  parts.push(palm(30, 96, 74, 118, FAR), palm(132, 86, 60, 74, FAR), palm(246, 62, 42, 100, FAR));
  stalk(0.115, [30, 98]); stalk(0.36, [133, 88]); stalk(0.62, [246, 64], 0.8);
  // under the stem the bunches, the heaviest at the edge
  stalk(0.2, [72, 112]);
  parts.push(bunch(72, 106, 14, [3, 4, 5, 4, 5, 4, 3, 2, 1], -0.02));
  stalk(0.47, [186, 72], 0.9);
  parts.push(bunch(186, 68, 9.6, [2, 3, 4, 3, 3, 2, 1], 0.02));
  stalk(0.74, [302, 62], 0.7);
  parts.push(bunch(302, 59, 6.4, [2, 3, 3, 2, 1], 0));
  // above it leaves, and tendrils that feel for the next hold
  for (const [t, dir, z] of [[0.09, 20, 62], [0.3, -14, 54], [0.42, 24, 46], [0.56, 12, 40], [0.68, 26, 30], [0.84, 28, 24]]) { const [x, y] = main(t); parts.push(palm(x + 8, y - 2, z, dir, NEAR)); }
  parts.push(tendril(...main(0.26), 78, 74, 1.1), tendril(...main(0.55), 84, 56, 1.1, -1), tendril(...main(0.8), 70, 40, 1.05), tendril(...main(0.99), 30, 34, 1));
  parts.push(`<path d='${draw([stem(main, 0, 1, w, 20)])}'/>`);
  return sheet(parts.join(''), [0, 0, 400, 260]);
}

export const files = { 'story-planted': planted(), 'story-written': written(), 'story-housed': housed(), 'story-flowering': flowering(), 'story-entwined': entwined(), 'story-bearing': bearing() };
