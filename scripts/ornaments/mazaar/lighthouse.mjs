/**
 * A lighthouse in a rough sea that lies down towards the words. It is built like the lighthouse of
 * Alexandria, which still stood in Fatimid times: square below, then eight-sided, then an open lantern
 * with a dome. Its parts are those of the minarets of Cairo. The reader sees it from the water.
 */
import { f, svg } from '../tools.mjs';
import { arch, between, onward, round, seen, smooth, straight } from './pens.mjs';

const rad = (deg) => (deg * Math.PI) / 180;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Shapes laid one over the other: each hides what lies behind it. White is gold, black is nothing, grey a wash */
function easel(box) {
  const parts = [];
  const put = (extra) => (...d) => parts.push(`<path ${extra} d='${d.flat().join('')}'/>`);
  const grey = (alpha) => `#${Math.round(alpha * 255).toString(16).padStart(2, '0').repeat(3)}`;
  return {
    line: put("fill='none' stroke-width='1.25'"),
    fine: put("fill='none' stroke-width='.8'"),
    solid: put("fill='#000' stroke-width='1.25'"),
    hide: put("fill='#000' stroke='none'"),
    bead: put("fill='#fff' stroke='none'"),
    wash: (alpha, ...d) => put(`fill='${grey(alpha)}' stroke='none'`)(...d),
    put: (d) => parts.push(d),
    picture: (paints = '') => {
      const all = `x='${f(box[0])}' y='${f(box[1])}' width='${f(box[2])}' height='${f(box[3])}'`;
      return svg(box, `${paints}<mask id='m' maskUnits='userSpaceOnUse' ${all}><g stroke='#fff' stroke-linejoin='round' stroke-linecap='round'>${parts.join('')}</g></mask><rect ${all} mask='url(#m)'/>`);
    },
  };
}

/* ------------------------------------------------------------------ the tower */

const LAMP = 6.44; // its height over the water
/** `foot`: where its axis meets the water; `size`: pixels to one of its units; `merlons`: how many on each side of its two parapets */
function tower(art, { foot, size, merlons: [upper, lower] }) {
  const far = 15; // how many units away the reader is
  const see = (x, y, z) => [foot[0] + (size * x * far) / (z + far), foot[1] - (size * y * far) / (z + far)];
  /** The sides of a stage of n corners that face the reader, from left to right: at(u, y, out), u from 0 to 1 along it */
  const sides = (n, r, turn) =>
    Array.from({ length: n }, (_, i) => [i, i + 1].map((k) => [Math.cos(rad(turn + (360 * k) / n)), Math.sin(rad(turn + (360 * k) / n))]))
      .filter(([a, b]) => a[1] + b[1] < -0.15)
      .sort(([a, b], [c, d]) => a[0] + b[0] - c[0] - d[0])
      .map(([a, b]) => (u, y, out = 0) => see((r + out) * (a[0] + (b[0] - a[0]) * u), y, (r + out) * (a[1] + (b[1] - a[1]) * u)));
  const level = (stage, y, out = 0) => [stage[0](0, y, out), ...stage.map((side) => side(1, y, out))];
  const block = (stage, low, high, out = 0) => straight([...level(stage, low, out), ...level(stage, high, out).reverse()], true);
  const quad = (side, [a, b], [low, high]) => straight([side(a, low), side(b, low), side(b, high), side(a, high)], true);
  const niche = (side, w, sill, spring, point, u = 0.5) => arch((x, y) => side(u + (x * w) / 2, y), sill, spring, point);

  /** A cornice that steps out over a row of small arches, and stepped merlons on it */
  const crown = (stage, y, out, merlons, tall) => {
    const lip = y + out * 1.5;
    art.hide(straight([...level(stage, y), ...level(stage, lip, out).reverse()], true));
    for (const [k, side] of stage.entries()) {
      const count = Math.round(merlons[k] * 2.5);
      for (let i = 0; i < count; i++) {
        // each little arch leans out with the cornice
        art.fine(arch((x, up) => side((i + 0.5 + x * 0.4) / count, y + (lip - y) * up, out * up), 0, 0.35, 0.9));
      }
    }
    art.solid(block(stage, lip, lip + 0.1, out));
    const steps = [[-1, 0], [-1, 0.4], [-0.62, 0.4], [-0.62, 0.7], [-0.24, 0.7], [-0.24, 1], [0.24, 1], [0.24, 0.7], [0.62, 0.7], [0.62, 0.4], [1, 0.4], [1, 0]];
    for (const [k, side] of stage.entries())
      for (let i = 0; i < merlons[k]; i++) art.solid(straight(steps.map(([x, up]) => side((i + 0.5 + x * 0.44) / merlons[k], lip + 0.1 + up * tall, out)), true));
    art.line(straight(level(stage, lip + 0.1, out)));
  };

  // From the top down: the front of each lower stage hides the foot of the one above it
  const [deck, eaves] = [5.62, 7.05];
  const lantern = sides(8, 0.76, 22.5);
  // the dome, ribbed, a little pointed
  const lean = 0.2;
  const point = Math.acos(lean / (1 + lean));
  const shell = (t, deg) => {
    const r = 0.8 * ((1 + lean) * Math.cos(t * point) - lean);
    return see(r * Math.cos(rad(deg)), eaves + 0.26 + 0.07 * (1 - t) * Math.sin(rad(-deg)) + 0.88 * (1 + lean) * Math.sin(t * point), 0);
  };
  const rib = (deg) => between(0, 1, 6).map((t) => shell(t, deg));
  const edge = [...rib(-180), ...rib(0).reverse().slice(1)];
  art.solid(`${smooth(edge)}${onward(smooth(between(0, -180, 6).map((deg) => shell(0, deg))))}z`);
  art.wash(0.17, `${smooth(rib(-62))}${onward(smooth(rib(0).reverse()))}${onward(smooth(between(0, -62, 3).map((deg) => shell(0, deg))))}z`);
  for (const deg of [-152, -122, -92, -62, -32]) art.fine(smooth(rib(deg)));
  const tip = shell(1, 0);
  const above = (up) => [tip[0], tip[1] - size * up];
  art.solid(round(above(0.09), size * 0.095), round(above(0.27), size * 0.068), round(above(0.39), size * 0.042));
  art.line(straight([above(0.44), above(0.78)]));
  // the lantern: its lamp stands between columns and arches
  const lamp = see(0, LAMP, 0);
  art.hide(block(lantern, deck, eaves));
  art.wash(0.1, block(lantern, deck, eaves));
  art.bead(round(lamp, size * 0.1));
  for (let i = 0; i < 16; i++) art.fine(straight([mix(lamp, [lamp[0] + Math.cos(rad(i * 22.5)) * size, lamp[1] + Math.sin(rad(i * 22.5)) * size], 0.17), mix(lamp, [lamp[0] + Math.cos(rad(i * 22.5)) * size, lamp[1] + Math.sin(rad(i * 22.5)) * size], i % 2 ? 0.27 : 0.36)]));
  for (const side of lantern) {
    art.solid(quad(side, [0, 0.13], [deck, eaves]), quad(side, [0.87, 1], [deck, eaves]));
    const open = niche(side, 0.74, deck, eaves - 0.62, eaves - 0.12);
    art.hide(`${open}L${straight([side(1, deck), side(1, eaves), side(0, eaves), side(0, deck)]).slice(1)}z`);
    art.line(open);
    art.line(straight([side(0, deck), side(0, eaves)]), straight([side(1, deck), side(1, eaves)]));
  }
  art.solid(block(lantern, eaves, eaves + 0.12, 0.06), block(lantern, eaves + 0.12, eaves + 0.24, 0.13));

  // the eight-sided stage
  const eight = sides(8, 1.14, 3);
  const [low8, high8] = [3.1, 5.0];
  crown(eight, high8, 0.2, upper, 0.32);
  art.solid(block(eight, low8, high8));
  art.wash(0.16, quad(eight[eight.length - 1], [0, 1], [low8, high8]));
  for (const side of eight) {
    art.line(straight([side(0, low8), side(0, high8)]), niche(side, 0.62, 3.5, 4.2, 4.72));
    art.wash(0.2, `${niche(side, 0.4, 3.6, 4.2, 4.54)}z`);
    art.fine(`${niche(side, 0.4, 3.6, 4.2, 4.54)}z`, straight([side(0, high8 - 0.1), side(1, high8 - 0.1)]));
  }

  // the square stage: its foot is under water
  const square = sides(4, 1.86, 30);
  const [low4, high4] = [-0.8, 2.5];
  crown(square, high4, 0.24, lower, 0.4);
  art.solid(block(square, low4, high4));
  art.wash(0.16, quad(square[1], [0, 1], [low4, high4]));
  for (const [k, side] of square.entries()) {
    art.line(straight([side(1, low4), side(1, high4)]), niche(side, 0.44, low4, 1.02, 1.78));
    art.wash(0.2, `${niche(side, 0.33, low4, 1.02, 1.6)}z`);
    art.fine(niche(side, 0.33, low4, 1.02, 1.6), quad(side, [0.14, 0.86], [low4, 1.98]));
    // a band of roundels under the cornice, a line over and under it
    art.fine(straight([side(0, 2.1), side(1, 2.1)]), straight([side(0, 2.42), side(1, 2.42)]));
    const count = Math.round(lower[k] * 1.5);
    for (let i = 0; i < count; i++) art.fine(smooth(between(0, 330, 11).map((deg) => side((i + 0.5 + 0.36 * Math.cos(rad(deg))) / count, 2.26 + 0.105 * Math.sin(rad(deg)))), true));
  }
}

/* ------------------------------------------------------------------ the sea */

/** The curl of a wave, in parts of the wave's height, from its neck up, over and in */
const CURL = [[0, 0], [0.1, -0.2], [0.29, -0.35], [0.53, -0.35], [0.7, -0.2], [0.72, 0.02], [0.57, 0.17], [0.37, 0.13], [0.29, -0.03], [0.38, -0.16], [0.51, -0.12]];
/** Rows of waves from the left, calm at first and rough at the end. `level` is where a row lies, `length` and `height` grow along it */
function waves(art, { from, to, level, length, height, box }) {
  const row = [];
  for (let x = from; x < to; ) {
    const t = Math.max(0, (x - from) / (to - from));
    row.push([x, length(t), height(t)]);
    x += length(t);
  }
  const foot = box[1] + box[3] + 20;
  // from the right: every curl falls over the wave that comes after it
  for (const [x, w, h] of row.reverse()) {
    const at = (a, b) => [x + a * w, level - b * h];
    const back = [at(-0.16, 0), at(0.1, 0.03), at(0.38, 0.13), at(0.62, 0.34), at(0.78, 0.62)];
    const neck = back[4];
    const curl = CURL.map(([a, b]) => [neck[0] + a * h, neck[1] + b * h]);
    if (!seen([...back, ...curl], box, 40)) continue;
    // still water: a low swell
    if (h < 13) {
      const swell = smooth([at(0, 0), at(0.26, 0.14), at(0.52, 0.5), at(0.78, 0.14), at(1, 0)]);
      art.hide(`${swell}V${foot}H${f(x)}z`);
      art.fine(swell);
      continue;
    }
    const front = [[neck[0] + 0.13 * h, neck[1] + 0.05 * h], at(0.83, 0.4), at(0.88, 0.18), at(0.97, 0.05), at(1.06, 0.02)];
    art.hide(`${smooth(back)}${onward(smooth(front))}V${foot}H${f(back[0][0])}z`, `${smooth(curl.slice(0, 8))}z`);
    // the water drawn up into the curl, and over it
    for (const k of h > 48 ? [0.22, 0.42, 0.61, 0.8] : h > 26 ? [0.3, 0.62] : [0.5]) art.fine(smooth(back.map((p, i) => mix(p, front[4 - i], k))));
    if (h > 26) art.fine(smooth(CURL.slice(0, 7).map(([a, b]) => [neck[0] + (0.13 + a * 0.82) * h, neck[1] + (0.05 + b * 0.8) * h])));
    art.line(`${smooth([...back, ...curl.slice(1)])}`, smooth(front));
  }
}

/* ------------------------------------------------------------------ the picture */

export function lighthouse({ box, foot, size, merlons, beams, rows, horizon }) {
  const art = easel(box);
  const [x, y] = [foot[0], foot[1] - size * LAMP];
  // light grows thin on its way
  const light = `<radialGradient id='l' gradientUnits='userSpaceOnUse' cx='${f(x)}' cy='${f(y)}' r='${f(size * 13)}'><stop offset='.08' stop-color='#ddd'/><stop offset='.5' stop-color='#777'/><stop offset='1' stop-color='#000'/></radialGradient>`;
  for (const [angle, spread] of beams) {
    const end = (deg) => [x + size * 14 * Math.cos(rad(deg)), y + size * 14 * Math.sin(rad(deg))];
    const [a, b] = [end(angle - spread), end(angle + spread)];
    art.put(`<path d='${straight([a, [x, y], b])}' fill='url(#l)' fill-opacity='.17' stroke='none'/><path d='${straight([a, [x, y], b])}' fill='none' stroke='url(#l)' stroke-width='.9'/>`);
  }
  art.fine(straight([[horizon.from, horizon.level], [box[0] + box[2], horizon.level]]));
  const [far, ...near] = rows;
  waves(art, { ...far, box });
  tower(art, { foot, size, merlons });
  for (const row of near) waves(art, { ...row, box });
  return art.picture(light);
}
