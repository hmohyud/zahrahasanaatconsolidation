/**
 * Paper kites, as children fly them from the roofs of Thane in January. The house stands at the window's edge; its
 * parapet of small keel arches is as high as a child, so that of those who fly them only the strings are seen, and
 * a reel that lies on the coping. The large kite is near, each smaller one is closer to the words, and the ribbon
 * of the large one runs out towards them. They are the square kites of India: a straight spine, a bent bow, a small
 * fan of a tail. The paper of the large one is inlaid like the cover of a book, with a rosette in the middle and a
 * piece in each corner.
 */
import { at, f } from '../tools.mjs';
import { beaded, beadRing, body, dot, drawing, layers, mapped, oval, pen, place, ring, set, strung, track, wash } from './tools.mjs';

// the house goes on to the left as far as a window is wide, and downwards behind the section's edge
const BOX = [-480, 0, 1272, 1000];
const point = (r, deg, x = 0, y = 0) => at(r, deg, x, y).map(f).join(' ');

/* ---- a kite, 100 tall, around the place where its bow would cross its spine */

const SAIL = 'M0-46C-19-32-38-17-57-1C-39 17-17 38 0 56C17 38 39 17 57-1C38-17 19-32 0-46Z';
const HEM = 'M0-40C17-28 33-15 49-1C34 14 15 32 0 48C-15 32-34 14-49-1C-33-15-17-28 0-40Z'; // a little inside its edge
/** Its beaded seam, on the large one: each side with its number of beads, so that one stands in every corner */
const SEAM = [['M0-43C-18-30-35.500-16-53-1', 32], ['M-53-1C-36.500 15.500-16 35 0 52', 35], ['M0 52C16 35 36.500 15.500 53-1', 35], ['M53-1C35.500-16 18-30 0-43', 32]];
const BOW = 'M-57-1C-42-11-20-27 0-27C20-27 42-11 57-1';
const FAN = 'M0 52L-13 72C-8 69-4 71 0 74C4 71 8 69 13 72Z';

/** A piece of paper in a corner, pleated: from `a` to `b` degrees around the corner x, y */
function corner(x, y, a, b, r, n) {
  const ray = (i) => a + ((b - a) * i) / n;
  const edge = Array.from({ length: n }, (_, i) => `Q${point(r + 3.6, (ray(i) + ray(i + 1)) / 2, x, y)} ${point(r, ray(i + 1), x, y)}`).join('');
  return {
    piece: `M${f(x)} ${f(y)}L${point(r, a, x, y)}${edge}Z`,
    pleats: Array.from({ length: n - 1 }, (_, i) => `M${point(r * 0.3, ray(i + 1), x, y)}L${point(r, ray(i + 1), x, y)}`).join(''),
  };
}
const CORNERS = [corner(0, -40, 38.5, 141.5, 14, 6), corner(49, -1, 135.5, 218.5, 14, 5), corner(-49, -1, -38.5, 44.5, 14, 5), corner(0, 48, 225, 315, 14, 5)];

/** A rosette whose petals turn like a wheel in the wind */
function whirl(n, r, R) {
  const [a, bend] = [360 / n, 46];
  const blade = (i, back) => (back ? `L${point(R, a * i + bend)}Q${point(R * 0.62, a * i + bend * 0.28)} ${point(r, a * i)}` : `M${point(r, a * i)}Q${point(R * 0.62, a * i + bend * 0.28)} ${point(R, a * i + bend)}`);
  return {
    lines: Array.from({ length: n }, (_, i) => blade(i)).join(''),
    every: Array.from({ length: n / 2 }, (_, i) => `${blade(2 * i)}${blade(2 * i + 1, true)}Z`).join(''),
  };
}
/** Lobes around a circle, their points at r, their backs at `out` */
const lobes = (n, r, out) => `M${point(r, -90 - 180 / n)}${Array.from({ length: n }, (_, i) => `Q${point(out, (360 * i) / n - 90)} ${point(r, (360 * i) / n - 90 + 180 / n)}`).join('')}Z`;

/** One kite, set into the sky by `to`. The farther away, the less can be seen of its inlay */
function kite(to, near) {
  const d = (path) => mapped(path, to);
  const wheel = near === 2 ? whirl(14, 3, 11.5) : whirl(10, 2, 9);
  const paper = {
    2: () =>
      wash(d(SAIL + HEM), 0.2, " fill-rule='evenodd'") + pen(d(HEM), 0.9) + SEAM.map(([side, n]) => strung(d(side), 1.6, n)).join('') +
      body(d(CORNERS.map((c) => c.piece).join('')), 0.2, 1) + pen(d(CORNERS.map((c) => c.pleats).join('')), 0.7) +
      body(d(lobes(12, 15.5, 21)), 0.18, 1.2) + pen(d(oval(0, 0, 14)), 0.8) + wash(d(wheel.every), 0.34) + pen(d(wheel.lines + oval(0, 0, 11.5) + oval(0, 0, 3)), 0.8) +
      body(d('M-22-1C-25-4.500-28.500-4.500-32-1C-28.500 2.500-25 2.500-22-1ZM22-1C25-4.500 28.500-4.500 32-1C28.500 2.500 25 2.500 22-1ZM0 21C-3.600 24-3.600 28 0 31.500C3.600 28 3.600 24 0 21Z'), 0.34, 0.9),
    1: () =>
      wash(d('M0-46C-19-32-38-17-57-1H0ZM0 56C17 38 39 17 57-1H0Z'), 0.26) + pen(d(`M-57-1H57${HEM}`), 0.7) +
      body(d(oval(0, -1, 13)), 0.14, 1) + wash(d(mapped(wheel.every, ([x, y]) => [x, y - 1])), 0.36) + pen(d(mapped(wheel.lines + oval(0, 0, 9.5), ([x, y]) => [x, y - 1])), 0.7),
    0: () => wash(d('M-57-1C-39 17-17 38 0 56C17 38 39 17 57-1Z'), 0.3) + pen(d('M-57-1H57'), 0.8) + body(d(oval(0, -1, 10)), 0.24, 0.9),
  }[near];
  return body(d(FAN), 0.24, 1.1) + pen(d('M0 54V72M0 54L-6 69M0 54L6 69'), 0.7) + body(d(SAIL), 0.07, 1.4) + pen(d(near === 2 ? 'M0-46V-19M0 32V56' : 'M0-46V56'), 0.7) + pen(d(BOW), 0.9) + paper();
}
const outlineOf = (to) => mapped(SAIL + FAN, to);

/* ---- strings, a tail, a reel */

/** A string that hangs a little between two points */
const hanging = ([x, y], [u, v], sag) => `M${f(x)} ${f(y)}C${f(x + (u - x) * 0.3)} ${f(y + (v - y) * 0.34 + sag)} ${f(x + (u - x) * 0.64)} ${f(y + (v - y) * 0.7 + sag)} ${f(u)} ${f(v)}`;

/** A place on an even curve through all of `stops`, t from 0 to 1 */
const through = (stops) => (t) => {
  const s = Math.min(stops.length - 1.0001, Math.max(0, t * (stops.length - 1)));
  const [i, u] = [Math.floor(s), s % 1];
  const [a, b, c, d] = [stops[i - 1] || stops[i], stops[i], stops[i + 1], stops[i + 2] || stops[i + 1]];
  return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3));
};
/** A ribbon along `way`, `w` wide at its beginning, that turns over `turns` times */
function ribbon(way, w, turns) {
  const side = (s) => (t) => {
    const [a, b, p] = [way(t - 2e-3), way(t + 2e-3), way(t)];
    const k = (s * w * Math.cos(Math.PI * (turns * t + 0.13)) * (1 - 0.5 * t)) / 2 / Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - (b[1] - a[1]) * k, p[1] + (b[0] - a[0]) * k];
  };
  // from one crossing of its edges to the next it shows its front, then its back
  const ends = [0, ...Array.from({ length: Math.ceil(turns) }, (_, i) => (i + 0.37) / turns).filter((t) => t > 0.01 && t < 0.99), 1];
  const pieces = ends.slice(1).map((b, i) => {
    const n = Math.max(2, Math.round((b - ends[i]) * 22));
    return `${track(side(1), ends[i], b, n)}${track(side(-1), b, ends[i], n).replace('M', 'L')}Z`;
  });
  return { outline: pieces.join(''), draw: pieces.map((d, i) => body(d, i % 2 ? 0.36 : 0.12, 1.1)).join('') };
}

/** The reel the strings are wound on, lying on its side */
const REEL = 'M-52-4H-24C-24-20-14-20-13-16H13C14-20 24-20 24-4H52V4H24C24 20 14 20 13 16H-13C-14 20-24 20-24 4H-52Z';
function reel(to) {
  const d = (path) => mapped(path, to);
  const thread = Array.from({ length: 8 }, (_, i) => `M${f(-11 + i * 3.2)}-12.500C${f(-8.5 + i * 3.2)}-6 ${f(-8.5 + i * 3.2)} 6 ${f(-11 + i * 3.2)} 12.500`).join('');
  const handle = 'M22-3.500C28-3.500 29-2.500 32-2.500C36-2.500 37-4.500 42-4.500C48-4.500 51-3 51 0C51 3 48 4.500 42 4.500C37 4.500 36 2.500 32 2.500C29 2.500 28 3.500 22 3.500Z';
  const disc = (x) => body(d(oval(x, 0, 5, 18)), 0.16, 1.3) + pen(d(oval(x - 1, 0, 2.4, 9)), 0.7);
  return (
    body(d(handle + mapped(handle, ([x, y]) => [-x, y])), 0.2, 1.2) + pen(d('M32-2.500V2.500M-32-2.500V2.500'), 0.8) +
    body(d('M-16-12.500C-6-14.500 6-14.500 16-12.500V12.500C6 14.500-6 14.500-16 12.500Z'), 0.28, 1.1) + pen(d(thread), 0.7) + disc(-18) + disc(18)
  );
}

/* ---- the roof they are flown from */

const COPING = 486;
/** One small arch of the parapet, 24 wide: half a pier on each side of the opening */
const BAY = (() => {
  const [top, spring, foot] = [COPING + 11, COPING + 35, COPING + 66];
  const opening = (s) => `V${spring}C${s * 8.5} ${spring - 8} ${s * 5.4} ${spring - 11.5} ${s * 2.8} ${spring - 13.5}C${s * 1.2} ${spring - 14.6} ${s * 0.4} ${spring - 16} 0 ${spring - 18}`;
  const side = (s) => `M${s * 8.5} ${foot}${opening(s)}`;
  return wash([-1, 1].map((s) => `${side(s)}V${top}H${s * 12}V${foot}Z`).join(''), 0.2) + pen(side(-1) + side(1), 0.9) + pen(`M12 ${spring + 2}V${foot}`, 0.5);
})();
/** The house: a parapet that ends in a corner post at `right`, a row of beads under it, and in the wall a window */
function house(right) {
  const [left, foot] = [BOX[0], BOX[1] + BOX[3]];
  const [post, many] = [26, 9]; // up to 1440 px the window's edge is at x = 133, so that it cuts an arch and no post
  const posts = [];
  const bays = [];
  for (let x = right - post; x > left; x -= many * 24 + post) {
    posts.push(x);
    for (let i = 0; i < many; i++) bays.push(`<use href='#b' x='${f(x - 12 - 24 * i)}'/>`);
  }
  const block = (x, y, w, h) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  const [axis, half, spring] = [right - 114, 50, 742];
  const arch = (out) => {
    const [w, k] = [half + out, 1 + out / 60];
    const side = (s) => [[1, -0.375], [0.88, -0.58], [0.63, -0.716], [0.42, -0.83], [0.15, -0.864], [0, -1]].map(([u, v]) => [f(axis + s * u * w), f(spring + v * 48 * k)].join(' '));
    const [l, r] = [side(-1), side(1)];
    return `M${axis - w} ${foot}V${spring}C${l[0]} ${l[1]} ${l[2]}C${l[3]} ${l[4]} ${l[5]}C${r[4]} ${r[3]} ${r[2]}C${r[1]} ${r[0]} ${axis + w} ${spring}V${foot}`;
  };
  const net = Array.from({ length: 24 }, (_, i) => `M${axis - half} ${640 + i * 20}l100 100M${axis + half} ${640 + i * 20}l-100 100`).join('');
  const bud = 'M0 0C-8.500-3-8-10 0-19C8-10 8.500-3 0 0Z';
  return {
    outline: `${block(left, COPING, right + 5 - left, 11)}${block(left, COPING + 11, right - left, foot)}${mapped(bud, set(right - post / 2, COPING - 7))}${block(right - post - 1, COPING - 7, post + 2, 8)}`,
    draw:
      `<defs><g id='b'>${BAY}</g><clipPath id='w'><path d='${arch(0)}Z'/></clipPath></defs>` +
      bays.join('') +
      body(block(left, COPING, right + 5 - left, 8), 0.3, 1.2) + pen(`M${left} ${COPING + 11}H${right}`, 0.8) +
      posts.map((x) => body(block(x, COPING + 11, post, 55), 0.12, 1.1) + ring(x + 13, COPING + 38, 9, 0.9) + beadRing(x + 13, COPING + 38, 5.6, 1.5, 8) + dot(x + 13, COPING + 38, 1.6)).join('') +
      // the corner post stands higher
      body(block(right - post - 1, COPING - 7, post + 2, 7), 0.3, 1.1) + place(body(bud, 0.2, 1.2) + pen('M0-3V-14', 0.7) + dot(0, -21, 1.6), right - post / 2, COPING - 7) +
      // the cornice, and the wall
      body(block(left, COPING + 66, right + 4 - left, 11), 0.14, 1.2) + beaded(`M${right - 1} ${COPING + 71.5}H${left}`, 2.6, 7) +
      wash(block(left, COPING + 77, right - left, foot), 0.05) + pen(`M${right} ${COPING + 77}V${foot}M${right - 6} ${foot}V${COPING + 84}H${left}`, 0.9) +
      wash(`${arch(0)}Z`, 0.12) + `<g clip-path='url(#w)'>${pen(net, 0.7)}</g>` + pen(arch(0), 1.3) + pen(arch(6), 0.8) +
      [-1, 1].map((s) => ring(axis + s * 72, 690, 11, 1) + beadRing(axis + s * 72, 690, 7.4, 1.5, 11) + dot(axis + s * 72, 690, 1.8)).join(''),
  };
}

/* ---- the two drawings */

/** Two short lines from a kite's spine meet in front of it, at its `knot`; from there a string leads to `hand` */
const string = ({ to, near, knot, hand, sag }) =>
  pen(`M${to([0, -30]).map(f).join(' ')}L${knot.join(' ')}L${to([0, 26]).map(f).join(' ')}`, 0.8) + dot(...knot, [1.1, 1.4, 1.8][near]) + pen(hanging(knot, hand, sag), 0.9);

/** Of the `sky` the kites that are farther away come first; the last has the ribbon. What stands in front of them all is `near`; it is
 *  only left out of the sky here */
const flying = (box, sky, tail, near = []) => {
  const things = sky.map((k) => ({ outline: outlineOf(k.to), draw: kite(k.to, k.near) + string(k) }));
  return drawing(box, layers('k', box, [...things.slice(0, -1), tail, things.at(-1), ...near.map(({ outline }) => ({ outline, draw: '' }))]));
};

/** In two layers, for the kites climb (styles/looks/moments.css): the roof with the reel, and the sky. The reel is at 196, 469.5 */
export function kites() {
  const lying = set(196, COPING - 16.5, 0, 0.92);
  const sky = [
    { near: 0, to: set(702, 222, -9, 0.82, 0.92), knot: [694, 231], hand: [250, COPING + 4], sag: 22 },
    { near: 1, to: set(566, 104, 12, 1.42, 0.9), knot: [552, 118], hand: [284, COPING + 4], sag: 30 },
    { near: 2, to: set(330, 182, -17, 2.7, 0.94), knot: [291, 234], hand: lying([2, -13]), sag: 8 },
  ];
  const tail = through([sky[2].to([0, 70]), [404, 432], [462, 492], [540, 474], [600, 452], [664, 486], [708, 532], [770, 520]]);
  const near = [house(356), { outline: mapped(REEL, lying), draw: reel(lying) }];
  return { roof: drawing(BOX, layers('k', BOX, near)), sky: flying(BOX, sky, ribbon(tail, 14, 7.37), near) };
}
/** For a phone: over the heading, from one edge to the other. Whoever holds the strings stands outside the picture */
export function kitesSmall() {
  const sky = [
    { near: 0, to: set(98, 29, -14, 0.5, 0.92), knot: [102, 33], hand: [400, 106], sag: 17 },
    { near: 1, to: set(320, 55, 13, 1, 0.92), knot: [331, 63], hand: [400, 93], sag: 5 },
  ];
  const tail = through([sky[1].to([0, 68]), [312, 128], [342, 135], [367, 123], [404, 132]]);
  return flying([0, 0, 390, 140], sky, ribbon(tail, 6.6, 4.37));
}
