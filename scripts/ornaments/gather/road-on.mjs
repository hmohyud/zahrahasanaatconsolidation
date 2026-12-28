/**
 * The road that a record becomes. On the page of Humrahe Khair the thread of the timeline ("A record of dialogue and
 * shared service") does not fade under its last date: it runs on past what the gatherings have made possible, parts
 * into the two edges of a road, crosses the edge between the two sections and is the caravan road of "The path ahead".
 *
 * One drawing seen through two openings, so the two always meet: `gather-road-join` is what lies above the edge between the
 * sections (0), on ivory; `gather-road-on` what lies below it, on the dark. x 0 is the thread. The measure is a window 1440 wide.
 * `gather-road-on-tall` is for narrower windows, where the words beside it are longer: the same road with two halts more.
 * `gather-road-hills` stand on the window's right edge, wherever that is.
 */
import { f, svg, GOLD } from '../tools.mjs';
import { apart, sheen, through, relax, beside, along, parts, outside, path, dots, put } from './lines.mjs';
import { HALTS, hills, range, orchard } from './road.mjs';

const LEFT = -4;            // the drawing begins a little to the left of the thread
const WIDE = 712;
const ABOVE = 118;          // how far it reaches up into the section above
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** From the thread to the gate of the town: this part is the same in both. Straight for as long as the thread is laid over it */
const bend = ([a, b, c, d], n = 60) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n; const q = 1 - t; return [0, 1].map((k) => q ** 3 * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t ** 3 * d[k]); });
const START = [
  ...Array.from({ length: 9 }, (_, i) => [0.5, -118 + i * 3]),
  ...bend([[0.5, -94], [0.5, -42], [50, -8], [116, 32]]),
  ...bend([[116, 32], [186, 74], [290, 92], [391, 146]]),
];

const SHORT = {
  high: 1186,
  halts: [['town', [512, 206], 0], ['well', [262, 452], 0], ['octagon', [424, 662], -5], ['garden', [246, 884], 0], ['inn', [470, 1082], 27]],
  way: [[330, 352], 0, [316, 562], 0, [372, 792], 0, [318, 1002], 0],
  orchards: [[[506, 452], [88, 54], -20], [[400, 916], [66, 50], 0]],
  paths: [
    [[720, 330], [650, 372], [566, 352], 'town'], [[720, 590], [640, 600], [560, 640], 'octagon'], [[720, 968], [650, 978], [590, 1040], 'inn'],
    [[150, 300], [230, 330], [330, 262], 'town'], [[150, 700], [230, 660], [310, 700], 'octagon'],
  ],
};
const TALL = {
  high: 1720,
  halts: [['town', [512, 206], 0], ['well', [262, 452], 0], ['octagon', [424, 662], -5], ['garden', [246, 884], 0], ['star', [440, 1090], 6], ['well', [262, 1310], 0], ['inn', [452, 1560], 27]],
  way: [[330, 352], 0, [316, 562], 0, [372, 792], 0, [330, 1000], 0, [370, 1220], 0, [306, 1440], 0],
  orchards: [[[506, 452], [88, 54], -20], [[420, 880], [70, 50], 0], [[470, 1310], [84, 56], 20]],
  paths: [[[720, 330], [650, 372], [566, 352], 'town'], [[720, 590], [640, 600], [560, 640], 'octagon'], [[720, 1010], [640, 1010], [560, 1050], 'star'], [[720, 1450], [650, 1460], [580, 1510], 'inn'], [[150, 300], [230, 330], [330, 262], 'town'], [[150, 1130], [240, 1150], [330, 1090], 'star']],
};

function drawn(ground, { high, halts, way, orchards, paths }) {
  const above = ground === 'ivory';
  const wash = `fill='${GOLD[ground][1]}' fill-opacity='.1'`;
  const rounds = halts.map(([kind, c]) => [...c, HALTS[kind].r]);
  const inner = halts.slice(1).flatMap(([, c], i) => [way[2 * i], c]);
  const great = [...START, ...through([START[START.length - 1], halts[0][1]]).slice(1), ...relax(through([halts[0][1], ...inner]), 260).slice(1)];
  let run = 0;
  const far = great.map((p, i) => (run += i ? apart(p, great[i - 1]) : 0));
  const total = far[far.length - 1];
  const wide = (s) => ease(26, 205, s);           // the thread opens into a road
  const free = outside(rounds);
  const town = halts[0][1];
  const gates = [0, 1].map((k) => {
    const near = great.map((p) => apart(p, town) < 134);
    const p = great[k ? near.lastIndexOf(true) : near.indexOf(true)];
    return (Math.atan2(p[1] - town[1], p[0] - town[0]) * 180) / Math.PI;
  });
  const at = (t) => far[Math.round(t * (great.length - 1))];
  const shown = ([, y]) => (above ? y < 6 : y > -6);
  const edges = (d) => [d, -d].flatMap((s) => parts(beside(great, (t) => s * wide(at(t))), (p) => free(p) && shown(p))).map((r) => path(r, 5)).join('');
  // the caravans: a large bead, and some small ones after it. They set out one by one where the thread opens
  const caravans = along(great, 11, 78).map((p, i) => [p, i % 11, 78 + i * 11]).filter(([p, i]) => free(p) && i < 8 && shown(p));
  const bead = (big) => {
    const by = new Map();
    for (const [p, i, s] of caravans) if (!i === big) { const w = f((big ? 6 : 3) * (0.4 + 0.6 * wide(s))); by.set(w, [...(by.get(w) || []), p]); }
    return [...by].map(([w, l]) => `<path d='${dots(l)}' stroke-width='${w}'/>`).join('');
  };
  const body = `<path d='${edges(13)}' stroke-width='1.4'/><path d='${edges(9.5)}' stroke-width='.7'/>${bead(false)}${bead(true)}`;
  const box = above ? [LEFT, -ABOVE, WIDE, ABOVE] : [LEFT, 0, WIDE, high];
  const group = (inside) => `<g fill='none' stroke='url(#g)' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'>${inside}</g>`;
  if (above) return svg(box, `<defs>${sheen('g', ground, [LEFT, -ABOVE, 260, ABOVE])}</defs>${group(body)}`);
  const field = (p) => rounds.every((c) => apart(p, c) > c[2] + 12) && great.every((q) => apart(p, q) > 27);
  const aside = paths.map((l) => { const to = halts.find(([k]) => k === l[l.length - 1])[1]; return relax(through([...l.slice(0, -1), to]), 200); });
  // the small paths dissolve at both sides
  return svg(
    box,
    `<defs>${sheen('g', ground, box)}<linearGradient id='f'><stop offset='${f((170 / WIDE) * 100)}%'/><stop offset='.4' stop-color='#fff'/><stop offset='.8' stop-color='#fff'/><stop offset='1'/></linearGradient><mask id='m' maskUnits='userSpaceOnUse' x='${LEFT}' y='0' width='${WIDE}' height='${high}'><path d='M${LEFT} 0h${WIDE}v${high}h${-WIDE}z' fill='url(#f)'/></mask></defs>` +
      group(
        `<path mask='url(#m)' opacity='.7' d='${aside.map((l) => dots(along(l, 7).filter((p) => field(p) || (rounds.every((c) => apart(p, c) > c[2]) && great.every((q) => apart(p, q) > 16))))).join('')}' stroke-width='1.7'/>` +
          `<g opacity='.7'>${orchards.map(([c, r, lean]) => orchard(c, r, field, lean)).join('')}</g>${body}` +
          halts.map(([kind, c, a]) => put(c, a, HALTS[kind].draw(wash, gates))).join(''),
      ),
  );
}
/** The hills, in a strip that stands on the right edge of the window */
function ranges(high, list) {
  const w = 190;
  return svg([0, 0, w, high], `<defs>${sheen('g', 'dark', [0, 0, w, high])}</defs><g fill='none' stroke='url(#g)' stroke-width='1.1' stroke-linecap='round' opacity='.6'>${list.map(([y, r]) => hills(w + 12, y, r).draw).join('')}</g>`);
}

export const files = {
  'gather-road-join': drawn('ivory', SHORT),
  'gather-road-on': drawn('dark', SHORT),
  'gather-road-on-tall': drawn('dark', TALL),
  'gather-road-hills': ranges(1186, [[[300, 860], range(0.5, 5.6, 0.86, 2.2)], [[916, 1168], range(0.5, 3.6, 0.2, 0.4)]]),
};
