/**
 * Lustre pottery: the near side of a great bowl seen from above. Its bands are painted as the potters of
 * Fustat did it, by turns in gold on the white glaze and in white on gold. Only the left half is drawn,
 * which is more than ever shows.
 */
import { clamp, ease, steps, go, trace, pointAt, ribbon, taper, flow, shapes } from './curves.mjs';
import { halfPalmette, outline, curved } from './leaf.mjs';
import { grey, painted, laid, ring, dot, wrapped, around } from './paint.mjs';

const HALF = 90;
const flip = (line) => line.map(([x, y]) => [-x, y]);

/** One wave of the great scroll, laid around the dish: its stem, and a half-palmette in each of its two bends.
 *  `plan` is the leaf as it is first sketched: its bend, and one line behind all its lobes */
export function wave() {
  const [n, r, high] = [10, 462, 122];
  const long = (2 * Math.PI * r) / n;
  const lay = wrapped(r);
  const rib = trace([[18, -31], [52, -10], [96, 14], [146, 23], [196, 11], [236, -14], [258, -42]], 2);
  const back = (s) => { const { p } = pointAt(rib, clamp(s)); return 1 + (p[1] + 40) * ease(-0.02, 0.2, s) * (1 - ease(0.74, 1.02, s)); };
  const leaf = halfPalmette(rib, { lobes: 5, back, side: -1, from: 0.12, to: 0.82, crowd: 1.1, lean: [-6, 56], sweep: 0.2 });
  const stem = steps(100, 0, long).map((x) => [x, -34 * Math.cos((2 * Math.PI * x) / long)]);
  const leaves = [(l) => lay(l), (l) => lay(l.map(([x, y]) => [x + long / 2, -y]))].map((at) => ({ edge: outline(rib, leaf).map(at), veins: leaf.veins.slice(1).map(at), plan: [rib, steps(40, 0.04).map((s) => pointAt(rib, s, back(s)).p)].map(at) }));
  return { n, r, high, stem: lay(stem), leaves };
}
/** The great scroll, all of it left bare on gold */
function scroll() {
  const { n, r, high, stem, leaves } = wave();
  const drawn = leaves.map(({ edge, veins }) => `<path d='${shapes([edge])}' fill='#000' stroke-width='1.3'/><path d='${shapes(veins.map((v) => taper(v, [1.4, 0.4])))}' fill='${grey(0.8)}' stroke='none'/>`).join('');
  return ring(r, high, 0.24) + around('s', n, `<path d='${shapes([ribbon(stem, 6)])}' fill='#000' stroke-width='1'/>${drawn}`, HALF);
}

/** Two strands that cross over and under, a dot in every eye */
const EYES = 32;
export function crossing() {
  const [n, r] = [EYES, 375];
  const lay = wrapped(r);
  const eye = (Math.PI * r) / n; // from one crossing to the next
  const strand = (sign, from) => laid(lay(steps(24, from, from + eye).map((x) => [x, sign * 8.4 * Math.sin((Math.PI * x) / eye)])), 6.4, 0.3);
  return strand(-1, -eye / 2) + strand(1, -eye / 2) + strand(1, eye / 2) + strand(-1, eye / 2) + [0.5, 1.5].map((k) => dot(lay([[k * eye, 0]])[0], 2.1, 1)).join('');
}
const plait = () => around('c', EYES, crossing(), HALF);

/** The well of the bowl: broad petals that touch, a palmette in each; between their tips a second row */
export function petal() {
  const lay = (line) => line.map(([x, y]) => [-y, x]); // drawn standing up, with the middle of the bowl below
  const side = (k, inset) => trace([[0, 345 - inset * 1.7], [13, 324 - inset * 1.2], [50 * k, 284], [72 * k, 232], [61 * k, 178], [38 * k, 130 + inset * 0.6]], 3);
  const edge = (inset) => { const right = side(1 - inset / 72, inset); return [right, flip([...right].reverse())]; };
  const rib = trace([[2, 152], [4, 190], [9, 232], [8, 272], [0, 314]], 2);
  const leaf = halfPalmette(rib, { lobes: 6, back: (s) => 1 + 47 * Math.sin(Math.PI * clamp(s) ** 0.86) ** 0.9, side: -1, from: 0.05, to: 0.82, crowd: 1.1, lean: [-24, 50], sweep: 0.2 });
  const both = [outline(rib, leaf), outline(rib, leaf).map(flip)].map((o) => o.map(lay));
  const veins = leaf.veins.slice(1).flatMap((v) => [v, flip(v)]).map((v) => taper(lay(v), [1.2, 0.35]));
  const bud = [curved(16, [0, 325], [11, 312], [10, 303], [0, 294]), curved(16, [0, 294], [-10, 303], [-11, 312], [0, 325])].map(lay);
  return {
    behind: `<path d='${shapes([edge(0).map(lay)])}' fill='${grey(0.12)}' stroke-width='1.2'/><path d='${flow(edge(9).map(lay))}' stroke-width='.8'/><path d='${shapes([bud])}' fill='${grey(0.55)}' stroke='none'/>${dot([-287, 0], 2.6, 1)}`,
    front:
      `<path d='${shapes([edge(0).map(lay)])}' fill='${grey(0.28)}' stroke-width='1.6'/><path d='${flow(edge(6).map(lay))}' stroke-width='.8'/>` +
      `<path d='${shapes(both)}' fill='#000' stroke-width='1.1'/><path d='${shapes(veins)}' fill='${grey(0.8)}' stroke='none'/>`,
  };
}
function petals() {
  const { behind, front } = petal();
  return `<g transform='rotate(18)'>${around('d', 10, behind, HALF)}</g>` + around('t', 10, front, HALF);
}

export function bowl() {
  const lip = around('l', 100, `<path d='M-588-16.5A16.5 16.5 0 0 1-588 16.5Z' fill='${grey(0.5)}' stroke='none'/>${dot([-581, 0], 3, 0)}`, HALF);
  const pearls = around('p', 100, dot([-540, 0], 7.4, 0) + dot([-540, 0], 2.6, 1) + dot(go([0, 0], 181.8, 545), 1.7, 0) + dot(go([0, 0], 181.8, 535), 1.7, 0), HALF);
  return painted(
    [-600, -600, 600, 1200],
    ring(597, 2.6) + ring(590.5, 0.9) + lip + ring(559, 0.9) + ring(554, 1.6) + ring(540, 22, 0.36) + pearls + ring(526, 1.6) + scroll() + ring(398, 1.6) + ring(393, 0.9) + plait() +
      ring(357, 0.9) + ring(352, 1.6) + petals() + ring(122, 1.6) + ring(117, 0.9) + ring(104, 16, 0.3) + ring(92, 1.2),
  );
}
