/**
 * A fountain, and the way its water takes: up from a bud and down into a fluted bowl, over the bowl's edge
 * into an eight-sided pool set with stars, over a carved slab (a salsabil: the zigzag in the stone makes the
 * water ripple), and away along the foot of the page, calmer and thinner until only drops are left.
 * Everything stands on one floor and is seen a little from above: a circle shows a quarter as high as wide.
 */
import { f, line, svg } from '../tools.mjs';
import { axis, between, ease, flow, rad, range } from './tools.mjs';

const [W, H] = [1440, 520];
const X = 1285; // the fountain's axis
const K = 0.25;
const { on, arc, round, lathe } = axis(X, K);

const BOWL = 236; // heights on the axis: the bowl's edge, the pool's edge and its water, the floor
const RIM = 398;
const POOL = 410;
const FLOOR = 452;
const R = 250;
const corners = (r, y) => range(7, 22.5 - 180, 22.5 + 135).map((d) => on(r, d, y)); // 2 to 5 are the near ones, from left to right

/** One side of the pool, laid flat: a row of eight-pointed stars that touch, a star inside each */
const SIDE = 2 * R * Math.sin(rad(22.5));
function panel() {
  const h = FLOOR - RIM;
  const n = 5;
  const [m, y] = [8, h / 2 + 1];
  const s = (SIDE - 2 * m) / n;
  const star = (x, r, k) => {
    const pts = range(15, 0, 337.5).map((d, i) => [(i % 2 ? r * k : r) * Math.cos(rad(d)), (i % 2 ? r * k : r) * Math.sin(rad(d))]);
    return line(pts.map(([a, b]) => [x + a, y + b]), true);
  };
  const row = range(n - 1, 0.5, n - 0.5).map((i) => m + s * i);
  return (
    `<g id='q'><path d='M0 5H${f(SIDE)}M0 ${h - 4}H${f(SIDE)}M${m} ${f(y - s / 2)}H${f(SIDE - m)}V${f(y + s / 2)}H${m}z${row.map((x) => star(x, s / 2, 0.765) + star(x, s * 0.36, 0.765)).join('')}' stroke-width='.7'/>` +
    `<path d='${row.map((x) => star(x, s * 0.2, 0.5)).join('')}' fill='#000' fill-opacity='.3' stroke-width='.6'/></g>`
  );
}

const bowl = lathe([[19, 292], [62, 291], [104, 270], [111, 240]], [[111, 240], [111.5, 238], [112, 237], [113, BOWL]]);
const bud = lathe([[6, 246], [4, 234], [4, 228], [6, 226]], [[6, 226], [17, 220], [15, 206], [2, 194]]);
const column = lathe(
  [[30, POOL], [32, 409], [31, 405], [26, 403]],
  [[26, 403], [19, 401], [22, 397], [21, 396]],
  [[21, 396], [24, 394], [23, 389], [18, 388]],
  [[18, 388], [14, 386], [13.5, 380], [13.5, 376]],
  [[13.5, 376], [13.5, 360], [12, 336], [12, 326]],
  [[12, 326], [16, 325], [16, 321], [12, 320]],
  [[12, 320], [12, 308], [18, 299], [28, 294]],
);

/** Water thrown up from the bud to height `top` and down to the bowl, r from the axis: a parabola */
function jet(r, deg, top) {
  const [d, e] = [194 - top, BOWL + 8 - 194];
  const rise = d + Math.sqrt(d * d + d * e);
  const [x, y] = on(r, deg, 0);
  return `M${X} 194Q${f((X + x) / 2)} ${f(194 - rise + y / 2)} ${f(x)} ${f(BOWL + 8 + y)}`;
}
/** Water falling from the bowl's edge into the pool */
const fall = (deg) => `M${on(115, deg, BOWL + 1).map(f).join(' ')}Q${on(131, deg, BOWL + 1).map(f).join(' ')} ${on(147, deg, POOL).map(f).join(' ')}`;

const sides = (body) => flow(body.sides, 0.15);
const shape = (body) => `${flow([body.shape], 0.2, 25)}z`;

/** The slab, from the pool's edge down to the floor; s runs down it, v across it from back (-1) to front (1) */
const LEFT = X - R * Math.cos(rad(22.5));
const slab = (s, v) => [LEFT - 150 * s, between(RIM + 3, FLOOR + 7, s) + 18 * v];

/** The stream: lines side by side, in step with one another; the further they run, the longer their waves and
 *  the more often they break off */
const DROPS = [[268, 512], [214, 499], [172, 510], [147, 501], [118, 508], [96, 514], [81, 503], [55, 509], [31, 505]];
function stream() {
  const middle = (x) => between(between(459, 494, ease(905, 700, x)), 507, ease(720, 40, x));
  const half = (x) => between(between(16, 22, ease(900, 780, x)), 5, ease(820, 60, x));
  const N = 12;
  const lines = [];
  for (let i = 0; i < N; i++) {
    const v = (2 * i) / (N - 1) - 1;
    let phase = i * 0.6;
    let run = [];
    for (let x = 904; x > 120; x -= 3) {
      const t = ease(900, 60, x);
      phase += (6 * Math.PI) / between(23, 80, t);
      const luck = 0.6 * Math.sin(x / 23 + i * 2.4) + 0.5 * Math.sin(x / 9.7 + i * 4.1);
      const here = luck > between(-1.4, 0.8, ease(860, 200, x));
      if (here) run.push([x, middle(x) + v * half(x) + between(2.4, 1.1, ease(860, 500, x)) * Math.sin(phase)]);
      if ((!here || x < 124) && run.length) {
        if (run.length > 3) lines.push(run);
        run = [];
      }
    }
  }
  return lines;
}

export function water() {
  const [out, inn, still, foot, step, low] = [corners(R, RIM), corners(R - 17, RIM), corners(R - 17, POOL), corners(R, FLOOR), corners(R + 12, FLOOR), corners(R + 12, FLOOR + 7)];
  const near = [2, 3, 4, 5];
  const walls = near.slice(0, 3).map((i) => {
    const [a, b] = [out[i], out[i + 1]];
    return `<use href='#q' transform='matrix(${((b[0] - a[0]) / SIDE).toFixed(3)} ${((b[1] - a[1]) / SIDE).toFixed(3)} 0 1 ${f(a[0])} ${f(a[1])})'/>`;
  });
  // the bowl has twenty flutes, each with its own small curve in the edge
  const edge = range(200, -180, 180).map((d) => on(112 + 5 * Math.abs(Math.sin(rad(d * 10))) ** 0.7, d, BOWL));
  const flutes = range(8, -72, 72).map((d) => bowl.up(() => d));
  const wrap = (d) => ((d + 540) % 360) - 180;
  const spiral = range(9, 0, 324).map((d) => column.up((y) => wrap(d + (y - 326) * 2.6)).filter(([, y]) => y > 330 && y < 381));
  const leaves = range(6, -72, 72).map((d) => column.up(() => d).filter(([, y]) => y < 318));
  const falls = range(19, 9, 351).map(wrap);
  const cut = (id, d) => `<clipPath id='${id}'><path clip-rule='evenodd' d='${d}'/></clipPath>`;
  const strokes = (list) => list.map((d) => `<path pathLength='99' d='${d}'/>`).join('');

  return svg(
    [0, 0, W, H],
    `<defs>${panel()}<linearGradient id='s'><stop stop-opacity='.22'/><stop offset='.6' stop-opacity='.05'/><stop offset='1' stop-opacity='.01'/></linearGradient>` +
      `<linearGradient id='w' gradientUnits='userSpaceOnUse' x1='60' y1='0' x2='620' y2='0'><stop stop-opacity='.4'/><stop offset='1'/></linearGradient>` +
      // above the near edge of the bowl; inside the pool; and there, but not behind the column
      cut('b', `M-9-9H${W + 40}V${BOWL}H${X + 113}A113 ${f(113 * K)} 0 0 1 ${X - 113} ${BOWL}H-9Z`) +
      cut('p', `${line(inn, true)}`) +
      cut('c', `M-9-9H${W + 40}V${H}H-9Z${shape(column)}${shape(bowl)}`) +
      `</defs><g fill='none' stroke='#000' stroke-width='1.1' stroke-linejoin='round' stroke-linecap='round'>` +
      // the pool, its walls and its water
      `<path d='${line([out[2], out[3], foot[3], foot[2]], true)}' fill='#000' fill-opacity='.1' stroke='none'/>` +
      `<path d='${line(near.map((i) => out[i]))}${line(near.map((i) => foot[i]))}${near.map((i) => line([out[i], foot[i]])).join('')}'/>${walls.join('')}` +
      `<g clip-path='url(#c)'><path d='${line([...near.map((i) => out[i]).reverse(), out[1], out[0], out[7], out[6]].slice(3))}'/><path d='${line([inn[1], inn[0], inn[7], inn[6], still[6], still[7], still[0], still[1]], true)}' fill='#000' fill-opacity='.12' stroke-width='.7'/></g>` +
      `<g clip-path='url(#p)' stroke-width='.7'><g clip-path='url(#c)'><path d='${[162, 178, 196].map((r, i) => arc(r, POOL, 100 + 8 * i, 260 - 5 * i)).join('')}' stroke-dasharray='26 9 7 14 40 11 4 8'/></g><path d='${[160, 176, 193].map((r, i) => arc(r, POOL, -84 + 7 * i, 80 - 3 * i)).join('')}' stroke-dasharray='34 8 5 15 21 9 3 12'/><path d='${arc(39, POOL, -110, 110)}${arc(48, POOL, -80, 60)}'/></g>` +
      `<path d='${line(inn.slice(1, 6))}M${f(inn[1][0])} ${f(inn[1][1])}${line(near.map((i) => step[i])).replace('M', `M${f(LEFT - 11)} ${FLOOR + 18}L`)}${line(near.map((i) => low[i])).replace('M', `M${f(LEFT - 11)} ${FLOOR + 25}L`)}${near.map((i) => line([step[i], low[i]])).join('')}' stroke-width='.8'/>` +
      // the column and the bowl
      `<g fill='url(#s)' stroke='none'><path d='${shape(column)}'/><path d='${shape(bowl)}'/></g><path d='${sides(column)}${sides(bowl)}'/><path d='${flow([...flutes, ...spiral, ...leaves], 0.12)}' stroke-width='.7'/>` +
      `<path d='${flow([edge], 0.12, 30)}'/><path d='${round(105, BOWL)}' stroke-width='.7'/><path d='${arc(111.5, BOWL + 9, -86, 86)}' stroke-width='2' stroke-dasharray='0 5.2'/>` +
      `<g clip-path='url(#b)'><path d='${arc(100, BOWL + 8, 96, 264)}' stroke-width='.7'/><path d='${shape(bud)}' fill='url(#s)'/><path d='${flow(range(4, -60, 60).map((d) => bud.up(() => d)), 0.1)}' stroke-width='.7'/>` +
      // the water in the air: threads that break into drops
      `<g stroke-width='.7' stroke-dasharray='66 2 9 3 5 3 3 3 1 4'>${strokes([...range(15, 0, 337.5).map((d) => jet(94, d, 128)), ...range(7, 11, 326).map((d) => jet(46, d, 84))])}</g></g>` +
      `<g stroke-width='.7' stroke-dasharray='66 2 9 3 5 3 3 3 1 4'><g clip-path='url(#c)'>${strokes(falls.filter((d) => Math.abs(d) > 90).map(fall))}</g>${strokes(falls.filter((d) => Math.abs(d) < 90).map(fall))}</g>` +
      // the slab, and the stream
      `<path d='${line([slab(0, 1), slab(1, 1), [LEFT, FLOOR + 25]], true)}' fill='#000' fill-opacity='.05'/><path d='${line([[LEFT - 5, RIM + 28.5], [LEFT - 122, FLOOR + 20], [LEFT - 5, FLOOR + 20]], true)}' stroke-width='.7'/><path d='${line([slab(0, -1), slab(1, -1), slab(1, 1), slab(0, 1)], true)}'/>` +
      `<path d='${line([slab(0, -0.84), slab(1, -0.84)])}${line([slab(0, 0.84), slab(1, 0.84)])}${range(15, 0.035, 0.95).map((s) => line(range(6, -0.8, 0.8).map((v, i) => slab(s + (i % 2 ? 0.04 : 0), v)))).join('')}' stroke-width='.7'/>` +
      `<g stroke='url(#w)'><path d='${flow(stream(), 0.35)}' stroke-width='.9'/><path d='${DROPS.map((d) => `M${d.join(' ')}h0`).join('')}' stroke-width='2.6'/></g></g>`,
  );
}
