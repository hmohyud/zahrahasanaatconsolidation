/** A branch of the pomegranate, whose fruit is full of seeds. The tree of themes (../stories.mjs) bears the same fruit. */
import { f, at, bezier, curves } from '../tools.mjs';
import { PALE, SHADE, SMALL, WIDE, chain, chance, drawing, foliage, room, track } from './lib.mjs';

/** The outline of a pomegranate of radius r around 0, a little wider than high, its crown downwards */
const BODY = (r) => ({
  start: [0, -r * 0.93],
  by: [
    [r * 0.62, -r * 1.02, r * 1.05, -r * 0.52, r * 1.03, r * 0.06],
    [r, r * 0.62, r * 0.52, r * 0.98, 0, r * 0.96],
    [-r * 0.52, r * 0.98, -r, r * 0.62, -r * 1.03, r * 0.06],
    [-r * 1.05, -r * 0.52, -r * 0.62, -r * 1.02, 0, -r * 0.93],
  ],
  close: true,
});
const CROWN = (r) => {
  const tips = [[-0.5, 1.5], [-0.2, 1.62], [0.14, 1.64], [0.47, 1.52]];
  return `M${f(-r * 0.3)} ${f(r * 0.86)}` + tips.map(([x, y], i) => `L${f(r * x)} ${f(r * y)}` + (i < 3 ? `L${f(((r * (x + tips[i + 1][0])) / 2) * 0.9)} ${f(r * 1.27)}` : '')).join('') + `L${f(r * 0.3)} ${f(r * 0.86)}Z`;
};
/** A pomegranate hanging at `p`. An `open` one has burst and shows its seeds, in rows like beads. */
export function fruit(p, r, { turn = 0, stalk = r * 0.5, open = false, bead = 0.1 } = {}) {
  const shadow = { start: [r * 0.3, -r * 0.9], by: [[r * 0.86, -r * 0.5, r * 0.86, r * 0.45, r * 0.24, r * 0.94], [r * 0.7, r * 0.9, r, r * 0.55, r * 1.03, r * 0.06], [r * 1.04, -r * 0.45, r * 0.7, -r * 0.9, r * 0.3, -r * 0.9]], close: true };
  let inside = '';
  if (open) {
    // the split: a pointed oval across the body, a little to one side
    const half = (y) => r * 0.5 * Math.sqrt(Math.max(0, 1 - (y / (r * 0.72)) ** 2)) * (1 - 0.18 * (y / r));
    const seeds = [];
    const gap = r * bead * 2.5;
    for (let row = -8; row <= 8; row++)
      for (let k = -8; k <= 8; k++) {
        const [x, y] = [(k + (row % 2 ? 0.5 : 0)) * gap, row * gap * 0.87];
        if (Math.abs(x) < half(y) - r * bead * 1.25 && Math.abs(y) < r * 0.62) seeds.push(`M${f(x - r * 0.16)} ${f(y)}h0`);
      }
    inside =
      `<path d='M${f(-r * 0.16)} ${f(-r * 0.76)}C${f(r * 0.36)} ${f(-r * 0.6)} ${f(r * 0.42)} ${f(r * 0.4)} ${f(-r * 0.16)} ${f(r * 0.74)}C${f(-r * 0.8)} ${f(r * 0.4)} ${f(-r * 0.72)} ${f(-r * 0.6)} ${f(-r * 0.16)} ${f(-r * 0.76)}Z' fill='#0c0c0c'/>` +
      `<path d='${seeds.join('')}' stroke-width='${f(r * bead * 1.9)}'/>`;
  }
  const [cx, cy] = [p[0] - (stalk + r * 0.93) * Math.sin((turn * Math.PI) / 180), p[1] + (stalk + r * 0.93) * Math.cos((turn * Math.PI) / 180)];
  return {
    art:
      `<g transform='translate(${f(cx)} ${f(cy)})rotate(${f(turn)})'>` +
      (stalk ? `<path d='M0 ${f(-r * 0.9)}V${f(-r * 0.93 - stalk)}'/>` : '') +
      `<path d='${CROWN(r)}' fill='${SHADE}'/><path d='${curves([BODY(r)])}' fill='${PALE}'/><path d='${curves([shadow])}' fill='${SHADE}' stroke='none'/>${inside}</g>`,
    discs: [[cx, cy, r * 1.05 + 2.5], [...at(r * 1.25, turn + 90, cx, cy), r * 0.55 + 1.5]],
  };
}

/** A blossom: the crown, still a cup, with crumpled petals coming out of it */
export function blossom(p, r, turn) {
  const petals = `M${f(-r * 0.34)} ${f(r * 1.05)}C${f(-r * 1.1)} ${f(r * 1.1)} ${f(-r * 1.12)} ${f(r * 1.72)} ${f(-r * 0.66)} ${f(r * 1.86)}C${f(-r * 0.62)} ${f(r * 2.2)} ${f(-r * 0.12)} ${f(r * 2.3)} ${f(r * 0.04)} ${f(r * 2.04)}C${f(r * 0.34)} ${f(r * 2.3)} ${f(r * 0.78)} ${f(r * 2.12)} ${f(r * 0.72)} ${f(r * 1.78)}C${f(r * 1.14)} ${f(r * 1.6)} ${f(r * 1.02)} ${f(r * 1.08)} ${f(r * 0.34)} ${f(r * 1.05)}`;
  const folds = `M${f(-r * 0.2)} ${f(r * 1.2)}Q${f(-r * 0.5)} ${f(r * 1.4)} ${f(-r * 0.62)} ${f(r * 1.62)}M0 ${f(r * 1.2)}Q${f(r * 0.06)} ${f(r * 1.5)} ${f(r * 0.02)} ${f(r * 1.84)}M${f(r * 0.2)} ${f(r * 1.2)}Q${f(r * 0.46)} ${f(r * 1.36)} ${f(r * 0.6)} ${f(r * 1.56)}`;
  const cup = `M0 0C${f(r * 0.46)} ${f(r * 0.1)} ${f(r * 0.46)} ${f(r * 0.6)} ${f(r * 0.28)} ${f(r * 0.86)}L${f(r * 0.56)} ${f(r * 1.3)}L${f(r * 0.16)} ${f(r * 1.08)}L0 ${f(r * 1.42)}L${f(-r * 0.16)} ${f(r * 1.08)}L${f(-r * 0.56)} ${f(r * 1.3)}L${f(-r * 0.28)} ${f(r * 0.86)}C${f(-r * 0.46)} ${f(r * 0.6)} ${f(-r * 0.46)} ${f(r * 0.1)} 0 0Z`;
  return {
    art: `<g transform='translate(${f(p[0])} ${f(p[1])})rotate(${f(turn)})'><path d='${petals}' fill='${PALE}'/><path d='${folds}' stroke-width='.8'/><path d='${cup}' fill='${SHADE}'/></g>`,
    discs: [[...at(r * 0.6, turn + 90, ...p), r * 0.5], [...at(r * 1.5, turn + 90, ...p), r * 0.95 + 1.5]],
  };
}

/** A pomegranate as a goldsmith would make one, its skin engraved along the curve. An `open` one has burst:
 *  the edge of the split is turned back and set with a row of grains, and the seeds lie in it like beads. */
function jewel(p, r, { turn = 0, stalk = 0, open = false } = {}) {
  const put = (list) => list.map((n) => f(n * r)).join(' ');
  const curved = (from, ...ways) => `M${put(from)}` + ways.map((way) => `C${put(way)}`).join('');
  const meridian = (x, a, b) => {
    const side = [[0.04, -0.93], [x * 1.33, -0.98], [x * 1.33, 0.98], [0.04, 0.96]];
    const [start, middle, end] = [a, (a + b) / 2, b].map((t) => bezier(side, t));
    return `M${put(start)}Q${put([0, 1].map((i) => 2 * middle[i] - (start[i] + end[i]) / 2))} ${put(end)}`;
  };
  const lines = open ? [[0.87, 0.17, 0.85], [0.74, 0.22, 0.79], [0.61, 0.29, 0.71], [-0.88, 0.2, 0.8], [-0.75, 0.27, 0.72]] : [[0.84, 0.18, 0.84], [0.62, 0.22, 0.79], [0.36, 0.26, 0.74], [-0.8, 0.22, 0.78]];
  const skin = lines.map((m) => meridian(...m)).join('');

  // the split: a pointed oval, a little to the left of the middle
  const [top, foot] = [[-0.12, -0.72], [-0.06, 0.74]];
  const right = [top, [0.3, -0.56], [0.44, 0.32], foot];
  const left = [top, [-0.6, -0.5], [-0.62, 0.36], foot];
  const inner = ([x, y]) => [x * 0.9 - 0.008, y * 0.9 + 0.002];
  const across = (side, y) => {
    const t = Array.from({ length: 101 }, (_, i) => i / 100).find((k) => inner(bezier(side, k))[1] >= y);
    return inner(bezier(side, t))[0];
  };
  const seeds = [];
  for (let row = 0; row < 10; row++) {
    const y = -0.53 + row * 0.111;
    const [a, b] = [across(left, y) + 0.078, across(right, y) - 0.078];
    let n = Math.floor((b - a) / 0.128) + 1;
    if (n % 2 === row % 2) n--;
    for (let k = 0; k < n; k++) seeds.push(`M${put([(a + b) / 2 + (k - (n - 1) / 2) * 0.128, y])}h0`);
  }
  const closed = (map) => `${curved(map(top), right.slice(1).flatMap(map), [left[2], left[1], left[0]].flatMap(map))}Z`;
  const lip = `${curved(top, [0.5, -0.66, 0.68, 0.36, ...foot], [right[2], right[1], top].flat())}Z`;
  const calyx = `${curved([-0.25, 0.86], [-0.25, 1.12, -0.36, 1.26, -0.64, 1.42], [-0.47, 1.43, -0.38, 1.4, -0.29, 1.33], [-0.3, 1.46, -0.33, 1.56, -0.41, 1.68], [-0.24, 1.6, -0.15, 1.5, -0.1, 1.37], [-0.06, 1.52, -0.01, 1.64, 0.05, 1.77], [0.1, 1.62, 0.14, 1.5, 0.15, 1.36], [0.2, 1.48, 0.3, 1.57, 0.45, 1.64], [0.38, 1.52, 0.34, 1.42, 0.33, 1.31], [0.42, 1.37, 0.52, 1.39, 0.66, 1.36], [0.4, 1.22, 0.27, 1.1, 0.27, 0.86])}Z`;
  const ribs = curved([-0.12, 1], [-0.13, 1.15, -0.22, 1.33, -0.35, 1.56]) + curved([0.01, 1.02], [0, 1.2, 0.02, 1.4, 0.04, 1.62]) + curved([0.14, 1], [0.16, 1.15, 0.24, 1.36, 0.37, 1.52]);

  const [cx, cy] = [p[0] - (stalk + r * 0.93) * Math.sin((turn * Math.PI) / 180), p[1] + (stalk + r * 0.93) * Math.cos((turn * Math.PI) / 180)];
  const thin = "stroke-width='.8'";
  return {
    art:
      `<g transform='translate(${f(cx)} ${f(cy)})rotate(${f(turn)})'>` +
      (stalk ? `<path d='M0 ${f(-r * 0.9)}V${f(-r * 0.93 - stalk)}'/>` : '') +
      `<path d='${calyx}' fill='${SHADE}'/><path d='${ribs}' ${thin}/>` +
      `<path d='${curves([BODY(r)])}' fill='${PALE}'/><path d='${skin}' ${thin}/>` +
      (!open ? '' : `<path d='${closed((q) => q)}' fill='#000'/><path d='${lip}' fill='${SHADE}'/>` +
      `<path d='${closed(inner)}' stroke-width='${f(r * 0.036)}' stroke-dasharray='0 ${f(r * 0.0765)}'/>` +
      `<path d='${seeds.join('')}' stroke-width='${f(r * 0.109)}'/><path d='${seeds.join('')}' transform='translate(${f(-r * 0.018)} ${f(-r * 0.021)})' stroke='#000' stroke-width='${f(r * 0.03)}'/>`) +
      '</g>',
    discs: [[cx, cy, r * 1.05 + 3], [...at(r * 1.3, turn + 90, cx, cy), r * 0.62 + 2]],
  };
}

/** A bundle of lines comes in from the right along `spine`; one after the other leaves it for a shoot of
 *  its own, and the last goes on to the tip. 0, 0 is where the right edge of the window meets the line
 *  between the story and what follows it.
 *    twigs   how far along the spine each leaves, on which side, its way from there, and what it carries */
function closingBranch({ seed, spine, twigs, gap, long, step, hang, also = '', box, fade, weight }) {
  const random = chance(seed);
  const place = room();
  const main = track(spine);
  const beside = (d, off) => {
    const { p, turn } = main.point(d);
    const t = (turn * Math.PI) / 180;
    return { p: [p[0] - Math.sin(t) * off, p[1] + Math.cos(t) * off], to: [Math.cos(t), Math.sin(t)] };
  };
  const follow = (end, off) => {
    const n = Math.max(1, Math.round(end / 45));
    return Array.from({ length: n }, (_, k) => {
      const [a, b] = [beside((end * k) / n, off), beside((end * (k + 1)) / n, off)];
      const third = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) / 3;
      return [a.p, [0, 1].map((i) => a.p[i] + a.to[i] * third), [0, 1].map((i) => b.p[i] - b.to[i] * third), b.p];
    });
  };
  const ways = twigs.map(({ at: d, off, by }) => {
    const { p, to } = beside(d, off * gap);
    const [first, ...rest] = by;
    const reach = Math.hypot(first[1][0] - p[0], first[1][1] - p[1]) * 0.4;
    const way = [[p, [p[0] + to[0] * reach, p[1] + to[1] * reach], first[0], first[1]]];
    for (const [c1, c2, end] of rest) way.push([way[way.length - 1][3], c1, c2, end]);
    return { stem: follow(d, off * gap), way };
  });
  const lines = [chain(spine), ...ways.map(({ stem, way }) => chain([...stem, ...way]))];
  for (const { stem, way } of [{ stem: [], way: spine }, ...ways]) place.take(track([...stem, ...way]).pts.map((p) => [...p, 1.4]));
  const shoots = [{ way: main, leaves: [long * 0.9, main.run - 4], long }, ...ways.map(({ way }, i) => ({ way: track(way), leaves: twigs[i].leaves, long: twigs[i].long || long }))];
  const art = hang.map(({ on, at: d, ...what }) => {
    const { p } = shoots[on].way.point(d < 0 ? shoots[on].way.run + d : d);
    return what.blossom ? blossom(p, what.blossom, what.turn) : jewel(p, what.r, what);
  });
  art.forEach((a) => place.take(a.discs));
  const leaves = shoots.flatMap(({ way, leaves: span, long: size }) => (span ? foliage(place, way, { from: span[0], to: span[1] < 0 ? way.run + span[1] : Math.min(span[1], way.run - 4), step: size * step, long: size, random }) : []));
  return drawing(box, { lines, leaves, art: art.map((a) => a.art).join(''), over: also, fade, weight });
}

const branch = closingBranch({
  seed: 9,
  spine: [
    [[14, -134], [-66, -140], [-134, -112], [-204, -84]],
    [[-204, -84], [-266, -59], [-322, -50], [-388, -60]],
    [[-388, -60], [-458, -71], [-528, -108], [-592, -160]],
  ],
  gap: 4,
  twigs: [
    { at: 24, off: 2, by: [[[-52, -160], [-50, -196]]], leaves: [28, -3], long: 33 },
    { at: 196, off: 1, by: [[[-262, -132], [-332, -158]]], leaves: [44, -3], long: 42 },
    { at: 64, off: -2, by: [[[-92, -92], [-95, -52]]] },
    { at: 218, off: -1, by: [[[-286, -44], [-288, -10]]] },
    { at: 352, off: 0, by: [[[-418, -28], [-452, 34]]], leaves: [40, -3], long: 40 },
  ],
  hang: [
    { on: 4, at: -1, r: 66, open: true, stalk: 3, turn: 4 },
    { on: 3, at: -1, r: 30, stalk: 3, turn: -4 },
    { on: 5, at: -1, blossom: 13, turn: 34 },
  ],
  long: 54,
  step: 0.7,
  weight: 1.25,
  fade: [[-640, 0.2], [-460, 1]],
  box: WIDE,
});

/** On a phone: a shorter one, its fruit in the margin beside the heading that follows */
const smallBranch = closingBranch({
  seed: 3,
  spine: [
    [[10, -50], [-24, -52], [-52, -42], [-86, -32]],
    [[-86, -32], [-126, -21], [-168, -30], [-208, -44]],
    [[-208, -44], [-234, -53], [-256, -64], [-276, -78]],
  ],
  gap: 3,
  twigs: [
    { at: 18, off: -1, by: [[[-46, -22], [-48, -4]]] },
    { at: 88, off: 1, by: [[[-116, -58], [-148, -76]]], leaves: [22, -2], long: 24 },
    { at: 128, off: 0, by: [[[-146, -12], [-158, 14]]], leaves: [18, -8], long: 22 },
  ],
  hang: [
    { on: 1, at: -1, r: 29, open: true, stalk: 2, turn: 3 },
    { on: 3, at: -1, blossom: 8, turn: 24 },
  ],
  long: 29,
  step: 0.72,
  weight: 1.1,
  fade: [[-300, 0.3], [-215, 1]],
  box: SMALL,
});

export const files = { 'ending-pomegranate': branch, 'ending-pomegranate-small': smallBranch };
