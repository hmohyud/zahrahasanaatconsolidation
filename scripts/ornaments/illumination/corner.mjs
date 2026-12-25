/**
 * The corner of a stamped binding, large: a lobed body of knotwork pressed into the page with small gilded tools, a
 * great knot at its heart. Solid gold in the corner, only the tools' outlines further out, and past the last lobe
 * single stamped points.
 */
import { arc, bent, contour, even, FINE, page, palmette, path, petal, polar, RAD, range, weave } from './kit.mjs';
import { svg } from '../tools.mjs';

const [W, H] = [800, 500];
const from = (x, y) => [W - x, H - y]; // measured from the corner
const HEART = from(128, 114); // the middle of the great knot
const SIZES = [20, 27, 35, 46, 58, 74, 126, 88, 76, 66, 57, 48, 40, 32, 25, 18]; // of the lobes, from the right edge down and along the foot
const KEEL = 6; // the one drawn out to a point

/** The inner side of the body: lobes on a line that sinks towards the corner */
function lobes() {
  const line = even(range(181).map((i) => {
    const a = (i / 180) * (Math.PI / 2);
    return from(716 * Math.sin(a) ** 2.9, 452 * Math.cos(a) ** 2.9);
  }), 1);
  const k = (line.length - 1) / SIZES.reduce((x, y) => x + y);
  let s = 0;
  const sides = SIZES.map((size, i) => {
    const [a, b] = [line[Math.round(s * k)], line[Math.round((s + size) * k)]];
    s += size;
    const out = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD + 90;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.06;
    const [half, high] = i === KEEL ? [bent([1, 0], [[1.06, 0.4], [0.94, 0.74], [0.6, 0.86]], [[0.38, 0.93], [0.13, 0.9], [0, 1]]), 0.7 * long] : [range(17).map((n) => polar(1, (n / 16) * 90)), 0.46 * long];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const put = ([u, v]) => polar((long / 2) * u, out - 90, polar(high * v, out, mid));
    return { pts: [...half.map(([u, v]) => [-u, v]), ...half.slice(0, -1).reverse()].map(put), foot: a, tip: put([0, 1]), out, long };
  });
  const rest = [...line.filter((_, i) => i % 4 === 0), from(716, -30), from(-30, -30), from(-30, 452)];
  const [body] = contour([...sides.map((l) => [...l.pts, polar(-l.long, l.out, l.tip)]), rest], 0.1).sort((a, b) => b.length - a.length);
  return { sides, body };
}

/** Rings threaded through their neighbours, like mail: one tile of the pattern, as solid straps or as their outlines */
function mail(ground, a) {
  const at = range(4).flatMap((x) => range(4).map((y) => [x - 1, y - 1]));
  const { edges, middles } = weave(at.map(([x, y]) => ({ pts: arc([x * a, y * a], a * 0.66), close: true, half: 2 })), { gap: 1.1 });
  const near = at.flatMap(([x, y], i) => (x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [i] : []));
  const tile = (id, inside) => `<pattern id='${id}' width='${a}' height='${a}' patternUnits='userSpaceOnUse' patternTransform='scale(${FINE})rotate(45)'>${inside}</pattern>`;
  const [solid, fine] = [page(ground), page(ground)];
  solid.stroke(near.flatMap((i) => middles[i]), 'leaf', 4);
  fine.stroke(near.flatMap((i) => edges[i]), 'line', 0.8);
  for (const q of [solid, fine]) {
    q.beads([[a / 2, a / 2]], 2.6);
    q.beads([[0, 0], [a, 0], [0, a], [a, a]], 3.4);
  }
  return tile('s', solid.draw()) + tile('n', fine.draw());
}

export function corner(ground) {
  const p = page(ground);
  const { sides, body } = lobes();

  // the great knot: one strap that winds round the middle three times, over and under itself
  const knot = weave([{ pts: range(720).map((i) => 1.5 * i).map((a) => polar(47 + 20 * Math.cos((8 / 3) * a * RAD), a - 90, HEART)), close: true, half: 4 }], { gap: 1, beads: 0.6 });
  p.stroke(knot.middles.flat(), 'leaf', 4.2);
  p.stroke(knot.edges.flat(), 'line', 0.8);
  p.leaf(range(8).map((i) => petal({ from: polar(4, i * 45, HEART), to: i * 45, long: 19, wide: 8, foot: 1.2, tip: 0.7 })), { away: 0, strength: 0.9 });
  p.stroke([arc(HEART, 76)], 'line', 1.6, '', false);
  p.stroke([arc(HEART, 86)], 'line', 0.8, '', false);
  p.beads(range(48).map((i) => polar(81, i * 7.5, HEART)), 2.6);

  // the body's edge, and a drop stamped over every cusp
  p.stroke([body], 'line', 1.7, '', false);
  const taken = []; // circles [x, y, r] in which no point is stamped
  sides.slice(1).forEach((l, i) => {
    const long = Math.min(l.long, sides[i].long);
    // the cusp is the point of the edge that lies deepest where two lobes meet; the drop looks straight out of it
    const near = range(body.length).filter((j) => Math.hypot(body[j][0] - l.foot[0], body[j][1] - l.foot[1]) < 0.4 * long);
    const deep = (j) => body[j][0] * Math.cos(l.out * RAD) + body[j][1] * Math.sin(l.out * RAD);
    const at = near.sort((j, k) => deep(j) - deep(k))[0];
    const [x, y] = [-1, 1].map((s) => body[at + s * Math.round(long * 0.25)]).reduce((sum, q) => {
      const d = Math.hypot(q[0] - body[at][0], q[1] - body[at][1]);
      return [sum[0] + (q[0] - body[at][0]) / d, sum[1] + (q[1] - body[at][1]) / d];
    }, [0, 0]);
    const out = Math.atan2(y, x) / RAD;
    p.leaf([petal({ from: polar(0.24 * long, out, body[at]), to: out, long: 0.4 * long, wide: 0.15 * long, foot: 0.8, tip: 1 })], { away: 0, strength: 0.85 });
    const bead = polar(0.78 * long, out, body[at]);
    p.beads([bead], 0.05 * long);
    taken.push([...polar(0.44 * long, out, body[at]), 0.24 * long + 3], [...bead, 7]);
  });
  const tip = sides[KEEL];
  taken.push([...polar(24, tip.out, tip.tip), 36]);
  p.leaf(palmette({ from: polar(11, tip.out, tip.tip), to: tip.out, n: 5, long: 34, wide: 9.5, open: 92, drop: 0.42, curl: 74 }), { away: 0, strength: 0.8 });
  [[53, 4], [64, 3], [74, 2.2], [83, 1.5]].forEach(([d, wide]) => p.beads([polar(d, tip.out, tip.tip)], wide));

  // points stamped along the edge, row after row further apart
  [[8, 9, 2.1], [18, 17, 1.6], [31, 28, 1.2]].forEach(([away, step, wide]) => {
    const row = contour([body], away).sort((a, b) => b.length - a.length)[0];
    p.beads(even(row, step).filter(([x, y]) => x < W - 4 && y < H - 4 && y > 4 && !taken.some(([u, v, r]) => Math.hypot(u - x, v - y) < r)), wide, 'deep');
  });
  const wash = (id, r0, r1, a0, a1) => `<radialGradient id='${id}g' gradientUnits='userSpaceOnUse' cx='${W}' cy='${H}' r='600' gradientTransform='translate(${W} ${H})scale(1 .74)translate(${-W} ${-H})'><stop offset='${r0}' stop-color='#fff' stop-opacity='${a0}'/><stop offset='${r1}' stop-color='#fff' stop-opacity='${a1}'/></radialGradient><mask id='${id}' maskUnits='userSpaceOnUse' x='0' y='0' width='${W}' height='${H}'><rect width='${W}' height='${H}' fill='url(#${id}g)'/></mask>`;
  const area = (id, mask) => `<use href='#b' fill='url(#${id})' mask='url(#${mask})'/>`;
  return svg([0, 0, W, H], `<defs>${mail(ground, 25)}${wash('i', 0.2, 0.75, 1, 0)}${wash('o', 0.1, 0.6, 0, 0.8)}<g id='b'><path transform='scale(${1 / FINE})' fill-rule='evenodd' d='${path([body, arc(HEART, 90)])}'/></g></defs>${area('s', 'i')}${area('n', 'o')}${p.draw()}`);
}
