/**
 * The card "Counted in gold beads" (lib/looks.mjs: CARDS): facts as the granulation of Fatimid goldsmiths. Each person
 * or thing that a sentence counts is one grain of gold in a petal of its own. The first fact leads: its medallion grows
 * from an edge of the card, and the others hang on a thread beside it. facts.tsx sets the box and the words, signs.tsx
 * draws what is not counted, lib/facts.ts reads the sentences, styles/looks/medallion.css has the rest.
 */
import React, { useId } from 'react';
import { isHeading, textOf } from '../../lib/compose';
import type { Card } from './cards';
import { FactBox, pointsOf, type Point as Fact } from './facts';
import { Sign } from './signs';

type Node = any;
type Point = [number, number];

/* ------------------------------------------------------------------ one petal */

const short = (n: number): string => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, '$1.');
const say = (...points: Point[]): string => points.map((p) => p.map(short).join(' ')).join(' ');
const radians = (deg: number): number => (deg * Math.PI) / 180;
/** Angles are in degrees: 0 points to the right, 90 down */
const at = (r: number, deg: number): Point => [r * Math.cos(radians(deg)), r * Math.sin(radians(deg))];
const ring = ([x, y]: Point, r: number): string => `M${say([x - r, y])}a${short(r)} ${short(r)} 0 1 0 ${short(2 * r)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-2 * r)} 0`;
const line = (from: Point, to: Point): string => `M${say(from)}L${say(to)}`;
const rowOf = (n: number, from: number, step: number, draw: (mid: number) => string): string =>
  Array.from({ length: n }, (_, i) => draw(from + step * i)).join('');

/** From the foot, `half` its angle to each side of `mid`, up to the tip: a keel arch, as on the mosque al-Aqmar, or a round lobe */
function petal(mid: number, half: number, foot: number, tip: number, round = false) {
  const side = Math.max(foot, tip * (1 - (round ? 0.95 : 1.4) * radians(half)));
  const [shoulder, slim] = round ? [0.68, 0.56] : [0.72, 0.1];
  const up = (share: number) => side + (tip - side) * share;
  const neck = round ? tip / Math.cos(radians(half * slim)) : up(0.62); // level with the tip, a lobe has no corner there
  const edge = (to: number): Point[] => [at(side, mid + to * half), at(up(shoulder), mid + to * half), at(neck, mid + to * half * slim), at(tip, mid)];
  const [[a, b, c, top], [z, y, x]] = [edge(-1), edge(1)];
  return {
    side,
    tip,
    path: `M${say(at(foot, mid - half), a)}C${say(b, c, top)}C${say(x, y, z)}L${say(at(foot, mid + half))}`,
    /** a point on its edge, from the side (0) to the tip (1) */
    on(to: number, t: number): Point {
      const s = 1 - t;
      const [p, q, r, e] = edge(to);
      return [0, 1].map((i) => s ** 3 * p[i] + 3 * s * s * t * q[i] + 3 * s * t * t * r[i] + t ** 3 * e[i]) as Point;
    },
  };
}
/** The second, smaller petal inside a petal */
const innerOf = (mid: number, half: number, foot: number, tip: number) => petal(mid, half * 0.72, foot, tip * (1 - radians(half) * 0.34));

/** Flutes, as in the hood of the niches of that mosque: from the grain that is worn in the petal, or from its foot */
function flutes(mid: number, half: number, foot: number, tip: number, grain?: number): string {
  const inner = innerOf(mid, half, foot, tip);
  const ends = [-1, 1].flatMap((to) => [0.1, 0.48, 0.76].map((t, i) => ({ end: inner.on(to, t), foot: at(foot, mid + to * half * 0.62 * (1 - i / 3)) })));
  if (!grain) return line(at(foot, mid), at(inner.tip, mid)) + ends.map(({ foot, end }) => line(foot, end)).join('');
  const [x, y] = at(grain, mid);
  const away = 9;
  return ends.concat({ end: at(inner.tip, mid), foot: [0, 0] }, { end: at(foot, mid), foot: [0, 0] }).map(({ end }) => {
    const far = Math.hypot(end[0] - x, end[1] - y);
    return far > away * 1.3 ? line([x + ((end[0] - x) * away) / far, y + ((end[1] - y) * away) / far], end) : '';
  }).join('');
}

/* ------------------------------------------------------------------ rows of petals with a grain in each */

/** `n` places around a centre at the distance `r`, all with a grain of gold, or those that `on` names; the others are hollow */
type Row = { r: number; n: number; on?: number[] };
/** `arc`: from which angle to which, if it is not a whole round. `alternate`: in every second row, counted from the
 *  outermost, the petals stand between those of the row before */
type Flower = { rows: Row[]; alternate?: boolean; arc?: [from: number, to: number] };

const isBetween = ({ rows, alternate }: Flower, i: number): boolean => !!alternate && (rows.length - i) % 2 === 0;
/** In a part of a round, a row that stands between has one place fewer */
const placesIn = (flower: Flower, i: number): number => flower.rows[i].n - (flower.arc && isBetween(flower, i) ? 1 : 0);

/** A dotted line whose ends are round, and which has nothing but ends, is a row of grains: one stroke for any number of them */
function Grains({ flower }: { flower: Flower }) {
  return (
    <g className="grains">
      {flower.rows.map(({ r, n, on }, i) => {
        const places = Array.from({ length: placesIn(flower, i) }, (_, p) => p);
        const stroke = (kind: string, kept: number[]) => {
          if (!kept.length) return null;
          const all = kept.length === places.length;
          const dashes = all ? '0 1' : kept.map((p, j) => `0 ${j < kept.length - 1 ? kept[j + 1] - p : 999}`).join(' ');
          const dotted = { pathLength: places.length, strokeDasharray: dashes, strokeDashoffset: (all ? 0 : -kept[0]) - (flower.arc ? 0.5 : 0) };
          const [from, to] = flower.arc || [0, 0];
          const inset = isBetween(flower, i) ? (to - from) / n / 2 : 0;
          return (
            <g className={kind}>
              {flower.arc ? (
                <path d={`M${say(at(r, from + inset))}A${short(r)} ${short(r)} 0 0 1 ${say(at(r, to - inset))}`} {...dotted} />
              ) : (
                <circle r={short(r)} {...dotted} transform={`rotate(${short(-90 - (isBetween(flower, i) ? 180 / n : 0))})`} />
              )}
            </g>
          );
        };
        const gold = places.filter((p) => !on || on[p]);
        const hollow = places.filter((p) => on && !on[p]);
        return (
          <g className="row" style={{ '--row': short(i / flower.rows.length) } as React.CSSProperties} key={i}>
            {stroke('rim', gold)}
            {stroke('body', gold)}
            {stroke('light', gold)}
            {stroke('edge', hollow)}
            {stroke('hole', hollow)}
          </g>
        );
      })}
    </g>
  );
}

/** So many people or things; with `most`, so many out of so many: those places stay hollow */
type Count = { n: number; most?: number };
const placesOf = ({ n, most }: Count): number => most || n;

function leaveHollow(flower: Flower, hollow: number) {
  for (let i = flower.rows.length - 1; i >= 0 && hollow > 0; i--) {
    const places = placesIn(flower, i);
    flower.rows[i].on = Array.from({ length: places }, (_, p) => (p < places - hollow ? 1 : 0));
    hollow -= places;
  }
}

/* ------------------------------------------------------------------ the medallion of the leading fact */

/** What it is a part of depends on how many it counts: a few are a whole round, or half a one that rises from the foot
 *  of the card; more are half a round at its side; and of many hundreds a corner is enough */
type Shape = 'round' | 'foot' | 'side' | 'corner';
const shapeOf = (places: number): Shape => (places < 13 ? 'round' : places < 61 ? 'foot' : places < 401 ? 'side' : 'corner');
/** From which angle to which it is drawn; the styles turn it to its edge */
const ARCS: Record<Shape, [number, number]> = { round: [-90, 270], foot: [-90, 90], side: [-90, 90], corner: [0, 90] };

/** The tips of its outermost petals stand 100 from its centre, the fine lines around it end at REACH */
const REACH = 116;
/** How large a grain may be in it, if that many share half a round */
const grainFor = (places: number): number => Math.min(6, 30 / places ** 0.37);

/**
 * More than twelve: `n` to a row, `k` rows, each larger than the last by the same measure, so that all petals keep
 * one shape. Of all ways to divide the number, the one whose petals look best: narrow ones, as the flutes in the hood of
 * a niche. A few broad ones that rise from the ground would be a lotus. What is left over stands in the heart, but only in a small one, under four rows or more.
 */
function medallionOf(count: number, arc: [number, number]): { flower: Flower; heart: number } {
  const best = { cost: Infinity, flower: null as unknown as Flower, heart: 0 };
  const span = radians(arc[1] - arc[0]);
  const grain = grainFor((count * Math.PI) / span);
  for (let k = 1; k <= 30; k++) {
    for (const alternate of [false, true]) {
      for (let heart = 0; heart < 8; heart++) {
        const n = (count - heart + (alternate ? Math.floor(k / 2) : 0)) / k;
        if (!Number.isInteger(n) || n < 4 || (alternate && k < 2) || (heart && heart * 3 > n)) continue;
        const width = span / n;
        // the first row, as a share of the last: its grains have room next to each other, and no petal gets too long
        const inner = Math.max(0.22, (n * grain * 1.16) / span / 100, (1 + 1.8 * width) ** (1 - k));
        const grow = k > 1 ? (1 / inner) ** (1 / (k - 1)) : 1;
        const pace = k > 1 ? (grow - 1) / width : 1; // how far apart the rows stand, in widths of a petal
        const cost = Math.abs(Math.log(pace / (alternate ? 0.8 : 1.1))) / 2 + Math.max(0, inner - 0.3) * 0.6 + Math.max(0, width - 0.25) * 6 + Math.max(0, n / k - 8) * 0.05 + (heart && 0.1 + heart * 0.04 + (k < 4 ? 1 : 0));
        if (cost >= best.cost) continue;
        const last = 100 / (1 + width * 0.62);
        const rows = Array.from({ length: k }, (_, i) => ({ r: last * grow ** (i + 1 - k), n }));
        Object.assign(best, { cost, heart, flower: { rows, alternate, arc } });
      }
    }
  }
  return best;
}

function Lead({ count, shape }: { count: Count; shape: Shape }) {
  const id = useId();
  const places = placesOf(count);
  const arc = ARCS[shape];
  const [first, end] = arc;
  const whole = shape === 'round';
  const { flower, heart } = whole ? { flower: { rows: [{ r: 71, n: places }] } as Flower, heart: 0 } : medallionOf(places, arc);
  leaveHollow(flower, places - count.n);
  const { rows } = flower;
  const last = rows.length - 1;
  const { r, n } = rows[0];
  const step = (end - first) / n;
  const [half, from] = [Math.min(38, step / 2), first + (whole ? 0 : step / 2)];
  const tip = whole ? 100 : 100 * (1 + radians(step) * 0.62);
  const foot = whole ? 30 : 100 - Math.min(62, radians(step) * (rows.length > 3 ? 95 : 190));
  const core = whole ? 30 : (r * foot) / 100;
  const isRich = step > 11; // petals with room for a gold edge and flutes
  const isWorn = places > 8; // a few petals are flutes and no grain: with one in it a petal looks like an eye
  // one row is drawn, the others are the same one, smaller: from the outside in, so that they overlap; one petal more
  // than there are, for the rows that are turned
  const all = whole ? n : n + 1;
  const turned = (i: number) => (whole ? undefined : `${isBetween(flower, i) ? `rotate(${short(-half)})` : ''}scale(${Math.round(rows[i].r * 10) / 1000})`);
  const middle = (first + end) / 2;
  const [x, y, width, height] = whole ? [-REACH, -REACH, 2 * REACH, 2 * REACH] : shape === 'corner' ? [0, 0, REACH, REACH] : [0, -REACH, REACH, 2 * REACH];
  return (
    <svg className="medallion" viewBox={`${x} ${y} ${width} ${height}`} style={{ '--w': `${short(grainFor((places * 180) / (end - first)))}px` } as React.CSSProperties} aria-hidden="true" focusable="false">
      <defs>
        <g id={id}>
          <path className={isRich ? 'petal-band' : 'petal'} d={rowOf(all, from, step, (mid) => petal(mid, half, foot, tip).path)} />
          {isRich && <path className="petal" d={rowOf(all, from, step, (mid) => innerOf(mid, half, foot, tip).path)} />}
        </g>
      </defs>
      {/* fine lines at the tips and between them, longest towards the words */}
      <path
        className="petal-line"
        d={rowOf(Math.round((end - first) / step) * 2 - (whole ? 0 : 1), first + step / 2, step / 2, (angle) => {
          const isTip = Math.round(((angle - from) / step) * 2) % 2 === 0;
          const reach = (isTip ? 13 : 7) * (whole ? 0.8 : 0.35 + 0.65 * Math.cos(radians(((angle - middle) * 180) / (end - first))));
          return line(at(isTip ? 101.5 : 100 * (1 - radians(step) * (whole ? 0.3 : 0.42)), angle), at(100 + reach, angle));
        })}
      />
      {rows.map((_, i) => <use href={`#${id}`} transform={turned(i)} key={i} />).reverse()}
      {isRich && <path className="petal-line" d={rowOf(n, from, step, (mid) => flutes(mid, half, foot, tip, isWorn ? (whole ? r : 100) : undefined))} transform={turned(last)} />}
      <circle className="petal-band" r={short(core)} />
      <circle className="petal" r={short(core - 3)} />
      {heart > 0 ? (
        <Grains flower={{ rows: [{ r: core * 0.6, n: heart }], arc }} />
      ) : (
        <>
          <circle className="milled" r={short(core * 0.68)} strokeWidth={short(core * 0.24)} />
          <circle className="petal-line" r={short(core * 0.5)} />
          {core > 22 && <path className="petal-line" d={rowOf(12, 0, 30, (angle) => ring(at(core * 0.25, angle), core * 0.25))} />}
        </>
      )}
      {isWorn && <Grains flower={flower} />}
    </svg>
  );
}

/* ------------------------------------------------------------------ the stones on the thread, in which a grain measures 10 */

const Stone = ({ size, children }: { size: number; children: React.ReactNode }) => (
  <svg className="stone stone--count" viewBox={`${short(-size)} ${short(-size)} ${short(2 * size)} ${short(2 * size)}`} style={{ '--size': short(size / 5) } as React.CSSProperties} aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** How far from the centre so many grains stand that lie next to each other in the heart of a stone */
const heartOf = (n: number): number => (n > 1 ? (n * 12) / (2 * Math.PI) + 2 : 0);

/** Up to twelve are one flower; more are rows of as many around a heart, as close as grains can lie */
function stoneOf(count: number): { flower: Flower; heart: number; size: number } {
  if (count < 13) {
    const r = Math.max(9, (count * 13) / (2 * Math.PI));
    return { flower: { rows: [{ r, n: count }] }, heart: 0, size: r + 24 };
  }
  const best = { cost: Infinity, flower: null as unknown as Flower, heart: 0, size: 0 };
  for (let heart = 0; heart < 6; heart++) {
    for (let k = 1; k <= 12; k++) {
      const n = (count - heart) / k;
      if (!Number.isInteger(n) || n < 7) continue;
      const free = heart ? heartOf(heart) + 13 : 0;
      const rows: Row[] = [];
      for (let r = Math.max((n * 11.9) / (2 * Math.PI), free); rows.length < k; ) {
        rows.push({ r, n });
        r += Math.max(8, Math.sqrt(Math.max(0, 12 ** 2 - ((r * Math.PI) / n) ** 2)));
      }
      const size = k < 2 && !heart ? rows[0].r + 24 : rows[k - 1].r * (1 + (Math.PI / n) * 1.24) + 1;
      const cost = size + (rows[0].r - free) * 0.35 + heart * 0.6;
      if (cost < best.cost) Object.assign(best, { cost, heart, size, flower: { rows, alternate: true } });
    }
  }
  return best;
}

function Grained({ count }: { count: Count }) {
  const id = useId();
  const { flower, heart, size } = stoneOf(placesOf(count));
  leaveHollow(flower, placesOf(count) - count.n);
  const [{ r, n }] = flower.rows;
  const step = 360 / n;
  const isOne = flower.rows.length < 2 && !heart;
  const half = Math.min(isOne ? 23 : 36, step / 2);
  const [foot, tip] = isOne ? [40, 100 * (1 + 22 / r)] : [100 - Math.min(70, 540 / n), 100 * (1 + radians(half) * 1.24)];
  return (
    <Stone size={size}>
      <defs>
        <g id={id}>
          <path className={isOne ? 'petal-band' : 'petal'} d={rowOf(n, -90, step, (mid) => petal(mid, half, foot, tip).path)} />
          {isOne && <path className="petal" d={rowOf(n, -90, step, (mid) => petal(mid, half * 0.76, foot, tip * 0.88).path)} />}
        </g>
      </defs>
      {flower.rows.map((row, i) => <use href={`#${id}`} transform={`${isBetween(flower, i) ? `rotate(${short(-step / 2)})` : ''}scale(${Math.round(row.r * 10) / 1000})`} key={i} />).reverse()}
      {isOne ? <circle className="petal" r={short(r * 0.4)} /> : <circle className="ground" r={short(r)} />}
      <Grains flower={flower} />
      {heart > 0 && <Grains flower={{ rows: [{ r: heartOf(heart) || 0.01, n: heart }] }} />}
    </Stone>
  );
}

/** For a fact without a number: a long bead, as between the stones of a necklace */
const Bead = () => (
  <svg className="stone stone--bead" viewBox="-8 -18 16 36" aria-hidden="true" focusable="false">
    <path className="petal-band" d="M0-17C9-7 9 7 0 17C-9 7-9-7 0-17z" />
    <path className="petal-line" d="M0-12V12M-5.6-3.4Q0-1 5.6-3.4M-5.6 3.4Q0 1 5.6 3.4" />
  </svg>
);

/* ------------------------------------------------------------------ the card */

/** Nobody can take in more than so many: there a field of grains says it (signs.tsx) */
const MOST = 1000;
const countOf = ({ fact: { drawing } }: Fact): Count | null => (drawing.kind === 'count' && drawing.of !== 'names' && placesOf(drawing) <= MOST ? drawing : null);
const isMany = ({ fact: { drawing } }: Fact): boolean => drawing.kind === 'count' && drawing.of !== 'names' && placesOf(drawing) > MOST;

/** How far the thread on a wide card has swung out, 0 to 1, from its beginning to its end: a bow, or down to the foot */
const BOW = (t: number): number => 1 - (2 * t - 1) ** 2;
const SWEEP = (t: number): number => 1 - (1 - t) ** 2;
/** and how far that is in px on a wide screen, about, and how high its rows are together at least, beside the medallion */
const SWING: Record<Shape, number> = { round: 56, foot: 108, side: 70, corner: 70 };
const HIGH: Record<Shape, number> = { round: 335, foot: 420, side: 610, corner: 600 };

/** The thread through one row, `a` to `b` of its length. It is stretched to the height that the row really has, so a stone
 *  in the middle of the row is always on it; a piece beyond the first or the last row is stretched like that row (`beside`) */
function Thread({ sway, a, b, name = '', beside }: { sway: (t: number) => number; a: number; b: number; name?: string; beside?: number }) {
  const [from, middle, to] = [a, (a + b) / 2, b].map((t) => sway(t) * 100);
  return (
    <svg className={`thread ${name}`.trim()} style={beside ? ({ '--long': `${Math.round(((b - a) / beside) * 100)}%` } as React.CSSProperties) : undefined} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={`M${short(from)} 0Q${short(2 * middle - (from + to) / 2)} 50 ${short(to)} 100`} />
    </svg>
  );
}

/** The stalk of a whole round, which stands free beside its words: from the foot of the thread up to its lowest petal. On a
 *  tablet a branch, from the flower to the first stone of the right column */
const Stalk = () => (
  <svg className="thread thread--stalk" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path className="stalk--wide" d="M0 0C0 62 34 74 100 100" />
    <path className="stalk--tablet" d="M100 0C100 44 74 47 50 47S0 52 0 100" />
  </svg>
);

export function Medallion(card: Card) {
  const points = pointsOf(card.list);
  const [lead, ...others] = points;
  const counts = others.map(countOf);
  const leading = countOf(lead);
  const drawing = lead.fact.drawing;
  // a year of twelve months, or names, are petals like a small count
  const petals: Count | null = leading || (drawing.kind === 'round' ? { n: drawing.on.length, most: drawing.of } : drawing.kind === 'count' && drawing.of === 'names' ? { n: drawing.n } : null);
  const shape = petals ? shapeOf(placesOf(petals)) : isMany(lead) ? 'side' : 'round';

  // one size of grain for all that is counted: the largest stone is as wide as the thread has room for
  const sizes = counts.map((count) => (count ? stoneOf(placesOf(count)).size / 5 : 0));

  // where each row lies along the thread, from the height in px that it is likely to have. The closer the guess, the
  // smoother the thread; the stones are on it in any case
  const least = others.map(({ text, fact }, i) => Math.max(28 * Math.ceil(text.length / 46) + (fact.figure ? 17 : 0), counts[i] ? sizes[i] * 8 - 24 : fact.drawing.kind === 'words' ? 47 : 81) + 22);
  const whole = Math.max(HIGH[shape], least.reduce((sum, h) => sum + h, 0));
  const spare = (whole - least.reduce((sum, h) => sum + h, 0)) / others.length;
  const heights = least.map((h) => h + spare);
  const starts = heights.reduce((all, h) => [...all, all[all.length - 1] + h / whole], [0]);
  const sway = shape === 'side' || shape === 'round' ? BOW : SWEEP;
  const slope = (t: number) => Math.atan(((sway(t + 0.01) - sway(t - 0.01)) / 0.02) * (SWING[shape] / whole)); // a leaf or a twig leans with the thread
  const beyond = 150 / whole; // a piece more at both ends, longer than the way to the edges of the section, which cut it

  // the leading fact keeps clear of the heading: how high that is likely to be, in rem
  const lines = (n: Node, letters: number) => Math.ceil(textOf(n).length / letters);
  const above = card.head.reduce((sum, n) => sum + (isHeading(n) ? 2.5 * lines(n, 18) : 1 + 1.75 * lines(n, 32)), 0.5);

  return (
    <FactBox
      card={card}
      points={points}
      name={`beads beads--${shape}${others.length > 3 && !others.some(isMany) ? ' beads--many' : ''}`}
      style={{ '--rows': others.length || 1, '--largest': Math.max(4.4, ...sizes), '--above': above } as React.CSSProperties}
      place={(point, i) => {
        if (!i) {
          return {
            name: 'lead',
            // how far the thread has swung back where the edge of the section cuts it: there the stalk begins
            style: shape === 'round' ? ({ '--foot': short(sway(1 + 88 / whole)) } as React.CSSProperties) : undefined,
            drawing: (
              <>
                {shape === 'round' && others.length > 0 && <Stalk />}
                {petals ? <Lead count={petals} shape={shape} /> : <Sign drawing={drawing} />}
              </>
            ),
          };
        }
        const [a, b] = [starts[i - 1], starts[i]];
        const count = counts[i - 1];
        const { kind } = point.fact.drawing;
        const many = isMany(point);
        return {
          name: many ? 'fact--many' : kind === 'turns' ? 'fact--turns' : '',
          style: { '--at': Math.round(sway((a + b) / 2) * 1000) / 1000, '--lean': `${Math.round((slope((a + b) / 2) * -180) / Math.PI)}deg` } as React.CSSProperties,
          drawing: (
            <>
              {i === 1 && <Thread sway={sway} a={-beyond} b={0} name="thread--in" beside={b - a} />}
              <Thread sway={sway} a={a} b={b} />
              {i === others.length && <Thread sway={sway} a={1} b={1 + beyond} name="thread--out" beside={b - a} />}
              {count ? <Grained count={count} /> : kind === 'words' || many ? <Bead /> : <Sign drawing={point.fact.drawing} />}
              {many && <Sign drawing={point.fact.drawing} />}
            </>
          ),
        };
      }}
    />
  );
}
