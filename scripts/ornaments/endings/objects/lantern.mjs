/**
 * Stories of shelter and of hard times. A lantern of pierced brass, a small house of eight sides, hangs from a bracket at
 * the edge; its light goes out through the holes and falls on the page in points, wider apart and fainter the farther they are.
 */
import { bezier, f } from '../../tools.mjs';
import { axis, between, ease, rad, range } from '../../relics/tools.mjs';
import { BARE, limb, lines, PALE, patch, path, polar, SHADE, sheet, SMALL, way, WIDE } from './tools.mjs';


/** Points of light on circles round `at`, each `wider` than the last: stars of eight on every third, grains on the others. The light
 *  reaches `far` to the left and less and less to the other sides, and grows thin before it ends. The points are markers on the
 *  corners of a line that is not drawn itself, so that each costs no more than its place. */
function light(at, { near, far, slim, wider, step, size, box }) {
  const reach = (deg) => (far * (1 - slim)) / (1 - slim * Math.cos(rad(deg - 178)));
  const rows = [];
  for (let r = near, i = 0; r < far; r *= wider, i++) {
    const places = range(Math.round(360 / step) - 1, 0, 360 - step).map((a, n) => ({ n, deg: a + (i % 2 ? step / 2 : 0) })).filter(({ n, deg }) => r < reach(deg) * (n % 2 ? 0.72 : 1) && box(polar(at, r, deg)));
    // the line runs on over a point left out, but not round where there are none; one alone at the left end needs a direction
    const d = places.map(({ n, deg }, j) => `${j && n - places[j - 1].n < 3 ? ' ' : 'M'}${polar(at, r, deg).map(f).join(' ')}`).join('').replace(/M([^M ]+ [^M ]+)(?=M|$)/g, 'M$1v-.1');
    const mark = ['start', 'mid', 'end'].map((where) => ` marker-${where}='url(#${i % 3 ? 'n' : 's'})'`).join('');
    const k = Math.log(r / near) / Math.log(far / near);
    if (d) rows.push(`<path d='${d}' stroke='none' stroke-width='${f(size * (r / near) ** 0.6)}' opacity='${f(between(0.95, 0.2, ease(-0.1, 1, k)))}'${mark}/>`);
  }
  const star = range(16, 0, 360).slice(1).map((a, i) => polar([0, 0], i % 2 ? 2.3 : 1.4, a).map(f).join(' ')).join('L');
  const marker = (id, d) => `<marker id='${id}' overflow='visible' orient='auto'><path d='${d}' fill='#fff' stroke='none'/></marker>`;
  return `<defs>${marker('s', `M${star}Z`)}${marker('n', 'M0-2.3Q1.6-.2 0 2.1Q-1.6-.2 0-2.3Z')}</defs>${rows.join('')}`;
}

/** The lantern on its axis at x, s times as large as it is told of here; y counts down from its ring */
function lantern(x, top, s, turn) {
  const LOOK = -0.17; // it hangs above our eyes: its circles are seen from below
  const { on, lathe } = axis(x, LOOK);
  const P = (r, deg, y) => on(r * s, deg, top + y * s);
  const part = (...list) => lathe(...list.map((c) => c.map(([r, y]) => [r * s, top + y * s])));
  // a turned part, closed round its foot
  const turned = (b, r, y) => patch([...range(14, -90, 90).map((d) => P(r, d, y)), ...b.sides[1], ...[...b.sides[0]].reverse()], PALE, 1.2);
  const ribs = range(7, 0, 7).map((i) => turn + 45 * i);
  const front = range(7, 0, 7).filter((i) => Math.cos(rad(ribs[i] + 22.5)) > 0.05);
  const fill = (i) => (Math.sin(rad(ribs[i] + 22.5)) > 0.3 ? SHADE : PALE);
  const dots = (list, size) => path(list.map((p) => `M${p.map(f).join(' ')}h0`).join(''), `stroke-width='${f(size * s)}'`);

  // the body widens upwards; on every side a keel arch full of holes
  const [HEAD, FOOT] = [92, 196];
  const wall = (i, u, y) => { const r = between(50, 39, (y - HEAD) / (FOOT - HEAD)); const [a, b] = [P(r, ribs[i], y), P(r, ribs[i] + 45, y)]; return [0, 1].map((n) => between(a[n], b[n], (u + 1) / 2)); };
  const arch = [[[0.76, 186], [0.76, 160], [0.76, 140], [0.76, 132]], [[0.76, 132], [0.72, 117], [0.3, 112], [0, 101]]].flatMap((b) => range(8).map((t) => bezier(b, t)));
  const holes = [...range(8, 0, 360).slice(1).map((a) => [0.4 * Math.sin(rad(a)), 143 + 10 * Math.cos(rad(a))]), [0, 143], [0, 114], [-0.28, 122], [0.28, 122], ...[166, 178].flatMap((y) => [-0.45, 0, 0.45].map((u) => [u, y])), [-0.22, 172], [0.22, 172], [-0.55, 131], [0.55, 131], [-0.58, 156], [0.58, 156]];
  const side = (i) =>
    patch([[-1, HEAD], [1, HEAD], [1, FOOT], [-1, FOOT]].map(([u, y]) => wall(i, u, y)), fill(i), 1.2) +
    patch([...arch, ...[...arch].reverse().map(([u, y]) => [-u, y])].map(([u, y]) => wall(i, u, y)), BARE, 0.9) + dots(holes.map(([u, y]) => wall(i, u, y)), 2.7);
  // a plate of eight corners, seen from below
  const plate = (r, y, h) =>
    patch(ribs.map((d) => P(r, d, y + h)), SHADE, 1, 0.1, 5) +
    front.map((i) => patch([P(r, ribs[i], y), P(r, ribs[i] + 45, y), P(r, ribs[i] + 45, y + h), P(r, ribs[i], y + h)], fill(i), 1)).join('');

  const dome = part([[41, 88], [47, 74], [46, 62], [40, 52]], [[40, 52], [30, 38], [12, 27], [4, 22]]);
  const knob = part([[7.5, 23], [7, 20], [2.5, 19], [2.5, 17]], [[2.5, 17], [6.5, 15], [6.5, 8], [2, 7]]);
  const under = part([[6, 228], [20, 222], [36, 214], [38, 200]]);
  const drop = part([[0.4, 256], [2.5, 249], [7, 247], [7, 240]], [[7, 240], [7, 233], [2.5, 230], [2.5, 227]]);
  const pierced = (b, list, size) => dots(list.map(([d, y]) => b.skin(d, top + y * s)).filter(Boolean), size);
  const row = (y, ...off) => ribs.flatMap((d) => off.map((o) => [((d + 22.5 + o + 180) % 360) - 180, y]));
  return (
    turned(drop, 0.4, 256) + turned(under, 6, 228) + lines(ribs.map((d) => under.up(() => d)), 0.7) + plate(45, 196, 6) + front.map(side).join('') +
    turned(dome, 41, 88) + lines(ribs.map((d) => dome.up(() => d)), 0.8) + pierced(dome, [...row(76, -11, 0, 11), ...row(66, -6, 6), ...row(56, 0)], 2.4) + plate(56, 85, 7) + turned(knob, 7.5, 23)
  );
}

/** The forged arm that comes out of the wall at the edge and curls round over the lantern at `x`, a smaller scroll in its bend, and
 *  the ring that hangs in it and reaches down to the knob */
function bracket(x, top, s) {
  const put = ([u, v]) => [x + u * s, top + v * s];
  // a bar through some points, its end rolled up round a middle: from angle to angle, from one distance to another
  const arm = (points, [middle, [d0, d1], [r0, r1]], thick, thin) => {
    const w = way(...[...points, ...range(9).map((t) => polar(middle, between(r0, r1, t), between(d0, d1, t)))].map(put));
    const wide = (d) => s * between(thick, thin, (d / w.run) ** 0.8);
    return patch(limb(w, 0, w.run, wide), PALE, 1.2) + patch([...w.all, ...w.side(w.run, 0, (d) => -wide(d) / 2)], SHADE, 0);
  };
  const ring = [[1, -13], [5, -13, 5, 9, 0.5, 9]];
  return (
    arm([[106, 72], [88, 49], [72, 30]], [[73, 12], [160, 520], [13, 4]], 9, 2.4) +
    arm([[110, 62], [97, 8], [67, -31], [28, -44]], [[6, -20], [242, -90], [17, 4.5]], 14, 3) +
    path(`M${put(ring[0]).map(f).join(' ')}C${[0, 2, 4].flatMap((i) => put(ring[1].slice(i, i + 2))).map(f).join(' ')}`, `stroke-width='${f(2.6 * s)}'`)
  );
}

/** `x`: the axis of the lantern, `top`: where it hangs, s its size */
const scene = (x, top, s, points) => light([x, top + 144 * s], points) + bracket(x, top, s) + lantern(x, top, s, 12);

export const wide = sheet(WIDE, scene(556, 58, 1, { near: 88, far: 552, slim: 0.68, wider: 1.155, step: 6.6, size: 1.4, box: ([x, y]) => x > 8 && x < 648 && y > 14 && y < 410 && !(x < 120 && y > 222) }));
/** On a phone the light keeps above the heading that follows */
export const small = sheet(SMALL, scene(262, 26, 0.5, { near: 45, far: 262, slim: 0.7, wider: 1.17, step: 7.5, size: 0.85, box: ([x, y]) => x > 4 && x < 306 && y > 8 && y < 168 && !(x < 176 && y > 100) && !(x < 240 && y > 140) }), { weight: 1 });
