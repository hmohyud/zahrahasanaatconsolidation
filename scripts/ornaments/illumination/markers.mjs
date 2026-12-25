/**
 * Verse markers in the margin of a page, no two alike and at uneven distances, as the verses are. The page's ruling runs
 * past them and parts around each one, as water does around stones.
 */
import { arc, contour, FINE, page, palmette, path, petal, polar, RAD, range, weave, wreath } from './kit.mjs';
import { f, svg } from '../tools.mjs';

/**
 * One runs down beside a long text and follows on itself. The other lies under the words: it is drawn standing, too, and then
 * laid down. The lines of the ruling stand `step` apart, and further towards the words. The markers: [which, x, y, size]
 */
const TALL = {
  size: [620, 1300], lines: 29, first: 6, step: 9.6, wider: 0.32, sway: 16,
  markers: [['roundel', 404, 236], ['rosette', 218, 384], ['almond', 470, 626], ['drop', 286, 748], ['knot', 402, 944], ['flower', 206, 1052], ['rosette', 512, 1140, 0.8]],
};
const LOW = {
  size: [280, 1600], lines: 17, first: 16, step: 12, wider: 0.12, sway: 9, lying: true,
  markers: [['roundel', 150, 1340, 0.86], ['rosette', 84, 1120], ['almond', 176, 930, 0.9], ['flower', 90, 790], ['knot', 160, 590], ['rosette', 100, 380, 0.8]],
};

const circle = (p, r, wide = 1) => p.stroke([arc([0, 0], r)], 'line', wide, '', false);
const chain = (p, line, step, bead) => {
  const long = line.reduce((sum, a, i) => sum + Math.hypot(a[0] - line.at(i - 1)[0], a[1] - line.at(i - 1)[1]), 0);
  p.chain([[...line, line[0]]], long / Math.round(long / step), bead);
};
/** What stands on a marker above and below, in the corners that the ruling leaves: a bud, and beads that grow smaller */
const finials = (p, from, long) => [-1, 1].forEach((s) => {
  p.leaf([petal({ from: [0, s * (from + 3)], to: 90 * s, long: long * 0.42, wide: long * 0.2, foot: 0.8, tip: 1.1 })], { away: 0, tone: 'deep', strength: 0.85 });
  [0.58, 0.76, 0.92].forEach((k, i) => p.beads([[0, s * (from + 3 + long * k)]], long * 0.07 * (1 - i * 0.25)));
});

/** The markers: half their width and height, and how they are drawn */
const MARKERS = {
  // eight keeled petals, one within the other, in a ring of beads and a rim of small petals
  roundel: [92, 92, (p) => {
    p.panel([arc([0, 0], 66)], 0.2, 0.8);
    p.leaf(wreath(8, 22.5, 40, { long: 23, wide: 10, foot: 1.3, tip: 0.9 }), { away: 0, tone: 'deep', strength: 0.7 });
    p.leaf(wreath(8, 0, 13, { long: 49, wide: 25, foot: 1.1, tip: 0.8 }), { strength: 0.46, gap: 1 });
    p.leaf(wreath(8, 0, 19, { long: 33, wide: 9, foot: 1.2, tip: 0.9 }), { away: 0, tone: 'deep', strength: 0.75 });
    circle(p, 9);
    p.beads([[0, 0]], 5.4);
    chain(p, arc([0, 0], 71), 6.6, 2.8);
    circle(p, 76);
    const rim = wreath(26, 0, 77.5, { long: 13, wide: 17, foot: 0.6, tip: 0.5 });
    p.leaf(rim, { away: 0, strength: 0.42 });
    p.stroke(contour([...rim, arc([0, 0], 81)], 1.6), 'line', 1.1, '', false);
    finials(p, 92, 76);
  }],
  // a small flower between two palmettes, in an almond
  almond: [51, 88, (p) => {
    const almond = (w, h) => range(120).map((i) => i * 3 * RAD).map((a) => [w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 1.25, h * Math.sin(a)]);
    p.panel([almond(51, 88)], 0.2, 1.1);
    chain(p, almond(45, 79), 6.2, 2.4);
    p.leaf([-1, 1].flatMap((s) => palmette({ from: [0, s * 15 + 8], to: 90 * s, n: 5, long: s < 0 ? 58 : 46, wide: s < 0 ? 15 : 12, open: 46, drop: 0.44, curl: 64 })), { strength: 0.55, away: 1.6 });
    p.leaf(range(8).map((i) => petal({ from: polar(3, i * 45, [0, 8]), to: i * 45, long: 9, wide: 5.6, foot: 0.9, tip: 0.6 })), { away: 0, tone: 'deep', strength: 0.85 });
    finials(p, 88, 54);
  }],
  // two straps wound into a knot
  knot: [64, 64, (p) => {
    p.panel([arc([0, 0], 57)], 0.16, 0.8);
    circle(p, 63, 1.1);
    const loops = [0, 45].map((turn) => ({ pts: range(360).map((a) => polar(34 + 15 * Math.cos(4 * a * RAD), a + turn)), close: true, half: 4 }));
    const { edges, middles } = weave(loops, { gap: 1.2, beads: 0.6 });
    p.stroke(middles.flat(), 'leaf', 4.6, " stroke-opacity='.8'");
    p.stroke(edges.flat(), 'line', 0.9);
    p.leaf(wreath(8, 0, 3, { long: 13, wide: 6, foot: 1.2, tip: 0.7 }), { away: 0, tone: 'deep', strength: 0.85 });
    finials(p, 63, 48);
  }],
  // a palmette in a drop
  drop: [36, 52, (p) => {
    const drop = (long, wide, low) => petal({ from: [0, low], to: -90, long, wide, foot: 0.62, tip: 1.15 });
    p.panel([drop(102, 70, 50)], 0.2, 1.1);
    chain(p, drop(86, 57, 44), 5.6, 2.2);
    p.leaf(palmette({ from: [0, 33], to: -90, n: 5, long: 46, wide: 9.5, open: 52, drop: 0.5, curl: 58 }), { strength: 0.55, away: 1.6 });
    finials(p, 52, 34);
  }],
  rosette: [27, 27, (p) => {
    p.leaf(wreath(8, 0, 8, { long: 18, wide: 13, foot: 0.8, tip: 0.5 }), { strength: 0.55 });
    p.leaf(wreath(8, 22.5, 3, { long: 9, wide: 4, foot: 1, tip: 0.7 }), { away: 0, tone: 'deep', strength: 0.85 });
    finials(p, 27, 26);
  }],
  flower: [17, 17, (p) => {
    p.leaf(wreath(5, -90, 4, { long: 13, wide: 11, foot: 0.8, tip: 0.6 }), { strength: 0.55 });
    p.beads([[0, 0]], 3.4);
  }],
};

export function markers(ground, of = TALL) {
  const [W, H] = of.size;
  const stones = of.markers.map(([kind, x, y, k = 1]) => ({ kind, x, y, k, wide: MARKERS[kind][0] * k + 8, high: MARKERS[kind][1] * k + 8 }));

  // how far a stone pushes the line that would run at u, at the height v. Each line keeps to its side of `split`
  const push = (s, u, v) => {
    const up = Math.abs(v - s.y);
    const far = Math.min(up, H - up) / s.high;
    return Math.sign(u - s.split) * s.wide * Math.exp(-(far ** 2) / 2 - Math.abs(u - s.split) / (2.3 * s.wide));
  };
  const sway = (v) => of.sway * Math.sin((2 * Math.PI * v) / H + 1);
  // the others push at a stone's gap, too: it parts at the line that brings the stone into its middle
  stones.forEach((s) => (s.split = s.x));
  range(20).forEach(() => stones.forEach((s) => (s.split = s.x - sway(s.y) - stones.reduce((sum, o) => (o === s ? sum : sum + push(o, s.split, s.y)), 0))));
  const { ink } = page(ground);
  const ruling = range(of.lines).map((i) => {
    const u = W - of.first - of.step * i - of.wider * i * i;
    const line = range(H / 5 + 1).map((n) => [stones.reduce((x, s) => x + push(s, u, n * 5), u + sway(n * 5)), n * 5]);
    return `<path d='${path([line], { open: true, off: 0.6 })}' opacity='${f(1 - 0.84 * (i / (of.lines - 1)))}'/>`;
  });

  const used = [...new Set(stones.map((s) => s.kind))].map((kind) => {
    const p = page(ground);
    MARKERS[kind][2](p);
    return p.draw(kind);
  });
  const all = [
    `<g fill='none' stroke='${ink.line}' stroke-width='${f(0.95 * FINE)}' transform='scale(${1 / FINE})'>${ruling.join('')}</g>`,
    ...stones.map(({ kind, x, y, k }) => `<use href='#${kind}' transform='translate(${x} ${y})${k === 1 ? '' : `scale(${k})`}'/>`),
  ].join('');
  return svg(of.lying ? [0, 0, H, W] : [0, 0, W, H], `<defs>${used.join('')}</defs>${of.lying ? `<g transform='matrix(0 1 1 0 0 0)'>${all}</g>` : all}`);
}
export const markersLow = (ground) => markers(ground, LOW);
