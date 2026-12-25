/**
 * The medallions over the headings of a page (lib/looks.mjs: MEDALLIONS), as in the margins of illuminated Qur'an
 * manuscripts. Each stands around 0,0 in a box 120 by 206, with a finial above and below. Drawn once, in the gold of a light
 * ground: on a dark one styles/looks/grounds.css uses the same drawing as a mask over lighter gold.
 */
import { f, at, line, ngon, svg, gold, tint, beads, turned } from './tools.mjs';
import { weave } from './grounds.mjs';

/** Fine stems above and below, with a leaf bud and a bead: the finials of a marginal medallion */
const finials = (top, bottom) =>
  [1, -1]
    .map(
      (s) =>
        `<g transform='translate(0 ${f(s > 0 ? -top : bottom)})scale(1 ${s})'><path d='M0 0V-12M0-12C-5-17-4-23 0-28C4-23 5-17 0-12ZM0-28V-40' stroke-width='.9'/><circle cy='-43' r='1.5' fill='url(#g)' stroke='none'/><circle cx='-6' cy='-9' r='1.1' fill='url(#g)' stroke='none'/><circle cx='6' cy='-9' r='1.1' fill='url(#g)' stroke='none'/></g>`,
    )
    .join('');
const medal = ([top, bottom], body, defs = '') =>
  svg([-60, -103, 120, 206], `<defs>${gold('g', 'ivory')}${defs}</defs><g fill='none' stroke='url(#g)' stroke-width='1.3' stroke-linejoin='round' stroke-linecap='round'>${body}${finials(top, bottom)}</g>`);
/** Eight lobes around an eight-petalled flower */
function rosette() {
  const lobes = Array.from({ length: 8 }, (_, i) => {
    const [a, b] = [at(39, i * 45 - 22.5), at(39, i * 45 + 22.5)];
    return `${i ? '' : `M${f(a[0])} ${f(a[1])}`}A17.5 17.5 0 0 1 ${f(b[0])} ${f(b[1])}`;
  }).join('');
  return medal(
    [46.5, 46.5],
    `<path d='${lobes}Z' ${tint('ivory')}/><circle r='34' stroke-width='.8'/>${beads(29.5, 32, 2.3)}<circle r='25'/>${turned(8, 'p')}<circle r='4.5' fill='url(#g)' stroke='none'/>`,
    `<path id='p' d='M0-7C-6-12-6-18 0-23C6-18 6-12 0-7Z' stroke-width='1'/>`,
  );
}
/** An almond, with a small tree of leaves inside */
function almond() {
  const almond = (h, w) => {
    const [a, b, c] = [f(w * 0.5), f(h * 0.7), f(h * 0.36)];
    return `M0 ${-h}C${a}-${b} ${w}-${c} ${w} 0C${w} ${c} ${a} ${b} 0 ${h}C-${a} ${b}-${w} ${c}-${w} 0C-${w}-${c}-${a}-${b} 0 ${-h}Z`;
  };
  const leaf = 'M0 0C1-9 8-15 19-17C18-6 11 2 0 0Z';
  const pair = (y, k) => `<g transform='translate(0 ${y})scale(${k})'><path d='${leaf}'/><path d='${leaf}' transform='scale(-1 1)'/></g>`;
  return medal(
    [56, 56],
    `<path d='${almond(56, 34)}' ${tint('ivory')}/><path d='${almond(48.5, 28.5)}' stroke-width='.8'/><g stroke-width='1' ${tint('ivory', 0.24)}><path d='M0 37V-16' fill='none'/>${pair(29, 0.78)}${pair(13, 1.05)}${pair(-3, 0.8)}<path d='M0-15C-6-21-5-29 0-37C5-29 6-21 0-15Z'/></g>`,
  );
}
/** A palmette: a leaf between two pairs of half-palmettes, tied over two scrolls */
function palmette() {
  const inner = 'M0 10C9 2 13-9 13-21C13-32 23-38 30-32C36-26 31-18 25-21C29-10 20 8 0 17';
  const outer = 'M0 20C14 16 25 7 30-4C34-12 44-13 47-6C49 0 44 5 39 2C38 14 22 25 0 28';
  const scroll = 'M4 33C12 32 16 37 22 39C29 41 33 34 28 31C25 29 22 33 25 35';
  return medal(
    [48, 40],
    `<g ${tint('ivory', 0.18)}>${[1, -1].map((s) => `<g transform='scale(${s} 1)'><path d='${inner}'/><path d='${outer}'/><path d='${scroll}' fill='none'/></g>`).join('')}<path d='M0 12C-12-4-11-30 0-48C11-30 12-4 0 12Z'/></g>` +
      `<path d='M0 8V-32M0-2C4-8 6-14 6-21M0-2C-4-8-6-14-6-21' stroke-width='.8'/><path d='M-5 29.5H5M-5 33H5M0 33V40' stroke-width='1.1'/>`,
  );
}
/** Two squares laid across each other in a ring of beads */
function squares() {
  const squares = [0, 45].map((t) => line(ngon(4, 36, t), true)).join('');
  const inner = [0, 45].map((t) => line(ngon(4, 30.5, t), true)).join('');
  return medal(
    [50, 50],
    `<circle r='50'/>${beads(45, 48, 2.3)}<circle r='40.5' stroke-width='.8' ${tint('ivory')}/><path d='${squares}'/><path d='${inner}' stroke-width='.8'/>${turned(8, 'k', 22.5)}<circle r='9.5' stroke-width='.9'/>${beads(5.6, 10, 1.8)}<circle r='2' fill='url(#g)' stroke='none'/>`,
    `<path id='k' d='M0-11L4-15.5L0-20.5L-4-15.5Z' stroke-width='.8'/>`,
  );
}
/** A drop, point upwards, filled with curled wire */
function drop() {
  const drop = (k, y = 0) => `M0 ${f(-56 * k + y)}C${f(6 * k)} ${f(-34 * k + y)} ${f(36 * k)} ${f(-18 * k + y)} ${f(36 * k)} ${f(12 * k + y)}A${f(36 * k)} ${f(36 * k)} 0 0 1 ${f(-36 * k)} ${f(12 * k + y)}C${f(-36 * k)} ${f(-18 * k + y)} ${f(-6 * k)} ${f(-34 * k + y)} 0 ${f(-56 * k + y)}Z`;
  return medal(
    [52, 52],
    `<g transform='translate(0 4)'><path d='${drop(1)}' ${tint('ivory')}/><path d='${drop(0.86, 1.6)}' stroke-width='.8'/><g transform='translate(0 13)' stroke-width='1'>${beads(17, 24, 2)}${turned(8, 'w')}<circle r='3' fill='url(#g)' stroke='none'/></g><path d='M0-8V-26M0-14C4-18 5-22 4-27M0-14C-4-18-5-22-4-27' stroke-width='.8'/></g>`,
    `<g id='w'><path d='M0-4C-3-7-3-11 0-14C3-11 3-7 0-4Z'/><path d='M0-20C4-19 6.500-21.500 5-24C4-25.600 1.600-25 2.400-23M0-20C-4-19-6.500-21.500-5-24C-4-25.600-1.600-25-2.400-23' stroke-width='.8'/></g>`,
  );
}

/** A strap that goes round three times in four loops and closes on itself. It meets itself at every eighth of a turn but the
 *  third, over at one and under at the next */
function knot() {
  const eighth = Math.PI / 4;
  const turn = (k) => ({
    curve: (t) => at(27 + 14.5 * Math.cos((4 * t) / 3), (t * 180) / Math.PI - 90),
    from: eighth * (8 * k + 0.5) - 0.01,
    to: eighth * (8 * k + 8.5) + 0.01,
    parts: 11,
    under: (t) => Math.round(t / eighth) % 3 === 2 && Math.abs(t / eighth - Math.round(t / eighth)) < 0.27,
  });
  return medal(
    [46, 46],
    `<circle r='41' stroke='none' ${tint('ivory', 0.1)}/><path d='${weave([0, 1, 2].map(turn), 6.2, 1.5)}'/>${turned(4, 'l', 45)}${beads(5.4, 8, 1.8)}<circle r='1.8' fill='url(#g)' stroke='none'/>`,
    `<path id='l' d='M0-40C-3.500-44-3-48 0-53C3-48 3.500-44 0-40Z' stroke-width='.9' ${tint('ivory', 0.24)}/>`,
  );
}
/** A niche with a fluted hood */
function niche() {
  const y = -4;
  const [r, keel] = [26, 40.7];
  const reach = (d, k = 1) => (r * k) / Math.cos((Math.max(0, keel - Math.abs(d)) * Math.PI) / 180);
  const p = (q, d) => at(q, d - 90, 0, y).map(f).join(' ');
  const arch = (k, foot) => `M${f(-r * k)} ${foot}V${y}A${f(r * k)} ${f(r * k)} 0 0 1 ${p(r * k, -keel)}L${p(reach(0, k), 0)}L${p(r * k, keel)}A${f(r * k)} ${f(r * k)} 0 0 1 ${f(r * k)} ${y}V${foot}`;
  const half = 90 / 7;
  const flutes = Array.from({ length: 7 }, (_, i) => {
    const d = (i - 3) * 2 * half;
    const q = Math.min(reach(d - half + 1), reach(d + half - 1)) - 7.5;
    const end = f(((half - 1) * Math.PI * q) / 180);
    return `<path d='M${p(7, d - half + 1)}L${p(q, d - half + 1)}A${end} ${end} 0 0 1 ${p(q, d + half - 1)}L${p(7, d + half - 1)}' stroke-width='.9'/>`;
  }).join('');
  const leaf = 'M0 0C1-6 6-10 13-11C12-4 7 1 0 0Z';
  const turnedLeaves = [[38, 1.05], [28, 0.95], [19, 0.7]].map(([v, k]) => [1, -1].map((s) => `<path d='${leaf}' transform='translate(0 ${v})scale(${s * k} ${k})'/>`).join('')).join('');
  return medal(
    [42, 48],
    `<path d='${arch(1.15, 42)}'/><path d='${arch(1, 42)}Z' stroke-width='.8' ${tint('ivory')}/>${flutes}<path d='M-6-4A6 6 0 0 1 6-4ZM-26 0H26' stroke-width='.9'/>` +
      `<path d='M0 42V13M0 12C-3.500 8-3 5 0 1.500C3 5 3.500 8 0 12Z' stroke-width='.9'/><g stroke-width='.9' ${tint('ivory', 0.24)}>${turnedLeaves}</g><path d='M-33 42H33M-36 48H36'/>`,
  );
}
/** A small sun: sixteen rays around a flower */
function sun() {
  return medal(
    [49, 49],
    `<circle r='25' ${tint('ivory')}/><circle r='21.500' stroke-width='.8'/>${beads(17.5, 24, 2.1)}${turned(8, 'p')}<circle r='2.400' fill='url(#g)' stroke='none'/>${turned(8, 'q')}${turned(8, 'r', 22.5)}${turned(16, 'b', 11.25)}`,
    `<path id='p' d='M0-4C-3-7.500-3-10.500 0-14C3-10.500 3-7.500 0-4Z' stroke-width='.9'/><path id='q' d='M0-28C-4.500-34-4-40 0-48C4-40 4.500-34 0-28Z' ${tint('ivory', 0.24)}/><path id='r' d='M0-28C-3.500-32-3-36 0-40.500C3-36 3.500-32 0-28Z' stroke-width='.9'/><circle id='b' cy='-29.500' r='1.100' fill='url(#g)' stroke='none'/>`,
  );
}
/** A pomegranate, opened so that its seeds show */
function pomegranate() {
  const seeds = [[-14, 0], [-7, -3], [-7, 3.5], [0, -6.5], [0, 0], [0, 6.5], [7, -3.5], [7, 3], [14, 0]].map(([y, x]) => `<ellipse cx='${x}' cy='${y}' rx='2.300' ry='3'/>`).join('');
  const side = `<path d='M9-25C22-14 26-2 24 8C22 20 14 28 5 32' stroke-width='.8'/><path d='M0 37C6 31 13 33 22 31C28 29.500 32 25 38 26C35 34 27 41 17 42C9 42.500 4 41 0 37Z' ${tint('ivory', 0.24)}/><path d='M8 37.500C16 38 24 35 30 30.500' stroke-width='.8'/>`;
  return medal(
    [50, 42],
    `<path d='M-6-27C-27-26-38-12-38 4C-38 22-22 34 0 36C22 34 38 22 38 4C38-12 27-26 6-27' ${tint('ivory')}/>` +
      `<path d='M-6-27C-7-33-11-38-16-42C-10-42-6-41-4-38C-3-42-2-46 0-50C2-46 3-42 4-38C6-41 10-42 16-42C11-38 7-33 6-27C2-25.500-2-25.500-6-27Z' ${tint('ivory', 0.2)}/>` +
      `<path d='M0-20C11-13 15-4 15 4C15 13 9 21 0 27C-9 21-15 13-15 4C-15-4-11-13 0-20Z'/><g transform='translate(0 4)' stroke-width='.9' ${tint('ivory', 0.3)}>${seeds}</g>` +
      [1, -1].map((s) => `<g transform='scale(${s} 1)'>${side}</g>`).join(''),
  );
}

export const files = Object.fromEntries([rosette, almond, palmette, squares, drop, knot, niche, sun, pomegranate].map((draw) => [`medal-${draw.name}`, draw()]));
