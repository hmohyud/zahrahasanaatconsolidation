/**
 * A bridge of pointed arches, each wider than the one before: a low causeway under the words that rises to a
 * great arch at the right edge. Its stones are cushions, as round the arch of the Bab al-Futuh in Cairo (1087),
 * and no two in the great arch carry the same carving: everyone who takes part in it has cut one. Its
 * reflection is drawn only by the ripples that break it.
 */
import { curves, f, line, ngon } from '../tools.mjs';
import { cut, ease, joined, lines, shapes, shoot, trace, WASH } from './tools.mjs';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const ring = (r, x = 0, y = 0) => `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}'/>`;
const path = (...d) => `<path d='${d.join('')}'/>`;
/** The same thing n times round the middle */
const round = (n, thing, turn = 0) => range(n).map((i) => `<g transform='rotate(${f(turn + (360 * i) / n)})'>${thing}</g>`).join('');

/* What is carved on the stones, each about 28 wide, its foot towards the middle of the arch */
const petal = (a, b, w) => path(`M0 ${-a}C${w} ${f(-a - (b - a) * 0.35)} ${w} ${f(-a - (b - a) * 0.7)} 0 ${-b}C${-w} ${f(-a - (b - a) * 0.7)} ${-w} ${f(-a - (b - a) * 0.35)} 0 ${-a}Z`);
const curl = (k) => path(`M0 13C${k * 1.5} 6 ${k * 3} 2 ${k * 9} 1C${k * 13} 0 ${k * 14} -5 ${k * 10} -7C${k * 7} -8.5 ${k * 5} -5 ${k * 7.5} -3.5M${k * 2.2} 5C${k * 3} -3 ${k * 2} -8 0 -14`);
const LINK = "<rect x='-5' y='-14' width='10' height='28' rx='5'/>";
const CARVED = [
  round(8, petal(4, 14, 4)) + ring(2),
  path(line(ngon(4, 15), true), line(ngon(4, 9.5), true)) + ring(3.2),
  curl(1) + curl(-1),
  path(line(ngon(4, 14), true), line(ngon(4, 14, 45), true)) + ring(5),
  ngon(4, 7, 45).map((p) => ring(6.4, ...p)).join('') + ring(1.6),
  path(...range(5).map((i) => `M0 13C${(i - 2) * 5} 4 ${f((i - 2) * 7.4)} -4 ${f((i - 2) * 6.2)} ${f(-13 + Math.abs(i - 2) * 2.6)}`)) + range(5).map((i) => ring(2, (i - 2) * 6.6, -14.5 + Math.abs(i - 2) * 2.4)).join(''),
  ring(14) + ring(8.6) + ngon(12, 11.3).map((p) => ring(0.9, ...p)).join('') + round(8, path('M0 -2.6V-7')),
  LINK + `<g transform='rotate(90)'>${LINK}</g>`,
  path('M-13 -6C-7 -15 1 -9 0 0C-1 9 7 15 13 6M-13 -6C-14 1 -7 3 -6 -2M13 6C14 -1 7 -3 6 2') + ring(1.6, -9.6, 9) + ring(1.6, 9.6, -9),
  round(4, petal(1, 14, 5.6)) + round(4, petal(5, 13, 2.2), 45),
  path(...[...ngon(4, 9.4), ...ngon(4, 13.3, 45), [0, 0]].map((p) => line(ngon(4, 4.4, 0, ...p), true))),
  ring(13.5) + round(10, path('M0 -13.5C5 -10 5 -5 0 -3.4')) + ring(3.4),
  path(line(ngon(4, 18, 45), true), line(ngon(4, 12.6), true), line(ngon(4, 7.6, 45), true)) + ring(1.8),
  round(5, petal(5, 14, 4.6)) + ring(4),
  round(8, path('M0 -5L2.6 -9.5L0 -14L-2.6 -9.5Z')) + ring(4),
];
const carving = (i, [x, y], turn, k) =>
  `<g transform='translate(${f(x)} ${f(y)})rotate(${Math.round(turn)})scale(${f(k * 100) / 100})' fill='none' stroke='#fff' stroke-width='${f(0.95 / k)}'>${CARVED[i % CARVED.length]}</g>`;

/** One arch over the middle of its foot. Each half turns round a point a little beyond that middle; between the halves stands the keystone */
function arch({ at: [x, y], half, deep, stones, carved }, i) {
  const lift = half * 0.145;
  const middle = half + lift + deep / 2;
  const peak = (r) => Math.acos(lift / r);
  const each = peak(middle) / (stones + 0.5);
  const left = (t, r) => [x + lift - r * Math.cos(t), y - r * Math.sin(t)];
  const right = (t, r) => [x - lift + r * Math.cos(t), y - r * Math.sin(t)];
  const outline = (r) => joined(trace((t) => left(t, r), 0, peak(r), 3), trace((t) => right(peak(r) - t, r), 0, peak(r), 3));
  const worn = (v) => Math.sign(v) * Math.abs(v) ** 0.36; // a square with its corners worn round
  const air = 1.5 / middle;
  const cushion = (at) => trace(at, Math.PI / 8, Math.PI * 2.125, 8, true);
  const stone = cushion((t) => left(each / 2 + (each / 2 - air) * worn(Math.cos(t)), middle + deep * 0.47 * worn(Math.sin(t))));
  const key = cushion((t) => {
    const r = middle + deep * (0.03 + 0.5 * worn(Math.sin(t)));
    const v = worn(Math.cos(t));
    return (v < 0 ? left : right)(peak(r) + (each * stones + air - peak(r)) * Math.abs(v), r);
  });
  const degrees = (n) => (each * n * 180) / Math.PI;
  const row =
    `<g id='h${i}' fill='${WASH}' stroke='#fff' stroke-width='1.1'><path id='s${i}' d='${curves([stone])}'/>` +
    range(stones - 1).map((n) => `<use href='#s${i}' transform='rotate(${f(degrees(n + 1))} ${f(x + lift)} ${y})'/>`).join('') +
    `</g><use href='#h${i}' transform='matrix(-1 0 0 1 ${f(2 * x)} 0)'/>`;
  const k = deep / 40;
  const signs = [
    ...range(stones).map((n) => [left(each * (n + 0.5), middle), degrees(n + 0.5) - 90]),
    [[x, y - Math.sqrt(middle ** 2 - lift ** 2)], 0],
    ...range(stones).map((n) => [right(each * (stones - n - 0.5), middle), 90 - degrees(stones - n - 0.5)]),
  ];
  return {
    hole: outline(half + lift + deep + 3),
    drawn: row + shapes([key], 1.1, WASH, 0) + lines([{ ...outline(half + lift - deep * 0.09), close: false }], 0.9) + (carved ? signs.slice(0, carved).map(([p, turn], n) => carving(n, p, turn, k)).join('') : ''),
    /** what the water shows of the opening, so high up */
    open: (h) => (h < half + lift ? [-1, 1].map((side) => x + side * (Math.sqrt((half + lift) ** 2 - h * h) - lift)) : [x, x]),
  };
}

/** `road`: the way over it, from the words' side; `level`: the water; `posts`: where a pillar stands on the parapet; `rounds`: x, y and size of the medallions over the piers */
function bridge({ box: [w, h], road, level, arches: given, posts, tall = 22, course, rounds, depths }) {
  const way = shoot(...road);
  const n = (road.length - 1) * 2;
  const arches = given.map((a) => arch({ ...a, at: [a.x, level] }, given.indexOf(a)));
  const reach = (x) => range(1000).map((i) => (way.length * i) / 1000).find((s) => way.beside(s)[0] >= x);
  const first = reach(posts[0]);
  const beside = (d, from = first) => trace((s) => way.beside(s, d), from, way.length, n);
  const strip = (a, b, from = first) => joined(beside(a, from), trace((s) => way.beside(way.length + from - s, b), from, way.length, n));

  const under = beside(-5, 0);
  const rows = range(Math.ceil(level / course)).map((k) => level - k * course);
  const joints = rows.flatMap((y, k) => range(Math.ceil(w / (course * 2.4)) + 1).map((i) => `M${Math.round((i + (k % 2) / 2 + 0.16 * Math.sin(k * 5 + i * 3)) * course * 2.4)} ${y}v${-course}`));
  const masonry = `<path clip-path='url(#b)' d='${rows.map((y) => `M0 ${y}H${w}`).join('')}${joints.join('')}' stroke='#606060' stroke-width='.8' fill='none'/>`;

  // the parapet: long beads and round ones between two mouldings, drawn as the dashes of one line
  const beads = curves([beside(tall * 0.44)]);
  const dash = (width, dashes, offset, colour) => `<use href='#d' stroke='${colour}' stroke-width='${width}' stroke-dasharray='${dashes}' stroke-dashoffset='${offset}'/>`;
  const parapet =
    shapes([joined(trace((s) => way.beside(s, -4 * ease(0, 90, s)), 0, way.length, n), trace((s) => way.beside(way.length - s), 0, way.length, n))], 1, WASH, 3) +
    shapes([strip(1.5, tall * 0.74)], 0.9, '#161616', 0) +
    shapes([strip(tall * 0.8, tall)], 1, WASH, 3) +
    `<g fill='none' stroke-linecap='round'><path id='d' d='${beads}'/>${dash(tall * 0.46, `${f(tall * 0.2)} ${f(tall * 0.75)}`, 0, '#fff')}${dash(tall * 0.46 - 2, `${f(tall * 0.2)} ${f(tall * 0.75)}`, 0, WASH)}${dash(3.2, `0 ${f(tall * 0.95)}`, f(tall * 0.375), '#fff')}</g>`;
  const pillars = posts
    .map((x) => {
      const [px, py] = way.beside(reach(x)).map(Math.round);
      return `<g transform='translate(${px} ${py})scale(${f((tall / 22) * 10) / 10})'><path d='M-6 4V-33H6V4ZM-8.5 -33V-37.5H8.5V-33ZM0 -39C-7 -43 -7 -49 0 -58C7 -49 7 -43 0 -39Z' stroke='#000' stroke-width='4'/><path d='M-6 4V-33H6V4ZM-8.5 -33V-37.5H8.5V-33ZM0 -39C-7 -43 -7 -49 0 -58C7 -49 7 -43 0 -39Z' fill='${WASH}' stroke='#fff' stroke-width='1.1'/></g>`;
    })
    .join('');
  const medallions = rounds
    .map(([x, y, r]) => `<g transform='translate(${x} ${y})scale(${f(r / 3.6) / 10})'><circle r='39' fill='#000'/><g fill='${WASH}' stroke='#fff' stroke-width='${f(36 / r)}'><circle r='36'/><circle r='31'/>${r > 20 ? round(12, petal(9, 27, 5)) + ring(6) : r > 10 ? round(8, petal(8, 26, 8)) : ''}</g></g>`)
    .join('');

  /* At every depth the ripples lie where the bridge is solid so high up, and leave its openings and the sky empty */
  const ripples = depths.map((d, j) => {
    const height = d * 3.4;
    const shore = way.beside(range(1000).map((i) => (way.length * i) / 1000).find((s) => level - way.beside(s, tall)[1] >= height) ?? way.length)[0];
    let solid = [[shore, w]];
    for (const [a, b] of arches.map((a) => a.open(height))) solid = solid.flatMap(([p, q]) => (b <= p || a >= q || a === b ? [[p, q]] : [[p, a], [b, q]]));
    const waves = solid.flatMap(([p, q], i) => {
      const some = [];
      for (let x = p + 5 * Math.sin(j * 7 + i * 3), k = 0; x < q - 8; k++) {
        const long = Math.min(q + 4 * Math.sin(j * 5 + i) - x, 78 + 46 * Math.sin(j * 11 + i * 5 + k * 2.3));
        const parts = Math.max(1, Math.round(long / 24));
        some.push(`M${f(x)} ${level + d}q${f(long / parts / 2)} ${k % 2 ? 3.4 : -3.4} ${f(long / parts)} 0${`t${f(long / parts)} 0`.repeat(parts - 1)}`);
        x += long + 9 + 5 * Math.sin(j * 3 + k);
      }
      return some;
    });
    return `<path d='${waves.join('')}' stroke='rgb(${Array(3).fill(Math.round(205 - (120 * j) / depths.length)).join(' ')})' stroke-width='1' fill='none'/>`;
  });

  return cut(
    [0, 0, w, h],
    masonry + shapes(arches.map((a) => a.hole), 0, '#000', 0) + arches.map((a) => a.drawn).join('') + medallions + parapet + pillars + ripples.join(''),
    `<clipPath id='b'><path d='${curves([{ ...under, close: false }])}V${level}H0Z'/></clipPath>`,
  );
}

export const bridgeOfStones = () =>
  bridge({
    box: [1440, 560],
    level: 470,
    road: [[20, 467], [200, 462], [420, 420], [589, 360], [790, 288], [960, 205], [1100, 139], [1200, 92], [1280, 54], [1400, 52], [1430, 51], [1450, 51], [1480, 52]],
    posts: [236, 674, 956],
    course: 24,
    arches: [
      { x: 1310, half: 290, deep: 56, stones: 9, carved: 15 },
      { x: 814, half: 104, deep: 30, stones: 6 },
      { x: 589, half: 60, deep: 19, stones: 5 },
      { x: 452, half: 36, deep: 13, stones: 4 },
      { x: 365, half: 22, deep: 9, stones: 3 },
      { x: 308, half: 13, deep: 7, stones: 2 },
    ],
    rounds: [[922, 304, 36], [662, 374, 15], [506, 402, 7]],
    depths: [6, 12, 19, 27, 36, 46, 57, 69, 82],
  });

/** Along the foot of a phone's section: the great arch and two smaller ones */
export const bridgeLow = () =>
  bridge({
    box: [420, 250],
    level: 206,
    road: [[-30, 194], [20, 184], [84, 160], [130, 133], [176, 106], [216, 76], [252, 52], [282, 32], [322, 23], [370, 22], [400, 21], [430, 22], [450, 24]],
    posts: [26, 172],
    tall: 15,
    course: 15,
    arches: [
      { x: 336, half: 119, deep: 35, stones: 6, carved: 11 },
      { x: 122, half: 34, deep: 14, stones: 4 },
      { x: 44, half: 16, deep: 8, stones: 3 },
    ],
    rounds: [[170, 148, 12]],
    depths: [5, 11, 18, 26, 35],
  });
