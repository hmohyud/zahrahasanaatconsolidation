/** A lantern of pierced brass on its chains, seen from a little below. The stars and drops cut into it fall
 *  as light on the wall, larger and fainter the farther they reach. */
import { at as onCircle, f, ngon, starsIn } from '../tools.mjs';
import { d, drawing, ellipse, fade, glow, group, LINE, mask, mirrored, part, path, rad, range, sheet, use, WASH, warp } from './shapes.mjs';
import { beading, both, collar, SHADE, shade, solid, vessel } from './turned.mjs';

const [X, Y, k] = [420, 390, -0.11];
const lamp = vessel({
  x: X, y: Y, k,
  profile: [
    [6, 30], [35, 32, 64, 49, 67, 77], // 0: the bowl
    [64, 89], // 1
    [61.5, 186], // 2: the wall
    [55, 199], // 3
    [64, 218, 51, 248, 26, 262], [13, 269, 7, 278, 6, 292], // 4, 5: the dome and its neck
  ],
});
const steps = [77, 89, 186, 199, 262, 292];
const at = (z) => { const i = steps.findIndex((top) => z <= top); return lamp.at(z, i, i + 1); };

/* ---- the wall: two rows of eight-pointed stars, laid around it ---- */

const [low, high] = [89.5, 186];
const pitch = (high - low) / 2;
const side = pitch / (1 + Math.SQRT2);
const R = 63;
const wall = (x, y) => lamp.put(Math.max(-90, Math.min(90, x / rad(R))), at(y));
const tiles = [
  ...range(7, (c) => range(2, (r) => ngon(8, side / (2 * Math.sin(rad(22.5))), 22.5, (c - 3) * pitch, low + pitch * (r + 0.5)))),
  ...range(6, (c) => range(3, (r) => ngon(4, side / Math.SQRT2, 0, (c - 2.5) * pitch, low + pitch * r))),
].flat();
const seen = (run) => run.every(([x, y]) => x > -0.01 && y > low - 0.2 && y < high + 0.2) && run.some(([x]) => x < R * rad(90));
/** Lines that meet end to end, joined into long ones */
function joined(runs) {
  const key = (p) => p.map(f).join();
  const left = [...new Map(runs.map((r) => [[key(r[0]), key(r[2])].sort().join() + key(r[1]), r])).values()];
  const out = [];
  while (left.length) {
    let run = left.shift();
    for (let i = 0; i < left.length; i++) {
      const [a, , b] = left[i].map(key);
      const [first, last] = [key(run[0]), key(run.at(-1))];
      if (a === last) run = [...run, ...left[i].slice(1)];
      else if (b === last) run = [...run, left[i][1], left[i][0]];
      else if (b === first) run = [...left[i].slice(0, 2), ...run];
      else if (a === first) run = [left[i][2], left[i][1], ...run];
      else continue;
      left.splice(i, 1);
      i = -1;
    }
    out.push(part(run));
  }
  return out;
}
const lattice = joined(tiles.flatMap((t) => starsIn(t, 67.5)).filter(seen).map((run) => run.map((p) => wall(...p))));
const front = (r, z) => [lamp.free(r, z, -90), { arc: [r, r * -k, 0, 1, ...lamp.free(r, z, 90)] }];
const pierced = part([...front(61.5, 186), lamp.free(64, 89, 90), lamp.free(64, 89, -90)], true);

/* ---- the dome, the bowl and their drops ---- */

/** Drops cut around it, from the middle to the right, their round ends at the first height */
const drops = (from, to, wide) =>
  range(4, (i) => warp([part([[0, 0], [-0.32, 0.04, -0.62, 0.3, -0.36, 0.55], [-0.2, 0.74, -0.06, 0.84, 0, 1], [0.06, 0.84, 0.2, 0.74, 0.36, 0.55], [0.62, 0.3, 0.32, 0.04, 0, 0]], true)], (u, v) => lamp.put((i + u * wide) * 22.5, at(from + (to - from) * v)), 0.2)[0]);
const bowl = solid('u', lamp.half(0.0001, 1), X);
const dome = solid('o', lamp.half(4.001, 6), X);
const body = solid('w', pierced);
// two collars hold it together; from below their undersides are seen
const under = (z) => path([ellipse(X, Y - lamp.c * z, 75, -75 * k)], { fill: '#3a3a3a', w: LINE });
const band = (a, b) => path(collar(lamp, 75, a, b), { fill: '#000' }) + path(beading(lamp, 75, (a + b) / 2, 19), { w: 3 });
const lantern =
  `<path d='M${X} ${Y - 30}v8' stroke-width='3.4'/>` +
  `<path d='M${X} ${Y - 1}c-3-8-9-10-8-16c1-7 15-7 16 0c1 6-5 8-8 16z' fill='${WASH}'/>` +
  under(77) + bowl.art + path(drops(72, 40, 0.82), { id: 'd1', fill: WASH, w: LINE }) + mirrored('d1', X) + shade('u', X, 67, Y - 84, Y - 28) +
  dome.art + path(drops(206, 254, 0.88), { id: 'd2', fill: WASH, w: LINE }) + mirrored('d2', X) + path([262, 270].map((z) => lamp.ring(at(z))), { w: LINE }) + shade('o', X, 60, Y - 292, Y - 196) +
  under(186) + body.art + group({ 'clip-path': 'url(#w)' }, sheet([X - 64, Y - 200, 128, 114], { fill: 'url(#lit)' }), use('lt', '', { 'stroke-width': 4 }), use('lt', '', { stroke: '#000', 'stroke-width': 1.9 }), sheet([X - 64, Y - 200, 128, 114], { fill: 'url(#shade)' })) +
  band(77, 89) + band(186, 198) + `<circle cx='${X}' cy='${Y - 296}' r='7' fill='${WASH}'/>`;

/* ---- its chains ---- */

const eye = Y - 346; // the ring they meet in
const links = (d, more) =>
  `<path d='${d}' stroke-width='5.4' stroke-dasharray='5 6.4'${more}/><path d='${d}' stroke='#000' stroke-width='2.8' stroke-dasharray='5 6.4'/><path d='${d}' stroke-width='1.3' stroke-dasharray='4.4 7' stroke-dashoffset='-5.7'${more}/>`;
const chains =
  both(X, 'c', links(d([part([[X + 74, Y - 200], [X + 63, Y - 252, X + 32, Y - 306, X + 8, eye + 8]])]), '')) +
  links(`M${X} ${eye - 10}L${X + 0.1} 0`, " stroke='url(#up)'") + // not quite upright: a gradient needs some width
  `<circle cx='${X}' cy='${eye}' r='8.5' stroke-width='3.6'/><circle cx='${X}' cy='${eye}' r='8.5' stroke='#000' stroke-width='1.3'/>`;

/* ---- the light ---- */

const N = 26; // stars in each ring, and as many drops between it and the next
const grow = 1.27;
const near = 112;
const star = part(range(16, (i) => { const [x, y] = onCircle(i % 2 ? 7.4 : 11.2, i * 22.5); return [near + x, y]; }), true);
const drop = part([[near - 10, 0], [near - 4, -6, near + 5, -6, near + 11, 0], [near + 5, 6, near - 4, 6, near - 10, 0]], true);
const around = (id, shape, turn) =>
  `<g id='${id}' transform='rotate(${f(turn)})'><g id='${id}2'>${path([shape], { id: `${id}1` })}${use(`${id}1`, `rotate(${(360 / N).toFixed(2)})`)}</g>${range(N / 2 - 1, (i) => use(`${id}2`, `rotate(${((720 / N) * (i + 1)).toFixed(2)})`)).join('')}</g>`;
const light = range(6, (i) => use(i % 2 ? 'dr' : 'st', `scale(${(grow ** i).toFixed(3)})`, { 'stroke-width': 1.2 / grow ** i })).join('');

export default drawing([0, 0, 560, 400], group({ fill: '#fff', 'fill-opacity': 0.5, mask: 'url(#far)' }, group({ transform: `translate(${X} ${Y - 138})` }, light)) + chains + lantern, {
  thin: [200, 0.4],
  defs:
    SHADE + bowl.defs + dome.defs + body.defs + around('st', star, 0) + around('dr', drop, 180 / N) +
    path(lattice, { id: 'la' }) + `<g id='lt'>${use('la')}${mirrored('la', X)}</g>` +
    fade('up', [0, 2], [0, 34], [[0, 0], [1, 1]]) + glow('lit', [X, Y - 138], 66, [[0, 0.27], [1, 0.1]]) +
    `<radialGradient id='li' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='1' gradientTransform='matrix(290 0 0 198 268 204)'><stop offset='.1' stop-color='#fff' stop-opacity='.6'/><stop offset='.55' stop-color='#fff' stop-opacity='.36'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient>` +
    mask('far', [0, 0, 560, 400], sheet([0, 0, 560, 400], { fill: 'url(#li)' })),
});
