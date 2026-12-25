/**
 * Rock crystal: one great half-palmette in relief, as on the ewers in the treasury of San Marco. It rises
 * from the ground line, climbs one side and leans over towards the words; a small one sets out from its
 * foot the other way. The leaves are cut in facets that meet in ridges; between the lobes, and all along
 * the front, are the hollows left by the drill.
 */
import { f, svg } from '../tools.mjs';
import { mix, clamp, trace, run, pointAt, beside, voluteFrom, edge, taper, shapes, dots } from './curves.mjs';
import { far, halfPalmette, TOP } from './leaf.mjs';

/** The stem from the ground line, and the rib of the leaf it runs into, as one line */
const RIB = trace([[600, 800], [500, 752], [400, 716], [322, 660], [290, 575], [306, 475], [340, 370], [340, 260], [284, 166], [186, 116], [96, 124], [50, 160]]);
/** The small leaf: it leaves the stem near the ground */
const SMALL = trace([[318, 652], [272, 668], [216, 662], [166, 630], [146, 580], [160, 532], [196, 512]], 3);
const nearest = (p) => RIB.reduce((best, q, i) => (far(p, q) < far(p, RIB[best]) ? i : best), 0);
const START = nearest([300, 630]);

/** What a leaf adds to the drawing: facets in the light and in the shade, edges, ridges, and rows of hollows */
function relief(out, rib, options, curl) {
  const { lobes, end, veins, ridges, last } = halfPalmette(rib, options);
  const { k = 1, side } = options;
  lobes.forEach((line, i) => {
    out.dim.push([line.slice(0, TOP + 1), ridges[i], [...veins[i]].reverse()]);
    out.lit.push([line.slice(TOP), veins[i + 1], [...ridges[i]].reverse()]);
    const w = far(line[0], line.at(-1));
    out.edges.push(edge(side > 0 ? line : [...line].reverse(), [1.3, mix(2, 3.4, k)]));
    out.echoes.push(edge(beside(line, side * Math.min(8, w * 0.075)).slice(3, -3), [0.6, 1.7], 0.3));
    out.ridges.push(taper(ridges[i], [2.1 * k, 0.8]));
  });
  if (k < 1) out.edges.push(edge(side > 0 ? rib : [...rib].reverse(), [1, 2.2], 0.02));
  else out.lowest = lobes[0][0];
  out.lit.push([end, [...rib.slice(last)].reverse(), [...veins.at(-1)].reverse()]);
  out.edges.push(edge(side > 0 ? end : [...end].reverse(), [1.3, mix(2, 3.4, k)], 0.03));
  out.ridges.push(taper(voluteFrom(pointAt(rib, 1), curl).line(-4, 560), [3.1 * k, 1.4 * k]));
  for (const vein of veins.slice(1)) {
    const { total } = run(vein)[0];
    for (let s = 0.02, r = Math.min(3.3 * k, total * 0.016); s < 0.8 && r > 0.45; r *= 0.9) {
      out.drilled.push({ p: pointAt(vein, s).p, r });
      s += (r * 2.9) / total;
    }
  }
}

export function crystal() {
  const out = { lit: [], dim: [], edges: [], ridges: [], echoes: [], drilled: [] };
  relief(out, RIB.slice(START), { lobes: 7, back: (s) => 6 + 116 * (s / 0.4) ** 0.7 * ((1 - s) / 0.6) ** 1.15, side: 1 }, { r: 52, b: 0.24, hand: -1 });
  relief(out, SMALL, { lobes: 5, back: (s) => 3 + 44 * (s / 0.4) ** 0.7 * ((1 - s) / 0.6) ** 1.1, side: -1, k: 0.62 }, { r: 19, b: 0.24, hand: 1 });
  // the band in front, with its row of hollows
  const { total } = run(RIB)[0];
  const from = START / RIB.length;
  const band = (s) => mix(27, 1.2, clamp((s - from * 0.6) / (1 - from * 0.6)) ** 0.9);
  const front = beside(RIB, band);
  let hollows = '';
  for (let s = 0.02; s < 0.95; ) {
    const r = band(s) * 0.26;
    const { p } = pointAt(RIB, s, band(s) / 2);
    if (r < 3.4) out.drilled.push({ p, r: r * 0.7 });
    else hollows += `<use href='#h' transform='translate(${f(p[0])} ${f(p[1])})scale(${(r / 10).toFixed(2)})'/>`;
    s += (r * 3.05) / total;
  }
  // the heel: the lowest lobe ends in a curl beside the stem
  const heel = voluteFrom({ p: out.lowest, deg: 143 }, { r: 33, b: 0.15, hand: -1 });
  out.drilled.push({ p: heel.c, r: 3 });
  return svg(
    [0, 0, 560, 720],
    `<defs><g id='h'><circle r='10' fill='none' stroke='#000' stroke-width='2.4'/><path d='M8.7-5A10 10 0 0 1-5 8.7A11.5 11.5 0 0 0 8.7-5Z'/></g></defs>` +
      `<path d='${shapes(out.lit, { near: 0.5 })}' opacity='.36'/><path d='${shapes(out.dim, { near: 0.5 })}' opacity='.12'/><path d='${shapes([[RIB, [...front].reverse()]])}' opacity='.22'/>` +
      `<path d='${shapes(out.ridges)}' opacity='.9'/><path d='${shapes(out.echoes)}' opacity='.8'/><path d='${shapes([...out.edges, edge(front, [1.4, 3.8], 0.02), edge(RIB, [1.3, 2.3], 0.02), taper(heel.line(-3, 640), [3.1, 1.3])])}'/>` +
      `${hollows}<g stroke='#000'>${dots(out.drilled)}</g>`,
  );
}
