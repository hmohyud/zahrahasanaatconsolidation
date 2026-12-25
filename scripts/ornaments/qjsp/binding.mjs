/**
 * The corner of a gilt leather binding, as the bookbinders of Cairo cut it. Coils stand along its two edges, each
 * touching the next and smaller than it. One stem winds into all of them and opens in each into a split palmette. Stem
 * and leaves are cut out of the gold, so the section's ground is the leather. The outline goes on over it as rings,
 * wider and wider apart, that end in points. The corner is at 0 0, the long row of coils lies along the top.
 */
import { f, svg } from '../tools.mjs';
import { FINE, RAD, bough, path, polar } from '../illumination/kit.mjs';
import { away, beside, clamp, evenly, go, longOf, mix, range, way } from './lines.mjs';

const GREAT = { c: [116, 110], r: 100 };
/** Circles in a row along an edge (0 the top, 1 the side), each touching the one before it: by radius, and how far their middles are from the edge */
const row = (edge, next) =>
  next.reduce(
    (out, [r, off]) => {
      const last = out.at(-1);
      const on = last.c[edge] + Math.sqrt((last.r + r) ** 2 - (off - last.c[1 - edge]) ** 2);
      return [...out, { r, c: edge ? [off, on] : [on, off] }];
    },
    [GREAT],
  );
const TOP = row(0, [[75, 72], [54, 50], [37, 34], [24, 22], [14, 13]]);
const SIDE = row(1, [[62, 56], [39, 35], [22, 20]]);
const ALL = [...[...TOP].reverse(), ...SIDE.slice(1)];
const EDGE = 13; // the gold around the coils

const spot = (p) => p.map(f).join(' ');
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
/** An angle between -90 and 270 degrees */
const near = (deg) => ((deg + 450) % 360) - 90;

/** The outline that all circles have together, each made wider by d, from the top edge round to the side: [middle, radius, from, to] of each arc */
function outline(d) {
  const arcs = [];
  for (const { c, r } of ALL) {
    const wide = r + d;
    let from = -Math.asin(c[1] / wide) / RAD;
    while (arcs.length) {
      const last = arcs.at(-1);
      const [apart, to] = [away(last[0], c), angle(last[0], c)];
      const half = (a, b) => Math.acos((a * a + apart * apart - b * b) / (2 * a * apart)) / RAD;
      last[3] = near(to - half(last[1], wide));
      if (last[3] > last[2]) {
        from = near(to + 180 + half(wide, last[1]));
        break;
      }
      arcs.pop(); // far out the rings no longer show the smallest circles
    }
    arcs.push([c, wide, from]);
  }
  const last = arcs.at(-1);
  last[3] = Math.acos(-last[0][0] / last[1]) / RAD;
  return arcs;
}
const round = (arcs) => arcs.map(([c, r, from, to], i) => `${i ? '' : `M${spot(polar(r, from, c))}`}A${f(r)} ${f(r)} 0 0 1 ${spot(polar(r, to, c))}`).join('');
/** Points punched along it, evenly in every arc */
const punched = (arcs, gap, margin) =>
  arcs.map(([c, r, from, to]) => {
    const [a, b] = [from + margin / r / RAD, to - margin / r / RAD];
    const long = (b - a) * RAD * r;
    return `<path d='${round([[c, r, a, b]])}' stroke-dasharray='0 ${(long / Math.round(long / gap) - 0.005).toFixed(3)}'/>`;
  });

/** Half a palmette, flat: x from its stem at 0 to its tip at 1, y away from the stem. `high` is how far its lobes reach.
 *  With the veins in it, and the holes that the carver's drill leaves between the lobes */
function leaf({ lobes, high, last }) {
  const rise = (x) => high * Math.sin(Math.PI * clamp(x) ** 0.58) ** 0.8;
  const cuts = range(lobes + 1).map((i) => mix(0.05, last, (i / lobes) ** 0.92));
  const lean = (x, y) => [x + 0.5 * y * (1 - 0.35 * x), y];
  const back = range(lobes).flatMap((i) =>
    range(23).slice(i ? 1 : 0).map((k) => {
      const x = mix(cuts[i], cuts[i + 1], k / 22);
      return lean(x, rise(x) * (0.5 + 0.5 * Math.sqrt(1 - 0.998 * (k / 11 - 1) ** 2)));
    }),
  );
  const [x, y] = back.at(-1);
  const tip = range(16).map((k) => [mix(x, 1, (k + 1) / 16), y * (1 - (k + 1) / 16) ** 1.25]);
  const front = range(30).map((k) => (30 - k) / 31).map((t) => [t, -0.05 * Math.sin(Math.PI * t ** 0.8) * (1 - 0.2 * t)]);
  return {
    edge: [[0, 0.012], ...back, ...tip, ...front],
    veins: range(lobes).map((i) => {
      const top = mix(cuts[i], cuts[i + 1], 0.6);
      const [from, to] = [[Math.max(0.03, cuts[i] - 0.14), high * (0.05 + 0.03 * i)], lean(top, rise(top) * 0.72)];
      return range(17).map((k) => k / 16).map((t) => [mix(from[0], to[0], 1 - (1 - t) ** 1.3), mix(from[1], to[1], t ** 1.7)]);
    }),
    holes: cuts.slice(1, -1).map((cut) => lean(cut, rise(cut) * 0.37)),
  };
}
/** It lies along a line from the part `from` of its length on, to one side of it (1 or -1) */
function laid({ edge, veins, holes }, line, { from = 0, side }) {
  const long = longOf(line);
  const put = ([x, y]) => beside(line, () => y * (1 - from) * long * side)(from + x * (1 - from));
  const outline = edge.map(put);
  return { edge: side > 0 ? outline : outline.reverse(), veins: veins.map((v) => v.map(put)), holes: holes.map(put) };
}

/** What winds inwards in a circle with the radius 100, clockwise from its right end: a shoot, the leaf it becomes, and a smaller one between its turns */
const shoot = evenly(range(271).map((i) => i / 260).map((t) => polar(100 * 0.13 ** (t ** 1.12), 540 * t)));
const parting = shoot(0.115);
const twig = evenly(bough({ from: parting, to: way(shoot, 0.115) + 14, long: 88, bend: 118 }));
const palmettes = [3, 4, 5, 6].map((lobes) => {
  const leaves = [laid(leaf({ lobes, high: 0.13, last: 0.77 }), shoot, { from: 0.35, side: -1 }), ...(lobes > 3 ? [laid(leaf({ lobes: 3, high: 0.26, last: 0.7 }), twig, { side: 1 })] : [])];
  return (
    `<g id='p${lobes}'><path stroke='none' d='${path(leaves.map((l) => l.edge))}'/><path fill='none' stroke='#fff' d='${path(leaves.flatMap((l) => l.veins), { open: true })}'/>` +
    `<path stroke='#fff' stroke-width='${4 * FINE}' d='${leaves[0].holes.map((p) => `M${p.map((v) => Math.round(v * FINE)).join(' ')}h0`).join('')}'/></g>`
  );
});

/** `low`: in the lower corner on the right, the long row climbing the side. The rings end before the words */
export function binding(low) {
  const thick = (r) => mix(2.6, 6.2, r / 100);
  // the stem goes from circle to circle through the points where they touch, round each by turns the one way and the other
  const stem = [];
  const coils = [];
  const start = -143;
  for (const circles of [TOP, SIDE]) {
    let from = start;
    circles.forEach(({ c, r }, i) => {
      const hand = i % 2 ? -1 : 1;
      const next = circles[i + 1];
      const sweep = next ? ((((next ? angle(c, next.c) : 0) - from) * hand + 720) % 360) * hand : 195 * hand;
      stem.push(`<path stroke-width='${f(thick(r))}' d='M${spot(polar(r, from, c))}A${r} ${r} 0 ${Math.abs(sweep) > 180 ? 1 : 0} ${hand > 0 ? 1 : 0} ${spot(polar(r, from + sweep, c))}'/>`);
      // the great coil belongs to both rows and is filled only once
      if (i || circles === TOP) {
        const k = r / 100;
        const lobes = 3 + [20, 40, 80].filter((least) => r >= least).length;
        const into = `transform='translate(${spot(c)})rotate(${f(from + sweep)})scale(${(k / FINE).toFixed(4)} ${((hand * k) / FINE).toFixed(4)})'`;
        coils.push(`<g ${into}><path fill='none' stroke-width='${f((thick(r) * 0.85 * FINE) / k)}' d='${path([range(41).map((n) => shoot(0.01 * n))], { open: true })}'/><use href='#p${lobes}' stroke-width='${f(FINE / k)}'/></g>`);
      }
      if (next) from = angle(next.c, c);
    });
  }
  const into = polar(GREAT.r, start, GREAT.c);
  stem.push(`<path stroke-width='6.2' d='M-10 112C2 92 ${spot(go(into, start + 90, -26))} ${spot(into)}'/>`);

  const rings = [[16, 1.7, 0.95], [39, 1.5, 0.8], [70, 1.3, 0.62], [110, 1.2, 0.46], [160, 2, 0.42, 7], [222, 2, 0.32, 10], [298, 2, 0.22, 14]];
  const last = (circles, edge) => f(circles.at(-1).c[edge]);
  return svg(
    low ? [0, 0, 800, 1000] : [0, 0, 1000, 800],
    `<defs>${palmettes.join('')}<linearGradient id='g' gradientUnits='userSpaceOnUse' x1='600' x2='${low ? 820 : 740}' y1='0' y2='0'><stop stop-color='#fff'/><stop offset='1'/></linearGradient></defs><mask id='m'><g fill='none' stroke='url(#g)' stroke-linecap='round'>` +
      rings.map(([d, wide, tone, dots]) => `<path stroke-width='${wide}' opacity='${tone}'${dots ? ` stroke-dasharray='0 ${dots}'` : ''} d='${round(outline(EDGE + d))}'/>`).join('') +
      `</g><g fill='#fff'><path d='M0 0H${last(TOP, 0)}L${[...ALL.map(({ c }) => spot(c))].join('L')}L0 ${last(SIDE, 1)}z'/>` +
      ALL.map(({ c: [x, y], r }) => `<circle cx='${f(x)}' cy='${f(y)}' r='${r + EDGE}'/>`).join('') +
      `</g><g fill='none' stroke='#000' stroke-linecap='round'>${stem.join('')}<g stroke-width='3.4'>${punched(outline(EDGE - 5.5), 8.5, 6).join('')}</g><path stroke-width='7' d='M20 20h0M37 15h0M15 37h0'/></g>` +
      `<g stroke='#000' stroke-linecap='round'>${coils.join('')}</g></mask><path${low ? ` transform='matrix(0 -1 -1 0 800 1000)'` : ''} d='M0 0H1000V800H0z' mask='url(#m)'/>`,
  );
}
