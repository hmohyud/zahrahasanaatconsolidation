/**
 * A steelyard, the scales of the goldsmiths' market: a long beam that hangs from the section's upper edge.
 * A small weight far out on it holds a full pan close to the middle. The words stand under the long arm.
 */
import { f, turned } from '../tools.mjs';
import { beaded, body, dot, drawing, layers, mapped, oval, pair, pen, place, ring, set, track, wash } from './tools.mjs';

const BOX = [0, 0, 1280, 512];
const AXIS = 90; // the height of the beam
const PIVOT = 985;
const HOOK = 1118;

/** Beads around a circle */
const granules = (r, n, size, x = 0, y = 0) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}' stroke-width='${size}' stroke-dasharray='0 ${((2 * Math.PI * r) / n).toFixed(3)}'/>`;

/** A chain: oval links seen from the front, and between them the links seen from the side */
const chain = (id, d, k = 1) =>
  `<mask id='${id}' maskUnits='userSpaceOnUse' x='900' y='0' width='400' height='512'><path d='${d}' stroke='#fff' stroke-width='${5.2 * k}' stroke-dasharray='${5 * k} ${6 * k}'/><path d='${d}' stroke-width='${2.5 * k}' stroke-dasharray='${5 * k} ${6 * k}'/></mask>` +
  `<path d='${d}' stroke-width='6' stroke-linecap='butt' mask='url(#${id})'/><path d='${d}' stroke-width='1.3' stroke-dasharray='${4.4 * k} ${6.6 * k}' stroke-dashoffset='${-5.8 * k}'/>`;

/** The beam in pieces of even thickness, a collar where one goes into the next: [where it begins, half its height] */
const PIECES = [[40, 3.6], [296, 4.8], [566, 6.2], [806, 7.6], [PIVOT, 8.8]];
const END = HOOK + 18;
function beam(weight) {
  const half = (x) => PIECES.findLast(([from]) => x >= from)[1];
  const each = PIECES.map(([from, h], i) => [from, PIECES[i + 1]?.[0] ?? END, h]);
  const block = (x, y, w, h) => `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
  // the scale: every fifth stroke runs through both faces, every tenth has an inlaid stud
  const marks = [[], []];
  let studs = '';
  for (let i = 1; PIVOT - 34 - i * 15 > PIECES[0][0] + 8; i++) {
    const x = PIVOT - 34 - i * 15;
    if (Math.abs(x - weight) < 14 || PIECES.some(([from]) => Math.abs(x - from) < 9)) continue;
    marks[i % 5 ? 0 : 1].push(`M${x} ${f(AXIS - half(x))}V${f(AXIS + (i % 5 ? 0 : half(x)))}`);
    if (i % 10 === 5) studs += dot(x - 7.5, AXIS + half(x) / 2, 1.3) + dot(x + 7.5, AXIS + half(x) / 2, 1.3);
  }
  const bud = 'M0 0C5-9 15-9 25 0C15 9 5 9 0 0Z';
  return (
    body(each.map(([from, to, h]) => block(from, AXIS - h, to - from, 2 * h)).join(''), 0.1) +
    wash(each.map(([from, to, h]) => block(from, AXIS, to - from, h)).join(''), 0.16) +
    pen(`M${PIECES[0][0]} ${AXIS}H${END}`, 0.7) +
    pen(marks[0].join(''), 0.8) + pen(marks[1].join(''), 1.1) + studs +
    // the collars
    PIECES.slice(1, -1).map(([x, h]) => body(block(x - 4.5, AXIS - h - 2, 9, 2 * h + 4), 0.3, 1.1) + pen(`M${x} ${f(AXIS - h - 2)}V${f(AXIS + h + 2)}`, 0.7)).join('') +
    // the far end: a collar, a bead, a bud. The near end: the same, larger, with two leaves
    place(pen('M0-6V6M-4-5V5M0-3H-5.7M0 3H-5.7', 1.1) + ring(-9.5, 0, 3.8, 1.1) + place(body(bud, 0.16, 1.1) + pen('M3 0H17', 0.7), -14, 0, 180), PIECES[0][0], AXIS) +
    place(pen('M0-9V9M4.5-8V8M0-4H5.9M0 4H5.9', 1.2) + ring(10.5, 0, 4.6, 1.2) + pair0(pen('M15.200 0C17-10 25-17 35-15.500C42-14 43-6.500 38-5C34.500-4 32.500-7.500 35-9.500', 1.2)) + place(body(bud, 0.16, 1.1) + pen('M3 0H17', 0.7), 15.7, 0), END, AXIS)
  );
}
/** Above and below the line y = 0 */
const pair0 = (s) => `${s}<g transform='scale(1 -1)'>${s}</g>`;

/** A keel arch that carries the beam; in it stands the tongue, which is upright when the beam is level */
function handle() {
  const half = (w, foot, top) => `M${-w} ${foot}V${f(top + 37)}C${-w} ${f(top + 24)} ${f(-w * 0.5)} ${f(top + 18)} ${f(-w * 0.24)} ${f(top + 12)}C${f(-w * 0.1)} ${f(top + 8.5)} ${f(-w * 0.03)} ${f(top + 5)} 0 ${top}`;
  return (
    ring(PIVOT, 5, 8.5, 1.5) +
    place(
      `<g fill='#000' fill-opacity='.12' stroke='none'>${pair(`<path d='${half(25, 101, 13)}V24C-1 28-2 30-4.4 33C-8 38-19 42-19 55V101Z'/>`)}</g>` +
        pair(pen(half(25, 101, 13), 1.4) + pen('M-25 101H-19V56C-19 45-9.500 40-4.600 34C-2 30.500-.6 28 0 24', 0.9) + dot(-22, 68, 1.2) + dot(-22, 60, 1.2) + dot(-22, 76, 1.2)) +
        body('M-3.200 78L0 41L3.200 78Z', 0.3, 0.9) +
        dot(0, 36.5, 2),
      PIVOT,
      0,
    )
  );
}
const pivot = () =>
  place(
    `<circle r='15.5' stroke-width='1.4' fill='#000' fill-opacity='.1'/>` + granules(12, 20, 2) + `<circle r='8.600' stroke-width='.8'/><g stroke-width='.9'><path id='q' d='M0-2C-2.500-4-2.500-6 0-7.600C2.500-6 2.500-4 0-2Z'/>${turned(8, 'q')}</g>`,
    PIVOT,
    AXIS,
  );

/** The weight: an almond on a hook over the beam */
function poise(at) {
  const almond = (h, w) => `M0 ${-h}C${f(w * 0.5)} ${f(-h * 0.72)} ${w} ${f(-h * 0.36)} ${w} ${f(h * 0.1)}C${w} ${f(h * 0.62)} ${f(w * 0.5)} ${f(h * 0.86)} 0 ${h}C${f(-w * 0.5)} ${f(h * 0.86)} ${-w} ${f(h * 0.62)} ${-w} ${f(h * 0.1)}C${-w} ${f(-h * 0.36)} ${f(-w * 0.5)} ${f(-h * 0.72)} 0 ${-h}Z`;
  const leaf = 'M0 0C1-6 5-10 12-11C11-4 7 1 0 0Z';
  return place(
    // a saddle that rides on the beam
    body('M-7-10H7V10H-7Z', 0.3, 1.2) + pen('M-3.500-10V10M3.500-10V10', 0.7) + ring(0, 14, 5, 1.2) + ring(0, 22, 4, 1.1) +
      place(body(almond(27, 18), 0.12, 1.4) + pen(almond(22.5, 14.2), 0.7) + pen('M0 16V-9', 0.9) + pair(place(body(leaf, 0.24, 0.8), 0, 12, 0, 0.72) + place(body(leaf, 0.24, 0.8), 0, 3, 0, 0.9)) + body('M0-7C-3.500-10-3-14 0-18C3-14 3.500-10 0-7Z', 0.24, 0.8) + pen('M0 27V31', 1) + dot(0, 33.4, 1.8), 0, 53),
    at,
    AXIS,
  );
}

/** The pan: a chased bowl, seen a little from above */
const R = 162;
const DEEP = 80;
const wide = (h) => R * Math.sqrt(1 - Math.pow(Math.max(0, h) / DEEP, 2.3)); // its radius, h below the rim
const LOW = 15 / R; // how round a circle looks from here
const onBowl = (h, a) => [wide(h) * Math.sin(a), h + wide(h) * LOW * Math.cos(a)];
const RIM = 410;
function pan() {
  const belt = (h, w) => pen(track((a) => onBowl(h, a), -Math.PI / 2, Math.PI / 2, 4), w);
  const side = track((h) => [-wide(h), h], 0, 58, 4) + 'C-86 71-40 84 0 84C40 84 86 71 ' + track((h) => [wide(h), h], 58, 0, 4).slice(1);
  const ribs = Array.from({ length: 11 }, (_, i) => ((i - 5) * 14.6 * Math.PI) / 180);
  const cups = ribs.slice(1).map((b, i) => {
    const [p, q] = [onBowl(33, ribs[i]), onBowl(33, b)];
    const m = onBowl(24, (ribs[i] + b) / 2);
    return `M${p.map(f).join(' ')}Q${m.map(f).join(' ')} ${q.map(f).join(' ')}`;
  });
  const roundels = Array.from({ length: 15 }, (_, i) => {
    const a = ((i - 7) * 11.4 * Math.PI) / 180;
    const [x, y] = onBowl(16, a);
    return `<ellipse cx='${f(x)}' cy='${f(y)}' rx='${f(5.4 * Math.cos(a))}' ry='5.4'/>`;
  });
  return (
    wash(`${side}A${R} 15 0 0 1 ${-R} 0Z`, 0.12) +
    pen(side, 1.5) +
    pen(`M${-R} 0A${R} 15 0 0 0 ${R} 0`, 1.5) +
    pen(`M${-R + 7} 1A${R - 7} 11.5 0 0 0 ${R - 7} 1`, 0.8) +
    belt(7.5, 0.8) + belt(24.5, 0.8) +
    `<g stroke-width='.9'>${roundels.join('')}</g>` +
    pen(ribs.map((a, i) => track((h) => onBowl(h, a), 33, 72 - Math.abs(i - 5) * 3.4, 2)).join(''), 0.8) +
    pen(cups.join(''), 1) +
    body('M-30 82C-28 88-20 91 0 91C20 91 28 88 30 82', 0.16, 1.3) + dot(0, 93.400, 2.4)
  );
}
/** The far side of its rim, behind what lies in it */
const inside = () => pen(`M${-R} 0A${R} 15 0 0 1 ${R} 0`, 1.5) + pen(`M${-R + 7} 1A${R - 7} 11.5 0 0 1 ${R - 7} 1`, 0.8);

/** What lies in it: a purse drawn together with a cord, and a few coins */
const PURSE = 'M-56 24C-80 6-78-28-52-46C-38-55-21-60-16-72H13C17-61 33-58 47-47C75-27 79 4 60 24Z';
const FRILL = 'M-16-77C-22-85-32-90-40-97C-33-99-28-97-24-103C-18-108-11-102-6-108C0-112 6-104 12-108C18-111 23-103 29-106C33-102 35-100 41-101C33-91 20-86 13-77Z';
function purse() {
  const lip = 'M-40-97C-33-91-28-95-21-90C-14-86-8-93-1-89C6-86 12-92 19-90C27-89 33-95 41-101';
  const folds = 'M-13-71C-17-60-27-55-33-45M-9-71C-11-60-16-53-18-40M-5-71C-5-60-7-52-5-44M1-71C2-60 6-54 7-39M6-71C9-60 17-56 21-44M10-71C15-61 26-57 35-45';
  const pleats = 'M-13-78C-18-85-25-88-29-93M-8-78C-10-84-14-86-16-88.500M-3-78C-3-83-5-87-5-91M3-78C4-83 7-86 8-89M8-78C12-84 18-86 22-90';
  // a woven border around its middle, which follows the round of the cloth
  const round = (y) => (x) => [x, y + 13 * Math.sqrt(1 - (x / 80) ** 2)];
  const [top, bottom] = [track(round(-34), -76, 76, 6), track(round(-12), -76, 76, 6)];
  const eyes = Array.from({ length: 9 }, (_, i) => {
    const x = 70 * Math.sin(((i - 4) * 17.5 * Math.PI) / 180);
    const [, y] = round(-23)(x);
    const w = 6.4 * Math.cos(((i - 4) * 17.5 * Math.PI) / 180) + 0.6;
    return `M${f(x - w)} ${f(y)}L${f(x)} ${f(y - 6.4)}L${f(x + w)} ${f(y)}L${f(x)} ${f(y + 6.4)}Z`;
  });
  return (
    `<clipPath id='cloth'><path d='${PURSE}'/></clipPath><g clip-path='url(#cloth)'>` + wash('M-80-34C-40-17 40-17 80-34L80-12C40 6-40 6-80-12Z', 0.12) +
    pen(top + bottom, 0.9) + beaded(track(round(-30), -76, 76, 6), 1.7, 5.2) + beaded(track(round(-16), -76, 76, 6), 1.7, 5.2) + pen(eyes.join(''), 0.9) + '</g>' +
    body(PURSE, 0.1, 1.3) +
    pen(folds, 0.8) +
    body(FRILL, 0.22, 1.1) + body(`${lip}C33-91 20-86 13-77H-16C-22-85-32-90-40-97Z`, 0.06, 1.1) + pen(pleats, 0.7) +
    body('M-17-77.500H14.500V-72H-17Z', 0.36, 1) +
    // the ends of the cord
    pen('M14-74C27-77 37-66 38-52M14.500-75.500C24-70 27-60 25-48', 1.1) + body('M38-52C34-47 34-42 38-37C42-42 42-47 38-52ZM25-48C21-43 21-38 25-33C29-38 29-43 25-48Z', 0.36, 0.9)
  );
}
const flat = (x, y) => `<g transform='translate(${x} ${y})'>` + body('M-21 0V5C-21 13 21 13 21 5V0', 0.2, 1.1) + `<ellipse rx='21' ry='6' stroke-width='1.1'/><ellipse rx='15.500' ry='4' stroke-width='.7'/></g>`;
const flatOutline = (x, y) => `M${x - 21} ${y}C${x - 21} ${y - 8} ${x + 21} ${y - 8} ${x + 21} ${y}V${y + 5}C${x + 21} ${y + 13} ${x - 21} ${y + 13} ${x - 21} ${y + 5}Z`;

function scales() {
  const [cx, cy] = [HOOK, RIM];
  const hung = [[-9, -R + 6, -3], [9, R - 6, -3]].map(([x, to, y], i) => chain(`c${i}`, `M${cx + x} 146L${cx + to} ${cy + y}`)).join('');
  const third = chain('c2', `M${cx + 1} 147L${cx + 52} ${cy - 13}`);
  const [px, py] = [cx - 30, cy + 2];
  const things = [
    { draw: third + place(inside(), cx, cy) },
    { outline: flatOutline(cx + 66, cy - 4), draw: flat(cx + 66, cy - 4) },
    { outline: flatOutline(cx + 70, cy - 13), draw: flat(cx + 70, cy - 13) },
    { outline: flatOutline(cx + 64, cy - 22), draw: flat(cx + 64, cy - 22) },
    { outline: mapped(PURSE, set(px, py)) + mapped(FRILL, set(px, py)), draw: place(purse(), px, py) },
    { outline: flatOutline(cx - 112, cy + 1), draw: flat(cx - 112, cy + 1) },
    // the bowl's front hides what stands in it
    { outline: `M${cx - R} ${cy}L${cx - R + 7} ${cy + 1}A${R - 7} 11.5 0 0 0 ${cx + R - 7} ${cy + 1}L${cx + R} ${cy}V${cy + 100}H${cx - R}Z`, draw: place(pan(), cx, cy) },
  ];
  return (
    layers('s', BOX, things) + hung +
    // the shackle on the beam, two rings, and the cap the chains hang from
    body(saddle(cx, 6), 0.3, 1.3) + ring(cx, AXIS + 17, 6.5, 1.4) + ring(cx, AXIS + 28, 5, 1.3) +
    place(body('M-13 24C-14 13-7 9-2 4C-1 3 0 1 0-1C0 1 1 3 2 4C7 9 14 13 13 24Z', 0.16, 1.3) + pen('M-13 20H13', 0.8) + dot(0, 14, 1.8), cx, AXIS + 34)
  );
}
const saddle = (x, w) => `M${x - w} ${AXIS - 10}H${x + w}V${AXIS + 10}H${x - w}Z`;
const CHEEK = 'M-25 100V50H-19V100ZM25 100V50H19V100Z';
/** `weight`: where the small weight hangs. At 432 it is beside a short heading, at 760 between the words and the pan */
export const steelyard = (weight = 432) =>
  drawing(
    BOX,
    layers('b', BOX, [
      { draw: beam(weight) },
      { outline: saddle(weight, 7), draw: poise(weight) },
      { outline: saddle(HOOK, 6), draw: '' },
      { outline: mapped(CHEEK, set(PIVOT, 0)), draw: handle() },
      { outline: `M${PIVOT - 15.5} ${AXIS}A15.5 15.5 0 0 0 ${PIVOT + 15.5} ${AXIS}A15.5 15.5 0 0 0 ${PIVOT - 15.5} ${AXIS}Z`, draw: pivot() },
    ]) + scales(),
  );

/** For a phone: the same scales, small, over the heading and beside it. The pan ends above the first line */
export function steelyardSmall() {
  const [y, pivot, hook, weight] = [24, 260, 300, 84];
  const [rim, r] = [86, 42];
  const block = (x, w, h) => `M${f(x)} ${f(y - h)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
  const beamOf = [[8, 112, 2], [120, 82, 2.8], [202, 116, 3.6]];
  const marks = Array.from({ length: 28 }, (_, i) => 246 - i * 8).filter((x) => x > 14 && Math.abs(x - weight) > 7 && Math.abs(x - 120) > 5 && Math.abs(x - 202) > 5);
  const almond = 'M0-15C5-11 10-6 10 1C10 8 5 13 0 15C-5 13-10 8-10 1C-10-6-5-11 0-15Z';
  const leaf = 'M0 0C.6-4 3-6.500 7.500-7C7-2.500 4.500.500 0 0Z';
  const bowl = `M${-r} 0C${-r + 2} 12-16 20 0 20C16 20 ${r - 2} 12 ${r} 0`;
  const bag = 0.29;
  const things = [
    { draw: pen(`M${-r} 0A${r} 5 0 0 1 ${r} 0`, 1) },
    { outline: mapped(PURSE + FRILL, set(-8, 0, 0, bag)), draw: body(mapped(PURSE + FRILL, set(-8, 0, 0, bag)), 0.16, 1.1) + pen(mapped('M-17-75H14M-9-71C-14-58-24-50-28-40M1-71C2-58 6-50 7-38M10-71C16-60 28-52 33-42M-72-26C-40-10 40-10 74-26', set(-8, 0, 0, bag)), 0.8) },
    ...[[23, 0], [25, -4], [22, -8]].map(([u, v]) => ({ outline: oval(u, v, 7.5, 3), draw: body(oval(u, v, 7.5, 2.2), 0.3, 1) })),
    { outline: `${bowl}A${r} 5 0 0 1 ${-r} 0Z`, draw: body(`${bowl}A${r} 5 0 0 1 ${-r} 0Z`, 0.14, 1.2) + pen(`M${-r + 1.500} 5A${r} 5 0 0 0 ${r - 1.500} 5`, 0.8) + pen('M-27 9.500C-24 13-18 17-13 18.500M-14 10.500C-12 14-8 18-5 19.500M0 11V20M14 10.500C12 14 8 18 5 19.500M27 9.500C24 13 18 17 13 18.500', 0.7) + dot(0, 21.400, 1.400) },
  ];
  const chainTo = (u, v) => `M${hook} ${y + 12}L${hook + u} ${rim + v}`;
  return drawing(
    [0, 0, 350, 112],
    body(beamOf.map(([x, w, h]) => block(x, w, h)).join(''), 0.16, 1.1) + pen(marks.map((x, i) => `M${x} ${f(y - (x < 120 ? 2 : x < 202 ? 2.8 : 3.6))}V${i % 5 ? y : y + 2}`).join(''), 0.7) +
      body(block(117.500, 5, 4.300) + block(199.500, 5, 5.200), 0.4, 0.9) + dot(6, y, 1.800) +
      place(body('M0 0C4-7 12-7 20 0C12 7 4 7 0 0Z', 0.2, 1), 318.400, y) +
      // the arch it hangs from, and its bolt
      pen(`M${pivot - 10} ${y + 5}V14C${pivot - 10} 8 ${pivot - 3} 8 ${pivot} 1C${pivot + 3} 8 ${pivot + 10} 8 ${pivot + 10} 14V${y + 5}`, 1.2) + body(oval(pivot, y, 5.500), 0.5, 1.1) +
      // the weight
      body(block(weight - 3.500, 7, 4.500), 0.4, 1) + ring(weight, y + 8, 2.800, 1) + place(body(almond, 0.14, 1.1) + pen('M0 9V-4', 0.8) + body(`${leaf}${mapped(leaf, ([u, v]) => [-u, v])}`, 0.4, 0.7) + body('M0-3C-2.500-5.500-2-8 0-10.500C2-8 2.500-5.500 0-3Z', 0.4, 0.7), weight, y + 26) +
      place(layers('t', [-50, -60, 100, 90], things), hook, rim) +
      pen(chainTo(-r + 2, -1) + chainTo(r - 2, -1) + chainTo(12, -4), 1.7, " stroke-dasharray='3 2.6'") + body(block(hook - 3, 6, 5), 0.5, 1) + ring(hook, y + 9, 2.800, 1),
  );
}
