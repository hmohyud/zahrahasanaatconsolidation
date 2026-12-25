/** A ewer cut from rock crystal: half-palmettes with drilled beads, a flat pierced handle. Four beakers
 *  stand ready beside it, one behind the other. */
import { back, dots, drawing, EDGE, FINE, fit, ground, group, lerp, LINE, mirror, part, path, rad, range, strap, use, WASH, warp } from './shapes.mjs';
import { beading, belt, both, SHADE, shade, solid, vessel } from './turned.mjs';
import { cutLeaf } from './leaves.mjs';

const k = 0.12;
const up = (...pairs) => pairs.map((v, i) => (i % 2 ? -v : v)); // everything stands on 0,0 and is given by its height above it

/** A half-palmette cut into a wall, to the right of its middle */
const cut = (wall, on, beads, w, eyes) => {
  const leaf = cutLeaf(on, beads);
  return path(warp(leaf.edge, wall), { fill: WASH, w }) + path(warp(eyes ? [...leaf.line, ...leaf.eyes] : leaf.line, wall), { w: FINE }) + path(dots(leaf.beads.map((p) => wall(...p))), { w: 2.6 });
};
const around = (v, at, r) => (x, z) => v.put(Math.max(-86, Math.min(86, x / rad(r))), at(z));

/* ---- the ewer ---- */

const foot = vessel({ x: 0, y: 0, k, profile: [[43, 0], [44, 8], [42, 12, 38, 14, 37, 21]] });
const body = vessel({ x: 0, y: 0, k, profile: [[37, 18], [64, 25, 101, 56, 101, 102], [101, 152, 57, 184, 43, 236], [38, 257, 37, 276, 40, 298]] });
const at = (z) => (z < 102 ? body.at(z, 0, 1) : z < 236 ? body.at(z, 1, 2) : body.at(z, 2, 3));
const wall = around(body, at, 100);
const right = body.outline(0.0001, 3, 3);
const [left] = mirror([right]); // up to the lip, where it opens into a spout
const [lipNear, lipFar] = [up(-62, 312, 8, 301, 45, 318), up(10, 337, -60, 334, -92, 330)];
const skin = solid('b', {
  start: right.start,
  by: [...right.by, up(41, 306, 43, 312, 45, 318), ...back({ start: left.start, by: [...left.by, up(-42, 308, -48, 313, -57, 316.5), up(45, 318)] }).by, { arc: [37, 37 * k, 0, 0, ...right.start] }],
  close: true,
});
const stand = solid('f', foot.half(0.0001, 2), 0);

const bud = [part([[0, 170], [-12, 182, -13, 196, -8, 208], [-6, 216, -3, 222, 0, 229], [3, 222, 6, 216, 8, 208], [13, 196, 12, 182, 0, 170]], true)];
const calyx = [part([[0, 172], [-10, 172, -21, 180, -22, 194], [-13, 192, -5, 185, 0, 172], [5, 185, 13, 192, 22, 194], [21, 180, 10, 172, 0, 172]], true)];
const stem = [fit((z) => wall(0, z), 28, 172, 2)];
const niches = range(7, (i) => (i - 3) * 21).flatMap((a) =>
  warp([part([[-0.4, 0], [-0.4, 0.5], [-0.4, 0.78, -0.16, 0.84, 0, 1], [0.16, 0.84, 0.4, 0.78, 0.4, 0.5], [0.4, 0]])], (u, v) => body.put(a + u * 21, at(lerp(251, 287, v)))),
);
const relief =
  both(0, 'r', cut(wall, { at: [5, 33], dir: -7, size: 196, bend: 124, fat: 1.04 }, 17, EDGE, true) + cut(wall, { at: [4, 108], dir: 20, size: 128, bend: 78 }, 12, EDGE, true)) +
  strap(stem, 7.2) + path(stem, { w: 2.6, 'stroke-dasharray': '0 5.8' }) +
  group({ fill: WASH }, path(warp(bud, wall)), path(warp(calyx, wall))) + path([part([wall(0, 197), wall(0, 217)])], { w: FINE }) + path(niches, { w: LINE });

/* the handle: a slab of crystal, sawn through */
const slab = [part([up(44, 319), up(66, 326, 84, 324, 100, 324), up(118, 324, 124, 318, 124, 302), up(124, 238), up(124, 229, 133, 227, 133, 218), up(133, 209, 124, 207, 124, 198), up(124, 152), up(124, 122, 114, 108, 98, 98), up(84, 146), up(92, 154, 92, 158, 92, 166), up(92, 280), up(92, 290, 88, 294, 78, 294), up(64, 294, 52, 293, 39, 289)], true)];
/** An opening with one straight and one pointed end, 17 wide */
const opening = (from, to) => {
  const s = Math.sign(to - from);
  const [x, w] = [108, 8.5];
  return part([up(x - w, from), up(x - w, to - s * 24), up(x - w, to - s * 11, x - w * 0.4, to - s * 8, x, to), up(x + w * 0.4, to - s * 8, x + w, to - s * 11, x + w, to - s * 24), up(x + w, from)], true);
};
const holes = [opening(238, 300), opening(198, 136), part([up(54, 308), up(60, 314, 74, 316, 84, 313), up(90, 311, 90, 305, 84, 304), up(74, 302, 62, 303, 54, 308)], true)];
const handle =
  path(slab, { fill: WASH }) + path(holes, { fill: '#000', w: LINE }) +
  `<g transform='translate(108 -218)'><circle r='11.5' fill='#000' stroke-width='1.1'/><circle r='7' stroke-width='2.4' stroke-dasharray='0 5.498'/><circle r='1.8' fill='#fff' stroke='none'/></g>` +
  path([part([up(104, 324), up(98, 331, 98, 342, 108, 358), up(118, 342, 118, 331, 112, 324)], true)], { fill: WASH }) + path([part([up(108, 329), up(108, 346)])], { w: FINE });

const rings = (heights) => heights.map((z) => body.ring(at(z)));
const ewer =
  handle +
  stand.art + path([foot.ring(1)], { w: LINE }) + path(beading(foot, 40.5, 14, 13, 66), { w: 2.6 }) + shade('f', 0, 44, -21, 5) +
  skin.art + group({ 'clip-path': 'url(#b)' }, relief) + path(rings([237, 247, 291, 296]), { w: LINE }) + path(beading(body, body.p(at(242))[0], 242, 13, 75), { w: 3 }) +
  shade('b', 0, 101, -236, -13) + path(belt(body, at(237), at(296)), { fill: 'url(#shade)', stroke: 'none', 'clip-path': 'url(#b)' }) +
  path([part([up(-92, 330), lipNear, lipFar], true)], { fill: '#000' }) + path([part([up(-78, 328), up(-52, 316, 8, 307, 39, 318.5), up(8, 333, -50, 331, -78, 328)], true)], { fill: WASH, w: LINE });

/* ---- the beakers ---- */

const cup = vessel({ x: 0, y: 0, k, profile: [[25, 0], [24, 3, 23, 5, 23, 8], [25, 30, 28, 60, 33, 88]] });
const onCup = around(cup, (z) => cup.at(z, 1, 2), 28);
const glass = solid('q', cup.half(0.0001, 2), 0);
const beaker =
  glass.art + both(0, 'o', cut(onCup, { at: [2, 15], dir: 4, size: 66, bend: 112, fat: 1.05 }, 8, 1.2)) +
  path([part([onCup(0, 12), onCup(0, 46)])], { w: LINE }) + path(warp([part([[0, 44], [-5, 50, -5, 57, 0, 68], [5, 57, 5, 50, 0, 44]], true)], onCup), { fill: WASH, w: LINE }) +
  path([cup.ring(1), cup.ring(cup.at(76, 1, 2)), cup.ring(cup.at(80, 1, 2))], { w: LINE }) + shade('q', 0, 33, -88, 3) +
  `<ellipse cy='${-Math.round(cup.c * 88)}' rx='33.7' ry='4.5' fill='#000'/>`;
// x, y, size and strength, the furthest first
const row = [[47, 326, 0.65, 0.6], [99, 343, 0.755, 0.8], [161, 361, 0.875, 0.95], [235, 382, 1.01, 1]];

const table = ground(389, 20, 554);
export default drawing([4, 12, 552, 386], table.art + row.map(([x, y, size, strength]) => group({ opacity: strength }, use('cup', `translate(${x} ${y})scale(${size})`))).join('') + group({ transform: 'translate(398 378)' }, ewer), {
  thin: [240, 0.45],
  defs: SHADE + table.defs + stand.defs + skin.defs + glass.defs + group({ id: 'cup' }, beaker),
});
