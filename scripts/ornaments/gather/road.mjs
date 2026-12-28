/**
 * A caravan road seen from above, as on an old map: it comes over the upper edge, goes through a round
 * town and on from halt to halt to an inn, where it ends, between hills that reach in from the right, where
 * the picture runs out of the window. Every halt has a plan of its own and a light in its middle, and on the
 * road the caravans are strings of beads. For "The path ahead" on the page of Humrahe Khair.
 *
 * The right edge is the edge of the window; what lies furthest left is only seen in a wide one. The foot
 * stands where the words end, so the inn is always whole. The upper edge of the section cuts the road, the
 * higher up the longer the words are: between 650 and 950, where it does from 1280 pixels up, no halt lies.
 * The top dissolves, for a section longer than the drawing.
 */
import { f, svg, line, ngon, GOLD } from '../tools.mjs';
import { at, apart, sheen, through, relax, beside, along, parts, outside, path, dots, ring, put } from './lines.mjs';

const turn = (n, one, from = 0) => Array.from({ length: n }, (_, i) => one(from + (360 * i) / n, i)).join('');
const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** A block of houses between two circles, from angle a to angle b */
const block = (r1, r2, a, b) => {
  const [p, q, r, s] = [at(r1, a), at(r2, a), at(r2, b), at(r1, b)];
  return `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}A${r2} ${r2} 0 0 1 ${f(r[0])} ${f(r[1])}L${f(s[0])} ${f(s[1])}A${r1} ${r1} 0 0 0 ${f(p[0])} ${f(p[1])}Z`;
};
/** The light in the middle of a halt */
const light = (r = 3.2, reach = 10) => `<path d='${turn(8, (a, i) => line([at(r + 3, a), at(i % 2 ? reach * 0.74 : reach, a)]))}' stroke-width='.9'/><circle r='${r}' fill='url(#g)' stroke='none'/>`;

/* ---- the halts: how far the road stays away, and the drawing around 0,0; `w` is a faint wash,
        `gates` the directions the road comes from ---- */
export const HALTS = {
  town: {
    r: 143,
    draw: (w, gates) => {
      const open = (a, wide) => gates.some((g) => off(a, g) < wide);
      const towers = turn(28, (a) => {
        if (open(a, 5)) return '';
        const [p, q] = [at(134, a - 2.9), at(134, a + 2.9)];
        return `M${f(p[0])} ${f(p[1])}A7 7 0 0 1 ${f(q[0])} ${f(q[1])}`;
      }, 4);
      const outer = turn(30, (a) => (open(a + 6, 7) ? '' : block(100, 121, a + 1.2, a + 10.8)));
      const middle = turn(18, (a) => (open(a + 10, 10.5) ? '' : block(69, 90, a + 1.8, a + 18.2)));
      const inner = turn(9, (a) => block(43, 59, a + 3, a + 37));
      const gate = gates.map((g) => { const [p, q] = [at(134, g - 5.5), at(134, g + 5.5)]; return ring(5.5, p) + ring(5.5, q); }).join('');
      return (
        `<path d='${towers}${ring(134)}'/><path d='${ring(127)}' stroke-width='.8'/><path d='${outer}${middle}${inner}' stroke-width='1' ${w}/><path d='${gate}' ${w}/>` +
        `<path d='${dots(ngon(30, 110.5, 6).filter((_, i) => i % 3 === 0 && !open(i * 12 + 6, 7)))}' stroke-width='3'/>` +
        `<path d='${line(ngon(4, 27, 0), true)}${line(ngon(4, 27, 45), true)}' ${w}/><path d='${ring(35)}' stroke-width='.8'/>${light(3.6, 13)}`
      );
    },
  },
  octagon: {
    r: 78,
    draw: (w) => {
      const vaults = turn(8, (a) => {
        const [p, q] = [at(54, a - 19.5), at(54, a + 19.5)];
        const e = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        return [0, 1, 2].map((i) => {
          const [s, m, t] = [e(i / 3), at(11, a, e((i + 0.5) / 3)), e((i + 1) / 3)];
          return `M${f(s[0])} ${f(s[1])}Q${f(m[0])} ${f(m[1])} ${f(t[0])} ${f(t[1])}`;
        }).join('');
      });
      return `<path d='${line(ngon(8, 74, 22.5), true)}'/><path d='${line(ngon(8, 67.5, 22.5), true)}' stroke-width='.8'/><path d='${vaults}' ${w}/><path d='${dots(ngon(16, 38, 11.25))}' stroke-width='2'/><path d='${line(ngon(8, 27, 22.5), true)}' ${w}/><path d='${line(ngon(8, 21, 22.5), true)}' stroke-width='.8'/>${light()}`;
    },
  },
  garden: {
    r: 62,
    draw: (w) => {
      const tree = (c, r) => `M${Array.from({ length: 6 }, (_, i) => { const [x, y] = at(r, i * 72, c); return i ? `A${f(r * 0.66)} ${f(r * 0.66)} 0 0 1 ${f(x)} ${f(y)}` : `${f(x)} ${f(y)}`; }).join('')}Z`;
      return `<path d='${ring(58)}'/><path d='${ring(53)}' stroke-width='.8'/><path d='${turn(9, (a) => tree(at(37, a), 7.6))}' ${w}/><path d='${dots(ngon(9, 37))}' stroke-width='2.4'/><path d='${dots(ngon(18, 47, 10))}' stroke-width='1.8'/><path d='${ring(18)}' ${w}/><path d='${ring(13.5)}' stroke-width='.8'/>${light(3, 9.5)}`;
    },
  },
  inn: {
    r: 75,
    draw: (w) => {
      const side = [-3, -2, -1, 0, 1, 2].map((i) => `M${f(i * 15)} -44V-59M${f(i * 15)} -44Q${f(i * 15 + 7.5)} -56 ${f((i + 1) * 15)} -44${i === 2 ? 'V-59' : ''}`).join('');
      const towers = [45, 135, 225, 315].map((a) => ring(10, at(66 * Math.SQRT2, a))).join('');
      return `<path d='M-56-66H56M-56 66H56M-66-56V56M66-56V56'/><path d='M-59-59H59V59H-59Z' stroke-width='.8'/><path d='${towers}' ${w}/>${[0, 90, 180, 270].map((a) => `<path d='${side}' stroke-width='.9'${a ? ` transform='rotate(${a})'` : ''}/>`).join('')}<path d='${line(ngon(4, 24, 0), true)}' ${w}/>${light(3, 10)}`;
    },
  },
  star: {
    r: 74,
    draw: (w) => `<path d='${line(ngon(4, 70, 0), true)}${line(ngon(4, 70, 45), true)}' ${w}/><path d='${line(ngon(4, 61, 0), true)}${line(ngon(4, 61, 45), true)}' stroke-width='.8'/><path d='${ring(35)}'/><path d='${turn(8, (a) => { const [p, q, c, d] = [at(15, a), at(32, a), at(23, a - 14), at(23, a + 14)]; return `M${f(p[0])} ${f(p[1])}Q${f(c[0])} ${f(c[1])} ${f(q[0])} ${f(q[1])}Q${f(d[0])} ${f(d[1])} ${f(p[0])} ${f(p[1])}`; })}' ${w} stroke-width='1'/>${light(3, 9)}`,
  },
  well: { r: 28, draw: (w) => `<path d='${ring(15)}' ${w}/><path d='${dots(ngon(16, 22.5))}' stroke-width='2.4'/>${light(2.8, 9)}` },
};

/** Hills, drawn as the old maps draw them: rows of scales, each row standing on the tops of the one
 *  behind it. They stand on the window's edge, from y1 down to y2, in as many rows as `rows` says for
 *  each part of the way, 0 to 1. `over` tells whether a place is on them */
export function hills(edge, [y1, y2], rows, wide = 42) {
  const high = wide * 0.62;
  const n = Math.round((y2 - y1) / wide);
  const scale = (row, y, k) => {
    const x = edge - row * high;
    const [a, b, top] = [y - wide * 0.5 * k, y + wide * 0.5 * k, x - high * 1.3 * k];
    return `M${f(x)} ${f(a)}C${f(top)} ${f(y - wide * 0.46 * k)} ${f(top)} ${f(y + wide * 0.46 * k)} ${f(x)} ${f(b)}`;
  };
  const spots = [];
  for (let i = 0; i < n; i++) for (let row = 0; row < Math.round(rows((i + 0.5) / n)); row++) spots.push([row, y1 + (i + 0.5 + (row % 2) / 2) * wide]);
  return {
    draw: `<path d='${spots.map(([r, y]) => scale(r, y, 1)).join('')}'/><path d='${spots.map(([r, y]) => scale(r, y, 0.58)).join('')}' stroke-width='.7'/>`.replace(/ -/g, '-'),
    over: ([x, y]) => y > y1 - 8 && y < y2 + 8 && x > edge - (Math.round(rows((y - y1) / (y2 - y1))) + 0.6) * high,
  };
}
/** The outline of a range with two tops, at `a` and `b` of its length */
export const range = (a, high, b, low) => (t) => 0.7 + high * Math.exp(-(((t - a) / 0.2) ** 2)) + low * Math.exp(-(((t - b) / 0.13) ** 2));
/** An orchard: trees as beads in slanting rows, inside an oval */
export const orchard = ([cx, cy], [rx, ry], free, lean = 24, gap = 13) => {
  const out = [];
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      const [x, y] = at(i * gap + (j % 2 ? gap / 2 : 0), lean, at(j * gap * 0.86, lean + 90));
      if ((x / rx) ** 2 + (y / ry) ** 2 < 1 && free([cx + x, cy + y])) out.push([cx + x, cy + y]);
    }
  return `<path d='${dots(out)}' stroke-width='2.6'/>`;
};

export function road(ground, [w, h]) {
  const wash = `fill='${GOLD[ground][1]}' fill-opacity='.1'`;
  const halts = [
    ['well', [676, 400], 0],
    ['star', [548, 572], 6],
    ['town', [640, 1100], 0],
    ['well', [412, 1356], 0],
    ['octagon', [560, 1562], -5],
    ['garden', [388, 1786], 0],
    ['inn', [600, 1982], 27],
  ];
  const spot = halts.map(([, c]) => c);
  const rounds = halts.map(([kind, c]) => [...c, HALTS[kind].r]);
  const great = relax(
    through([[540, -60], [590, 60], [690, 170], [728, 290], spot[0], [582, 470], spot[1], [650, 672], [778, 706], [826, 804], [760, 922], spot[2], [470, 1234], spot[3], [446, 1466], spot[4], [508, 1694], spot[5], [448, 1902], spot[6]]),
    400,
  );
  const inside = ([x, y]) => x > -20 && x < w + 20 && y > -20 && y < h + 20;
  const free = (p) => outside(rounds)(p) && inside(p);
  // where the road meets the wall of the town
  const town = spot[2];
  const gates = [0, 1].map((k) => {
    const run = great.map((p) => apart(p, town) < 134);
    const p = great[k ? run.lastIndexOf(true) : run.indexOf(true)];
    return (Math.atan2(p[1] - town[1], p[0] - town[0]) * 180) / Math.PI;
  });
  const edges = (l, d) => [d, -d].flatMap((s) => parts(beside(l, s), free)).map((run) => path(run, 9)).join('');
  // nothing grows on the road or against a wall
  const field = (p) => rounds.every((c) => apart(p, c) > c[2] + 12) && great.every((q) => apart(p, q) > 27);
  // the caravans: a large bead, and some small ones after it
  const caravans = along(great, 11).map((p, i) => [p, i % 11]).filter(([p, i]) => free(p) && i < 8);
  // small paths: from the hills on the right, and towards the words
  const paths = [
    [[-20, 520], [130, 560], [300, 510], spot[1]],
    [[-20, 1162], [120, 1124], [250, 1162], [380, 1088], spot[2]],
    [[-20, 1502], [110, 1462], [240, 1422], [330, 1382], spot[3]],
    [[w + 20, 1472], [770, 1502], [690, 1622], spot[4]],
    [[-20, 1872], [90, 1912], [230, 1842], spot[5]],
    [[w + 20, 1872], [780, 1862], [720, 1952], spot[6]],
  ].map((p) => relax(through(p), 200));
  const ranges = [
    hills(w + 12, [330, 640], range(0.45, 4, 0.85, 1.4)),
    hills(w + 12, [1247, 2080], range(0.27, 5.4, 0.78, 2.6)),
  ];
  const box = [0, 0, w, h];
  return svg(
    box,
    `<defs>${sheen('g', ground, box)}<linearGradient id='f' x2='0' y2='1'><stop/><stop offset='${120 / h}' stop-color='#fff'/></linearGradient><mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='${w}' height='${h}'><path d='M0 0H${w}V${h}H0Z' fill='url(#f)'/></mask></defs><g mask='url(#m)' fill='none' stroke='url(#g)' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'>` +
      `<g opacity='.6' stroke-width='1.1'>${ranges.map((r) => r.draw).join('')}</g>` +
      `<g opacity='.7'><path d='${paths.map((l) => dots(along(l, 7).filter((p) => free(p) && !ranges.some((r) => r.over(p))))).join('')}' stroke-width='1.7'/>${orchard([640, 810], [88, 60], field, 30)}${orchard([640, 1348], [84, 56], field, -20)}${orchard([500, 1822], [74, 58], field)}</g>` +
      `<path d='${edges(great, 13)}' stroke-width='1.4'/><path d='${edges(great, 9.5)}' stroke-width='.7'/>` +
      `<path d='${dots(caravans.filter(([, i]) => i).map(([p]) => p))}' stroke-width='3'/><path d='${dots(caravans.filter(([, i]) => !i).map(([p]) => p))}' stroke-width='6'/>` +
      halts.map(([kind, c, a]) => put(c, a, HALTS[kind].draw(wash, gates))).join('') +
      '</g>',
  );
}
