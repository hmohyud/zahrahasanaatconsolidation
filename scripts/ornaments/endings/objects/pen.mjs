/**
 * Stories of students. A reed pen writes on the line between the story and what follows it, and its stroke
 * becomes one long serrated leaf, as the painters drew them who drew with the reed; its inkwell stands on the line.
 */
import { axis, between, ease, flow, rad, range, smooth } from '../../relics/tools.mjs';
import { limb, lines, PALE, patch, path, SHADE, shape, sheet, SMALL, ticks, way, WIDE } from './tools.mjs';
import { f } from '../../tools.mjs';

/** A long serrated leaf round the stroke `w`, between two places on it: `wide` on its left and on its right, with so
 *  many teeth on each side; the right side is in the shade */
function saz(w, a, b, wide, teeth) {
  const W = (k) => (1 - (1 - Math.min(1, k / 0.34)) ** 2) ** 0.9 * (1 - ease(0.3, 1.04, k)) ** 0.85;
  const at = (s, k, much) => w.on(a + (b - a) * k, (s ? 1 : -1) * wide[s] * W(k) * much).p;
  const edge = (s) => {
    const ks = range(teeth[s]).map((t) => 0.05 + 0.87 * t ** 0.94);
    const by = [[...at(s, 0.012, 0.9), ...at(s, 0.03, 0.9), ...at(s, ks[0], 0.86)]];
    const tips = [];
    for (let i = 0; i < teeth[s]; i++) {
      const [p, q] = [ks[i], ks[i + 1]];
      const d = q - p;
      const tip = at(s, p + d * 1.02, 1.1);
      tips.push([Math.max(0.01, p - d * 0.5), p + d * 0.2, tip]);
      by.push([...at(s, p + d * 0.16, 1.1), ...at(s, p + d * 0.62, 1.16), ...tip], [...at(s, p + d * 0.9, 1), ...at(s, p + d * 0.92, 0.88), ...at(s, q, 0.84)]);
    }
    by.push([...at(s, 0.96, 1), ...at(s, 0.98, 0.6), ...w.on(b).p]);
    return { by, tips };
  };
  const sides = [edge(0), edge(1)];
  const start = w.on(a).p;
  const spine = smooth(w.side(b, a), 0.3).by;
  const veins = sides.flatMap(({ tips }, s) => tips.map(([k, m, tip]) => { const mid = at(s, m, 0.42); return [w.on(a + (b - a) * k).p, mid, [between(mid[0], tip[0], 0.84), between(mid[1], tip[1], 0.84)]]; }));
  return shape([{ start, by: [...sides[0].by, ...spine], close: true }], PALE) + shape([{ start, by: [...sides[1].by, ...spine], close: true }], SHADE) + ticks(veins, 0.7);
}

/** The stroke itself, swelling and thinning as a cut reed writes it, from its end at the left to the pen */
const stroke = (w, thick) => patch(limb(w, 0, w.run, thick), '#fff', 0);

/** The pen: a reed with its knot, its end cut slanting to a nib and slit; `n`: where it writes, `to`: where it goes, r thick */
function reed(n, to, r) {
  const w = way(n, to);
  const L = w.run;
  const half = (d) => r * (d < r * 5.4 ? between(0.3, 1, ease(r * 1.2, r * 5.4, d) ** 0.8) : 1 + 0.13 * Math.exp(-(((d - r * 19) / (r * 0.7)) ** 2)) + (d - r * 5.4) * 0.0006);
  const ring = (d, line, k = 1) => lines([range(10, -1, 1).map((v) => w.on(d + r * 0.34 * k * Math.sqrt(1 - v * v), v * half(d)).p)], line);
  // the cut: the hollow inside of the reed shows, long and pointed at its upper end
  const cut = [...w.side(r * 0.3, r * 6.6, (d) => half(d) * 0.86 * Math.sqrt(Math.max(0, 1 - ((d - r * 0.3) / (r * 6.4)) ** 3)), 1.5), ...w.side(r * 6.6, r * 0.3, (d) => -half(d) * 0.86 * Math.sqrt(Math.max(0, 1 - ((d - r * 0.3) / (r * 6.4)) ** 3)), 1.5)];
  return (
    path(`${flow([[w.on(0, -r * 0.3).p, w.on(r * 0.22, r * 0.3).p, ...w.side(r * 0.5, L, half), ...w.side(L, r * 0.5, (d) => -half(d)), w.on(0, -r * 0.3).p]], 0.2)}z`, `fill='${PALE}'`) +
    patch([...w.side(r * 5, L, half), ...w.side(L, r * 5, (d) => half(d) * 0.12)], '#8a8a8a', 0) +
    patch(cut, '#0c0c0c', 0.9) +
    patch([w.on(0, -r * 0.3).p, w.on(r * 0.22, r * 0.3).p, ...w.side(r * 0.5, r * 2.4, (d) => half(d) * between(1, 0.5, (d / r) / 2.4)), ...w.side(r * 2.4, r * 0.5, (d) => -half(d) * between(1, 0.5, (d / r) / 2.4))], '#fff', 0) +
    lines([w.side(r * 0.8, r * 4.4)], 0.9) +
    ring(r * 18.4, 1) + ring(r * 19.6, 1) + ring(r * 9, 0.9) + ring(r * 9.8, 0.9) + ring(r * 12.6, 0.9) + ring(r * 13.4, 0.9)
  );
}

/** An inkwell of cast brass with inlaid bands and a domed lid, r wide from its middle, standing at `y` */
function inkwell(x, y, r) {
  const { on, arc, round, lathe } = axis(x, 0.27);
  const at = (v) => y - v * r;
  const part = (...list) => list.map((c) => c.map(([q, v]) => [q * r, at(v)]));
  const body = lathe(...part([[1.08, 0], [1.08, 0.06], [1.0, 0.1], [0.96, 0.18]], [[0.96, 0.18], [0.92, 0.5], [0.92, 0.95], [0.96, 1.25]], [[0.96, 1.25], [1.0, 1.32], [1.06, 1.34], [1.06, 1.4]]));
  const lid = lathe(...part([[1.0, 1.42], [1.02, 1.46], [1.02, 1.5], [0.98, 1.54]], [[0.8, 1.56], [0.8, 1.9], [0.56, 2.12], [0.17, 2.2]], [[0.17, 2.2], [0.1, 2.24], [0.1, 2.27], [0.12, 2.3]], [[0.12, 2.3], [0.26, 2.34], [0.26, 2.56], [0.02, 2.62]]));
  const whole = (b, q, foot) => [...b.sides[0], ...range(12, -90, -270).map((d) => on(...q(d))), ...[...b.sides[1]].reverse(), ...range(12, 90, -90).map((d) => on(...foot(d)))];
  const shade = (b, from, top, foot) => patch([...b.up(() => from).filter((p) => p[1] > at(top) && p[1] < at(foot)), ...b.sides[1].filter((p) => p[1] > at(top) && p[1] < at(foot)).reverse()], SHADE, 0);
  // a roundel on the curved wall, d degrees round it, with a star of eight in it
  const wall = (deg, v) => on(0.925 * r, deg, at(v));
  const ring = (d, q, n = 28) => range(n, 0, 360).map((a) => wall(d + q * 62 * Math.sin(rad(a)), 0.72 + q * Math.cos(rad(a))));
  const star = (d, q) => range(16, 0, 360).map((a, i) => wall(d + (i % 2 ? q * 0.62 : q) * 62 * Math.sin(rad(a)), 0.72 + (i % 2 ? q * 0.62 : q) * Math.cos(rad(a))));
  const roundels = [-62, 0, 62];
  const beads = (v, n) => range(n, -84, 84).map((d) => wall(d, v)).map((p) => `M${p.map(f).join(' ')}h0`).join('');
  return (
    patch(whole(body, (d) => [1.06 * r, d, at(1.4)], (d) => [1.08 * r, d, y]), PALE, 1.2) + shade(body, 34, 1.4, 0) +
    path(arc(0.96 * r, at(0.2), -90, 90) + arc(0.93 * r, at(0.34), -90, 90) + arc(0.93 * r, at(1.1), -90, 90) + arc(0.96 * r, at(1.24), -90, 90), "stroke-width='.9'") +
    path(beads(0.27, 17) + beads(1.17, 17), "stroke-width='2.2'") +
    lines(roundels.map((d) => ring(d, 0.33)), 1) + roundels.map((d) => patch(star(d, 0.26), '#0c0c0c', 0.9)).join('') +
    patch(whole(lid, (d) => [0.02 * r, d, at(2.62)], (d) => [1.0 * r, d, at(1.42)]), PALE, 1.2) + shade(lid, 40, 2.2, 1.42) +
    path(arc(0.98 * r, at(1.54), -90, 90) + arc(0.8 * r, at(1.57), -90, 90), "stroke-width='.9'") +
    lines([-68, -44, -22, 0, 22, 44, 68].map((d) => lid.up(() => d).filter((p) => p[1] < at(1.56) && p[1] > at(2.18))), 0.8) +
    path(arc(0.17 * r, at(2.2), -90, 90) + arc(0.12 * r, at(2.3), -90, 90), "stroke-width='.8'")
  );
}

function onWide() {
  const N = [404, 236];
  const great = way(N, [336, 247], [262, 222], [200, 158], [146, 88], [88, 52], [30, 78]);
  const low = way([350, 247], [316, 292], [262, 336], [204, 348], [160, 326], [150, 300]);
  const up = way([378, 243], [386, 204], [412, 166], [452, 140], [486, 142], [494, 160]);
  return sheet(
    WIDE,
    saz(low, 30, low.run, [27, 22], [7, 6]) +
      saz(up, 46, up.run, [11, 14], [4, 5]) +
      saz(great, 50, great.run, [54, 44], [11, 10]) +
      stroke(low, (d) => between(3, 0.7, d / low.run)) +
      stroke(up, (d) => between(2.4, 0.6, d / up.run)) +
      stroke(great, (d) => between(4.2, 0.7, ease(0, great.run, d))) +
      inkwell(590, 218, 51) +
      reed(N, [668, 398], 9.5),
  );
}

/** On a phone: the leaf above the heading that follows, the pen in the margin beside it */
function onSmall() {
  const N = [208, 108];
  const great = way(N, [172, 114], [132, 98], [100, 62], [70, 28], [40, 16], [14, 30]);
  return sheet(
    SMALL,
    saz(great, 26, great.run, [28, 23], [9, 8]) +
      stroke(great, (d) => between(3, 0.6, ease(0, great.run, d))) +
      inkwell(272, 97, 26) +
      reed(N, [322, 192], 6),
    { weight: 1.1 },
  );
}

export const wide = onWide();
export const small = onSmall();
