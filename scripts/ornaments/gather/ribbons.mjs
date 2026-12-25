/**
 * Two woven ribbons, each with a pattern of its own: they come in from two edges of a card, pass over and
 * under each other once, and go on, each as it was, until their threads come loose. For the question how
 * communities can work together "while preserving and respecting their distinct identities and traditions".
 * Their ends run apart: two arcs that close again would be a fish, which is a sign of one religion.
 *
 * Shapes only (alpha), like all drawings in cards: the gold behind them is the page's --gold-line.
 */
import { f, svg } from '../tools.mjs';
import { RAD, along, apart, behind, dots, path, relax, through } from './lines.mjs';

/** `n` steps from 0 to 1 */
const row = (n, draw) => Array.from({ length: n + 1 }, (_, i) => draw(i / n, i));
/** every `step` from one place to another */
const every = (step, from, to, draw) => Array.from({ length: Math.max(0, Math.floor((to - from) / step) + 1) }, (_, i) => draw(from + i * step, i)).join('');
const stroke = (d, width, dash = '') => `<path d='${d}' stroke-width='${width}'${dash && ` stroke-dasharray='${dash}'`}/>`;
const wash = (d, tone) => `<path d='${d}' fill='#000' fill-opacity='${tone}' stroke='none'/>`;

/**
 * A ribbon `wide` across, along a line through `points`, woven as far as `woven` (0 to 1). A place on it is given along
 * it (u) and across it (v, from -1 to 1), and `at` sets it down on the page
 */
function ribbon({ points, wide, woven }) {
  const spots = along(relax(through(points, 3), 40), 2);
  const long = (spots.length - 1) * 2;
  const at = ([u, v]) => {
    const i = Math.min(spots.length - 1.001, Math.max(0, u / 2));
    const [[x, y, turn], [x2, y2]] = [spots[Math.floor(i)], spots[Math.floor(i) + 1]];
    const t = i - Math.floor(i);
    const k = (v * wide) / 2;
    return [x + (x2 - x) * t - Math.sin(turn * RAD) * k, y + (y2 - y) * t + Math.cos(turn * RAD) * k];
  };
  const set = (list) => list.map((place) => at(place).map(f).join(' '));
  const end = long * woven;
  return {
    wide,
    spots,
    long,
    end,
    at,
    /** a thread along it: v at each part of its way, from one place to another */
    thread: (v, from = 0, to = end, knots = 7) => path(row(Math.max(2, Math.round((to - from) / 2)), (t) => at([from + (to - from) * t, v(t)])), knots),
    straight: (list, close) => `M${set(list).join('L')}${close ? 'z' : ''}`,
    /** from the first place, then two to bend towards and one to arrive at */
    bent: ([from, ...rest]) => `M${set([from])}C${set(rest).join(' ')}`,
    outline: (v) => `M${set([...row(60, (t) => [end * t, v]), ...row(60, (t) => [end * (1 - t), -v])]).join('L')}z`,
  };
}

/** its ground and its two edges, and its end: bound off, knotted two by two, and the loose threads */
function cloth(r, tone, threads) {
  const knots = row(threads - 1, (t) => t * 1.9 - 0.95);
  const loose = knots.map((v, i) => {
    const far = 0.62 + 0.38 * Math.abs(Math.sin(i * 2.4 + threads)); // no two next to each other end alike
    return { v, to: r.end + 11 + (r.long - r.end - 11) * far, lean: v * 0.55 };
  });
  const way = ({ v, lean }) => (t) => v + lean * t * t + 0.1 * Math.sin(t * 5 + v * 4) * t;
  return (
    wash(r.outline(1), tone) +
    stroke(r.thread(() => 1) + r.thread(() => -1), 1.3) +
    stroke(r.straight([[r.end, -1], [r.end, 1]]) + r.straight([[r.end - 2.6, -1], [r.end - 2.6, 1]]), 0.9) +
    stroke(knots.map((v) => [-1, 1].map((k) => r.straight([[r.end, Math.min(1, Math.max(-1, v + (k * 0.95) / (threads - 1)))], [r.end + 10, v]])).join('')).join('') + loose.map((l) => r.thread(way(l), r.end + 10, l.to)).join(''), 0.75) +
    stroke(dots(knots.map((v) => r.at([r.end + 10.5, v]))), 2.4) +
    stroke(dots(loose.map((l) => r.at([l.to, way(l)(1)]))), 2)
  );
}
/** straight lines: a border of beads, and a net of lozenges, every other one filled */
function net(r) {
  const half = r.end / 2 / Math.round(r.end / 23);
  const cells = (draw) => every(2 * half, half, r.end, draw);
  const lozenge = (u, k) => r.straight([[u - half * k, 0], [u, -0.66 * k], [u + half * k, 0], [u, 0.66 * k]], true);
  return (
    wash(cells((u, i) => (i % 2 ? '' : lozenge(u, 1))), 0.2) +
    stroke(r.thread(() => 0.72) + r.thread(() => -0.72), 0.8) +
    stroke(r.thread(() => 0.86, 2) + r.thread(() => -0.86, 2), 1.9, '0 4.2') +
    stroke(cells((u) => lozenge(u, 1)), 1.1) +
    stroke(cells((u) => lozenge(u, 0.58)), 0.7) +
    stroke(cells((u) => dots([r.at([u, 0])])), 2.8) +
    stroke(every(2 * half, 2 * half, r.end - 6, (u) => r.straight([[u - 3.4, 0.66], [u, 0.4], [u + 3.4, 0.66]]) + r.straight([[u - 3.4, -0.66], [u, -0.4], [u + 3.4, -0.66]])), 0.8)
  );
}
/** curves: close threads across its borders, and a vine with a leaf and a curl in each of its bends */
function vine(r) {
  const step = r.end / Math.round(r.end / 21);
  const bends = (draw) => every(step, step / 2, r.end - step, (u, i) => draw(u, i % 2 ? 1 : -1));
  const leaf = (u, k) => r.bent([[u - 7, 0.1 * k], [u - 6, -0.36 * k], [u - 1, -0.64 * k], [u + 7, -0.52 * k], [u + 4, -0.2 * k], [u - 1, 0.02 * k], [u - 7, 0.1 * k]]);
  return (
    stroke(every(3.2, 3, r.end - 5, (u) => r.straight([[u, 0.8], [u, 0.98]]) + r.straight([[u, -0.8], [u, -0.98]])), 0.8) +
    stroke(r.thread(() => 0.78) + r.thread(() => -0.78), 0.8) +
    stroke(r.thread((t) => 0.4 * Math.sin((t * r.end * Math.PI) / step), 0, r.end, 3), 1.25) +
    wash(bends(leaf), 0.35) +
    stroke(bends((u, k) => leaf(u, k) + r.bent([[u + 2, 0.36 * k], [u + 5, 0.72 * k], [u + 11, 0.62 * k], [u + 9.5, 0.36 * k]])), 0.8)
  );
}
/** where the other one lies over it, its threads are darker towards that edge */
function shade(r, over) {
  const under = (u) => over.spots.some(([x, y]) => apart(r.at([u, 0]), [x, y]) < over.wide * 0.55);
  const places = Array.from({ length: Math.floor(r.end / 2) }, (_, i) => i * 2).filter(under);
  const [first, last] = [places[0], places[places.length - 1]];
  return stroke([-6, -3, 0, 3, 6.5, 10.5, 15.5, 22].flatMap((far) => [first - far, last + far]).map((u) => r.straight([[u, -0.76], [u, 0.76]])).join(''), 0.7);
}

export function ribbons(box, over, under) {
  const [a, b] = [ribbon(over), ribbon(under)];
  return svg(
    box,
    `<g fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'>` +
      behind('u', a.outline(1.16), cloth(b, 0.17, under.threads) + vine(b) + shade(b, a)) +
      cloth(a, 0.05, over.threads) +
      net(a) +
      '</g>',
  );
}
