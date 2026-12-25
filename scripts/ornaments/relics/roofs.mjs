/**
 * The roofs of Cairo as the Fatimids built them, drawn as an architect draws a front, with a wash on the
 * side away from the light: a ribbed dome cut by the window's edge, a minaret after those of al-Hakim, the
 * street front of al-Aqmar, and behind them a tower like al-Juyushi's. Towards the words the drawing is not
 * finished: an arcade of which each bay is less far drawn than the last, down to the points where the
 * compass will stand.
 */
import { f, at, line, svg, bezier } from '../tools.mjs';
import { flow, range } from './tools.mjs';

const [W, H] = [1440, 520];
const GROUND = H - 1;

/* ---- parts, each a path; x is the middle, y the foot ---- */
const box = (x, y, w, h) => `M${f(x - w / 2)} ${f(y)}v${f(-h)}h${f(w)}v${f(h)}z`;
const level = (x, y, w) => `M${f(x - w / 2)} ${f(y)}h${f(w)}`;
/** One side of the keel arch, 1 wide and 1 tall */
const KEEL = [
  [[1, 0], [1, 0.42], [0.74, 0.665], [0.37, 0.84]],
  [[0.37, 0.84], [0.2, 0.92], [0.07, 0.965], [0, 1]],
];
const keel = KEEL.flatMap((c, i) => range(12).slice(i).map((t) => bezier(c, t)));
const side = (x, y, a, b) => {
  const p = ([u, v]) => `${f(x + u * a)} ${f(y - v * b)}`;
  return `M${p(KEEL[0][0])}C${KEEL[0].slice(1).map(p).join(' ')}S${p(KEEL[1][2])} ${p(KEEL[1][3])}`;
};
const vault = (x, y, half, rise) => side(x, y, -half, rise) + side(x, y, half, rise);
/** A small opening under a keel arch; `door` is the same, closed at the foot */
const arch = (x, y, w, h) => {
  const [a, r] = [w / 2, Math.min(h, w * 0.58)];
  return `M${f(x - a)} ${f(y)}v${f(r - h)}c0${f(-r * 0.62)} ${f(a * 0.55)}${f(-r * 0.8)} ${f(a)}${f(-r)}c${f(a * 0.45)} ${f(r * 0.2)} ${f(a)} ${f(r * 0.38)} ${f(a)} ${f(r)}v${f(h - r)}`;
};
const door = (...of) => `${arch(...of)}z`;
/** Stepped merlons from x0 to x1, standing on y */
const MERLON = "<path id='e' d='M-5.6 0v-3.3h1.9v-3.3h1.9v-3.3h3.6v3.3h1.9v3.3h1.9v3.3'/>";
const merlons = (x0, x1, y) => {
  const n = Math.max(1, Math.round((x1 - x0) / 15));
  const step = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => `<use href='#e' x='${f(x0 + (i + 0.5) * step)}' y='${f(y)}'/>`).join('');
};
/** Where a point so many degrees round a round body stands, seen from the front */
const round = (r, deg) => r * Math.sin((deg * Math.PI) / 180);
const around = (n) => Array.from({ length: n }, (_, i) => (180 * (i + 0.5)) / n - 90);
const plait = (x, y, r, tall, n) => {
  const wave = (s) => range(60, -90, 90).map((d) => [x + round(r, d), y + s * (tall / 2) * Math.sin((d * n * Math.PI) / 180)]);
  return flow([wave(1), wave(-1)], 0.3);
};
/** The same along a flat wall */
const plaits = (x0, x1, y, tall) => {
  const n = Math.round((x1 - x0) / 12);
  const w = (x1 - x0) / n;
  const wave = (s) => `M${f(x0)} ${f(y)}q${f(w / 2)} ${f(s * tall)} ${f(w)} 0${`t${f(w)} 0`.repeat(n - 1)}`;
  return wave(1) + wave(-1);
};
const lozenges = (x, y, r, tall, n) => around(n).map((d) => line([[x + round(r, d - 78 / n), y], [x + round(r, d), y - tall / 2], [x + round(r, d + 78 / n), y], [x + round(r, d), y + tall / 2]], true)).join('');
const niches = (x, y, r, tall, n, wide) =>
  around(n)
    .map((d) => [x + round(r, d - (90 / n) * wide), x + round(r, d + (90 / n) * wide)])
    .map(([a, b]) => arch((a + b) / 2, y, b - a, tall))
    .join('');
const star = (x, y, r, k = 0.765) => line(Array.from({ length: 16 }, (_, i) => at(i % 2 ? r * k : r, i * 22.5, x, y)), true);
const ring = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0${f(-2 * r)} 0`;
/** A rod with three balls, on the point of a dome */
const finial = (x, y, k) => `M${f(x)} ${f(y + 2)}v${f(-24 * k)}` + [[4.5, 3.2], [11, 2.3], [16, 1.5]].map(([d, r]) => ring(x, y - d * k, r * k)).join('');
/** A dome with so many flutes across its front, each ending in a small scallop */
function dome(x, y, r, tall, flutes) {
  const edge = (k) => keel.map(([a, b]) => [x + k * a * r, y - b * tall]);
  const at0 = Array.from({ length: flutes + 1 }, (_, i) => round(1, -90 + (180 * i) / flutes));
  const seen = (k) => x + k * r < W + 6;
  return {
    outline: [...edge(-1), ...edge(1).reverse().slice(1)],
    body: `${side(x, y, -r, tall)}S${f(x + 0.74 * r)} ${f(y - 0.665 * tall)} ${f(x + r)} ${f(y)}z`.replace(/S[^S]*$/, `C${KEEL[1].slice(1, 3).reverse().concat([KEEL[1][0]]).map(([u, v]) => `${f(x + u * r)} ${f(y - v * tall)}`).join(' ')}S${f(x + r)} ${f(y - 0.42 * tall)} ${f(x + r)} ${f(y)}z`),
    ribs: at0.slice(1, -1).filter(seen).map((k) => side(x, y, k * r, tall)).join('') + at0.slice(1).map((b, i) => [at0[i], b]).filter(([a]) => seen(a)).map(([a, b]) => `M${f(x + a * r)} ${f(y)}q${f(((b - a) / 2) * r)} ${f(-0.11 * r - 2)} ${f((b - a) * r)} 0`).join(''),
  };
}

/* ---- buildings: the outline that hides those behind, its bodies with their wash, strong and fine lines, openings, merlons ---- */

function minaret(x) {
  const y1 = GROUND - 212; // the square foot, in two storeys
  const y2 = y1 - 152; // the round shaft
  const y3 = y2 - 52; // the open lantern
  const d = dome(x, y3 - 7, 21, 31, 9);
  return {
    outline: [[x - 50, H], [x - 50, y1], [x - 55, y1 - 9], [x - 32, y1 - 12], [x - 32, y2], [x - 38, y2 - 8], [x - 22, y2 - 9], [x - 22, y3], [x - 26, y3 - 7], ...d.outline, [x + 26, y3 - 7], [x + 22, y3], [x + 22, y2 - 9], [x + 38, y2 - 8], [x + 32, y2], [x + 32, y1 - 12], [x + 55, y1 - 9], [x + 50, y1], [x + 50, H]],
    bodies: [box(x, GROUND, 100, 212), box(x, y1 - 12, 64, 140), box(x, y2 - 8, 44, 44), d.body],
    bold: `M${x - 50} ${y1}l-5-6v-3h110v3l-5 6M${x - 50} ${y1 - 9}v-3h100v3M${x - 32} ${y2}l-6-5v-3h76v3l-6 5M${x - 22} ${y3}l-4-4v-3h52v3l-4 4${box(x, y1 + 88, 104, 3.4)}${finial(x, y3 - 38, 1)}`,
    fine:
      [y1 + 8, y1 + 28, y1 + 78, y1 + 106, GROUND - 6].map((y) => level(x, y, 100)).join('') +
      [16, 32, 74, 90, 134].map((k) => level(x, y1 - k, 64)).join('') +
      lozenges(x, y1 + 18, 50, 16, 11) + lozenges(x, y1 + 97, 50, 13, 13) + plait(x, y1 - 24, 32, 11, 6) + plait(x, y1 - 82, 32, 11, 6) +
      niches(x, y1 - 94, 32, 36, 7, 0.76) + ring(x, y1 + 53, 21.5) + ring(x, y1 + 53, 18.8) + star(x, y1 + 53, 18.8) + arch(x - 38, y1 + 74, 13, 40) + arch(x + 38, y1 + 74, 13, 40) +
      arch(x, GROUND, 44, 100) + arch(x, GROUND, 34, 90) + level(x, y2 - 14, 44) + level(x, y3 + 6, 44) + d.ribs,
    open: star(x, y1 + 53, 10, 0.5) + lozenges(x, y1 - 53, 24, 30, 3) + niches(x, y2 - 14, 22, 28, 5, 0.6) + door(x, GROUND, 24, 78),
    merlons: '',
  };
}

/** The great dome over its eight-sided drum, cut by the edge of the window */
function great(x) {
  const [roof, r] = [GROUND - 92, 134];
  const y = roof - 86;
  const d = dome(x, y - 9, r, 164, 22);
  const face = (r + 8) * 0.4142; // half the front face of an eight-sided drum
  const windows = [[x, 44], [x - face - (r + 8 - face) / 2, 27]];
  const left = x - r - 26;
  const bays = [left + 30, left + 74, left + 118];
  return {
    outline: [[left, H], [left, roof - 11], [x - r - 8, roof - 11], [x - r - 8, y], ...d.outline, [W + 20, y], [W + 20, H]],
    bodies: [d.body, `M${f(x - r - 8)} ${roof}V${y}H${f(x - face)}V${roof}z`, `M${left} ${GROUND}V${roof}H${W + 9}V${GROUND}z`],
    bold: `M${f(x - face)} ${y}H${W + 9}M${f(x - r - 4)} ${y}v-9H${W + 9}${finial(x, y - 172, 1.7)}`,
    fine:
      d.ribs + `M${f(x - r - 8)} ${y + 6}H${W}M${f(x - r - 8)} ${y + 16}H${W}` + windows.map(([c, w]) => arch(c, roof - 6, w + 9, 62) + arch(c, roof - 6, w + 3, 57)).join('') +
      `M${left} ${roof + 7}H${W}M${left} ${roof + 25}H${W}` + Array.from({ length: 10 }, (_, i) => `M${f(left + 9 + i * 19)} ${roof + 16}l9.5-7l9.5 7l-9.5 7z`).join('') + bays.map((c) => arch(c, GROUND, 28, 54)).join(''),
    open: windows.map(([c, w]) => door(c, roof - 6, w - 4, 50)).join('') + bays.map((c) => door(c, GROUND, 18, 42)).join(''),
    merlons: merlons(left, W + 14, roof),
  };
}

/** The street front of al-Aqmar: a portal under a ribbed shell, niches on both sides, a band, merlons */
function front(x0, x1) {
  const y = GROUND - 142;
  const x = x0 + (x1 - x0) * 0.56;
  const s = GROUND - 78; // where the shell springs
  const w = 39; // half the portal
  const rim = (deg) => {
    // how far the shell reaches in this direction
    const d = at(1, deg);
    const p = [...keel.map(([a, b]) => [-a, -b * 1.12]), ...keel.map(([a, b]) => [a, -b * 1.12]).reverse()];
    return Math.hypot(...p[p.findIndex((q, k) => k && (q[0] * d[1] - q[1] * d[0]) * (p[k - 1][0] * d[1] - p[k - 1][1] * d[0]) <= 0)]);
  };
  const shell = range(12, -174, -6).map((d) => line([at(8, d, x, s), at(24 * rim(d), d, x, s)])).join('');
  const niche = (c, w) => arch(c, GROUND - 12, w, 84) + arch(c, GROUND - 12, w - 7, 76) + range(4, -150, -30).map((d) => line([at(2, d, c, GROUND - 76), at((w - 7) / 2 - 1, d, c, GROUND - 76)])).join('') + level(c, GROUND - 76, w - 7);
  const wings = [[x0 + 25, 28], [x0 + 58, 20], [x1 - 24, 28]];
  return {
    outline: [[x0, H], [x0, y - 10], [x - w, y - 10], [x - w, y - 20], [x + w, y - 20], [x + w, y - 10], [x1, y - 10], [x1, H]],
    bodies: [`M${x0} ${GROUND}V${y}H${f(x - w)}V${GROUND}z`, box(x, GROUND, 2 * w, 152), `M${f(x + w)} ${GROUND}V${y}H${x1}V${GROUND}z`],
    bold: vault(x, s, 29, 32) + level(x, s, 66) + arch(x, GROUND, 32, 58),
    fine:
      `M${x0} ${y + 8}H${x1}M${x0} ${y + 22}H${x1}` + plaits(x0, x - w, y + 15, 9) + plaits(x - w, x + w, y + 15, 9) + plaits(x + w, x1, y + 15, 9) +
      shell + vault(x, s, 24.5, 27) + ring(x, s, 7.5) + `M${f(x - 33)} ${GROUND}V${y + 28}h66V${GROUND}M${f(x - 21)} ${GROUND}V${GROUND - 66}h42V${GROUND}` + wings.map(([c, wide]) => niche(c, wide) + star(c, y + 36, 7)).join(''),
    open: door(x, GROUND, 24, 50) + wings.map(([c]) => star(c, y + 36, 3.6, 0.5)).join(''),
    merlons: merlons(x0, x - w, y) + merlons(x - w, x + w, y - 10) + merlons(x + w, x1, y),
  };
}

/** A square tower in three storeys under a small dome */
function tower(x) {
  const [y1, y2, y3] = [GROUND - 214, GROUND - 256, GROUND - 282];
  const d = dome(x, y3 - 5, 11.5, 17, 7);
  return {
    outline: [[x - 18, H], [x - 18, y1 + 8], [x - 22, y1], [x - 14, y1], [x - 14, y2], [x - 12, y3], ...d.outline, [x + 12, y3], [x + 14, y2], [x + 14, y1], [x + 22, y1], [x + 18, y1 + 8], [x + 18, H]],
    bodies: [box(x, GROUND, 36, 206), box(x, y1 - 1, 28, 41), box(x, y2, 22, 26), d.body],
    bold: `M${x - 18} ${y1 + 8}l-4-6v-3h44v3l-4 6M${x - 14} ${y3}h28v-4h-28z` + finial(x, y3 - 22, 0.7),
    fine: level(x, y1 + 18, 36) + level(x, y1 + 52, 36) + level(x, y2 + 7, 28) + d.ribs,
    open: door(x, y1 + 46, 11, 24) + door(x, y1 - 6, 12, 26) + door(x, y2 - 2, 7, 18),
    merlons: '',
  };
}
/** A lower wall with blind arches */
function wall(x0, x1) {
  const y = GROUND - 84;
  const w = (x1 - x0) / 3;
  const bays = [0.5, 1.5, 2.5].map((i) => x0 + w * i);
  return {
    outline: [[x0, H], [x0, y - 10], [x1, y - 10], [x1, H]],
    bodies: [`M${x0} ${GROUND}V${y}H${x1}V${GROUND}z`],
    bold: '',
    fine: `M${x0} ${y + 7}H${x1}M${x0} ${y + 12}H${x1}` + bays.map((c) => arch(c, GROUND, w - 7, 62) + arch(c, GROUND, w - 13, 56)).join('') + ring(x0 + w, y + 21, 4) + ring(x1 - w, y + 21, 4),
    open: door(bays[0], GROUND - 16, 9, 22) + door(bays[1], GROUND, 13, 34) + door(bays[2], GROUND - 16, 9, 22),
    merlons: merlons(x0, x1, y),
  };
}
/** A small dome on a low drum, its foot behind a wall */
function cupola(x, y, r) {
  const d = dome(x, y - 14, r, r * 1.16, 11);
  return {
    outline: [[x - r - 4, H], [x - r - 4, y - 14], ...d.outline, [x + r + 4, y - 14], [x + r + 4, H]],
    bodies: [d.body],
    bold: `M${f(x - r - 4)} ${y - 14}h${f(2 * r + 8)}M${f(x - r - 2)} ${y}v-14M${f(x + r + 2)} ${y}v-14` + finial(x, y - 15 - r * 1.16, 0.85),
    fine: d.ribs + niches(x, y, r + 2, 11, 9, 0.7),
    open: '',
    merlons: '',
  };
}

/** The arcade: each bay further from the city is less far drawn */
function arcade(x0) {
  const [w, spring, rise] = [54, GROUND - 24, 27];
  let [bold, fine, dots] = ['', '', ''];
  for (let i = 0; i < 15; i++) {
    const x = x0 - w * i; // the column on the right of the bay
    const c = x - w / 2;
    if (i < 3) bold += `M${x - 3} ${GROUND}v-3h6v3M${x - 1.9} ${GROUND - 3}V${spring + 5}M${x + 1.9} ${GROUND - 3}V${spring + 5}M${x - 3.6} ${spring}h7.2l-1.6 5h-4z` + vault(c, spring, w / 2 - 3.6, rise);
    if (i < 2) fine += vault(c, spring, w / 2 - 7, rise - 4) + `M${x} ${spring - rise - 6}h${-w}`;
    if (i < 1) bold += `M${x} ${spring - rise - 9}h${-w}`;
    // the line, the circle and the two arcs an arch is found with
    if (i > 0 && i < 7) fine += `M${c} ${GROUND}V${spring - rise - 8}`;
    if (i > 0 && i < 8) fine += `M${x - 3.6} ${spring}a23.4 23.4 0 0 0-46.8 0`;
    if (i > 1 && i < 6) fine += `M${x - 3.6} ${spring}A36 36 0 0 0 ${c - 5} ${spring - rise - 3}M${f(x - w + 3.6)} ${spring}A36 36 0 0 1 ${c + 5} ${spring - rise - 3}`;
    if (i > 2) dots += `M${x} ${spring}h0`;
  }
  return { bold, fine, dots, merlons: merlons(x0 - w, x0, spring - rise - 9) };
}

export function roofs() {
  // from the front to the back; the last two stand further off
  const town = [front(956, 1148), minaret(1200), great(1418), wall(872, 956), cupola(914, GROUND - 84, 25), tower(1096), cupola(1002, GROUND - 146, 19)];
  const FAR = 5;
  const groups = town.map(
    (b, i) =>
      `<g${i ? ` clip-path='url(#c${i})'` : ''}${i >= FAR ? " opacity='.6'" : ''}><g fill='url(#s)'>${b.bodies.map((d) => `<path d='${d}'/>`).join('')}</g><path d='${b.fine}' stroke-width='.7'/><path d='${b.open}' fill='#000' fill-opacity='.3' stroke-width='.7'/>${b.bold && `<path d='${b.bold}'/>`}${b.merlons}</g>`,
  );
  // what each building hides of all that stand behind it
  const hidden = town.slice(0, -1).map((b, i) => `<clipPath id='c${i + 1}'${i ? ` clip-path='url(#c${i})'` : ''}><path clip-rule='evenodd' d='M-9-9H${W + 40}V${H + 9}H-9Z${line(b.outline, true)}'/></clipPath>`);
  const a = arcade(872);
  // axes and levels, the lines a front is measured with
  const measure = `M1200-10V44M1096 196V222M1418 90V138M1002 312V330M914 376V392M1150 ${GROUND - 212}H780M1160 ${GROUND - 376}H850M956 ${GROUND - 142}H790`;
  const fade = (id, a0, b0, from, to) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${a0}' y1='0' x2='${b0}' y2='0'><stop stop-opacity='${from}'/><stop offset='1' stop-opacity='${to}'/></linearGradient>`;
  return svg(
    [0, 0, W, H],
    `<defs>${MERLON}<linearGradient id='s'><stop stop-opacity='.2'/><stop offset='.6' stop-opacity='.04'/><stop offset='1' stop-opacity='.01'/></linearGradient>${fade('w', 110, 880, 0.15, 1)}${fade('v', 790, 1240, 0, 0.8)}${hidden.join('')}</defs>` +
      `<g fill='none' stroke='#000' stroke-width='1.1' stroke-linejoin='round'>${groups.join('')}${a.merlons}` +
      `<g stroke='url(#w)'><path d='${a.bold}'/><path d='${a.fine}' stroke-width='.7'/><path d='${a.dots}' stroke-width='3.2' stroke-linecap='round'/><path d='M0 ${GROUND}H${W}' stroke-width='1.3'/></g>` +
      `<path d='${measure}' stroke='url(#v)' stroke-width='.7' stroke-dasharray='14 4 2 4'/></g>`,
  );
}
