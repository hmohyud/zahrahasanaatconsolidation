/**
 * Stories of shelter from what may come. The parasol of the Fatimid processions: twelve panels under a golden ball, bands of
 * ornament across them, a fringe of beads. It leans over from the edge towards the words, its ribbons in the wind.
 */
import { bezier, f } from '../../tools.mjs';
import { between, rad, range } from '../../relics/tools.mjs';
import { BARE, limb, lines, PALE, patch, path, SHADE, sheet, SMALL, way, WIDE } from './tools.mjs';

/** A ribbon along a way, W broad, that turns over once every `turn`: its other side is in the shade, its end is cut like a swallow's tail */
function ribbon(points, W, turn, from) {
  const w = way(...points);
  const flat = (d) => (Math.cos((2 * Math.PI * d) / turn + from) * W) / 2;
  const ends = [0, ...range(20, 0, 20).map((n) => (((n + 0.5) * Math.PI - from) * turn) / (2 * Math.PI)).filter((d) => d > 1 && d < w.run - 1), w.run];
  return ends.slice(1).map((b, i) => {
    const a = ends[i];
    const tail = b === w.run ? [w.on(b - W * 0.8).p] : [];
    return patch([...w.side(a, b, flat), ...tail, ...w.side(b, a, (d) => -flat(d))], flat((a + b) / 2) > 0 ? PALE : SHADE, 1.1, 0.12, 30);
  }).join('');
}

/** `at`: the middle of its rim, `R` wide from there; its axis leans `tilt` degrees to the left and `fore` degrees towards us */
function parasol([cx, cy], R, tilt, fore, { pole, beads }) {
  const [st, ct, sf, cf] = [Math.sin(rad(tilt)), Math.cos(rad(tilt)), Math.sin(rad(fore)), Math.cos(rad(fore))];
  // a place `h` up its axis, r from it, deg round it: 0 to the right, 90 to us
  const page = (r, deg, h) => {
    const [a, n] = [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
    return [cx + R * (a * ct + n * sf * st - h * st * cf), cy - R * (a * st - n * sf * ct + h * ct * cf)];
  };
  // the cloth from its rim (0) to its top (1): [from the axis, up]
  const cut = [...range(16).map((t) => bezier([[1, 0], [1, 0.2], [0.8, 0.4], [0.5, 0.5]], t)), ...range(16).slice(1).map((t) => bezier([[0.5, 0.5], [0.26, 0.58], [0.1, 0.66], [0.03, 0.86]], t))];
  const at = (s) => { const k = Math.min(cut.length - 1.001, Math.max(0, s * (cut.length - 1))); return [0, 1].map((n) => between(cut[Math.floor(k)][n], cut[Math.floor(k) + 1][n], k % 1)); };
  const cloth = ([s, deg]) => { const [r, h] = at(s); return page(r, deg, h); };
  // at the height s it is turned to us from here round to 180 degrees less this
  const turned = (s) => { const [a, b] = [at(s - 0.015), at(s + 0.015)]; return (Math.asin(Math.max(-1, Math.min(1, (-(a[0] - b[0]) * sf) / ((b[1] - a[1]) * cf)))) * 180) / Math.PI; };
  const strip = (s0, s1, d0, d1) => {
    const steps = range(14, s0, s1).map((s) => [s, Math.max(d0, turned(s)), Math.min(d1, 180 - turned(s))]).filter(([, lo, hi]) => hi - lo > 0.3);
    if (steps.length < 2) return null;
    const [first, last] = [steps[0], steps[steps.length - 1]];
    return [...range(8, first[2], first[1]).map((d) => [first[0], d]), ...steps.map(([s, lo]) => [s, lo]), ...range(8, last[1], last[2]).map((d) => [last[0], d]), ...[...steps].reverse().map(([s, , hi]) => [s, hi])].map(cloth);
  };
  const round = (s) => range(48, turned(s), 180 - turned(s)).map((d) => cloth([s, d]));
  const seen = (s, d) => d > turned(s) + 2 && d < 178 - turned(s);
  const PANELS = range(12, -112, 248);
  const panels = PANELS.map((d, i) => { const p = strip(0, 1, d, d + 30); return p ? patch(p, i % 2 ? SHADE : PALE, 1.1, 0.2, 24) : ''; }).join('');
  // a chain of lozenges in the broad band
  const chain = [0, 1].map((n) => range(60, 0, 360).map((d, i) => [(i + n) % 2 ? 0.13 : 0.24, d - 90]).filter(([s, d]) => seen(s, d)).map(cloth));
  const almond = (d, k) => range(24, 0, 360).slice(1).map((a) => [0.44 + 0.13 * k * Math.sin(rad(a)), d + 7.5 * k * Math.sign(Math.cos(rad(a))) * Math.abs(Math.cos(rad(a))) ** 1.5]);
  // a medallion on every panel, dark on the light ones and light on the dark ones
  const almonds = PANELS.map((d, i) => (seen(0.44, d + 6) && seen(0.44, d + 24) ? patch(almond(d + 15, 1).map(cloth), BARE, 0.9, 0.15, 50) + patch(almond(d + 15, 0.7).map(cloth), i % 2 ? PALE : SHADE, 0.7, 0.15, 50) : '')).join('');

  // the border that hangs from the rim, a lobe to every ten degrees, and the beads that hang from it
  const [r0, r1] = [turned(0), 180 - turned(0)];
  const hang = (d, k) => { const [x, y] = cloth([0, d]); return [x, y + R * k]; };
  const lobes = range(108, r0, r1).map((d) => hang(d, 0.05 + 0.035 * Math.abs(Math.sin(rad(18 * (d - 5)))) ** 0.7));
  const border = patch([...range(40, r1, r0).map((d) => hang(d, 0)), ...lobes], PALE, 1.1, 0.12, 50);
  const strings = range(36, 5, 365).slice(0, -1).filter((d) => d > r0 && d < r1).map((d) => hang(d, 0.06));
  const fringe = path(strings.map((p) => `M${p.map(f).join(' ')}v${f(beads)}`).join(''), `stroke-width='2.3' stroke-dasharray='0 3.6'`) + path(strings.map(([x, y]) => `M${f(x)} ${f(y + beads + 2.4)}v1.6`).join(''), "stroke-width='3.6'");

  const mast = way(page(0, 0, 0.6), page(0, 0, -pole / 2), page(0, 0, -pole));
  const thick = () => R * 0.055;
  const pole1 = patch(limb(mast, 0, mast.run, thick), PALE, 1.2) + patch([...mast.all, ...mast.side(mast.run, 0, () => -thick() / 2)], SHADE, 0);
  // the ball: solid gold, gadroons cut into it, on a collar and with a bud on top
  const [ball, r] = [page(0, 0, 0.95), R * 0.085];
  const along = (u, v) => [ball[0] + r * (v * ct - u * st), ball[1] - r * (u * ct + v * st)];
  const gadroon = (k) => range(8, -0.94, 0.94).map((u) => along(u, k * Math.sqrt(1 - u * u)));
  const top =
    patch([[-1.35, 0.62], [-0.95, 0.5], [-0.95, -0.5], [-1.35, -0.62]].map(([u, v]) => along(u, v)), PALE, 1.1) + path(`M${f(ball[0] - r)} ${f(ball[1])}a${f(r)} ${f(r)} 0 1 1 0 .1Z`, "fill='#fff'") +
    lines([-0.62, -0.2, 0.24, 0.66].map(gadroon), 0.9).replace('/>', ` stroke='${BARE}'/>`) + patch([[1, 0.3], [1.35, 0.34], [1.8, 0], [1.35, -0.34], [1, -0.3]].map(([u, v]) => along(u, v)), PALE, 1.1);
  return (
    pole1 + panels + lines([round(0.06), round(0.11), round(0.26), round(0.3), round(0.62), round(0.68)], 0.9, 0.2) + path(chain.map((l) => `M${l.map((p) => p.map(f).join(' ')).join('L')}`).join(''), "stroke-width='.9'") + almonds +
    border + fringe + top
  );
}

export const wide = sheet(
  WIDE,
  ribbon([[446, 92], [404, 92], [362, 122], [316, 148], [268, 136], [222, 112], [176, 124]], 15, 190, 0.9) +
    ribbon([[446, 90], [402, 52], [344, 58], [286, 92], [224, 88], [164, 54], [100, 56], [44, 82]], 17, 230, 0.4) +
    parasol([514, 194], 158, 36, 16, { pole: 1.6, beads: 20 }),
  { fade: [30, 330, 0.5] },
);
/** On a phone it stands more upright and keeps above the heading that follows */
export const small = sheet(
  SMALL,
  ribbon([[214, 34], [191, 40], [167, 59], [139, 69], [109, 60], [80, 59]], 9, 104, 0.9) + ribbon([[214, 32], [190, 22], [158, 27], [124, 42], [88, 37], [52, 25], [18, 34]], 10, 118, 0.4) +
    parasol([244, 80], 68, 31, 16, { pole: 1.9, beads: 9 }),
  { weight: 1, fade: [10, 170, 0.55] },
);
