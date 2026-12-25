/**
 * A chain of jars that lifts water over a wheel, as in the gardens of Cairo. The jars rise on the right,
 * full, tip over at the top towards the words, and go down again empty, each painted like none beside it.
 * Below, the two ropes draw together into the depth of the well.
 */
import { f, line as straight } from '../tools.mjs';
import { mix, steps, go, RAD, flow, shapes, dots } from './curves.mjs';
import { grey, painted, laid, ring, dot, around, fine } from './paint.mjs';

const [WIDE, HIGH] = [640, 650];
const HUB = [404, 238];
const R = 138; // the wheel, where the rope runs
const LEAN = 6; // how far the ropes lean towards each other below it, in degrees
const APART = 143; // from one jar to the next
const SIZE = 1.42; // of the jars nearest to us

const LEAVES = R * (90 + LEAN) * RAD; // here the rope leaves the wheel
const SHRINK = Math.sin(LEAN * RAD) / R;
/** The rope at a way from the top of the wheel, to the left if positive: where, which way it runs, and how near it is.
 *  Below the wheel everything grows smaller as it goes down */
function rope(way) {
  const side = way < 0 ? -1 : 1;
  const u = Math.abs(way);
  const turn = Math.min(u, LEAVES) / R / RAD;
  const s = u > LEAVES ? (1 - Math.exp(-SHRINK * (u - LEAVES))) / SHRINK : 0;
  const p = go(go(HUB, -90 - turn, R), 180 - turn, s);
  return { p: side > 0 ? p : [2 * HUB[0] - p[0], p[1]], deg: 180 - side * turn, k: 1 - SHRINK * s };
}

/* ---------- the jars: standing, their middle at 0 0, 94 high; the rope is on their left ---------- */
/** From the neck to the foot, `k` of the way from the middle to the side; and the same back again */
const rib = (k) => `M${f(10 * k)}-35C${f(10.5 * k)}-29 ${f(25 * k)}-27 ${f(28.5 * k)}-11C${f(31 * k)} 5 ${f(18 * k)} 27 ${f(8 * k)} 37`;
const back = (k) => `L${f(8 * k)} 37C${f(18 * k)} 27 ${f(31 * k)} 5 ${f(28.5 * k)}-11C${f(25 * k)}-27 ${f(10.5 * k)}-29 ${f(10 * k)}-35Z`;
const BODY = 'M15-46C12-43 9.6-40 10-35C10.5-29 25-27 28.5-11C31 5 18 27 8 37C5.6 39.6 8.4 42 7.4 45C6 49-6 49-7.4 45C-8.4 42-5.6 39.6-8 37C-18 27-31 5-28.5-11C-25-27-10.5-29-10-35C-9.6-40-12-43-15-46Z';
/** Half the width of the body at a height */
const half = (y) => {
  const curve = y < -11 ? [[10, -35], [10.5, -29], [25, -27], [28.5, -11]] : [[28.5, -11], [31, 5], [18, 27], [8, 37]];
  const at = (t) => [0, 1].map((i) => (1 - t) ** 3 * curve[0][i] + 3 * t * (1 - t) ** 2 * curve[1][i] + 3 * t * t * (1 - t) * curve[2][i] + t ** 3 * curve[3][i]);
  return steps(60).map(at).reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best))[0];
};
/** A point on the body: `deg` around it from the middle, at a height. What runs around it is seen a little from above */
const on = (deg, y) => [Math.sin(deg * RAD) * half(y), y + half(y) * 0.16 * Math.cos(deg * RAD)];
const hoops = (...ys) => `<path d='${ys.map((y) => `M${f(-half(y))} ${y}Q0 ${f(y + half(y) * 0.32)} ${f(half(y))} ${y}`).join('')}' fill='none' ${fine(1)}/>`;
/** A painted band; on both sides it goes on until the body cuts it off */
const band = (a, b, wash = 0.55) => `<path d='M-40 ${a}H${f(-half(a))}Q0 ${f(a + half(a) * 0.32)} ${f(half(a))} ${a}H40V${b}H${f(half(b))}Q0 ${f(b + half(b) * 0.32)} ${f(-half(b))} ${b}H-40Z' fill='${grey(wash)}' ${fine(1)}/>`;
const grains = (y, list, r) => dots(list.map((deg) => ({ p: on(deg, y), r })));

const PAINTED = {
  eyes: () => band(-27, -17) + grains(-22, [-60, -36, -12, 12, 36, 60], 1.7) + [-66, -33, 0, 33, 66].map((deg) => { const [x, y] = on(deg, -3); const c = Math.cos(deg * RAD); return `<ellipse cx='${f(x)}' cy='${f(y)}' rx='${f(7.6 * c)}' ry='7.6' fill='#000' ${fine(1.1)}/><ellipse cx='${f(x)}' cy='${f(y)}' rx='${f(3.3 * c)}' ry='3.3' fill='#fff' stroke='none'/>`; }).join('') + band(9, 15) + hoops(20, 27),
  flutes: () => `<path d='${[[-1, -0.91], [-0.67, -0.31], [0.1, 0.5], [0.81, 0.98]].map(([a, b]) => rib(a) + back(b)).join('')}' fill='${grey(0.5)}' stroke='none'/><path d='${[-0.91, -0.67, -0.31, 0.1, 0.5, 0.81].map(rib).join('')}' fill='none' ${fine(1)}/>` + band(-36, -31),
  leaf: () => band(-27, 27) + `<g fill='#000' ${fine(1)}>${[1, -1].map((s) => `<path d='M0 23C${s * 9} 21 ${s * 21} 14 ${s * 22} 3C${s * 22}-4 ${s * 15}-5 ${s * 13} 1C${s * 15}-6 ${s * 16}-13 ${s * 9}-15C${s * 5}-14 ${s * 5}-8 ${s * 5}-4'/>`).join('')}<path d='M0 23C-6 12-8-2 0-21C8-2 6 12 0 23ZM0 16V-9'/></g>`,
  net: () => {
    const strand = (i, hand) => steps(7, -27, 28).map((y) => [i * 40 + hand * (y * 1.7 - 1), y]).filter(([deg]) => Math.abs(deg) <= 92).map(([deg, y]) => on(deg, y));
    return `<path d='${[1, -1].flatMap((hand) => steps(8, -4, 4).map((i) => strand(i, hand))).filter((l) => l.length > 1).map((l) => straight(l)).join('')}' fill='none' ${fine(1)}/>` + grains(0.6, [-60, -20, 20, 60], 2.3) + grains(-11.2, [-40, 0, 40], 2) + grains(12.4, [-40, 0, 40], 2) + band(-32, -27) + band(28, 32);
  },
  waves: () => band(-27, 26) + `<path d='${[-18, -7.5, 3, 13.5].map((y) => straight(steps(14, -91, 91).map((deg, i) => on(deg, y + (i % 2 ? 3.4 : -3.4))))).join('')}' stroke='#000' fill='none' ${fine(3.6)} stroke-linejoin='round'/>`,
  scales: () => band(-28, 27, 0.2) + [-21, -13.5, -5.5, 2.5, 10.5, 18.5].map((y, j) => `<path d='${[-72, -36, 0, 36, 72].map((deg) => deg + (j % 2 ? 18 : 0)).map((deg) => { const [a, b, c] = [on(deg - 18, y + 5), on(deg, y - 5), on(deg + 18, y + 5)].map((p) => p.map(f)); return `M${a}Q${a[0]} ${b[1]} ${b}T${c}`; }).join('')}' fill='#000' ${fine(1)}/>`).join('') + band(23, 28),
};
const NAMES = ['eyes', 'flutes', 'leaf', 'net', 'waves', 'scales'];
/** A jar; its mouth has the colour the jar is used with */
const jar = (paint) => `<path d='${BODY}' fill='#000' stroke='none'/><path d='${BODY}' fill='url(#g)' stroke='none'/><g clip-path='url(#b)'>${paint()}</g><path d='${BODY}' fill='none' ${fine(1.7)}/><ellipse cy='-46' rx='15' ry='3.4' ${fine(1.4)}/><path d='M-10-37Q0-32 10-38M-10-34Q0-28 10-35M-8 37Q0 43 8 38' fill='none' ${fine(1.1)}/>`;

/** The wheel, an eighth of it drawn and turned: its spokes run past the middle and hold each other, over one and under
 *  the next */
function wheel() {
  const [out, inner, w] = [R - 4.5, R - 30, 12];
  const [a, b] = [22.5, 157.5].map((deg) => go([0, 0], deg, inner + 3)); // the ends of the first spoke
  const spoke = (from, to) => laid([[mix(a[0], b[0], from), a[1]], [mix(a[0], b[0], to), a[1]]], w, 0.44);
  // it meets another at both ends and four between them; here it is above
  const above = [[0.293, 0.04], [0.586, 0.075], [0.96, 0.04]].map(([t, d]) => spoke(t - d, t + d)).join('');
  const middle = (out + inner) / 2;
  const inlay = [1, 2, 3, 4, 5].map((i) => straight([[-3, 0], [0, -6], [3, 0], [0, 6]].map(([x, y]) => go([0, 0], 22.5 + i * 7.5 + x / middle / RAD, middle + y)), true)).join('');
  return `<g transform='translate(${HUB})'><circle r='${out}' fill='#000' stroke='none'/>${around('s', 8, spoke(0, 1))}${around('o', 8, above)}${ring(middle, out - inner, 0.36)}${ring(out, 1.8)}${ring(inner, 1.5)}<circle r='31' fill='#000' stroke-width='1.8'/>${ring(27, 1)}` +
    `<g fill='#fff' stroke='none'>${around('i', 8, `<path d='${inlay}M0-6C-6-11-6-18 0-23C6-18 6-11 0-6Z'/>${dot(go([0, 0], 22.5, middle), 6, 1)}`)}<circle r='4'/></g></g>`;
}

/** The water: it leaves a jar's mouth together, spreads as it falls, and breaks up into drops */
const DROPS = [1.4, 1.15, 0.95];
function water(mouth, deg) {
  const [vx, vy] = go([0, 0], deg, 1);
  const streams = steps(8).map((s) => { const from = go(mouth, deg + 90, mix(-15, 15, s)); return (t) => [from[0] + vx * mix(94, 160, s) * t, from[1] + vy * 74 * t + 74 * t * t]; });
  const breaks = [1.78, 1.98, 1.86, 2.1, 1.9, 2.04, 1.82, 1.94, 1.74]; // when each ends, every other one in drops
  const sheet = [...steps(20).map(streams[0]), ...steps(20).map(streams[8]).reverse()];
  const drops = streams.flatMap((at, i) => (i % 2 ? [] : DROPS.map((_, n) => ({ n, p: at(breaks[i] + 0.09 + 0.13 * n) })))).filter(({ p }) => p[0] > 10 && p[1] < HIGH + 10);
  return `<path d='${shapes([sheet])}' fill='url(#w)' stroke='none'/><path d='${flow(streams.map((at, i) => steps(24, 0, breaks[i]).map(at)), { near: 0.4 })}' stroke-width='1.3'/><g fill='${grey(0.3)}'>${drops.map(({ n, p }) => `<use href='#d${n}' x='${Math.round(p[0])}' y='${Math.round(p[1])}'/>`).join('')}</g>`;
}

export function jars() {
  const POURS = R * 52 * RAD; // the way to the jar that pours
  const chain = steps(18, -10, 8).map((i) => { const { p, deg, k } = rope(POURS + i * APART); return { i, deg, k: k * SIZE, c: go(p, deg + 90, 33 * SIZE * k) }; }).filter(({ c }) => c[1] < HIGH + 60);
  const cord = steps(250, -1000, 1000).map(rope).filter(({ p }) => p[1] < HIGH + 12);
  const along = (off) => cord.map(({ p, deg, k }) => go(p, deg + 90, off * k));
  const [inside, middle, outside] = [-3, 0, 3].map(along);
  /** A thread from a point on a jar, given as it stands, to the rope beside it */
  const thread = ({ c, deg, k }, [x, y]) => { const p = go(go(c, deg, -y * k), deg + 90, x * k); const far = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]); return straight([p, middle.reduce((best, q) => (far(q) < far(best) ? q : best))]); };
  const first = chain.find(({ i }) => !i);
  return painted(
    [0, 0, WIDE, HIGH],
    `${wheel()}<path d='${chain.flatMap((one) => [[-9, -37], [-9, -33], [-7, 36], [-7, 40]].map((p) => thread(one, p))).join('')}' stroke-width='1.2'/>` +
      `<path d='${shapes([[inside, [...outside].reverse()]])}' fill='#000' stroke-width='1.2'/><path d='${inside.slice(1).map((p, i) => straight([p, outside[i]])).join('')}'/>` +
      chain.map(({ i, c, deg, k }) => `<use href='#${NAMES[(i + 12) % 6]}' transform='translate(${f(c[0])} ${f(c[1])})rotate(${f(deg + 90)})scale(${k.toFixed(2)})' font-size='${f(10 / k)}' fill='${grey(i < -1 ? 0.6 : 0)}'/>`).join('') +
      `${water(go(first.c, first.deg, 46 * SIZE), first.deg)}<path d='M0 0h${WIDE}v${HIGH}H0Z' fill='url(#n)' stroke='none'/>`,
    `<clipPath id='b'><path d='${BODY}'/></clipPath>` +
      `<linearGradient id='g'><stop stop-color='${grey(0.06)}'/><stop offset='.45' stop-color='${grey(0.12)}'/><stop offset='1' stop-color='${grey(0.42)}'/></linearGradient><linearGradient id='n' x2='0' y2='1'><stop offset='.6' stop-opacity='0'/><stop offset='1' stop-opacity='.4'/></linearGradient><linearGradient id='w' x2='0' y2='1'><stop stop-color='${grey(0.5)}'/><stop offset='1'/></linearGradient>` +
      DROPS.map((r, n) => `<path id='d${n}' transform='scale(${r})' d='M1.4-9C1.8-4 4.4-1 4.4 3A4.4 4.4 0 0 1-4.4 3C-4.4-1-.6-4 1.4-9Z'/>`).join('') +
      NAMES.map((id) => `<g id='${id}'>${jar(PAINTED[id])}</g>`).join(''),
  );
}
