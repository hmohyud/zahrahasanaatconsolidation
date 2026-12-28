/**
 * Stories of learning. A globe of the heavens, as the astronomers of that world made them of brass: the ball turns in a ring
 * that stands upright in the horizon, on four turned legs. The sky is on it as such globes have it, seen from outside, with its
 * true stars; and the same sky, larger, goes on from it towards the words: the Bull and the Pleiades, the Charioteer, Perseus
 * and Cassiopeia, along the Milky Way.
 */
import { bezier, f } from '../../tools.mjs';
import { axis, between, rad, range, shown } from '../../relics/tools.mjs';
import { chance } from '../lib.mjs';
import { BARE, lines, PALE, patch, path, polar, SHADE, sheet, SMALL, ticks, view, WIDE } from './tools.mjs';

/* ------------------------------------------------------------------ the sky */

/** The bright stars, by the hour and the degree they stand at, and how bright each is (the less, the brighter) */
const SKY = {
  aldebaran: [4.6, 16.5, 0.9], ain: [4.48, 19.2, 3.5], hyad: [4.33, 15.6, 3.6], elnath: [5.44, 28.6, 1.6], horn: [5.63, 21.1, 3], pleiad: [3.79, 24.1, 2.7], atlas: [3.96, 23.8, 3.5], merope: [3.67, 22.6, 3.6], maia: [3.63, 25.8, 3.5], electra: [3.52, 23.9, 3.5], taygeta: [3.58, 27.1, 3.7],
  betelgeuse: [5.92, 7.4, 0.5], bellatrix: [5.42, 6.3, 1.6], mintaka: [5.53, -0.3, 2.2], alnilam: [5.6, -1.2, 1.7], alnitak: [5.68, -1.9, 1.8], saiph: [5.8, -9.7, 2.1], rigel: [5.24, -8.2, 0.1],
  sirius: [6.75, -16.7, -1.5], mirzam: [6.38, -18, 2], wezen: [7.14, -26.4, 1.8], adhara: [6.98, -29, 1.5], procyon: [7.65, 5.2, 0.4], gomeisa: [7.45, 8.3, 2.9],
  castor: [7.58, 31.9, 1.6], pollux: [7.76, 28, 1.1], alhena: [6.63, 16.4, 1.9], mebsuta: [6.73, 25.1, 3], tejat: [6.38, 22.5, 2.9], wasat: [7.34, 22, 3.5],
  capella: [5.28, 46, 0.1], menkalinan: [5.99, 44.9, 1.9], mahasim: [5.99, 37.2, 2.6], hassaleh: [4.95, 33.2, 2.7],
  mirfak: [3.41, 49.9, 1.8], algol: [3.14, 41, 2.1], atik: [3.9, 31.9, 2.9], adid: [3.96, 40, 2.9], shoulder: [3.08, 53.5, 2.9],
  hamal: [2.12, 23.5, 2], sheratan: [1.91, 20.8, 2.6], menkar: [3.04, 4.1, 2.5], mira: [2.32, -3, 3], diphda: [0.73, -18, 2], cursa: [5.13, -5.1, 2.8], zaurak: [3.97, -13.5, 2.9],
  arneb: [5.55, -17.8, 2.6], nihal: [5.47, -20.8, 2.8], phact: [5.66, -34.1, 2.6], alpheratz: [0.14, 29.1, 2.1], mirach: [1.16, 35.6, 2.1], almach: [2.07, 42.3, 2.3],
  caph: [0.15, 59.1, 2.3], schedar: [0.68, 56.5, 2.2], tsih: [0.95, 60.7, 2.5], ruchbah: [1.43, 60.2, 2.7], segin: [1.91, 63.7, 3.4],
  regulus: [10.14, 12, 1.4], algieba: [10.33, 19.8, 2.2], denebola: [11.82, 14.6, 2.1], alphard: [9.46, -8.7, 2], dubhe: [11.06, 61.8, 1.8], merak: [11.03, 56.4, 2.4],
  polaris: [2.53, 89.3, 2], algenib: [0.22, 15.2, 2.8], scheat: [23.06, 28.1, 2.4], markab: [23.08, 15.2, 2.5], fomalhaut: [22.96, -29.6, 1.2], achernar: [1.63, -57.2, 0.5], canopus: [6.4, -52.7, -0.7],
};
/** Which of them are joined by a line */
const FIGURES = ['betelgeuse bellatrix mintaka alnilam alnitak betelgeuse', 'mintaka rigel saiph alnitak', 'elnath ain hyad aldebaran horn', 'castor mebsuta tejat', 'pollux wasat alhena', 'castor pollux', 'capella menkalinan mahasim elnath hassaleh capella', 'shoulder mirfak adid atik', 'mirfak algol', 'sheratan hamal', 'alpheratz mirach almach', 'caph schedar tsih ruchbah segin', 'sirius mirzam', 'sirius wezen adhara', 'gomeisa procyon', 'regulus algieba denebola regulus'];

const sum = (...list) => [0, 1, 2].map((i) => list.reduce((s, [k, v]) => s + k * v[i], 0));
const over = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A star of eight rays on the plane that `put` gives, r large, as part of a path */
const rays = (put, r, deep = 0.46) => {
  const points = range(16, 0, 360).slice(1).map((a, i) => put(...polar([0, 0], i % 2 ? r : r * deep, a)));
  let last = points[0].map((n) => +f(n));
  return `M${last.join(' ')}l${points.slice(1).map((p) => { const by = p.map((n, i) => f(n - last[i])); last = last.map((n, i) => n + +by[i]); return by.join(' '); }).join(' ').replace(/ -/g, '-')}z`;
};
const points = (list) => list.map((p) => `M${p.map(f).join(' ')}h0`).join('');

/* ------------------------------------------------------------------ the globe */

/** `at`: its middle; `size`: how large it is. `north`: how far round from the left, towards us, its pole stands, and `high`: how far
 *  above the horizon, in degrees; `hour`: which hour of the sky is highest. `every`: how fine the lines and scales are */
function globe(at, size, { north = 34, high = 38, hour = 4.2, every = 1, faintest = 3.2, legs = 1.6, figures = true } = {}) {
  const PITCH = 0.32;
  const eye = view({ at, size, yaw: 0, pitch: PITCH });
  const seen = (v) => eye.near(...v);
  const on = (v) => eye.put(...v);
  const up = [0, 1, 0];
  const toNorth = [-Math.cos(rad(north)), 0, Math.sin(rad(north))];
  const pole = sum([Math.cos(rad(high)), toNorth], [Math.sin(rad(high)), up]);
  const noon = sum([-Math.sin(rad(high)), toNorth], [Math.cos(rad(high)), up]); // where the line between the poles is highest
  const east = over(pole, noon);
  const star = (h, deg) => sum([Math.sin(rad(deg)), pole], [Math.cos(rad(deg)) * Math.cos(rad((h - hour) * 15)), noon], [Math.cos(rad(deg)) * Math.sin(rad((h - hour) * 15)), east]);
  const front = (list) => shown(list, (v) => seen(v) > 0).map((l) => l.map(on));
  /** The circle round `about` that is `deg` away from the line in the middle between its two ends */
  const round = (about, deg, n = 96) => {
    const a = Math.abs(about[1]) < 0.9 ? over(about, up) : over(about, [1, 0, 0]);
    const one = sum([1 / Math.hypot(...a), a]);
    const two = over(about, one);
    return range(n, 0, 360).map((t) => sum([Math.sin(rad(deg)), about], [Math.cos(rad(deg)) * Math.cos(rad(t)), one], [Math.cos(rad(deg)) * Math.sin(rad(t)), two]));
  };
  /* a ring closes where its line begins: so that it isn't cut there, it begins on the far side */
  const turned = (list) => { const i = list.findIndex((v, k) => seen(v) <= 0 && seen(list[(k + 1) % (list.length - 1)]) > 0); return i < 0 ? list : [...list.slice(i, -1), ...list.slice(0, i + 1)]; };

  /* the ball, its shaded side, the lines on it and the stars */
  const outline = range(72, 0, 360).map((a) => polar(at, size, a));
  const light = [-0.62, 0.6, 0.5];
  const sun = sum([1 / Math.hypot(...light), light]);
  const edge = front(turned(round(sun, -14)))[0];
  const [from, to] = [edge[0], edge[edge.length - 1]].map((p) => (Math.atan2(p[1] - at[1], p[0] - at[0]) * 180) / Math.PI);
  const dark = (Math.atan2(sun[1], -sun[0]) * 180) / Math.PI; // away from the light, on the page
  const home = [from, from + 360, from - 360].find((a) => Math.abs(((((a + to) / 2 - dark) % 360) + 540) % 360 - 180) < 90 && Math.abs(a - to) < 270);
  const shade = [...edge, ...range(40, to, home).map((a) => polar(at, size, a))];
  const TILT = 23.4;
  const belt = star(18, 90 - TILT); // the pole of the sun's way
  const ball =
    patch(outline, PALE, 1.4, 0.1) + patch(shade, SHADE, 0) +
    lines([
      ...range(24 / (2 * every) - 1, 0, 24 - 2 * every).flatMap((h) => front(range(36, -70, 70).map((d) => star(h, d)))),
      ...[-60, -30, 30, 60].flatMap((d) => front(turned(round(pole, d)))),
    ], 0.45, 0.12) +
    lines([-1.6, 1.6].flatMap((d) => front(turned(round(pole, d)))), 0.75, 0.12) +
    lines([-3.4, 3.4].flatMap((d) => front(turned(round(belt, d)))), 0.75, 0.12) +
    ticks(round(belt, 0, 72 / every).slice(1).map((v, i) => [v, i]).filter(([v]) => seen(v) > 0.06).map(([v, i]) => { const by = i % 6 === 5 ? 3.4 : 1.7; const to = (d) => { const w = sum([Math.cos(rad(d)), v], [Math.sin(rad(d)), belt]); return on(w); }; return [to(-by), to(by)]; }), 0.55) +
    (figures ? lines(FIGURES.flatMap((l) => l.split(' ').map((n) => star(...SKY[n])).flatMap((v, i, all) => (i ? front(range(8).map((k) => { const w = sum([1 - k, all[i - 1]], [k, v]); return sum([1 / Math.hypot(...w), w]); })) : []))), 0.8, 0.12) : '');
  const all = Object.entries(SKY).filter(([name, [, , m]]) => m <= faintest && !/atlas|merope|maia|electra|taygeta/.test(name)).map(([, [h, d, m]]) => [star(h, d), m]).filter(([v, m]) => seen(v) > (m < 1.75 ? 0.5 : 0.2));
  const plane = (v) => { const a = over(v, up); const one = sum([1 / Math.hypot(...a), a]); const two = over(one, v); return (x, y) => on(sum([1, v], [x, one], [y, two])); };
  const r = (m) => between(0.064, 0.03, Math.min(1, Math.max(0, (m + 0.5) / 3))) * (every > 1 ? 1.3 : 1);
  const [bright, others] = [all.filter(([, m]) => m < 1.75), all.filter(([, m]) => m >= 1.75)];
  const inlaid = path(bright.map(([v, m]) => rays(plane(v), r(m))).join(''), "fill='#fff' stroke='none'") + path(points(others.map(([v]) => on(v))), `stroke-width='${f(size * (every > 1 ? 0.043 : 0.031))}'`);

  /* a flat ring in space: `p(deg, r, w)` a place on it, w to its side; part of it from one angle to another */
  const band = (p, r0, r1, a, b, w = 0) => { const n = Math.max(8, Math.round(Math.abs(b - a) / 4)); return [...range(n, a, b).map((d) => on(p(d, r1, w))), ...range(n, b, a).map((d) => on(p(d, r0, w)))]; };
  const arc = (p, r, a, b, w = 0) => range(Math.max(8, Math.round(Math.abs(b - a) / 4)), a, b).map((d) => on(p(d, r, w)));

  /* the ring that stands upright: from the horizon in the north (0) over the zenith (90) */
  const across = over(toNorth, up);
  const flat = seen(across) > 0 ? 1 : -1; // the side of it that is turned to us
  const M = (deg, r, w) => sum([r * Math.cos(rad(deg)), toNorth], [r * Math.sin(rad(deg)), up], [w * flat, across]);
  const [m0, m1, mt] = [1.045, 1.17, 0.05];
  const turn = range(3600, -90, 270).find((d, i, all) => i && seen(M(all[i - 1], 1, 0)) <= 0 && seen(M(d, 1, 0)) > 0); // from here on, for half its way round, it stands before the ball
  const upright = (a, b) =>
    patch(band(M, m0, m1, a, b, -mt), SHADE, 0) + lines([m0, m1].map((r) => arc(M, r, a, b, -mt)), 0.9) + patch(band(M, m0, m1, a, b, mt), PALE, 0) + lines([m0, m1].map((r) => arc(M, r, a, b, mt)), 1.2) + lines([arc(M, m1 - 0.035, a, b, mt)], 0.5) +
    ticks(range(Math.round(Math.abs(b - a) / (5 * every)), a, b).slice(1, -1).map((d) => [on(M(d, m1 - 0.035, mt)), on(M(d, Math.round(d / 5) % 6 ? m1 - 0.075 : m0, mt))]), 0.55);

  /* the horizon: from the front (0) round to the right (90) */
  const H = (deg, r, w) => [r * Math.sin(rad(deg)), w, r * Math.cos(rad(deg))];
  const [h0, h1, ht] = [1.09, 1.47, -0.085];
  const sides = (r, top, foot) => [-90, 90].map((d) => [on(H(d, r, top)), on(H(d, r, foot))]); // where a ring's side turns away
  const horizon = (a, b, near) =>
    patch([...arc(H, near ? h1 : h0, a, b, 0), ...arc(H, near ? h1 : h0, b, a, ht)], SHADE, 0) + lines([arc(H, near ? h1 : h0, a, b, ht), ...(near ? sides(h1, 0, ht) : [])], 1.1) +
    patch(band(H, h0, h1, a, b), PALE, 0) + lines([h0, h1].map((r) => arc(H, r, a, b)), 1.2) + lines([arc(H, h1 - 0.06, a, b), arc(H, h0 + 0.05, a, b), arc(H, h0 + 0.17, a, b)], 0.6) +
    ticks(range(Math.round((b - a) / (5 * every)), a, b).slice(1, -1).map((d) => [on(H(d, h1 - 0.06, 0)), on(H(d, Math.round(d / 5) % 6 ? h0 + 0.25 : h0 + 0.05, 0))]), 0.55);

  /* a leg, turned on a lathe, `deg` round from the front: its upper part, or what is below the ring that joins them all */
  const LEG = 1.28;
  const [low, foot] = [-legs + 0.25, -legs];
  const leg = (deg, isUpper) => {
    const [x, , z] = H(deg, LEG, 0);
    const Y = (h) => eye.put(x, h, z)[1];
    const { on: rim, lathe } = axis(eye.put(x, 0, z)[0], Math.sin(PITCH), 8);
    const part = (from, to, list) => lathe(...list.map((c) => c.map(([r, k]) => [r * size, Y(between(from, to, k))])));
    const body = (b, r, y) => patch([...range(10, -90, 90).map((d) => rim(r * size, d, y)), ...b.sides[1], ...[...b.sides[0]].reverse()], PALE, 1.1);
    if (!isUpper) return body(part(foot, low, [[[0.004, 0], [0.09, 0], [0.125, 0.16], [0.125, 0.34]], [[0.125, 0.34], [0.125, 0.56], [0.055, 0.62], [0.055, 0.72]], [[0.055, 0.72], [0.055, 0.8], [0.055, 0.9], [0.055, 1]]]), 0.004, Y(foot));
    const h = part(low, ht, [[[0.05, 0], [0.05, 0.03], [0.095, 0.03], [0.095, 0.06]], [[0.095, 0.06], [0.095, 0.09], [0.045, 0.09], [0.045, 0.12]], [[0.045, 0.12], [0.075, 0.2], [0.12, 0.3], [0.1, 0.42]], [[0.1, 0.42], [0.085, 0.52], [0.05, 0.54], [0.042, 0.62]], [[0.042, 0.62], [0.085, 0.62], [0.085, 0.68], [0.042, 0.68]], [[0.042, 0.68], [0.045, 0.8], [0.06, 0.88], [0.12, 0.93]], [[0.12, 0.93], [0.12, 0.96], [0.12, 0.98], [0.12, 1]]]);
    const hoop = (k, r) => range(12, -90, 90).map((d) => rim(r * size, d, Y(between(low, ht, k))));
    return body(h, 0.05, Y(low)) + patch([...h.up(() => 14), ...[...h.up(() => 62)].reverse()], SHADE, 0) + lines([hoop(0.06, 0.095), hoop(0.65, 0.074), hoop(0.93, 0.12), hoop(0.42, 0.1), hoop(0.38, 0.106)], 0.6);
  };
  const stretcher = (a, b, near) => patch([...arc(H, near ? 1.36 : 1.2, a, b, low), ...arc(H, near ? 1.36 : 1.2, b, a, low - 0.05)], SHADE, 0) + lines([arc(H, near ? 1.36 : 1.2, a, b, low - 0.05), ...(near ? sides(1.36, low, low - 0.05) : [])], 1) +
    patch(band((d, r) => H(d, r, low), 1.2, 1.36, a, b), PALE, 0) + lines([1.2, 1.36].map((r) => arc(H, r, a, b, low)), 1.1);
  const around = [26, 116, 206, 296];
  const [behind, before] = [around.filter((d) => Math.cos(rad(d)) < 0), around.filter((d) => Math.cos(rad(d)) >= 0)];

  // the end of the axis on the ring, a knob
  const pin = [M(high, m1, 0), M(high, m1 + 0.05, 0)].map(on);
  const knob = path(`M${pin.map((p) => p.map(f).join(' ')).join('L')}`, `stroke-width='${f(size * 0.05)}'`) + patch(range(20, 0, 360).map((a) => polar(on(M(high, m1 + 0.09, 0)), size * 0.05, a)), PALE, 1);

  const split = (a, b) => [[a, b]].flatMap(([p, q]) => [-180, 0, 180, 360].reduce((parts, cut) => parts.flatMap(([m, n]) => (cut > m + 0.5 && cut < n - 0.5 ? [[m, cut], [cut, n]] : [[m, n]])), [[p, q]]));
  const isLow = ([a, b]) => Math.sin(rad((a + b) / 2)) < 0;
  const [far, close] = [split(turn - 180, turn), split(turn, turn + 180)];
  const draw = (list) => list.map(([a, b]) => upright(a, b)).join('');
  return (
    behind.map((d) => leg(d, false)).join('') + stretcher(90, 270, false) + behind.map((d) => leg(d, true)).join('') +
    draw(far.filter(isLow)) + horizon(90, 270, false) + draw(far.filter((p) => !isLow(p))) +
    ball + inlaid + draw(close.filter(isLow)) +
    before.map((d) => leg(d, false)).join('') + stretcher(-90, 90, true) + before.map((d) => leg(d, true)).join('') +
    horizon(-90, 90, true) + draw(close.filter((p) => !isLow(p))) + knob
  );
}

/* ------------------------------------------------------------------ the stars that have left it */

/** The sky beside the globe, seen from outside as it is there, and larger: `at` is where the place [hour, degree] of `middle` stands on
 *  the page, `by` how large a degree is there, and north lies `turn` degrees round to the left;
 *  `flat`: how much lower than wide it is, as seen on a larger ball. `names`: the stars, r large the
 *  brightest; `dust`: how many grains of the Milky Way there are, and between which two of its degrees */
function sky({ at, middle, by, turn, flat = 1, r, names, dust: [many, from, to], keep = () => true, weight = 0.7 }) {
  const [h0, d0] = [middle[0] * 15, rad(middle[1])];
  const place = ([hour, deg]) => {
    const [a, d] = [rad(hour * 15 - h0), rad(deg)];
    const k = ((2 / (1 + Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(a))) * 180) / Math.PI;
    const [x, y] = [k * Math.cos(d) * Math.sin(a), k * (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(a))];
    return [at[0] + by * (x * Math.cos(rad(turn)) - y * Math.sin(rad(turn))), at[1] - by * flat * (x * Math.sin(rad(turn)) + y * Math.cos(rad(turn)))];
  };
  const large = (n) => r * between(1, 0.27, Math.min(1, Math.max(0, SKY[n][2] / 3.6)));
  const isLarge = (n) => large(n) > r * 0.6;
  const star = (n, k = 1) => { const [x, y] = place(SKY[n]); return rays((u, v) => [x + u, y + v], large(n) * k); };
  const joined = FIGURES.map((l) => l.split(' ')).flatMap((l) => l.slice(1).map((n, i) => [l[i], n])).filter((pair) => pair.every((n) => names.includes(n)) && Math.hypot(...[0, 1].map((i) => place(SKY[pair[0]])[i] - place(SKY[pair[1]])[i])) > large(pair[0]) + large(pair[1]) + 8);
  const gap = ([a, b]) => { const [p, q] = [place(SKY[a]), place(SKY[b])]; const d = Math.hypot(q[0] - p[0], q[1] - p[1]); const on = (k) => [0, 1].map((i) => between(p[i], q[i], k)); return [on((large(a) + 2.4) / d), on(1 - (large(b) + 2.4) / d)]; };
  // the Milky Way: degrees along it and off it, laid into the hours and degrees of the sky
  const random = chance(1005);
  const bell = () => (random() + random() + random() - 1.5) / 1.5;
  const [P, Q, L] = [rad(192.86), rad(27.13), rad(122.93)];
  const grains = Array.from({ length: many }, () => {
    const [l, b] = [rad(between(from, to, random() ** 0.8)), rad(bell() * 11)];
    const d = Math.asin(Math.sin(Q) * Math.sin(b) + Math.cos(Q) * Math.cos(b) * Math.cos(L - l));
    const a = P + Math.atan2(Math.cos(b) * Math.sin(L - l), Math.cos(Q) * Math.sin(b) - Math.sin(Q) * Math.cos(b) * Math.cos(L - l));
    return [place([(a * 12) / Math.PI, (d * 180) / Math.PI]), random()];
  }).filter(([p]) => keep(p) && names.every((n) => { const q = place(SKY[n]); return Math.hypot(p[0] - q[0], p[1] - q[1]) > large(n) + 3; }));
  const of = (a, b) => points(grains.filter(([, k]) => k >= a && k < b).map(([p]) => p));
  return path(of(0, 0.6), `stroke-width='${f(weight * 1.3)}'`) + path(of(0.6, 0.9), `stroke-width='${f(weight * 2)}'`) + path(of(0.9, 1), `stroke-width='${f(weight * 2.9)}'`) + ticks(joined.map(gap), weight) +
    path(names.filter(isLarge).map((n) => star(n)).join(''), `fill='${PALE}' stroke-width='${f(weight * 1.6)}'`) + path(names.map((n) => star(n, isLarge(n) ? 0.52 : 1)).join(''), "fill='#fff' stroke='none'");
}

const TRAIL = 'aldebaran ain hyad elnath horn pleiad atlas merope maia electra taygeta capella menkalinan mahasim hassaleh atik adid mirfak shoulder algol caph schedar tsih ruchbah segin'.split(' ');
export const wide = sheet(
  WIDE,
  sky({ at: [199, 105], middle: [3.4, 42], by: 4.6, turn: 36, flat: 0.86, r: 12, names: TRAIL, dust: [420, 200, 96], keep: ([x, y]) => x > 6 && x < 580 && y > 6 && y < 300 }) +
    globe([552, 176], 116, { north: -30, high: 38, hour: 9, legs: 1.56 }),
  { fade: [20, 330, 0.5] },
);
/** On a phone both keep above the heading that follows: the globe has shorter legs, and fewer lines */
export const small = sheet(
  SMALL,
  sky({ at: [106, 64], middle: [3.4, 42], by: 2.3, turn: 36, flat: 0.88, r: 7, names: TRAIL.filter((n) => !/ain|horn|elnath|hyad|segin|atlas|merope|maia|electra|taygeta/.test(n)), dust: [190, 200, 96], keep: ([x, y]) => x > 3 && x < 280 && y > 3 && y < 100, weight: 0.65 }) +
    globe([277, 77], 53, { north: -30, high: 38, hour: 9, legs: 1.3, every: 2, faintest: 2.2, figures: false }),
  { weight: 1.05, fade: [10, 160, 0.55] },
);
