/**
 * Boats that set out together, one wind in sails that are each sewn of many cloths. The great one comes in
 * from the left edge of the window, the others are ahead of it, towards the words, and far behind. For
 * "What came out of it" on the page of the first conference.
 */
import { f, svg, line, ngon, GOLD } from '../tools.mjs';
import { apart, at, sheen, through, path, dots, behind } from './lines.mjs';

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
/** The point at part t, 0 to 1, of a close row of points */
const on = (row) => (t) => {
  const i = Math.min(row.length - 2, Math.floor(t * (row.length - 1)));
  return mix(row[i], row[i + 1], t * (row.length - 1) - i);
};
/** Several smooth lines one after another, with a corner between them, closed */
const shape = (...lines) => lines.map((l, i) => (i ? path(l, 5).replace('M', 'L') : path(l, 5))).join('') + 'Z';

/* ---- the sail: hung on a long yard from its peak, upper left, down to the bow */
const [PEAK, TACK, CLEW] = [[88, 26], [520, 612], [62, 570]];
const yard = on(through([PEAK, [318, 300], TACK], 6));
const foot = on(through([CLEW, [190, 618], [360, 636], TACK], 6));
/** A point of the sail: u from its free edge (0) to the bow (1), v from the yard (0) to the foot (1) */
const sail = (u, v) => {
  const [x, y] = mix(yard(u), foot(u), v);
  const belly = 4 * v * (1 - v) * (1 - u) ** 0.7;
  return [x - 50 * belly, y + 16 * belly];
};
const seam = (u) => steps(24).map((v) => sail(u, v));
const outline = shape(seam(0), steps(30).map(foot), steps(40).map((u) => yard(1 - u)));

/** Patterns of one square of cloth, s across it and t along it, both 0 to 1: lines, and beads */
const round = (points) => [...points, points[0]].map(([s, t]) => [0.5 + s, 0.5 + t]);
const CLOTHS = {
  lozenge: { lines: [round(ngon(4, 0.5)), round(ngon(4, 0.26))], beads: [[0.5, 0.5], [0.04, 0], [0.96, 0]] },
  chevron: { lines: [0, 0.18, 0.5, 0.68].map((t) => [[0, t + 0.36], [0.5, t], [1, t + 0.36]]) },
  roundel: { lines: [round(ngon(24, 0.45)), round(ngon(24, 0.36)), ...ngon(8, 1).map((_, i) => round([at(0.07, 45 * i), at(0.2, 45 * i - 20), at(0.31, 45 * i), at(0.2, 45 * i + 20)]))], beads: [[0.5, 0.5], [0.04, 0], [0.96, 0]] },
  scale: { lines: [[0, 0], [0.5, 0], [-0.25, 0.5], [0.25, 0.5], [0.75, 0.5]].map(([s, t]) => steps(12).map((k) => [s + 0.5 * k, t + 0.5 * Math.sin(Math.PI * k) ** 0.7]).filter(([x]) => x > -0.01 && x < 1.01)) },
  star: { lines: [round(ngon(4, 0.47)), round(ngon(4, 0.47, 45)), round(ngon(16, 0.15))], beads: [[0.5, 0.5], [0.03, 0], [0.97, 0]] },
  net: { lines: [[[0, 0], [1, 1]], [[1, 0], [0, 1]], [[0, 0.5], [0.5, 1]], [[0.5, 0], [1, 0.5]], [[0, 0.5], [0.5, 0]], [[0.5, 1], [1, 0.5]]], beads: [[0.5, 0.25], [0.5, 0.75], [0, 0.25], [1, 0.25], [0, 0.75], [1, 0.75]] },
};
/** The cloths of a sail from its free edge to the bow: a pattern each, and between them narrow strips with beads */
function cloths(names, narrow = 0.26) {
  const widths = names.flatMap(() => [1, narrow]);
  const total = widths.reduce((a, b) => a + b);
  const out = { seams: [], strips: [], lines: [], beads: [] };
  let u = 0;
  widths.forEach((width, i) => {
    const [a, b] = [u, (u += width / total)];
    if (i) out.seams.push(seam(a));
    const middle = seam((a + b) / 2);
    const lengths = middle.map((p, k) => (k ? apart(p, middle[k - 1]) : 0));
    const long = lengths.reduce((sum, l) => sum + l);
    if (i % 2) {
      out.strips.push(shape(seam(a), seam(b).reverse()));
      for (let k = 5; k < long - 3; k += 9) out.beads.push(on(middle)(k / long));
      return;
    }
    // squares along the middle of the cloth, as wide as the cloth is there
    const spot = (l) => {
      const v = Math.max(0, Math.min(1, l / long));
      const [p, q] = [on(middle)(Math.max(0, v - 0.02)), on(middle)(Math.min(1, v + 0.02))];
      const d = [(q[0] - p[0]) / apart(p, q), (q[1] - p[1]) / apart(p, q)];
      const [l1, l2] = [sail(a, v), sail(b, v)];
      const wide = Math.abs((l2[0] - l1[0]) * d[1] - (l2[1] - l1[1]) * d[0]);
      const c = on(middle)(v);
      return { c: [c[0] + d[0] * (l - v * long), c[1] + d[1] * (l - v * long)], d, wide };
    };
    const { lines, beads = [] } = CLOTHS[names[i / 2]];
    const cell = spot(long * 0.6).wide;
    const place = (n) => ([s, t]) => {
      const { c, d, wide } = spot((n + t) * cell);
      const off = (0.5 - s) * wide * 0.92;
      return [c[0] + d[1] * off, c[1] - d[0] * off];
    };
    for (let n = -1; n * cell < long + cell; n++) {
      out.lines.push(...lines.map((l) => (l.length > 12 ? path(l.map(place(n)), 3) : line(l.map(place(n))))));
      out.beads.push(...beads.map(place(n)));
    }
  });
  return out;
}

/* ---- the hull: planks between the line of its deck and the water, a steep stern and a long bow */
const deck = on(through([[-92, 552], [-10, 612], [170, 656], [360, 658], [492, 630], [612, 552]], 6));
const water = on([[-34, 727], [430, 727]]);
const hull = (t, k) => { const [x, y] = mix(deck(t), water(t), k); return [x + 26 * Math.sin(Math.PI * k) * Math.max(0, t - 0.4) ** 2, y]; };
const plank = (k) => steps(40).map((t) => hull(t, k));
const side = (t) => steps(8).map((k) => hull(t, k));
const hullLine = shape(plank(0), side(1), side(0).reverse());

const MAST = 0.46; // where the yard crosses it
/** A boat, its lines `thin` times as wide, so that a small one is not drawn heavier than the great one */
function boat(id, names, thin = 1) {
  const far = thin > 1;
  const { seams, strips, lines, beads } = cloths(names);
  const cross = yard(MAST);
  const top = [cross[0] + 14, cross[1] - 58];
  const along = steps(40).map(yard);
  const spar = [mix(along[1], along[0], 4), ...along, mix(along[39], along[40], 3)];
  const w = (n) => `stroke-width='${f(n * thin)}'`;
  const band = steps(26).slice(1, -1);
  return (
    // the sail
    `<clipPath id='${id}'><path d='${outline}'/></clipPath><g clip-path='url(#${id})'><path d='${strips.join('')}' class='w' stroke='none'/><path d='${lines.join('')}' ${w(0.85)}/><path d='${dots(beads)}' ${w(2.6)}/></g>` +
    `<path d='${outline}' class='w' ${w(1.5)}/><path d='${seams.map((s) => path(s, 6)).join('')}' ${w(1.1)}/>` +
    // the yard and the top of the mast, and ropes from there to the bow and from the sail to the stern
    `<path d='${path(spar, 6)}' ${w(5)}/><path d='${line([[cross[0] + 1, cross[1] - 4], top])}' ${w(4)}/><path d='${dots([top, spar[0], spar[spar.length - 1]])}' ${w(8.5)}/>` +
    `<path d='${line([top, deck(0.985)])}${line([CLEW, deck(0.05)])}' ${w(0.9)}/>` +
    // the hull, which hides the foot of the mast
    behind(`${id}s`, outline, behind(`${id}h`, hullLine, `<path d='${line([cross, [250, 668]])}' ${w(5)}/>`)) +
    `<path d='${hullLine}' class='w' ${w(1.6)}/><path d='${[0.07, 0.31].map((k) => path(plank(k), 5)).join('')}' ${w(1.1)}/><path d='${(far ? [0.65] : [0.38, 0.53, 0.68, 0.84]).map((k) => path(plank(k), 5)).join('')}' ${w(0.75)}/>` +
    `<path d='${far ? '' : band.map((t) => line([hull(t - 0.016, 0.19), hull(t, 0.1), hull(t + 0.016, 0.19), hull(t, 0.28)], true)).join('')}' ${w(0.9)}/><path d='${dots(band.flatMap((t) => [hull(t, 0.19), hull(t + 0.019, 0.19)]))}' ${w(2.4)}/>`
  );
}

/** The sea: rows of long low waves, further apart the nearer they are; `rows` are their heights */
const sea = (from, to, rows) =>
  rows.map((y, r) => {
    const near = (y - 640) / 150;
    const wave = 13 + 72 * near;
    const one = (x) => path(steps(32).map((t) => [x + 4 * wave * t, y - (0.6 + 2.6 * near) * Math.sin(t * 8 * Math.PI) * Math.sin(Math.PI * t) ** 0.6]), 2);
    const starts = [];
    for (let x = from - ((r * 0.37) % 1) * 5.6 * wave; x < to; x += 5.6 * wave) starts.push(x);
    return `<path d='${starts.map(one).join('')}' stroke-width='${f(0.75 + 0.45 * near)}'/>`;
  }).join('');

export function boats(ground, box) {
  const [x0, y0, w, h] = box;
  const small = (id, x, k, names) => `<g transform='translate(${x} ${f(652 - 727 * k)})scale(${k})'>${boat(id, names, 0.62 / k)}</g>`;
  const water = (rows) => `<g mask='url(#m)'>${sea(x0, x0 + w, rows)}</g>`;
  return svg(
    box,
    `<style>.w{fill:${GOLD[ground][1]};fill-opacity:.09}</style><defs>${sheen('g', ground, box)}` +
      `<linearGradient id='f'><stop offset='.72' stop-color='#fff'/><stop offset='1'/></linearGradient><mask id='m' maskUnits='userSpaceOnUse' x='${x0}' y='${y0}' width='${w}' height='${h}'><path d='M${x0} ${y0}h${w}v${h}h${-w}z' fill='url(#f)'/></mask></defs>` +
      `<g fill='none' stroke='url(#g)' stroke-linecap='round' stroke-linejoin='round'>` +
      behind('m1', outline, behind('m2', hullLine, water([653, 659, 668, 681, 700]) + small('b', 612, 0.25, ['lozenge', 'net', 'chevron']) + small('c', -236, 0.17, ['chevron', 'lozenge']))) +
      boat('a', ['roundel', 'chevron', 'star', 'scale', 'lozenge', 'net']) +
      water([728, 740, 758, 784]) +
      '</g>',
  );
}
