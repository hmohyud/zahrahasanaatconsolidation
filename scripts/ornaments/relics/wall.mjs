/**
 * A wall with stepped merlons that comes down like a stair: every step is four fifths of the one before
 * it, from the window's edge until it has gone down into the line it stands on, under the words. The
 * large steps have a medallion each, under a row of blind arches. The wall is drawn as a solid body, seen
 * a little from the left and from above; of its stones only some are drawn.
 */
import { f, at, chords, line, svg } from '../tools.mjs';
import { ease, flow, range } from './tools.mjs';

const [W, H] = [1440, 520];
const GROUND = H - 1;
const SHRINK = 0.8;
const STEPS = 18;
const LEAN = [-0.085, -0.1]; // how far the back of the wall stands from its front, for a step 1 wide
const COURSE = 15; // the height of a row of stones, which are 46 long

const wide = (k) => 176 * SHRINK ** k;
const left = (k) => W + 4 - (176 * (1 - SHRINK ** (k + 1))) / (1 - SHRINK);
const top = (k) => GROUND - 296 * SHRINK ** k;

/** The outline of a merlon, from its left foot over the top to its right foot; `d` draws it that far inside */
function merlon(x, y, w, h, tiers, d = 0) {
  const [a, b] = [w / 2 / (tiers + 0.4), h / tiers];
  const half = Array.from({ length: tiers }, (_, i) => [[x - w / 2 + a * i + d, y - b * i + (i ? d : -d)], [x - w / 2 + a * i + d, y - b * (i + 1) + d]]).flat();
  return [...half, ...[...half].reverse().map(([p, q]) => [2 * x - p, q])];
}
/** The faces between a front and its back: those that look up, those that look left */
function sides(front, [dx, dy]) {
  const [up, off] = [[], []];
  const to = ([x, y]) => [x + dx, y + dy];
  for (let i = 1; i < front.length; i++) {
    const [a, b] = [front[i - 1], front[i]];
    if (a[1] !== b[1]) {
      if (b[1] < a[1]) off.push([a, b, to(b), to(a)]);
      continue;
    }
    // a tread; on the far side of the merlon the step above it hides its inner end
    const w = b[0] - a[0];
    const far = i > 1 && front[i - 2][1] < a[1];
    up.push(!far ? [a, b, to(b), to(a)] : w > -dx ? [a, b, to(b), [a[0], a[1] + dy]] : [a, b, [a[0], a[1] + (dy * w) / -dx]]);
  }
  return [up, off];
}
const poly = (list) => list.map((p) => line(p, true)).join('');
const ring = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0${f(-2 * r)} 0`;
const spun = (n, one) => Array.from({ length: n }, (_, i) => one((360 * i) / n)).join('');
/** A small blind arch with a keel, w wide and h tall, standing on x, y */
const arch = (x, y, w, h) => {
  const [a, r] = [w / 2, w * 0.62];
  return `M${f(x - a)} ${f(y)}v${f(r - h)}c0${f(-r * 0.62)} ${f(a * 0.55)}${f(-r * 0.8)} ${f(a)}${f(-r)}c${f(a * 0.45)} ${f(r * 0.2)} ${f(a)} ${f(r * 0.38)} ${f(a)} ${f(r)}v${f(h - r)}`;
};

/** What the medallions hold, no two alike: each a drawing around 0,0 inside a circle of radius r */
const inlays = [
  // sixteen petals around a star of straps
  (r) => spun(16, (d) => line([at(r * 0.45, d), at(r * 0.62, d - 8.6), at(r * 0.88, d - 7.4), at(r, d), at(r * 0.88, d + 7.4), at(r * 0.62, d + 8.6)], true)) + chords(16, 6, r * 0.45),
  // a line that winds three times round and crosses itself
  (r) => flow([range(220).map((t) => at(r * (0.68 + 0.3 * Math.cos(t * 16 * Math.PI)), t * 1080))], 0.15) + chords(8, 3, r * 0.36, 22.5),
  // a whorl
  (r) =>
    spun(14, (d) => {
      const p = [at(r * 0.2, d), at(r * 0.5, d + 6), at(r * 0.8, d + 30), at(r, d + 62)].map((q) => q.map(f).join(' '));
      return `M${p[0]}C${p.slice(1).join(' ')}`;
    }) + ring(0, 0, r * 0.2),
  // two squares laid across each other
  (r) => chords(8, 2, r) + chords(8, 3, r * 0.54, 22.5),
  // eight petals
  (r) =>
    spun(8, (d) => {
      const [a, b, c, e] = [at(r * 0.22, d), at(r * 0.6, d - 26), at(r * 0.6, d + 26), at(r, d)].map((q) => q.map(f).join(' '));
      return `M${a}Q${b} ${e}Q${c} ${a}`;
    }),
  (r) => chords(8, 3, r),
];
const BEADS = [40, 36, 32, 28, 24, 20];

/** The stones: whole rows at the foot of the wall, fewer and fewer above, none around the medallions */
function stones() {
  const under = (x) => {
    const k = range(STEPS - 1, 0, STEPS - 1).find((i) => x >= left(i)) ?? STEPS;
    return top(k) + wide(k) * 0.27;
  };
  const clear = (x0, x1, y) =>
    y - COURSE > Math.max(under(x0), under(x1)) + 4 &&
    range(5, 0, 5).every((k) => {
      const [mx, my] = [left(k) + wide(k) * 0.53, top(k) + wide(k) * 0.67];
      return Math.hypot(mx - Math.min(x1, Math.max(x0, mx)), my - Math.min(y, Math.max(y - COURSE, my))) > wide(k) * 0.33 + 7;
    });
  const rows = [1, 0.92, 0.72, 0.5, 0.3, 0.16, 0.08].map((share, row) => {
    const y = GROUND - row * COURSE;
    let [d, end] = ['', 0]; // end: where the last stone drawn in this row ends
    for (let i = 17; i > 0; i--) {
      const x = W + 10 - 46 * i - (row % 2 ? 23 : 0);
      const luck = Math.abs(Math.sin(row * 12.9898 + (i - 1) * 78.233) * 43758.5453) % 1;
      if (luck > share || !clear(x, x + 46, y)) continue;
      d += x === end ? `m0-${COURSE}h46v${COURSE}` : `M${x} ${y}v-${COURSE}h46v${COURSE}`;
      end = x + 46;
    }
    return `<path d='${d}' stroke-opacity='${f(0.8 - row * 0.1)}'/>`;
  });
  return `<g stroke-width='.7'>${rows.join('')}</g>`;
}
/** What is cut through a merlon: a lozenge with hollow sides, its edge drawn twice */
const pierced = (x, y, a, b) => `M${f(x - a)} ${f(y)}Q${f(x - a * 0.2)} ${f(y - b * 0.2)} ${f(x)} ${f(y - b)}Q${f(x + a * 0.2)} ${f(y - b * 0.2)} ${f(x + a)} ${f(y)}Q${f(x + a * 0.2)} ${f(y + b * 0.2)} ${f(x)} ${f(y + b)}Q${f(x - a * 0.2)} ${f(y + b * 0.2)} ${f(x - a)} ${f(y)}z`;

export function wall() {
  const [up, off] = [[], []];
  let [fine, open, medals] = ['', '', ''];
  const outline = ['', '', '']; // thinner as the steps grow small
  for (let k = 0; k < STEPS; k++) {
    const [w, x0, y] = [wide(k), left(k), top(k)];
    const [x1, c] = [x0 + w, x0 + w * 0.53];
    const size = [c, y, w * 0.74, w * 0.72, k < 9 ? 5 : k < 12 ? 3 : 2];
    const m = merlon(...size);
    const foot = k < STEPS - 1 ? top(k + 1) : GROUND;
    outline[k < 8 ? 0 : k < 12 ? 1 : 2] += `${line(m)}M${f(x1)} ${f(y)}H${f(x0)}V${f(foot)}`;
    if (k < 12) {
      // the faces one sees of the merlon, of the walk on both sides of it, and of the step's end
      const [dx, dy] = LEAN.map((v) => v * w);
      const [a, b] = sides(m, [dx, dy]);
      const [m0, m1, low] = [m[0][0], m[m.length - 1][0], foot + dy * SHRINK];
      up.push(...a, [[x0, y], [m0, y], [m0 + dx, y + dy], [x0 + dx, y + dy]], [[m1, y], [x1, y], [x1 + (k ? 0 : dx), y + dy], [m1, y + dy]]);
      off.push(...b, [[x0, foot], [x0, y], [x0 + dx, y + dy], [x0 + dx, low], [x0 + dx * SHRINK, low]]);
    }
    if (k < 7) fine += line(merlon(...size, w * 0.04));
    if (k < 8) fine += `M${f(x1)} ${f(y + w * 0.05)}H${f(x0)}M${f(x1)} ${f(y + w * 0.24)}H${f(x0)}`;
    if (k < 6) {
      const [py, rx, ry] = [y - w * 0.24, w * 0.085, w * 0.13];
      open += pierced(c, py, rx, ry);
      fine += pierced(c, py, rx * 1.45, ry * 1.4);
      const n = 9;
      fine += Array.from({ length: n }, (_, i) => arch(x0 + (w * (i + 0.5)) / n, y + w * 0.24, (w / n) * 0.74, w * 0.155)).join('');
      const [my, r] = [y + w * 0.67, w * 0.33];
      outline[0] += ring(c, my, r);
      fine += ring(c, my, r * 0.93) + ring(c, my, r * 0.78);
      medals += `<g transform='translate(${f(c)} ${f(my)})'><path d='${inlays[k](r * 0.74)}'/><circle r='${f(r * 0.855)}' stroke-width='${f(1.4 + r * 0.035)}' stroke-linecap='round' stroke-dasharray='0 ${((2 * Math.PI * r * 0.855) / BEADS[k]).toFixed(3)}'/></g>`;
    }
  }
  return svg(
    [0, 0, W, H],
    `<defs><linearGradient id='w' gradientUnits='userSpaceOnUse' x1='0' y1='0' x2='700' y2='0'><stop stop-opacity='.1'/><stop offset='1'/></linearGradient></defs>` +
      `<g fill='none' stroke='#000' stroke-width='1' stroke-linejoin='round'>${stones()}<path d='${poly(off)}' fill='#000' fill-opacity='.2'/><path d='${poly(up)}' fill='#000' fill-opacity='.07'/>` +
      `${outline.map((d, i) => `<path d='${d}' stroke-width='${[1.3, 1, 0.75][i]}'/>`).join('')}<path d='${fine}' stroke-width='.7'/><path d='${open}' fill='#000' fill-opacity='.3' stroke-width='.9'/><g stroke-width='.85'>${medals}</g><path d='M0 ${GROUND}H${W}' stroke='url(#w)' stroke-width='1.3'/></g>`,
  );
}
