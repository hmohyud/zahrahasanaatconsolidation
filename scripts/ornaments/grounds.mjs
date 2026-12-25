/**
 * Gold in the ground of a section (lib/looks.mjs: ART). Every drawing is plain shapes, alpha only: styles/looks/grounds.css
 * lays it as a mask over the gold of the section's ground, so one drawing serves light and dark. One unit is about a pixel.
 */
import { f, at, line, ngon, cross, spin, starsIn, svg, bezier, coil, curves, beads, chords, turned, LEAF } from './tools.mjs';

const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** A curve through \`point(t)\`, as Béziers between the given places */
function through(point, places) {
  const slope = (t) => [0, 1].map((i) => (point(t + 1e-3)[i] - point(t - 1e-3)[i]) / 2e-3);
  return places.slice(1).map((t, i) => {
    const a = places[i];
    const third = (t - a) / 3;
    const [p, q, u, v] = [point(a), point(t), slope(a), slope(t)];
    return [p[0] + u[0] * third, p[1] + u[1] * third, q[0] - v[0] * third, q[1] - v[1] * third, ...q];
  });
}
const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** Points beside a curve, `out` to the left of it */
const beside = (curve) => (t, out) => {
  const [[x1, y1], [x2, y2], [x, y]] = [curve(t - 1e-3), curve(t + 1e-3), curve(t)];
  const l = Math.hypot(x2 - x1, y2 - y1);
  return [x - (out * (y2 - y1)) / l, y + (out * (x2 - x1)) / l];
};

/** Straps woven over and under: each is { curve, from, to, under(t) }, where `under` says whether it passes below there.
 *  Both edges of every strap, open where it goes under another; `gap` is the clear space on either side of the upper one */
export function weave(straps, width, gap = 1.6) {
  const near = straps.map((s) => steps(s.from - 0.2, s.to + 0.2, 1600).map((t) => s.curve(t)));
  const runs = [];
  straps.forEach((s, i) => {
    for (const side of [1, -1]) {
      const edge = (t) => beside(s.curve)(t, (side * width) / 2);
      const seen = (t) => {
        if (!s.under(t)) return true;
        const [x, y] = edge(t);
        return straps.every((_, j) => j === i || near[j].every(([a, b]) => Math.hypot(a - x, b - y) > width / 2 + gap));
      };
      const places = steps(s.from, s.to, 600);
      let start = null;
      places.forEach((t, k) => {
        const on = seen(t);
        if (on && start === null) start = t;
        if (start !== null && (!on || k === places.length - 1)) {
          const end = on ? t : places[k - 1];
          if (end > start) runs.push({ start: edge(start), by: through(edge, steps(start, end, Math.max(1, Math.ceil(((end - start) / (s.to - s.from)) * (s.parts ?? 8))))) });
          start = null;
        }
      });
    }
  });
  return curves(runs);
}

/** A stem: a band along \`point(t, out)\`, \`width(t)\` wide, closed */
function stem(point, from, to, width) {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 0.35));
  const there = through((t) => point(t, width(t) / 2), steps(from, to, n));
  const back = through((t) => point(t, -width(t) / 2), steps(to, from, n));
  const start = point(from, width(from) / 2);
  const turn = point(to, -width(to) / 2);
  return { start, by: [...there, [...there[n - 1].slice(4), ...turn, ...turn], ...back], close: true };
}

/* ------------------------------------------------------------------ the vine */

const TIGHTEN = 0.16;
/** What a coil ends in, from its foot at 0,0 towards the right: a pointed leaf between two that curl away from it */
const HEART = ['M4 0C10-8 21-9 35 0C21 9 10 8 4 0ZM8 0H24', 'M1-1C3-11 11-19 21-18C28-17 30-10 25-8C22-7 19-9 21-12C14-12 9-8 7-3'];

/** A coil of leaves, 100 from its centre where it begins, on the right, and turning clockwise */
const whorl = (id, turns, leaves) => {
  const v = coil({ c: [0, 0], r0: 100, a0: 0, dir: 1, tighten: TIGHTEN, turns: turns - 0.16, leaves, from: 0.3 });
  return { id, turns, defs: `<path id='${id}' d='${v.edges}'/><path id='${id}v' d='${v.veins}'/>` };
};

/** Leaves on the outer side of an arc, at the angles given, each `size` long */
function sprays(c, r, dir, angles, size) {
  const list = (part, close) =>
    curves(angles.flatMap((a) => part.map((p) => {
      const put = (x, y) => at(r + y * size, a + (dir * deg(x * size)) / r, ...c);
      return { start: put(...p[0]), by: p.slice(1).map((q) => [0, 2, 4].flatMap((i) => put(q[i], q[i + 1]))), close };
    })));
  return `<path d='${list([LEAF.edge], true)}' stroke-width='1.3' fill='#000' fill-opacity='.13'/><path d='${list(LEAF.veins, false)}' stroke-width='.8'/>`;
}

/** A stem that runs from circle to circle, each touching the one before, and sends a coil into every one of them. The first
 *  is given by its centre and where the stem meets it, the others by the direction in which they lie from the one before */
function scroll(circles, thick) {
  let whorls = '';
  const stems = [];
  circles.forEach((k, i) => {
    const last = circles[i - 1];
    if (last) Object.assign(k, { c: at(last.r + k.r, last.on, ...last.c), from: last.on + 180, dir: -last.dir });
    const width = thick * Math.sqrt(k.r / circles[0].r);
    const angle = (t) => k.from + k.dir * deg(t);
    if (k.on != null) stems.push(stem((t, out) => at(k.r + out, angle(t), ...k.c), 0, rad((((k.on - k.from) * k.dir) % 360 + 360) % 360), () => width));
    if (!k.whorl) return;
    const end = k.whorl.turns * 2 * Math.PI;
    const inwards = (t, out) => at(k.r * Math.exp(-TIGHTEN * t) + out, angle(t), ...k.c);
    stems.push(stem(inwards, 0, end, (t) => width * (1 - (0.6 * t) / end)));
    const s = k.r / 100;
    const put = (x, y, turn, sx, sy) => `transform='translate(${f(x)} ${f(y)})rotate(${f(turn)})scale(${sx} ${sy})'`;
    const w = (px, by) => `stroke-width='${(px / by).toFixed(2)}'`;
    whorls += `<g ${put(...k.c, k.from, s, k.dir * s)}><use href='#${k.whorl.id}' ${w(1.3, s)} fill='#000' fill-opacity='.13'/><use href='#${k.whorl.id}v' ${w(0.8, s)}/></g>`;
    const h = +(0.2 + k.r / 180).toFixed(2);
    whorls += `<use href='#h' ${put(...inwards(end, 0), angle(end) + k.dir * (90 + deg(Math.atan(TIGHTEN))), h, h)} ${w(1.3, h)}/>`;
  });
  return { stems, whorls };
}

/** Stems and their coils as one drawing: all stems share one outline, and the leaves grow out from under it. `box` holds it all */
function grown(whorls, stems, leaves, [x, y, w, h]) {
  const box = `x='${x}' y='${y}' width='${w}' height='${h}'`;
  const tips = HEART.slice(1).map((d) => `<path d='${d}'/><path d='${d}' transform='scale(1 -1)'/>`).join('');
  return (
    `<defs>${whorls.map((v) => v.defs).join('')}<g id='h'><path d='${HEART[0]}' fill='#000' fill-opacity='.13'/>${tips}</g>` +
    `<path id='s' d='${stems.map((s) => curves([s])).join('')}'/><mask id='m' maskUnits='userSpaceOnUse' ${box}><rect ${box} fill='#fff'/><use href='#s'/></mask></defs>` +
    `<g fill='none' stroke='#000' stroke-linejoin='round' stroke-linecap='round' mask='url(#m)'>${leaves}<use href='#s' stroke-width='2.5'/></g>`
  );
}

function vine() {
  const W = 640;
  const H = 840;
  const big = whorl('a', 1.55, 5.4);
  const small = whorl('b', 1.1, 4.4);
  const first = { c: [392, 578], r: 170, from: 46, dir: -1, whorl: big };
  const parts = [
    // the climbing stem, along the edge of the window
    scroll([{ ...first, on: -47 }, { r: 114, whorl: big, on: 250 }, { r: 78, whorl: big, on: -62 }, { r: 48, whorl: small }], 7),
    // another that goes on over the first coil and runs out along the foot
    scroll([{ ...first, whorl: null, on: 158 }, { r: 74, whorl: big, on: 200 }, { r: 44, whorl: small }], 7),
    // and a shoot into the corner
    scroll([{ c: [527, 771], r: 50, from: 190, dir: 1, whorl: small }], 5),
  ];
  // the trunk, from the foot of the section to the first coil
  const [root, foot] = [[470, H + 8], at(first.r, first.from, ...first.c)];
  const bend = [root, [root[0] - 4, H - 70], [foot[0] - 40, foot[1] + 44], foot];
  const stems = [...parts.flatMap((p) => p.stems), stem(beside((t) => bezier(bend, t)), 0, 1, (t) => 9 - 2 * t)];
  return svg([0, 0, W, H], grown([big, small], stems, sprays(first.c, first.r, -1, [262, 214], 92) + parts.map((p) => p.whorls).join(''), [0, 0, W, H]));
}

/* ------------------------------------------------------------------ the rosette */

/** An illuminated sun: a flower in rings of beads and interlace, keel arches in a circle, and rays that thin out into the page */
function rosette() {
  const R = 330;
  const n = 16;
  const wash = `fill='#000' fill-opacity='.13'`;
  const ring = (r, w = 1.2) => `<circle r='${r}' stroke-width='${w}'/>`;
  const both = (d) => `<path d='${d}'/><path d='${d}' transform='scale(-1 1)'/>`;
  const bead = (r, size) => `<circle cy='${-r}' r='${size}' fill='#000' stroke='none'/>`;
  // two straps around the middle, over and under each other
  const eighth = Math.PI / 4;
  const strap = (s) => ({
    curve: (a) => [Math.cos(a) * (122 + s * 11 * Math.cos(8 * a)), Math.sin(a) * (122 + s * 11 * Math.cos(8 * a))],
    from: 0,
    to: eighth,
    under: (a) => (Math.floor((2 * a) / eighth) + (s > 0 ? 0 : 1)) % 2 === 0,
  });
  // an arch: from the column on its right, which it shares with the next one, up to its point
  const arch = (out) => {
    const p = (r, d) => at(r, d - 90).map(f).join(' ');
    const half = 11.25 - out * 0.32;
    return `M${p(154 + out, half)}L${p(186, half)}C${p(200, half)} ${p(210 - out * 0.7, half * 0.72)} ${p(216 - out, half * 0.4)}C${p(220 - out, half * 0.2)} ${p(224 - out, half * 0.06)} ${p(229 - out, 0)}`;
  };
  const flower =
    `<path d='M0-34C-9-46-10-60 0-78C10-60 9-46 0-34Z' ${wash}/><path d='M0-40V-66' stroke-width='.7'/>`;
  const bay =
    `${both(arch(0))}${both(arch(5))}<path d='M0-162C-8-173-8.5-188 0-203C8.5-188 8-173 0-162Z' ${wash}/><path d='M0-166V-190' stroke-width='.7'/>` +
    both('M1-160C9-160 19-166 20-176C20.500-184 12-186 10-180C9-176 13-174 15-177') + both('M3-172C7-176 11-184 14-192');
  const ray = (from, len) => `<path d='M0${-from}V${-from - len}C-5.500${-from - len - 6}-5${-from - len - 15} 0${-from - len - 22}C5${-from - len - 15} 5.500${-from - len - 6} 0${-from - len}Z' ${wash}/>${bead(from + len + 29, 1.7)}`;
  return svg(
    [-R, -R, 2 * R, 2 * R],
    `<defs><g id='p'>${flower}</g><g id='q'><path d='M0-52V-74' stroke-width='.8'/>${bead(79, 1.7)}</g><path id='w' d='${weave([strap(1), strap(-1)], 6.4)}'/>` +
      `<g id='k'>${bay}</g><g id='o'><circle cy='-218' r='7'/>${bead(218, 2)}</g><g id='l'>${ray(258, 18)}</g><g id='m'><path d='M0-258V-276'/>${bead(281, 1.7)}</g><g id='n'><path d='M0-258V-264'/>${bead(268, 1.4)}</g></defs>` +
      `<g fill='none' stroke='#000' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'><path d='${chords(16, 7, 16)}' stroke-width='.7'/>${ring(20)}${beads(26, 24, 2.6)}${ring(31.5, 0.8)}` +
      `${turned(n, 'p')}${turned(n, 'q', 11.25)}${ring(86)}${beads(93, 72, 3)}${ring(100)}${ring(104, 0.7)}${turned(8, 'w')}${beads(122, 16, 3.4)}${ring(140, 0.7)}${ring(144)}${beads(149, 128, 1.8)}${ring(154, 0.8)}` +
      `${turned(n, 'k')}${turned(n, 'o', 11.25)}${ring(234)}${ring(238, 0.7)}${beads(245, 128, 2.6)}${ring(252)}${turned(n, 'l')}${turned(n, 'm', 11.25)}${turned(2 * n, 'n', 5.625)}</g>`,
  );
}

/* ------------------------------------------------------------------ the lattice */

const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** Where the line through p along u meets the line through q along v */
const meet = (p, u, q, v) => {
  const k = cross(minus(q, p), v) / cross(u, v);
  return [p[0] + u[0] * k, p[1] + u[1] * k];
};
const unit = ([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
const aside = (p, u, d) => [p[0] - u[1] * d, p[1] + u[0] * d];
/** A shape drawn `d` further in */
const inset = (pts, d) =>
  pts.map((p, i) => {
    const [a, b] = [pts[(i + pts.length - 1) % pts.length], pts[(i + 1) % pts.length]];
    const [u, v] = [unit(minus(p, a)), unit(minus(b, p))];
    return meet(aside(p, u, d), u, aside(p, v, d), v);
  });

/** The straps inside one tile of a star pattern, woven: each passes over at one side of the tile and under at the next */
function straps(tile, angle, width, gap) {
  const n = tile.length;
  return starsIn(tile, angle)
    .map(([a, x, b], i) => {
      const [u, v] = [unit(minus(x, a)), unit(minus(b, x))];
      const over = spin(unit(minus(tile[(i + 2) % n], tile[(i + 1) % n])), angle); // the strap that lies on top where this one ends
      const stop = aside(b, over, (cross(over, minus(x, b)) > 0 ? 1 : -1) * (width / 2 + gap));
      return [1, -1].map((s) => {
        const d = (s * width) / 2;
        return line([aside(a, u, d), meet(aside(x, u, d), u, aside(x, v, d), v), meet(aside(x, v, d), v, stop, over)]);
      });
    })
    .flat()
    .join('');
}

/** A carved screen of eight-pointed stars. Whole in its corner; towards the words the straps end first, then the openings
 *  stand alone, then only the flower in each, then a bead */
function lattice() {
  const side = 58;
  const step = side * (1 + Math.SQRT2);
  const angle = 62;
  const [strap, gap] = [8, 1.8];
  const eight = ngon(8, side / (2 * Math.sin(Math.PI / 8)), 22.5);
  const four = ngon(4, side / Math.SQRT2, 0);
  const open = (tile) => inset(starsIn(tile, angle).flatMap(([a, x]) => [a, x]), strap / 2);
  const wash = `fill='#000' fill-opacity='.12'`;
  const flower = `${turned(8, 'p')}${turned(8, 'q', 22.5)}<circle r='6'/><circle r='2' fill='#000' stroke='none'/>`;
  // how much of the pattern is there, star by star, from the corner towards the words: 5 whole … 1 a bead
  const plan = ['555543210', '55554310', '5554321', '555421', '55431', '5532', '5421', '431', '31', '2'];
  const at0 = (r, c) => +(plan[r]?.[c] ?? 0);
  const [W, H] = [step * 5.6, step * 6.9];
  let out = '';
  const put = (id, x, y, o) => (out += `<use href='#${id}' x='${f(x)}' y='${f(y)}'${o < 1 ? ` opacity='${o}'` : ''}/>`);
  plan.forEach((row, r) =>
    [...row].forEach((_, c) => {
      const [x, y] = [W - step * (c + 0.1), step * (r + 0.32)];
      const level = at0(r, c);
      if (level >= 4) put('s', x, y, level === 5 ? 1 : 0.6);
      if (level >= 3) put('o', x, y, level > 3 ? 1 : 0.7);
      if (level === 2) put('f', x, y, 0.75);
      if (level === 1) put('b', x, y, 0.8);
      const next = Math.min(at0(r, c), at0(r, c + 1), at0(r + 1, c), at0(r + 1, c + 1));
      if (next >= 4) put('t', x - step / 2, y + step / 2, next === 5 ? 1 : 0.6);
      else if (next >= 2) put('b', x - step / 2, y + step / 2, 0.8);
    }),
  );
  return svg(
    [0, 0, W, H],
    `<defs><path id='p' d='M0-7C-5-12-5-19 0-26C5-19 5-12 0-7Z' ${wash}/><path id='q' d='M0-15V-25' stroke-width='.8'/><g id='f'>${flower}</g><circle id='b' r='1.8' fill='#000' stroke='none'/>` +
      `<path id='s' d='${straps(eight, angle, strap, gap)}'/><path id='t' d='${straps(four, angle, strap, gap)}'/><g id='o'><path d='${line(inset(open(eight), 4), true)}' stroke-width='.8' ${wash}/><use href='#f'/></g></defs>` +
      `<g fill='none' stroke='#000' stroke-width='1.2' stroke-linejoin='miter'>${out}</g>`,
  );
}

/* ------------------------------------------------------------------ the shell */

/** The fluted shell of a niche, standing on the ground: ribs around a pierced boss, small keel-arched niches between their ends,
 *  and a moulding of beads. The hollow of each flute is a wash that fades across it, as if light fell in from one side */
function shell() {
  const n = 13;
  const wide = 180 / n;
  const p = (r, d) => at(r, d - 90).map(f).join(' ');
  /** a flute of a fan, upright: from r1 to r2 with a round end, `half` a side in degrees */
  const flute = (r1, r2, half) => `M${p(r1, -half)}L${p(r2, -half)}A${f(rad(half) * r2)} ${f(rad(half) * r2)} 0 0 1 ${p(r2, half)}L${p(r1, half)}A${r1} ${r1} 0 0 0 ${p(r1, -half)}Z`;
  /** a niche in the gap between two of them, its foot resting on their round ends */
  const niche = (() => {
    const [h, gap] = [5.2, 25.2];
    const [x, y] = at(196, wide / 2 - 90);
    const foot = `0 ${f(y - Math.sqrt(gap ** 2 - x ** 2))}`;
    const side = (s) => {
      let r = 200;
      while (Math.hypot(at(r, h - 90)[0] - x, at(r, h - 90)[1] - y) < gap) r += 0.2;
      return p(r, s * h);
    };
    const keel = (s) => [[251, 1], [256, 0.7], [259, 0.42], [262, 0.2], [265, 0.05]].map(([r, k]) => p(r, s * h * k));
    const [u, v] = [keel(1), keel(-1)];
    return `M${foot}A${gap} ${gap} 0 0 1 ${side(1)}L${p(239, h)}C${u[0]} ${u[1]} ${u[2]}C${u[3]} ${u[4]} ${p(270, 0)}C${v[4]} ${v[3]} ${v[2]}C${v[1]} ${v[0]} ${p(239, -h)}L${side(-1)}A${gap} ${gap} 0 0 1 ${foot}Z`;
  })();
  const fan = (id, count, from) => Array.from({ length: count }, (_, i) => `<use href='#${id}' transform='rotate(${f(from + i * wide)})'/>`).join('');
  const hollow = (id, r, half) => {
    const x = f(rad(half) * r);
    return `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='-${x}' x2='${x}' y1='0' y2='0'><stop stop-opacity='.34'/><stop offset='.62' stop-opacity='.05'/><stop offset='1' stop-opacity='0'/></linearGradient>`;
  };
  const arc = (r, w = 1.2) => `<circle r='${r}' stroke-width='${w}'/>`;
  return svg(
    [-314, -314, 628, 314],
    `<defs>${hollow('g', 150, 6.2)}${hollow('h', 230, 5)}<g id='a'><path d='${flute(66, 196, wide / 2 - 0.55)}' fill='url(#g)'/><path d='${flute(74, 191, wide / 2 - 1.9)}' stroke-width='.7'/></g>` +
      `<g id='b'><path d='${niche}' fill='url(#h)'/><circle cy='-237' r='2' fill='#000' stroke='none'/></g></defs>` +
      `<g fill='none' stroke='#000' stroke-width='1.2' stroke-linejoin='round'>${fan('a', n, wide / 2 - 90)}${fan('b', n + 1, -90)}` +
      `${arc(279)}${beads(286, 168, 3)}${arc(293, 0.8)}${arc(306, 1.4)}${arc(60)}${arc(55, 0.7)}${beads(48, 48, 2.4)}${arc(41, 0.8)}<path d='${chords(16, 5, 41)}' stroke-width='.8'/>${arc(14)}<circle r='6' fill='#000' stroke='none' opacity='.7'/></g>`,
  );
}

/* ------------------------------------------------------------------ the ring */

/** A wire that coils out of one curl, runs straight to another and coils into it the other way round */
function doubleCurl(a, b, r, turns = 1.45) {
  const [dx, dy] = minus(b, a);
  const lean = Math.atan2(dy, dx) + Math.asin((2 * r) / Math.hypot(dx, dy));
  const from = deg(lean) - 90;
  const end = turns * 2 * Math.PI;
  const curl = (c, start, dir, t) => at(r * Math.exp(-0.17 * t), start + dir * deg(t), ...c);
  const run = Math.hypot(...minus(at(r, from + 180, ...b), at(r, from, ...a))) / r;
  return {
    curve: (t) => {
      if (t < end) return curl(a, from, -1, end - t);
      if (t > end + run) return curl(b, from + 180, -1, t - end - run);
      const [p, q] = [at(r, from, ...a), at(r, from + 180, ...b)];
      return [0, 1].map((i) => p[i] + ((q[i] - p[i]) * (t - end)) / run);
    },
    to: 2 * end + run,
  };
}

/** Goldsmiths' filigree: double curls of flattened wire between ropes of twisted wire, with grains in every eye and gap */
function ring() {
  const R = 424;
  const pairs = 20;
  const foot = 306;
  const line1 = (r, w = 1.2) => `<circle r='${r}' stroke-width='${w}'/>`;
  const grain = ([x, y], r = 1.9) => `<circle cx='${f(x)}' cy='${f(y)}' r='${r}'/>`;
  /** from a flat strip to the band: x along the middle of it, y outwards from its inner edge */
  const bend = ([x, y]) => at(foot + y, -90 + deg(x / (foot + 37)));
  const s = doubleCurl([17.6, 56], [36.6, 18.5], 16.6, 1.7);
  const flat = beside(s.curve);
  const wire = stem((t, out) => bend(flat(t, out)), 0, s.to, (t) => 1.2 + 2.6 * Math.max(0, Math.sin((Math.PI * t) / s.to)) ** 0.7);
  const half = 360 / pairs / 2;
  /** a drop of wire with a grain in it, its point towards y */
  const pear = (x, foot, y) => {
    const q = (dx, k) => bend([x + dx, foot + (y - foot) * k]).map(f).join(' ');
    return `M${q(0, 1)}C${q(3, 0.72)} ${q(9, 0.5)} ${q(9, 0.26)}C${q(9, -0.1)} ${q(-9, -0.1)} ${q(-9, 0.26)}C${q(-9, 0.5)} ${q(-3, 0.72)} ${q(0, 1)}Z`;
  };
  const grains = [[0, 13], [0, 36], [53.9, 61], [53.9, 38], [27.6, 70], [26, 5]].map((p) => grain(bend(p))).join('');
  const rope = (r, n) => `<path d='${Array.from({ length: n }, (_, i) => line([at(r - 3.4, -90 - half + (i * 2 * half) / n), at(r + 3.4, -90 - half + ((i + 0.9) * 2 * half) / n)])).join('')}' stroke-width='1'/>`;
  const loop = (r, out, n) => Array.from({ length: n }, (_, i) => {
    const [a, b] = [-90 - half + (i * 2 * half) / n, -90 - half + ((i + 1) * 2 * half) / n];
    const w = f(rad(b - a) * r * 0.5);
    return `M${at(r, a).map(f).join(' ')}A${w} ${w} 0 0 ${out > 0 ? 1 : 0} ${at(r, b).map(f).join(' ')}`;
  }).join('');
  const drop = (r, len) => `<path d='M0 ${-r}V${-r + len}M0 ${-r + len}C-4.500 ${-r + len + 6}-4 ${-r + len + 12} 0 ${-r + len + 15}C4 ${-r + len + 12} 4.500 ${-r + len + 6} 0 ${-r + len}Z' stroke-width='1'/>`;
  return svg(
    [-R, -R, 2 * R, 2 * R],
    `<defs><g id='s'><path d='${curves([wire])}' fill='#000' fill-opacity='.2'/></g><g id='u'><use href='#s'/><use href='#s' transform='scale(-1 1)'/><g fill='#000' stroke='none'>${grains}${[[-27.6, 70], [-26, 5]].map((p) => grain(bend(p))).join('')}</g><path d='${pear(0, 6, 32)}${pear(53.9, 68, 42)}' stroke-width='1'/>` +
      `${rope(384.5, 18)}${rope(299, 14)}<path d='${loop(403, 1, 4)}'/><path d='${loop(280, -1, 3)}'/></g>` +
      `<g id='d'>${drop(267, 6)}${grain([0, -240])}</g></defs>` +
      `<g fill='none' stroke='#000' stroke-width='1.2' stroke-linejoin='round' stroke-linecap='round'>${line1(403)}${beads(396, 360, 4)}${line1(389, 0.8)}${line1(380)}${line1(foot - 2)}${line1(294, 0.8)}${beads(287, 270, 3.4)}${line1(280)}` +
      `${turned(pairs, 'u')}${turned(pairs, 'd', 3)}<g stroke-linecap='round'>${beads(414, 80, 3.4)}</g></g>`,
  );
}

/* ------------------------------------------------------------------ bands: tiles that repeat from side to side */

/** A plait of `n` strands (an odd number), one length of it: straight between its edges, round where a strand turns */
function plait(n, length, height, width, gap) {
  const reach = (height - width) / 2;
  const sway = (u) => (reach * Math.asin(0.93 * Math.sin(u))) / Math.asin(0.93);
  return weave(
    Array.from({ length: n }, (_, i) => {
      const turn = (2 * Math.PI * i) / n;
      return {
        curve: (t) => [(t * length) / (2 * Math.PI), height / 2 + sway(t + turn)],
        from: -0.12,
        to: 2 * Math.PI + 0.12,
        parts: 20,
        // from one turn of a strand to the next it meets n - 1 others at equal steps, over one and under the next
        under: (t) => Math.round((((t + turn + Math.PI / 2) % Math.PI) * n) / Math.PI) % 2 === 0,
      };
    }),
    width,
    gap,
  );
}

/** The woven band: five strands between ropes and beads */
function braid() {
  const [L, H] = [120, 76];
  const edge = (y, s) =>
    `<path d='M0 ${y}H${L}M0 ${y + 9 * s}H${L}'/><path d='M0 ${f(y + 4.5 * s)}H${L}' stroke-width='3' stroke-linecap='round' stroke-dasharray='0 7.500' stroke-dashoffset='3.750'/>`;
  return svg([0, 0, L, H], `<g fill='none' stroke='#000' stroke-width='1.2'>${edge(1, 1)}${edge(H - 1, -1)}<g transform='translate(0 13)'><path d='${plait(5, L, 50, 7, 1.7)}' stroke-linejoin='round'/></g></g>`, L, H);
}

/** Stepped merlons, as along the courts of Fatimid Cairo. `merlons` is their shape, cut out of the section's own ground, which
 *  rises above its top edge; `rim` is the gold in them, and a cornice under it */
const STEPS = [[4, 48], [4, 38], [12, 38], [12, 28], [20, 28], [20, 18], [28, 18], [28, 8], [35, 8], [35, 0]];
const stepped = (d, steps = STEPS) => {
  const left = steps.map(([x, y], i) => [x + d, i ? y + d : y]);
  return line([...left, ...left.map(([x, y]) => [80 - x, y]).reverse()]);
};
const slit = 'M40 15C42 20 44 22 44 27C44 32 42 34 40 39C38 34 36 32 36 27C36 22 38 20 40 15Z';
const merlons = () => svg([0, 0, 80, 48], `<path d='${stepped(0)}Z${slit}' fill-rule='evenodd'/>`, 80, 48);
const rim = () =>
  svg(
    [0, 0, 80, 68],
    `<g fill='none' stroke='#000' stroke-width='1.2'><path d='${stepped(0.6)}'/><path d='${stepped(4, STEPS.slice(0, 8))}M0 53H80M0 64H80' stroke-width='.8'/><path d='${slit}'/><path d='M0 58.500H80' stroke-width='3' stroke-linecap='round' stroke-dasharray='0 8' stroke-dashoffset='4'/></g>`,
    80,
    68,
  );

/** A row of niches: keel arches on slim columns, a fluted hood in each and a roundel between them */
function arcade() {
  const [W, H] = [128, 214];
  const [x, y] = [W / 2, 112]; // where the flutes meet
  const keel = 40.7;
  /** the arch at `d` degrees from upright, `k` times the size of the opening */
  const arch = (d, k) => (46 * k) / Math.cos(rad(Math.max(0, keel - Math.abs(d))));
  const p = (r, d) => at(r, d - 90, x, y).map(f).join(' ');
  const outline = (k, foot) => `M${f(x - 46 * k)} ${foot}V${y}A${f(46 * k)} ${f(46 * k)} 0 0 1 ${p(46 * k, -keel)}L${p(arch(0, k), 0)}L${p(46 * k, keel)}A${f(46 * k)} ${f(46 * k)} 0 0 1 ${f(x + 46 * k)} ${y}V${foot}`;
  const n = 9;
  const half = 90 / n - 0.7;
  const flutes = Array.from({ length: n }, (_, i) => {
    const d = ((i + 0.5) * 180) / n - 90;
    const r = Math.min(arch(d - half, 1), arch(d + half, 1)) - 7;
    const end = f(rad(half) * r * 1.02);
    return `<path d='M${p(13, d - half)}L${p(r, d - half)}A${end} ${end} 0 0 1 ${p(r, d + half)}L${p(13, d + half)}Z' fill='url(#${d < -10 ? 'g' : d > 10 ? 'i' : 'h'})'/>`;
  }).join('');
  const shade = (id, x1, y1, x2, y2, from, to) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${f(x1)}' y1='${f(y1)}' x2='${f(x2)}' y2='${f(y2)}'><stop stop-opacity='${from}'/><stop offset='1' stop-opacity='${to}'/></linearGradient>`;
  // half a column on each side: capital like a goblet, slim shaft, and the capital again as a base
  const goblet = 'M0 0H9V4C9 8 5 9 4.500 14H0M0 17H5V14';
  const column = `<path d='M0 ${y - 5}H12V${y}'/><g transform='translate(0 ${y})'><path d='${goblet}M4 17V70'/></g><g transform='translate(0 ${H - 12})scale(1 -1)'><path d='${goblet}'/></g>`;
  const flower = Array.from({ length: 8 }, (_, i) => `<path d='M0-2.500C-2.500-4.500-2.500-7 0-9C2.500-7 2.500-4.500 0-2.500Z' transform='rotate(${i * 45})'/>`).join('');
  const roundel = `<circle r='14.500'/><circle r='11.500' stroke-width='.8'/><g stroke-width='.9' fill='#000' fill-opacity='.16'>${flower}</g><circle r='1.600' fill='#000' stroke='none'/>`;
  return svg(
    [0, 0, W, H],
    `<defs>${shade('g', x - 46, y - 46, x, y, 0.42, 0.04)}${shade('h', x - 9, y, x + 9, y, 0.36, 0.02)}${shade('i', x, y, x + 46, y - 46, 0.24, 0)}${shade('j', x - 46, y, x + 14, y + 60, 0.26, 0)}` +
      `<g id='c'>${column}</g><g id='r'>${roundel}</g></defs>` +
      `<path d='M${x - 43} ${y + 4}H${x + 43}V${H - 12}H${x - 43}Z' fill='url(#j)'/>` +
      `<g fill='none' stroke='#000' stroke-width='1.2'><path d='${outline(1.08, y - 5)}'/><path d='${outline(1, y)}' stroke-width='.9'/>${flutes}` +
      `<path d='M${x - 43} ${H - 12}V${y + 4}H${x + 43}V${H - 12}' stroke-width='.9'/><path d='M${x - 13} ${y + 4}A13 13 0 0 1 ${x + 13} ${y + 4}'/><path d='M${x - 8} ${y + 4}A8 8 0 0 1 ${x + 8} ${y + 4}' stroke-width='.8' fill='#000' fill-opacity='.2'/>` +
      `<use href='#c'/><use href='#c' transform='translate(${W})scale(-1 1)'/><use href='#r' y='56'/><use href='#r' x='${W}' y='56'/>` +
      `<path d='M0 13H${W}M0 ${H - 11}H${W}M0 ${H - 1}H${W}'/><path d='M0 4H${W}M0 ${H - 7}H${W}' stroke-width='.8'/><path d='M0 8.500H${W}' stroke-width='3' stroke-linecap='round' stroke-dasharray='0 8' stroke-dashoffset='4'/></g>`,
    W,
    H,
  );
}

/** The woven border of a robe of honour: roundels linked into one another, a flower in each. Stands upright, two roundels long */
function tiraz() {
  const [W, L] = [92, 172];
  const [R, r] = [28, 7.5];
  const step = L / 4; // from the middle of a roundel to the middle of the small one after it
  const lean = Math.asin((R + r) / step); // how far the strap leans where it runs from one side to the other
  const run = Math.sqrt(step ** 2 - (R + r) ** 2);
  // one strap: half way round a roundel, across, half way round a small one on the other side, across; and the same mirrored
  const parts = [R * (Math.PI - 2 * lean), run, r * (Math.PI - 2 * lean), run];
  const lap = parts.reduce((s, p) => s + p, 0);
  const strap = (side) => ({
    curve: (s) => {
      const laps = Math.floor(s / lap);
      let d = s - laps * lap;
      const y0 = laps * 2 * step;
      const go = (x, y) => [W / 2 + side * x, y0 + y];
      if (d < parts[0]) return go(R * Math.cos(lean - Math.PI / 2 + d / R), R * Math.sin(lean - Math.PI / 2 + d / R));
      d -= parts[0];
      const [p, q] = [[R * Math.sin(lean), R * Math.cos(lean)], [-r * Math.sin(lean), step - r * Math.cos(lean)]];
      if (d < run) return go(p[0] + ((q[0] - p[0]) * d) / run, p[1] + ((q[1] - p[1]) * d) / run);
      d -= run;
      if (d < parts[2]) return go(-r * Math.cos(lean - Math.PI / 2 + d / r), step + r * Math.sin(lean - Math.PI / 2 + d / r));
      d -= parts[2];
      const [u, v] = [[-r * Math.sin(lean), step + r * Math.cos(lean)], [R * Math.sin(lean), 2 * step - R * Math.cos(lean)]];
      return go(u[0] + ((v[0] - u[0]) * d) / run, u[1] + ((v[1] - u[1]) * d) / run);
    },
    from: parts[0] / 2 - 2,
    to: 2 * lap + parts[0] / 2 + 2,
    parts: 60,
    under: (s) => Math.floor((s - parts[0] / 2 + 4 * lap) / (lap / 2)) % 2 === (side > 0 ? 0 : 1),
  });
  const petals = (n, d, turn = 0) => Array.from({ length: n }, (_, i) => `<path d='${d}' transform='rotate(${f((360 * i) / n + turn)})'/>`).join('');
  const wash = `fill='#000' fill-opacity='.16'`;
  const flower = `<g ${wash}>${petals(8, 'M0-5C-4-8-4-14 0-19C4-14 4-8 0-5Z')}</g><g fill='#000' stroke='none'>${petals(8, 'M0-15.500A1.200 1.200 0 1 1 0-17.900A1.200 1.200 0 1 1 0-15.500Z', 22.5)}</g><circle r='3.400'/>`;
  const whirl = `<g ${wash}>${petals(8, 'M0-4C-4.500-7-7-13-3-19.500C-3-14.500 1-12 1.800-7.500C2-6 1.500-4.500 0-4Z')}</g><circle r='2.200' fill='#000' stroke='none'/>`;
  const leaf = `<path d='M0 0C1-8 7-13 15-14C13-9 15-6 18.500-3C13-3 9-4 7-1C5 1 2 1.500 0 0Z' ${wash}/>`;
  const four = (y) => [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => `<g transform='translate(${W / 2 + sx * 17} ${f(y)})scale(${sx} ${sy})'>${leaf}</g>`).join('');
  const edge = (x, s) => `<path d='M${x} 0V${L}M${x + 7 * s} 0V${L}'/><path d='M${f(x + 3.5 * s)} 0V${L}' stroke-width='2.600' stroke-linecap='round' stroke-dasharray='0 ${(L / 24).toFixed(3)}' stroke-dashoffset='${(L / 48).toFixed(3)}'/>`;
  const at0 = (y, body) => `<g transform='translate(${W / 2} ${f(y)})'>${body}</g>`;
  return svg(
    [0, 0, W, L],
    `<g fill='none' stroke='#000' stroke-width='1.1' stroke-linejoin='round'>${edge(1, 1)}${edge(W - 1, -1)}<path d='${weave([strap(1), strap(-1)], 5.4, 1.5)}'/>` +
      `${at0(0, flower)}${at0(L, flower)}${at0(L / 2, whirl)}${four(step)}${four(3 * step)}<g fill='#000' stroke='none'>${[1, 3].map((k) => `<circle cx='${W / 2}' cy='${f(k * step)}' r='2'/>`).join('')}</g></g>`,
    W,
    L,
  );
}

/* ------------------------------------------------------------------ flecks of gold leaf */

/** Paper flecked with gold, as for a fine manuscript: scraps of leaf and much dust, thickest in the corner it drifts in from */
function flecks() {
  const [W, H] = [960, 620];
  let seed = 11;
  const next = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const bell = () => (next() + next() + next()) / 1.5 - 1;
  const scraps = ['', ''];
  const dust = ['', ''];
  for (let i = 0; i < 900; i++) {
    const along = next() ** 1.9;
    const [x, y] = [along * W, H * (1 - 0.06 - along * 0.72) + bell() * H * (0.16 + along * 0.3)];
    if (y < 0 || y > H) continue;
    const size = 0.5 + 5 * next() ** 5 * (1.2 - along * 0.7);
    const faint = +(next() < 0.45);
    if (size < 1.1) dust[faint] += `${f(x)} ${f(y)}h0M`;
    else {
      const [turn, n] = [next() * 360, 3 + Math.floor(next() * 3)];
      scraps[faint] += line(Array.from({ length: n }, (_, k) => at(size * (0.7 + next() * 0.7), turn + (360 * (k + next() * 0.5)) / n, x, y)), true);
    }
  }
  const grains = (d) => `<path d='M${d.slice(0, -1)}' stroke='#000' stroke-width='1.500' stroke-linecap='round'/>`;
  return svg([0, 0, W, H], `<path d='${scraps[0]}'/>${grains(dust[0])}<g opacity='.5'><path d='${scraps[1]}'/>${grains(dust[1])}</g>`);
}

/** The grain of cloth in a dark ground: a tile of specks, half of them lighter and half darker, so faint that only evenness is seen */
function grain() {
  const size = 128;
  let seed = 5;
  const next = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const specks = (n) => 'M' + Array.from({ length: n }, () => `${Math.floor(next() * size)} ${Math.floor(next() * size) + 0.5}h${next() < 0.3 ? 2 : 1}`).join('M');
  return svg([0, 0, size, size], `<g stroke-opacity='.035'><path stroke='#fff' d='${specks(420)}'/><path stroke='#000' stroke-opacity='.09' d='${specks(420)}'/></g>`, size, size);
}

export const files = { 'ground-vine': vine(), 'ground-rosette': rosette(), 'ground-lattice': lattice(), 'ground-shell': shell(), 'ground-ring': ring(), 'ground-braid': braid(), 'ground-merlons': merlons(), 'ground-rim': rim(), 'ground-arcade': arcade(), 'ground-tiraz': tiraz(), 'ground-flecks': flecks(), 'ground-grain': grain() };
