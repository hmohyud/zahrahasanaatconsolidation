/**
 * A pair of carved doors under a keel arch, one leaf standing open. Their panels, a star of interlaced straps
 * between two of running vine in beaded rails, follow the wooden doors of the Fatimid palaces and the pair that
 * al-Hakim gave to al-Azhar (1010); over them is a pierced screen like those in the windows of the mosques. The
 * lamp inside throws its light out over the steps, to the left, where the words are.
 */
import { f, line, spin, starsIn } from '../tools.mjs';
import { sheet, cover, PAPER, tone, placed, path, moved, KEEL, arch, shell, beadsOn, octagons, weave, clip } from './lib.mjs';
import * as vine from './panel.mjs';

const [STILE, RAIL] = [7.5, 7]; // the beaded frame of a leaf, and what divides its panels
const SET = 14; // how deep the doors stand in the wall
const OPEN = (50 * Math.PI) / 180;
const FAR = 620;

/* ---- what every doorway is made of ---- */
const petal = [[[0, -2.6], [-3.6, -6], [-3, -9], [0, -12]], [[0, -12], [3, -9], [3.6, -6], [0, -2.6]]];
const flower = [0, 45, 90, 135, 180, 225, 270, 315].map((turn) => moved(petal, (p) => spin(p, turn)));
const scroll = `<g id='v' stroke-width='.9'><path d='${vine.stem}'/><path d='${vine.leaf}${vine.sprig}' ${tone()}/><path d='${vine.veins}' stroke-width='.6'/></g>`;
const CELL = 42; // the screen over the doors: one star and what joins it to the next
const inCell = (n) => n > CELL * 1.5 - 0.1 && n < CELL * 2.5 - 0.1;
const star = weave(octagons(CELL, 5, 5), 67.5, 4.2, ([x, y]) => inCell(x) && inCell(y)).map((s) => line(s.map(([x, y]) => [x - 2 * CELL, y - 2 * CELL]), true));
const starLines = octagons(CELL, 1, 1).slice(0, 3).flatMap((tile) => starsIn(tile, 67.5)).map((run) => line(run)).join('');
const { ribs, caps } = shell(19, 19 * KEEL, 4, 9);
const niche =
  `<g id='n'><path d='${arch(23, 23 * KEEL, 0, { leg: 92 })}M-26 92H26V96.5H-26Z'/>` +
  `<path d='${ribs}${caps}M-19 5V88M19 5V88M-23 0H-18V5H-23M23 0H18V5H23M-23 88H-18M23 88H18' stroke-width='.8'/></g>`;

/** A doorway whose threshold has its middle at (axis, floor). A leaf is `wide` and `high`; `eye` is where the
 *  whole is seen from; `inner` and `lit` fill what shows of the room, and the holes of the screen; `plain` leaves
 *  out what would be too fine in a small picture. Gives its parts, and `seen`, the place on the page of a point
 *  x across, `up` from the threshold and z behind the front of the wall. */
function doorway({ axis, floor, wide, high, eye, inner = tone(0.2), lit = tone(0.2), plain = false }) {
  const seen = (x, up, z) => {
    const k = FAR / (FAR + z);
    return [eye[0] + (x - eye[0]) * k, eye[1] + (floor - eye[1] - up) * k];
  };
  // a point of either leaf: u from its hinge, v from its foot
  const closed = (u, v) => seen(axis + wide - u, v, SET);
  const open = (u, v) => seen(axis - wide + u * Math.cos(OPEN), v, SET + u * Math.sin(OPEN));

  /* the carving of a leaf */
  const size = wide - 2 * STILE; // of the star
  const low = (high - size - 2 * STILE - 2 * RAIL) / 2; // how high the panels of vine are
  const panels = [[STILE, low], [STILE + low + RAIL, size], [high - STILE - low, low]]; // foot and height of each
  const straps = weave(octagons(size, 1, 1), 67.5, 5).map((s) => clip(s, size / 2)).filter((s) => s.length > 2);
  /** The leaf whose points `put(u, v)` places on the page, with this many beads across it */
  const carved = (put, across) => {
    const field = (u0, v0, u1, v1) => line([put(u0, v0), put(u1, v0), put(u1, v1), put(u0, v1)], true);
    const beads = (u0, v0, u1, v1, n) => beadsOn(line([put(u0, v0), put(u1, v1)]), n, 2.2);
    const onStar = ([x, y]) => put(wide / 2 + x, panels[1][0] + size / 2 - y);
    // either half of a scroll takes the slant that its half of the panel has on the page
    const half = ([foot, tall], q) => {
      const v = foot + tall / 2;
      const [middle, end] = [put(wide / 2, v), put(wide / 2 + (q * size) / 2, v)];
      const [top, bottom] = [v - low / 2, v + low / 2].map((y) => put(wide / 2 + (q * size) / 4, y));
      const x = end.map((n, i) => ((n - middle[i]) * q) / 34.5);
      const y = top.map((n, i) => (n - bottom[i]) / 43);
      return `<use href='#v' transform='matrix(${[...x, ...y].map((n) => (n * -q).toFixed(3)).join(' ')} ${middle.map(f).join(' ')})'/>`;
    };
    const leaf = `<path ${PAPER} d='${field(0, 0, wide, high)}'/>`;
    const fields = panels.map(([foot, tall]) => field(STILE, foot, wide - STILE, foot + tall)).join('');
    const scrolls = [panels[0], panels[2]].map((p) => half(p, 1) + half(p, -1)).join('');
    if (plain) return `${leaf}<path d='${starsIn(octagons(size, 1, 1)[0], 67.5).map((run) => line(run.map(onStar))).join('')}${fields}' stroke-width='2.4'/>${scrolls}`;
    return (
      `${leaf}<path d='${straps.map((s) => line(s.map(onStar), true)).join('')}' stroke-width='.9' ${tone()}/><path d='${flower.map((p) => path(moved(p, onStar))).join('')}' stroke-width='.8'/>` +
      `<path d='${fields}' stroke-width='1.1'/>${scrolls}` +
      [STILE / 2, wide - STILE / 2].map((u) => beads(u, 2, u, high - 2, Math.round(high / 5.1))).join('') +
      [STILE / 2, panels[1][0] - RAIL / 2, panels[2][0] - RAIL / 2, high - STILE / 2].map((v) => beads(STILE, v, wide - STILE, v, across)).join('')
    );
  };
  const handle = (put) => {
    const u = wide - STILE / 2;
    const [x, y] = put(u, panels[1][0] + size / 2);
    const narrow = Math.abs(put(u - 5, 0)[0] - x) / 5;
    return `<g transform='translate(${f(x)} ${f(y)})scale(${narrow.toFixed(2)} 1)'><circle cy='6' r='6.2' stroke='#000' stroke-width='3.4'/><circle cy='6' r='6.2'/><circle r='2.4' ${PAPER}/></g>`;
  };

  /* the arch, with the pierced screen in it */
  const h = wide * KEEL;
  const spring = high + 10; // above the threshold
  const screen =
    `<g transform='translate(${seen(axis, spring, SET).map(f).join(' ')})scale(${(FAR / (FAR + SET)).toFixed(3)})'><path d='${arch(wide, h, 0, { close: true })}' ${lit} stroke='none'/><g clip-path='url(#y)' stroke-width='.9'>` +
    [-2, -1, 0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => `<use href='#j' x='${i * CELL}' y='${-j * CELL - 21}'/>`)).join('') +
    `</g><path d='M${-wide} 0V10H${wide}V0Z' ${PAPER}/>${plain ? '' : beadsOn(`M${-wide} 5H${wide}`, Math.round(wide / 2.93), 2.2)}<path d='${arch(wide, h)}'/></g>`;
  const at = { cx: axis, cy: floor - spring };
  const outlines = `<path d='${arch(wide, h, 0, { ...at, leg: floor })}'/><path d='${arch(wide, h, 14.8, at)}'/>`;
  const mouldings = plain ? outlines : `${outlines}<path d='${arch(wide, h, 3.4, at)}${arch(wide, h, 11.4, at)}' stroke-width='.8'/>${beadsOn(arch(wide, h, 7.4, at), Math.round(wide / 1.577), 2.8)}`;
  const column = plain
    ? `<path id='c' ${PAPER} d='M-8 0V-9H8V0M-5-9V${14 - spring}H5V-9M-8 ${14 - spring}V${-spring}H8V${14 - spring}Z'/>`
    : `<g id='c'><path ${PAPER} d='M-7.4 0V-6H7.4V0M-6.4-6C-8-7-8-9.6-6.4-10.6H6.4C8-9.6 8-7 6.4-6ZM-4-10.6V${21 - spring}H4V-10.6` +
    `${placed('M-5 21H5V18.4H-5ZM-4.2 18.4C-4.6 10-7 9-7.4 4H7.4C7 9 4.6 10 4.2 18.4ZM-7.4 4V0H7.4V4', 0, -spring)}'/><path d='M1.5-10.6V${21 - spring}' stroke-width='.8'/></g>`;
  const columns = [-1, 1].map((q) => `<use href='#c' x='${f(axis + q * (wide + 7.4))}' y='${floor}'/>`).join('');

  /* inside: the lamp in the gap */
  const gap = [open(wide, 0)[0], seen(axis, 0, 20)[0]]; // what is left open between the leaves
  const inside = `<path d='${line([open(0, 0), open(0, high), closed(wide, high), closed(wide, 0)], true)}' ${inner} stroke='none'/>`;
  const lamp = plain
    ? `<path ${PAPER} stroke-width='2.4' d='${placed('M0-45V0M-9.4 0H9.4C7.6 5 5.4 7 4.6 10C10.4 13 11 22 4.4 26H-4.4C-11 22-10.4 13-4.6 10C-5.4 7-7.6 5-9.4 0Z', (gap[0] + gap[1]) / 2, floor - high * 0.724)}'/>`
    : `<g transform='translate(${f((gap[0] + gap[1]) / 2)} ${f(floor - high * 0.724)})' stroke-width='1'><path d='M0-45V-14M0-14L-8.6 0M0-14L8.6 0M0-14V0' stroke-width='.8'/>` +
    `<path ${PAPER} d='M-9.4 0H9.4C7.6 5 5.4 7 4.6 10C10.4 13 11 22 4.4 26H-4.4C-11 22-10.4 13-4.6 10C-5.4 7-7.6 5-9.4 0ZM-4.4 26L-5.8 30H5.8L4.4 26'/><path d='M-4.6 10H4.6M-9 17.6H9' stroke-width='.8'/></g>` +
    `<path d='M${f(gap[0])} ${f(floor - high * 0.23)}H${f(gap[1])}' stroke-width='.8'/>`;

  return {
    seen,
    defs: `<clipPath id='y'><path d='${arch(wide, h, 0, { close: true })}'/></clipPath>${plain ? `<path id='j' d='${starLines}' stroke-width='2'/>` : `<path id='j' d='${star.join('')}' ${PAPER}/>`}`,
    column,
    body:
      `<path d='${arch(wide, h, 14, { ...at, leg: floor, close: true })}' ${PAPER} stroke='none'/>` + inside + lamp + carved(open, Math.round(wide / 10.2)) + (plain ? '' : handle(open)) + carved(closed, Math.round(wide / 6.3)) + (plain ? '' : handle(closed)) +
      `<path d='${line([seen(axis, 0, 20), seen(axis, high, 20)])}'/>` + screen + mouldings + columns,
  };
}

/** Steps down from the threshold, over the whole width, and the light that falls on them through the open leaf.
 *  `levels`: where each step begins and ends, in front of the wall; `flame`: x of the light, and how far
 *  inside it is. Gives the two paths of the steps and the three of the light. */
function stairs({ axis, wide, seen, width, rise, levels, flame, count }) {
  const steps = levels.slice(1).map(([z], k) => [k, k + 1].map((n) => `M0 ${f(seen(0, -rise * n, z)[1])}H${width}`).join('')).join('');
  /** Where the light that passes x at depth z falls on level k, at depth `to` */
  const falls = ([x, z], to, k) => seen(flame[0] + ((x - flame[0]) * (flame[1] - to)) / (flame[1] - z), -rise * k, to);
  // behind the edge of a step the next one stays dark for a little
  const lit = levels.map(([from, to], k) => [k ? from - 6 : from, to]);
  const [jamb, leaf] = [[axis - wide, 0], [axis, 17]]; // what the light passes between
  const patch = lit.map(([from, to], k) => line([falls(jamb, from, k), falls(leaf, from, k), falls(leaf, to, k), falls(jamb, to, k)], true)).join('');
  const rays = Array.from({ length: count }, (_, i) => [jamb[0] + (wide * i) / (count - 1), (17 * i) / (count - 1)]).map((ray) => lit.map(([from, to], k) => line([falls(ray, from, k), falls(ray, to, k)])).join('')).join('');
  return { steps, patch, rays };
}
/** White that fades from x, y on: `strength` there, nothing at rx, ry from it */
const fading = (id, strength, x, y, rx, ry) =>
  `<radialGradient id='${id}' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='1' gradientTransform='translate(${x} ${y})scale(${rx} ${ry})'><stop stop-color='#fff' stop-opacity='${strength}'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient>`;
/** The courses of the wall: rows `tall`, from x0 to x1, their joints 50 apart around the door */
const courses = (axis, floor, wide, rows, tall, x0, x1) =>
  Array.from({ length: rows }, (_, i) => {
    const y = floor - 13 - i * tall;
    const joints = Array.from({ length: 8 }, (_, k) => axis - 225 + k * 50 + (i % 2) * 25).filter((x) => Math.abs(x - axis) > wide - 22);
    return `M${x0} ${y}H${x1}${joints.map((x) => `M${x} ${y}v-${tall}`).join('')}`;
  }).join('');

/* ---- beside a page's opening words ---- */
export default (() => {
  const box = [0, 0, 560, 400];
  const [axis, floor, wide] = [396, 302, 82];
  const { seen, defs, column, body } = doorway({ axis, floor, wide, high: 174, eye: [190, 122] });
  const { steps, patch, rays } = stairs({ axis, wide, seen, width: 560, rise: 8, levels: [[0, -27], [-27, -56], [-56, -200]], flame: [520, 146], count: 10 });
  const niches = [-146, 146].map((x) => `<use href='#n' x='${axis + x}' y='${floor - 128}'/>`).join('');
  const high = cover('s', [0, 0, 560, 300], [[0, 1], [0.55, 0.1], [1, 0]], " x2='0' y2='1'"); // the wall fades upwards,
  const sides = cover('t', box, [[0.18, 1], [0.5, 0.1], [0.86, 0.1], [1, 1]]); // and to the sides,
  const edges = cover('u', box, [[0, 1], [0.2, 0.35], [0.45, 0], [0.88, 0], [1, 1]]); // and in the end everything does
  return sheet(
    box,
    sides[0] + edges[0] + high[0] + column + niche + defs + scroll + fading('l', 0.3, 350, floor - 4, 350, 102) + fading('k', 1, 350, floor - 4, 350, 102),
    `<path d='${courses(axis, floor, wide, 12, 23, 110, 556)}' stroke-width='.7' opacity='.55'/>` + high[1] + niches + sides[1] + body +
      `<path d='M0 ${floor}H${axis - wide}M${axis + wide} ${floor}H560'/><path d='${steps}' stroke-width='1.1'/><path d='${patch}' fill='url(#l)' stroke='none'/><path d='${rays}' stroke='url(#k)' stroke-width='.8'/>` + edges[1],
  );
})();

/* ---- behind a page's title ---- */
export const header = (() => {
  const box = [0, 0, 760, 420];
  const [axis, floor, wide] = [596, 338, 88];
  const { seen, defs, column, body } = doorway({ axis, floor, wide, high: 186, eye: [280, 236], inner: "fill='url(#o)'", lit: "fill='url(#i)'" });
  const { steps, patch, rays } = stairs({ axis, wide, seen, width: 760, rise: 8, levels: [[0, -34], [-34, -280]], flame: [axis + 150, 124], count: 10 });
  const niches = [-160, 160].map((x) => `<use href='#n' x='${axis + x}' y='${floor - 140}'/>`).join('');
  const high = cover('s', [0, 0, 760, 338], [[0, 0.9], [0.55, 0.1], [1, 0]], " x2='0' y2='1'"); // the wall fades upwards,
  const sides = cover('t', box, [[0.4, 1], [0.68, 0.1], [0.95, 0.1], [1, 0.3]]); // and towards the words,
  const edges = cover('u', box, [[0, 1], [0.3, 0.3], [0.5, 0]]); // and in the end everything does
  return sheet(
    box,
    sides[0] + edges[0] + high[0] + column + niche + defs + scroll + fading('l', 0.7, axis - 60, floor, 560, 120) + fading('k', 0.8, axis - 60, floor, 560, 120) + fading('o', 0.62, axis - 26, floor - 110, 62, 160) + fading('i', 0.46, 0, 50, 150, 170),
    `<path d='${courses(axis, floor, wide, 14, 24, 240, 760)}' stroke-width='.7' opacity='.55'/>` + high[1] + niches + sides[1] + body +
      `<path d='M0 ${floor}H${axis - wide}M${axis + wide} ${floor}H760'/><path d='${steps}' stroke-width='1.1'/><path d='${patch}' fill='url(#l)' stroke='none'/><path d='${rays}' stroke='url(#k)' stroke-width='.8'/>` + edges[1],
    { ground: 'dark', light: 0.72 },
  );
})();

/* ---- the same on a phone, along the foot ---- */
export const small = (() => {
  const box = [0, -8, 980, 368];
  const [axis, floor, wide] = [800, 294, 84];
  const { seen, defs, column, body } = doorway({ axis, floor, wide, high: 172, eye: [430, 200], inner: "fill='url(#o)'", lit: "fill='url(#i)'", plain: true });
  const { patch, rays } = stairs({ axis, wide, seen, width: 980, rise: 0, levels: [[0, -250]], flame: [axis + 150, 124], count: 7 });
  return sheet(
    box,
    column + defs + scroll + fading('l', 0.7, axis - 60, floor, 720, 110) + fading('k', 0.8, axis - 60, floor, 720, 110) + fading('o', 0.62, axis - 26, floor - 100, 62, 150) + fading('i', 0.46, 0, 50, 150, 170),
    `${body}<path d='M0 ${floor}H${axis - wide}M${axis + wide} ${floor}H980'/><path d='${patch}' fill='url(#l)' stroke='none'/><path d='${rays}' stroke='url(#k)' stroke-width='2'/>`,
    { ground: 'dark', light: 0.8, weight: 2.6, x: [[0, 0], [0.6, 1]] },
  );
})();
