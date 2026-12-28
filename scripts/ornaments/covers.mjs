/**
 * The covers of films without a photo of their own (styles/looks/pieces.css: .video-cover--lantern, --window, --dome).
 * Each is light on its way through a dark room, from which every film comes. The first is the turning lantern, cover-light
 * (pieces.mjs). Here are the others: light through a round window of pierced stucco, high up, that lays a window of light
 * on the floor; and light through the stars in the dome of a bath house, that comes down in many thin shafts.
 */
import { f, at, svg } from './tools.mjs';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const [W, H] = [1600, 900];
const GOLD = (id, x1, y1, x2, y2) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}'>${[[0, '#f6e2b0'], [0.28, '#cfae58'], [0.5, '#f6e2b0'], [0.72, '#9d7c33'], [1, '#cfae58']].map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')}</linearGradient>`;
const poly = (p) => 'M' + p.map((q) => q.map(f).join(' ')).join('L') + 'Z';
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const out = []; for (const q of list) { while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (q[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (q[0] - out.at(-2)[0]) <= 0) out.pop(); out.push(q); } return out.slice(0, -1); };
  return [...half(p), ...half(p.reverse())];
}

function window() {
  const [cx, cy, R] = [1352, 214, 250];
  const n = 10;
  const star = range(20).map((i) => at(i % 2 ? 33 : 62, 18 * i, 0, 0));
  const petal = (i) => { const a = 36 * i; return [at(74, a), at(106, a - 14), at(154, a - 11.4), at(180, a), at(154, a + 11.4), at(106, a + 14)]; };
  const kite = (i) => { const a = 36 * i + 18; return [at(134, a), at(170, a - 6.4), at(198, a), at(170, a + 6.4)]; };
  const bead = (i, r = 10) => range(12).map((j) => { const [x, y] = at(214, 18 * i + 9); return at(r, 30 * j, x, y); });
  const holes = [star, ...range(n).map(petal), ...range(n).map(kite), ...range(20).map((i) => bead(i))];
  const on = ([x, y]) => [cx + x, cy + y];
  // the sun stands behind it, high on the right: the floor shows it lying and drawn out
  const floor = ([x, y]) => [452 + 1.42 * x - 0.5 * y, 706 + 0.36 * y + 0.05 * x];
  const beams = holes.slice(0, 21).map((h) => { const inner = h.map(([x, y]) => [x * 0.96, y * 0.96]); return poly(hull([...inner.map(on), ...inner.map(floor)])); });
  return svg([0, 0, W, H],
    `<defs>${GOLD('g', 1100, 0, 1600, 460)}` +
    `<radialGradient id='s' gradientUnits='userSpaceOnUse' cx='${cx}' cy='${cy}' r='${R}'><stop offset='0' stop-color='#fdf3d6'/><stop offset='1' stop-color='#d9ba68'/></radialGradient>` +
    `<linearGradient id='b' gradientUnits='userSpaceOnUse' x1='${cx}' y1='${cy}' x2='452' y2='706'><stop offset='.05' stop-color='#f6e2b0' stop-opacity='.2'/><stop offset='.55' stop-color='#f6e2b0' stop-opacity='.07'/><stop offset='1' stop-color='#f6e2b0' stop-opacity='.015'/></linearGradient>` +
    `<radialGradient id='l' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='1' gradientTransform='translate(520 700)scale(400 120)'><stop offset='0' stop-color='#f6e2b0' stop-opacity='.8'/><stop offset='1' stop-color='#cfae58' stop-opacity='.28'/></radialGradient></defs>` +
    `<path d='${beams[0]}' fill='url(#b)'/>${beams.slice(1).map((d) => `<path d='${d}' fill='url(#b)'/>`).join('')}` +
    `<path d='${holes.map((h) => poly(h.map(floor))).join('')}' fill='url(#l)'/>` +
    `<circle cx='${cx}' cy='${cy}' r='${R}' fill='#14362c'/>` +
    `<g fill='none' stroke='url(#g)' stroke-width='2.2' stroke-linejoin='round'><circle cx='${cx}' cy='${cy}' r='${R}'/><circle cx='${cx}' cy='${cy}' r='${R - 9}'/><path d='${holes.map((h) => poly(h.map(on))).join('')}' fill='url(#s)' stroke='#8a6a24' stroke-width='1.6'/></g>`);
}

/** The dome is seen from the floor of the hall, at an angle: its rings are flat, and their far side is out of the picture */
function dome() {
  const [cx, cy, flat] = [430, -52, 0.62];
  const on = ([x, y]) => [cx + x, cy + y * flat];
  const ring = (r) => `M${f(cx - r)} ${cy}A${r} ${f(r * flat)} 0 0 0 ${f(cx + r)} ${cy}`;
  // its openings, each as the dome lies at that place: rings of stars, larger towards the rim, and small round ones between them
  const isSeen = (r, a) => at(r, a)[1] * flat + cy > 4;
  const row = (r, n, turn, shape) => range(n).map((i) => (360 * i) / n + turn).filter((a) => isSeen(r, a)).map((a) => { const [x, y] = at(r, a); return shape(x, y, a); });
  const star = (size) => (x, y, a) => range(16).map((i) => at(i % 2 ? size * 0.6 : size, 22.5 * i + a, x, y));
  const round = (size) => (x, y) => range(14).map((i) => at(size, (360 / 14) * i, x, y));
  const stars = [...row(148, 8, 0, star(24)), ...row(262, 12, 15, star(32)), ...row(398, 16, 0, star(41))];
  const small = [...row(205, 16, 11.25, round(7)), ...row(330, 24, 7.5, round(9)), ...row(398, 16, 11.25, round(12))];
  // the sun is high on the left: the shafts come down to the right, and on the floor every star lies drawn out
  const floor = ([x, y]) => [cx + 640 + 1.08 * x + 0.32 * y, 606 + 0.33 * y + 0.03 * x];
  const shaft = (hole) => { const [mx, my] = [0, 1].map((k) => hole.reduce((sum, p) => sum + p[k], 0) / hole.length); const inner = hole.map(([x, y]) => [mx + (x - mx) * 0.72, my + (y - my) * 0.72]); return poly(hull([...inner.map(on), ...inner.map(floor)])); };
  // between the ribs runs a line of arches, over which the outer stars stand
  const arches = range(32).map((i) => 11.25 * i).filter((a) => isSeen(330, a)).map((a) => { const [p, q, r] = [at(300, a), at(362, a + 5.6), at(300, a + 11.25)].map(on); return `M${p.map(f).join(' ')}Q${q.map(f).join(' ')} ${r.map(f).join(' ')}`; });
  const beads = range(72).map((i) => at(476, 5 * i)).map(on).filter(([, y]) => y > 3);
  return svg([0, 0, W, H],
    `<defs>${GOLD('g', 0, 0, 920, 300)}` +
    `<radialGradient id='s' gradientUnits='userSpaceOnUse' cx='${cx}' cy='0' r='480'><stop offset='0' stop-color='#fdf3d6'/><stop offset='1' stop-color='#e2c67c'/></radialGradient>` +
    `<linearGradient id='b' gradientUnits='userSpaceOnUse' x1='${cx}' y1='90' x2='${cx + 560}' y2='700'><stop offset='.08' stop-color='#f6e2b0' stop-opacity='.2'/><stop offset='.55' stop-color='#f6e2b0' stop-opacity='.07'/><stop offset='1' stop-color='#f6e2b0' stop-opacity='.015'/></linearGradient>` +
    `<radialGradient id='l' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='1' gradientTransform='translate(1160 690)scale(520 120)'><stop offset='0' stop-color='#f6e2b0' stop-opacity='.85'/><stop offset='1' stop-color='#cfae58' stop-opacity='.16'/></radialGradient></defs>` +
    stars.map((s) => `<path d='${shaft(s)}' fill='url(#b)'/>`).join('') +
    `<path d='${[...stars, ...small].map((s) => poly(s.map(floor))).join('')}' fill='url(#l)'/>` +
    `<path d='${ring(500)}Z' fill='#14362c'/>` +
    `<g fill='none' stroke='url(#g)' stroke-width='2.2' stroke-linejoin='round'><path d='${ring(500)}${ring(490)}${ring(462)}${ring(96)}${ring(88)}'/><path d='${ring(300)}${arches.join('')}' stroke-width='1.3' stroke-opacity='.75'/><path d='${[...stars, ...small].map((s) => poly(s.map(on))).join('')}' fill='url(#s)' stroke='#8a6a24' stroke-width='1.6'/></g>` +
    `<path d='${beads.map(([x, y]) => `M${f(x)} ${f(y)}h0`).join('')}' fill='none' stroke='url(#g)' stroke-width='8' stroke-linecap='round'/>`);
}
export const files = { 'cover-window': window(), 'cover-dome': dome() };
