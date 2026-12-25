/** A round tray table seen from above, laid for ten: a strap goes around every place, a knot of one single
 *  strap lies in the middle. Towards the left the circle widens: more seats, fainter from ring to ring */
import { at, f } from '../tools.mjs';
import { dots, drawing, fade, FINE, fit, glow, group, lerp, LINE, part, path, rad, range, use, WASH } from './shapes.mjs';

const [X, Y] = [356, 203];
const N = 10; // places; the first lies straight to the left
const deg = (a) => (a * 180) / Math.PI;
const ring = (r, w, more = '') => `<circle r='${r}'${w ? ` stroke-width='${w}'` : ''}${more}/>`;
const beads = (r, count, w) => ring(r, w, ` stroke-dasharray='0 ${((2 * Math.PI * r) / count).toFixed(3)}'`);
/** a thing drawn at the first place, and the same at the others */
const around = (id, body, n = N) => group({ id }, body) + range(n - 1, (i) => use(id, `rotate(${f((360 * (i + 1)) / n)})`)).join('');

/* ---- the seats: round cushions, gathered in the middle ---- */

const S = 25;
const lobes = 12;
const hem = (r) => ({ start: at(r, 0), by: range(lobes, (i) => [...at(r * 1.09, i * 30 + 8), ...at(r * 1.09, i * 30 + 22), ...at(r, i * 30 + 30)]), close: true });
const seat =
  path([hem(S - 1.4)], { fill: 'url(#soft)' }) +
  path(range(lobes, (i) => part([at(5, i * 30), [...at(11, i * 30 + 9), ...at(17, i * 30 + 6), ...at(S - 2, i * 30)]])), { w: FINE }) +
  ring(3.6, 1, " fill='#000'");

/* ---- the straps: each first as a net, then, where it passes over, a short piece laid on top ---- */

const W = 5.2; // their width
const [R, r1] = [109.5, 21.9]; // the ring the places lie on, and the strap's bow around each
const D = (2 * Math.PI * R) / N; // from place to place
const b = Math.acos((2 * r1) / D);
const onRing = (x, y) => at(R - y, 180 + deg(x / R)); // x along the ring, y towards the middle
const bowed = (cx, a0, a1, n) => fit((a) => onRing(cx + r1 * Math.cos(a), r1 * Math.sin(a)), a0, a1, n);
/** the straight run from one place to the next, from side s to the other side */
const cross = (cx, s) => (t) => onRing(cx + lerp(r1 * Math.cos(b), D - r1 * Math.cos(b), t), lerp(1, -1, t) * s * r1 * Math.sin(b));
const half = (cx, s) => [s < 0 ? bowed(cx, Math.PI + b, 2 * Math.PI - b, 3) : bowed(cx, Math.PI - b, b, 3), fit(cross(cx, s), 0, 1, 1)];
const strand = (s) => { const parts = [...half(0, s), ...half(D, -s)]; return { start: parts[0].start, by: parts.flatMap((q) => q.by) }; };
/** `pieces` times the same run around the middle */
const woven = (id, run, over, pieces) => {
  const lay = (name, body) => ({ net: `<g id='${name}'>${around(`${name}1`, body, pieces)}</g>`, art: use(name, '', { 'stroke-width': W }) + use(name, '', { stroke: '#000', 'stroke-width': W - 2 * LINE }) });
  const [net, top] = [lay(id, path(run)), lay(`${id}o`, path(over))];
  return { defs: net.net + top.net, art: group({ 'stroke-linecap': 'butt' }, net.art, top.art) };
};
const places = woven('a', [strand(-1), strand(1)], [fit(cross(0, -1), 0.27, 0.73, 1), fit(cross(D, -1), 0.27, 0.73, 1)], N / 2);
const [K, A] = [53, 14.2]; // the knot: three strands wide and ten bows around, and all of it one strap
const knot = (x) => at(K + A * Math.cos(rad(x)), 180 + (x * 3) / N);
const middle = woven('k', [fit(knot, 0, 360, 8)], [fit(knot, 34, 86, 1), fit(knot, 214, 266, 1)], N);

/* ---- the table ---- */

const plate = `<g transform='translate(${-R} 0)'>${ring(15.6, 1.2, " fill='url(#well)'")}${ring(11.8, 0.8)}${path(dots([[0, 0], ...range(8, (i) => at(7.2, i * 45 + 22.5))]), { w: 2.6 })}</g>`;
const [cx, cy] = at(126.6, 198);
const cup = `<g transform='translate(${f(cx)} ${f(cy)})'>${ring(5.2, 1.1, " fill='#000'")}${ring(3, 0.8, ` fill='${WASH}'`)}</g>`;
const petal = path([part([[-7.5, 0], [-11, -6.5, -19, -6.5, -26, 0], [-19, 6.5, -11, 6.5, -7.5, 0]], true)], { fill: WASH, w: LINE });
const table =
  ring(150, 1.4, " fill='#000'") + ring(145.6, 0.8) + beads(140.4, 110, 3) + ring(135, 1.1) +
  places.art + around('e', plate + cup) + path(dots(range(N, (i) => at(92, 198 + 36 * i))), { w: 3 }) +
  ring(84, 1.1) + beads(78.6, 72, 2.6) + ring(73, 1.1, ` fill='${WASH}'`) + middle.art + ring(32.6, 1.1, " fill='#000'") + around('f', petal) + ring(4, 0, " fill='#fff' stroke='none'") +
  ring(135, 0, " fill='url(#rim)' stroke='none'") + ring(150, 0, " fill='url(#fall)' stroke='none'");

/** seats so far from the middle, at these angles from the first place */
const seated = (r, ...angles) => angles.map((a) => use('s', `translate(${at(r, 180 + a).map(f).join(' ')})rotate(${f(a)})`)).join('');
const seats = group({ opacity: 0.34 }, seated(300, -27, 0, 27)) + group({ opacity: 0.62 }, seated(237, -43.2, -14.4, 14.4, 43.2)) + seated(170, ...range(N, (i) => 36 * i));

export default drawing([4, 8, 552, 390], group({ transform: `translate(${X} ${Y})` }, seats, table), {
  defs:
    glow('soft', [0, 0], 26, [[0, 0.3], [0.25, 0.1], [0.7, 0.08], [1, 0.34]], 'solid') + glow('well', [0, 0], 16, [[0, 0.02], [0.7, 0.1], [0.78, 0.26], [1, 0.08]], 'solid') +
    glow('rim', [5, 6], 142, [[0.86, 0], [1, 0.34]]) + fade('fall', [-90, -110], [100, 120], [[0, 0], [0.5, 0.01], [1, 0.16]]) +
    group({ id: 's' }, seat) + places.defs + middle.defs,
});
