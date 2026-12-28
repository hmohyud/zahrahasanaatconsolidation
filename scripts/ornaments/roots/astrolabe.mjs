/**
 * About, "Guiding Principles": an astrolabe hangs from the section's edge, and its rule is turned to one star.
 * The plate is drawn for Cairo's latitude, and the leaves of the net point to where the bright stars stood in
 * the year 1000, when astronomers worked there for the Fatimid court. The instrument carries no letters.
 */
import { f, svg } from '../tools.mjs';
import { add, beside, clamp, curves, cut, degrees, frame, grown, inside, len, mix, normal, points, range, smooth, sub, through, toward, unit } from './tools.mjs';

const RAD = Math.PI / 180;
const tan = (deg) => Math.tan(deg * RAD);
const out = (deg, r) => toward(deg).map((v) => v * r);
const ring = (r, [x, y] = [0, 0]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const poly = (pts) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
const marks = (pairs) => pairs.map(([[a, b], [c, d]]) => `M${f(a)} ${f(b)}L${f(c)} ${f(d)}`).join('');
const dots = (list) => list.map(([x, y]) => `M${f(x)} ${f(y)}h0`).join('');

/* ---- the sky over Cairo ---- */
const LATITUDE = 30;
const TILT = 23.57; // of the sun's way, in the year 1000
const DRIFT = 13.9; // so far the stars have moved along it since
/** Bright stars, from Aldebaran on: right ascension in hours, declination, as they are today */
const STARS = [[4.6, 16.5], [5.28, 46], [5.24, -8.2], [6.75, -16.7], [7.65, 5.2], [9.46, -8.7], [10.14, 12], [13.42, -11.2], [14.26, 19.2], [15.58, 26.7], [17.58, 12.6], [18.62, 38.8], [19.85, 8.9], [20.69, 45.3], [23.06, 28.1], [0.73, -18], [3.14, 41], [11.06, 61.8]];
/** A place given by its distance from the sun's way and along it (radians), as right ascension and declination (degrees) */
const equatorial = (lon, lat) => ({
  dec: Math.asin(Math.sin(lat) * Math.cos(TILT * RAD) + Math.cos(lat) * Math.sin(TILT * RAD) * Math.sin(lon)) / RAD,
  ra: Math.atan2(Math.sin(lon) * Math.cos(TILT * RAD) - Math.tan(lat) * Math.sin(TILT * RAD), Math.cos(lon)) / RAD,
});
const inTheYear1000 = ([hours, dec]) => {
  const [a, d, e] = [hours * 15 * RAD, dec * RAD, 23.44 * RAD];
  return equatorial(Math.atan2(Math.sin(a) * Math.cos(e) + Math.tan(d) * Math.sin(e), Math.cos(a)) - DRIFT * RAD, Math.asin(Math.sin(d) * Math.cos(e) - Math.cos(d) * Math.sin(e) * Math.sin(a)));
};

/** The disc with its middle at 0 0. `sky`: how far the heavens have turned; `rule`: where the rule points (degrees) */
function disc(r, sky, rule) {
  const plate = r * 0.875;
  const equator = plate * tan((90 - TILT) / 2);
  const inner = plate * tan((90 - TILT) / 2) ** 2;
  /** Seen from the pole, as on every astrolabe: south is up */
  const at = ({ ra, dec }) => {
    const [h, d] = [(sky - ra) * RAD, equator * tan((90 - dec) / 2)];
    return [d * Math.sin(h), -d * Math.cos(h)];
  };

  // the plate: circles of one height above the horizon, and of one direction, that meet over the observer's head
  const [sin, cos] = [Math.sin(LATITUDE * RAD), Math.cos(LATITUDE * RAD)];
  const height = (h) => ring((equator * Math.cos(h * RAD)) / (sin + Math.sin(h * RAD)), [0, (-equator * cos) / (sin + Math.sin(h * RAD))]);
  const heights = range(8).map((i) => height(10 * (i + 1))).join('');
  const directions = [-66, -44, -22, 0, 22, 44, 66].map((a) => ring(equator / (cos * Math.cos(a * RAD)), [(equator * tan(a)) / cos, equator * tan(LATITUDE)])).join('');

  // the net: an outer ring, the ring of the sun's way, a bar across and one up, and a leaf for each star
  const edge = plate - r * 0.03;
  const winter = unit(at({ ra: 270, dec: 0 }));
  const east = unit(at({ ra: 0, dec: 0 }));
  const sun = { r: (plate + inner) / 2, c: winter.map((v) => (v * (plate - inner)) / 2), w: r * 0.05 };
  const bar = (a, b, w) => poly([[a, 1], [b, 1], [b, -1], [a, -1]].map(([p, s]) => add(p, normal(unit(sub(b, a))), (s * w) / 2)));
  const leaves = STARS.map(inTheYear1000).map((star) => {
    const tip = at(star);
    const from = sub(tip, sun.c);
    // it grows like a leaf out of the nearest part that is not too near, the way the sky turns
    const [{ foot, along }] = [
      { foot: add([0, 0], unit(tip), edge + r * 0.012), along: normal(unit(tip)) },
      { foot: add(sun.c, unit(from), sun.r - sun.w / 2), along: normal(unit(from)) },
      { foot: add([0, 0], east, tip[0] * east[0] + tip[1] * east[1]), along: east },
    ].filter(({ foot }) => len(sub(foot, tip)) > r * 0.1).sort((a, b) => len(sub(a.foot, tip)) - len(sub(b.foot, tip)));
    const way = sub(tip, foot);
    const l = len(way);
    const w = clamp(l * 0.24, r * 0.03, r * 0.058);
    const by = (up, back) => add(add(foot, way, up), along, -l * back);
    return through([[...by(0, 0.62), w * 0.2], [...by(0.18, 0.36), w * 0.76], [...by(0.5, 0.16), w], [...by(0.8, 0.03), w * 0.56], [...tip, 0.4]], 1.5);
  });
  const shapes = [
    ring(plate) + ring(edge),
    ring(sun.r, sun.c) + ring(sun.r - sun.w, sun.c),
    bar(add([0, 0], east, -edge - 1), add([0, 0], east, edge + 1), r * 0.032),
    bar([0, 0], add([0, 0], winter, edge + 1), r * 0.032),
    curves(leaves.map((l) => smooth([...beside(l, 0.5), ...beside(l, -0.5).reverse()], 0.12, true))),
  ];
  const net = shapes.map((d) => `<path d='${d}'/>`).join('');
  const ribs = leaves.map((l) => smooth(l.filter((q) => q.s > l[l.length - 1].s * 0.24 && q.s < l[l.length - 1].s * 0.82).map((q) => q.p), 0.15));
  const signs = range(60).map((i) => {
    const to = unit(sub(at(equatorial(i * 6 * RAD, 0)), sun.c));
    return [add(sun.c, to, sun.r), add(sun.c, to, sun.r - sun.w * (i % 5 ? 0.36 : 1))];
  });

  // the limb with its degrees
  const [rim, scale] = [r * 0.98, plate + r * 0.018];
  const degreesOfIt = range(360).map((i) => [out(i, scale), out(i, mix(scale, rim, i % 10 ? (i % 5 ? 0.26 : 0.5) : 1))]);

  // the rule: its edge runs through the middle, so its two halves lie on different sides of it; a sight on each
  const [reach, w] = [r * 0.965, r * 0.036];
  const turned = (pts) => pts.map(([x, y]) => add(toward(rule).map((v) => v * x), normal(toward(rule)), y));
  const halves = (pts) => poly(turned(pts)) + poly(turned(pts.map(([x, y]) => [-x, -y])));
  const arm = halves([[0, 0], [reach, 0], [reach - w * 1.6, w * 1.2], [reach * 0.68, w * 1.2], [reach * 0.66, w * 0.8], [r * 0.2, w * 0.8], [r * 0.17, w * 1.3], [0, w * 1.3]]);
  const sights = halves([[reach * 0.8, -w * 0.9], [reach * 0.83, -w * 0.9], [reach * 0.83, w * 2.1], [reach * 0.8, w * 2.1]]);
  const hub = ring(r * 0.055);
  const petals = range(8).map((i) => [out(i * 45 + rule, r * 0.02), out(i * 45 + rule, r * 0.042)]);

  // what lies under other things: cut by one after the other, each a path of the whole drawing with a hole
  const [side, whole] = [f(-r - 4), f(2 * r + 8)];
  const cuts = (id, outlines) => outlines.map((d, i) => `<clipPath id='${id}${i}'><path clip-rule='evenodd' d='M${side} ${side}h${whole}v${whole}h-${whole}z${d}'/></clipPath>`).join('');
  const under = (id, outlines, body) => outlines.reduceRight((inner, _, i) => `<g clip-path='url(#${id}${i})'>${inner}</g>`, body);
  const face =
    `<path d='${ring(r) + ring(plate)}' fill='#000' fill-opacity='.09' fill-rule='evenodd' stroke='none'/>` +
    `<path d='${ring(r) + ring(rim)}'/><path d='${ring(scale)}' stroke-width='.8'/><path d='${marks(degreesOfIt)}' stroke-width='.7' stroke-linecap='butt'/>` +
    `<path d='${dots(range(36).map((i) => out(i * 10 + 5, mix(scale, rim, 0.76))))}' stroke-width='2.2'/>` +
    under('n', shapes, `<g clip-path='url(#p)' stroke-width='.7' opacity='.75'><path d='${ring(equator) + ring(inner)}'/><path d='${heights}'/><path d='${directions}' clip-path='url(#h)'/><path d='${height(0)}' stroke-width='1.2'/></g><g stroke-width='2.4'>${net}</g>`) +
    `<g fill='#000' opacity='.2' fill-rule='evenodd' stroke='none'>${net}</g>` +
    `<path d='${curves(ribs)}' stroke-width='.7'/><path d='${marks(signs)}' stroke-width='.7' stroke-linecap='butt'/>` +
    `<path d='${dots(leaves.map((l) => l[l.length - 1].p))}' stroke-width='3.4'/>`;
  return (
    `<defs>${cuts('n', shapes)}${cuts('u', [arm, hub, sights])}<clipPath id='p'><path d='${ring(edge)}'/></clipPath><clipPath id='h'><path d='${height(0)}'/></clipPath></defs>` +
    under('u', [arm, hub, sights], face) +
    // the rule's own lines, the two halves and the hub: none runs through another
    `<g stroke-width='2.4'>${under('u', [arm, hub], `<path d='${arm}'/><path d='${hub}'/>`)}</g><g fill='#000' stroke='none' opacity='.24'><path d='${arm}'/><path d='${hub}'/></g>` +
    `<path d='${sights}' fill='#000' fill-opacity='.5' stroke-width='1'/><path d='${marks(petals)}' stroke-width='1.6'/>`
  );
}

/** What it hangs by, over 0 0: the pierced throne, a shackle, a ring and a cord as long as the way up. `k` is the scale */
function throne(k, up) {
  const drawn = (d) => frame(d, 1 / k);
  const pair = (d) => [...drawn(d), ...drawn(d).map(({ start, by, close }) => ({ start: [-start[0], start[1]], by: by.map((q) => q.map((v, i) => (i % 2 ? v : -v))), close }))];
  const outline = drawn('M-67.5 8.6C-79-1-72-17-55-15C-62-28-49-40-36-33C-40-47-26-55-15-46C-13-51-10-54-10-59C-10-69 10-69 10-59C10-54 13-51 15-46C26-55 40-47 36-33C49-40 62-28 55-15C72-17 79-1 67.5 8.6C45 1.5 23 0 0 0C-23 0-45 1.5-67.5 8.6Z');
  const scrolls = pair('M3-6C16-3 32-3 44-8C54-13 52-27 41-26C33-25 32-15 39-14M30-5C22-12 22-25 32-33M22-5C14-12 11-24 17-38');
  const drop = pair('M0-12C9-20 9-31 0-42');
  // shackle and ring go through each other: over on the left, under on the right
  const bows = drawn('M-10-58C-15-70-12-87 0-87C12-87 15-70 10-58M-5-60C-8-71-6-81 0-81C6-81 8-71 5-60').map((b) => points(b, 24));
  const [middle, big, small] = [[0, -89 * k], 18 * k, 13.4 * k];
  const top = middle[1] - big;
  const inRing = (p) => Math.abs(len(sub(p, middle)) - (big + small) / 2) < (big - small) / 2 + 1.2;
  const inShackle = (p) => inside(grown(bows[0], 1.2), p) && !inside(grown(bows[1], -1.2), p);
  const loop = points(drawn('M-3-2C-7 9 7 9 3-2')[0], 12).map((p) => add(p, [0, top]));
  const circle = (r) => range(121).map((i) => add(middle, out(i * 3 - 90, r)));
  const chain = [...bows.flatMap((b) => cut(b, (p) => p[0] > 0 && inRing(p))), ...[big, small].flatMap((r) => cut(circle(r), (p) => (p[0] < 0 && p[1] > middle[1] && inShackle(p)) || inside(loop, p)))];
  // the cord, strand after strand, bound over the ring
  const strands = range(Math.ceil((up + top - 11 * k) / 7.5)).map((i) => {
    const y = top - 11 * k - i * 7.5;
    return `M-3.4 ${f(y)}C-2.6 ${f(y - 4)} 2.6 ${f(y - 4.4)} 3.4 ${f(y - 8.4)}M3.4 ${f(y - 0.9)}Q4.7 ${f(y - 4.6)} 3.4 ${f(y - 8.4)}M-3.4 ${f(y)}Q-4.7 ${f(y - 3.8)} -3.4 ${f(y - 7.5)}`;
  });
  return (
    `<path d='${curves(outline)}' fill='#000' fill-opacity='.14'/><path d='${curves([...scrolls, ...drop])}' stroke-width='1'/><path d='${dots([[-39, -20], [39, -20], [0, -26], [0, -59]].map((p) => p.map((v) => v * k)))}' stroke-width='${f(4.4 * k)}'/>` +
    `<path d='${curves(chain.map((c) => smooth(c, 0.1)))}'/><path d='${range(3).map((i) => `M-4.6 ${f(top - 3 * k - i * 3)}q4.6 1.8 9.2 0`).join('')}${curves([smooth(loop, 0.1)])}'/><path d='${strands.join('')}' stroke-width='1.1'/>`
  );
}

/** A star of eight rays, four long and four short, one side of each in shade */
function star([x, y], r) {
  const ray = (deg, l, w) => [[out(deg, l), out(deg - 45, w), [0, 0]], [out(deg, l), out(deg + 45, w), [0, 0]]].map((p) => poly(p.map((q) => add([x, y], q))));
  const rays = [...range(4).map((i) => ray(i * 90 + 45, r * 0.56, r * 0.17)), ...range(4).map((i) => ray(i * 90, r, r * 0.17))];
  return `<path d='${rays.map((s) => s.join('')).join('')}' stroke-width='1' /><path d='${rays.map((s) => s[0]).join('')}' fill='#000' fill-opacity='.6' stroke='none'/><path d='${dots(range(8).map((i) => add([x, y], out(i * 45 + 22.5, r * 0.62))))}' stroke-width='1.8'/>`;
}

/** The whole piece: the astrolabe's middle and radius, the star it is turned to, and the cord up to the section's edge */
function sighting({ box, middle, r, to, sky = 75, hung = true, size = 24 }) {
  const way = sub(to, middle);
  const d = unit(way);
  const line = [];
  for (let s = r * 1.03, i = 0; s < len(way) - size * 1.4; i++) {
    line.push({ p: add(middle, d, s), big: i % 6 === 5 });
    s += mix(7, 11, s / len(way));
  }
  return svg(
    box,
    `<g fill='none' stroke='#000' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'>` +
      `<g transform='translate(${middle.map(f).join(' ')})'>${disc(r, sky, degrees(way))}</g>` +
      (hung ? `<g transform='translate(${f(middle[0])} ${f(middle[1] - r)})'>${throne(r / 270, middle[1] - r - box[1])}</g>` : '') +
      `<path d='${dots(line.filter((q) => !q.big).map((q) => q.p))}' stroke-width='1.7'/><path d='${dots(line.filter((q) => q.big).map((q) => q.p))}' stroke-width='3'/>` +
      star(to, size) +
      `</g>`,
  );
}

/* x is 0 at the right edge of the window; y is 0 at the section's upper edge, on a phone at the top of the room under the words */
export const astrolabe = () => sighting({ box: [-860, 0, 980, 720], middle: [-170, 425], r: 270, to: [-800, 62] });
export const astrolabeNarrow = () => sighting({ box: [-440, 0, 560, 760], middle: [-120, 500], r: 215, to: [-395, 72] });
export const astrolabePhone = () => sighting({ box: [-330, 0, 450, 195], middle: [-62, 205], r: 180, to: [-286, 50], hung: false, size: 18 });
