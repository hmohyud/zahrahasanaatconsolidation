/**
 * The small signs of a fact, the same in both designs (medallion.tsx, stem.tsx; styles/looks/signs.css), so that a
 * month looks alike on every page. Each fills a circle of 50 around 0 0 and is made of the gold of its box
 * (styles/looks/facts.css). Every petal, leaf and grain is one month, day, name or per cent.
 */
import React from 'react';
import type { Drawing } from '../../lib/facts';

export type Point = [x: number, y: number];

const f = (n: number) => String(Math.round(n * 10) / 10).replace(/^(-?)0[.]/, '$1.');
export const p = (...n: number[]) => n.map(f).join(' ').replace(/ -/g, '-');
/** A point at a distance and an angle from another; 0 is straight up, clockwise */
export const at = (r: number, deg: number, [x, y]: Point = [0, 0]): Point => [x + r * Math.sin((deg * Math.PI) / 180), y - r * Math.cos((deg * Math.PI) / 180)];
export const times = <T,>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

/* ---- petals: one long, and one wide to each side; a start, then curves of three points */

export const KEEL = [0, 0.04, -0.42, 0.12, -1, 0.34, -1, 0.6, -1, 0.8, -0.36, 0.86, 0, 1, 0.36, 0.86, 1, 0.8, 1, 0.6, 1, 0.34, 0.42, 0.12, 0, 0.04];
export const TONGUE = [0, 0, -0.5, 0.08, -1, 0.46, -1, 0.74, -1, 0.93, -0.6, 1, 0, 1, 0.6, 1, 1, 0.93, 1, 0.74, 1, 0.46, 0.5, 0.08, 0, 0];
/** the pointed leaf of Cairo's arches and carved doors */
export const OGEE = [0, 0, -0.62, 0, -1, 0.17, -1, 0.44, -1, 0.74, -0.2, 0.76, 0, 1, 0.2, 0.76, 1, 0.74, 1, 0.44, 1, 0.17, 0.62, 0, 0, 0];
/** bends over to its right */
const FLAME = [0, 0.04, -0.9, 0.22, -1.3, 0.56, -0.7, 0.78, -0.4, 0.9, 0.3, 0.96, 0.95, 0.93, 0.4, 0.86, 0.95, 0.66, 0.85, 0.48, 0.75, 0.3, 0.3, 0.14, 0, 0.04];
/** `side`: 1 bends to the right, -1 to the left */
export const flame = (side: number) => (side > 0 ? FLAME : FLAME.map((v, i) => (i % 2 ? v : -v)));

export function outline(shape: number[], long: number, wide: number, deg: number, [x, y]: Point = [0, 0]): string {
  const [s, c] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  let d = '';
  for (let i = 0; i < shape.length; i += 2) {
    const [a, b] = [shape[i] * wide, shape[i + 1] * long];
    d += (i ? (i % 6 === 2 ? 'C' : ' ') : 'M') + p(x + a * c + b * s, y + a * s - b * c);
  }
  return `${d}z`;
}

/** One petal: its golden edge, what is inside the edge, and the line in its middle */
export type Petal = { band: string; leaf: string; vein: string };
export const petal = (shape: number[], long: number, wide: number, deg: number, foot: Point = [0, 0], edge = 2): Petal => ({
  band: outline(shape, long, wide, deg, foot),
  leaf: outline(shape, long - edge * 3.1, wide - edge, deg, at(edge * 1.2, deg, foot)),
  vein: `M${p(...at(long * 0.2, deg, foot))}L${p(...at(long * 0.66, deg, foot))}`,
});

/** Petals that don't touch each other */
export const Petals = ({ of, veined = true }: { of: Petal[]; veined?: boolean }) =>
  of.length > 0 && (
    <>
      <path className="petal-band" d={of.map(({ band }) => band).join('')} />
      <path className="petal" d={of.map(({ leaf }) => leaf).join('')} />
      {veined && <path className="petal-line" d={of.map(({ vein }) => vein).join('')} />}
    </>
  );

/** A golden ring around the ground */
export const Hoop = ({ r, edge = 2.2 }: { r: number; edge?: number }) => (
  <>
    <circle className="petal-band" r={f(r)} />
    <circle className="petal" r={f(r - edge)} />
  </>
);

/** `n` grains on a circle of `of` places, from the top round to the right, beginning with the `first` */
export function Ring({ r, n, of = n, first = 0, size, hollow }: { r: number; n: number; of?: number; first?: number; size: number; hollow?: boolean }) {
  if (n < 1) return null;
  // lines without length, with round ends
  const row = { r: f(r), pathLength: of, strokeDasharray: n < of ? `${'0 1 '.repeat(n - 1)}0 ${of}` : '0 1', strokeDashoffset: -first || undefined };
  return (
    <g className="grains" style={{ '--w': `${f(size)}px` } as React.CSSProperties} transform="rotate(-90)">
      {(hollow ? ['edge', 'hole'] : ['rim', 'body', 'light']).map((name) => (
        <circle className={name} {...row} key={name} />
      ))}
    </g>
  );
}

/* ---- the signs */

/** The year is a flower of twelve petals, the week one of seven; those that are meant are golden */
function Wheel({ of, on }: { of: number; on: number[] }) {
  const [r0, r1] = of === 7 ? [14, 49] : [18, 49];
  const wide = Math.min((r1 - r0) * 0.42, ((r0 + r1) / 2) * Math.sin(Math.PI / of) * 0.86);
  const petals = times(of, (i) => petal(of === 7 ? TONGUE : OGEE, r1 - r0, wide, (360 * i) / of, at(r0, (360 * i) / of)));
  const [meant, open] = [true, false].map((is) => petals.filter((_, i) => on.includes(i) === is));
  return (
    <>
      {open.length > 0 && <path className="petal" d={open.map(({ band }) => band).join('')} />}
      <path className="petal-band" d={meant.map(({ band }) => band).join('')} />
      <path className="petal-line" d={meant.map(({ vein }) => vein).join('')} />
      <Hoop r={r0 - 5} />
    </>
  );
}

/** `n` times round, from the outside in */
function coil(n: number, r0: number, r1: number): string {
  const parts = Math.max(3, Math.ceil(n * 8));
  const spot = (i: number) => ({ r: r0 + ((r1 - r0) * i) / parts, a: (360 * n * i) / parts });
  let d = `M${p(...at(r0, 0))}`;
  for (let i = 0; i < parts; i++) {
    const [a, b] = [spot(i), spot(i + 1)];
    const k = (4 / 3) * Math.tan(((b.a - a.a) * Math.PI) / 720);
    d += `C${p(...at(a.r * k, a.a + 90, at(a.r, a.a)), ...at(-b.r * k, b.a + 90, at(b.r, b.a)), ...at(b.r, b.a))}`;
  }
  return d;
}

/** Hours: a coil with a turn for each, on a dial of twelve beads. Years: a ring of twelve beads for each */
function Turns({ n, clock }: { n: number; clock: boolean }) {
  if (!clock) {
    const rings = Math.min(6, Math.max(1, Math.round(n)));
    const step = Math.min(13, 34 / rings);
    return (
      <>
        <Hoop r={49} edge={1.8} />
        {times(rings, (i) => (
          <Ring r={41 - i * step} n={12} size={Math.min(7, (41 - i * step) * 0.36, step * 0.74)} key={i} />
        ))}
      </>
    );
  }
  const d = coil(n, 35, Math.max(3, 35 - n * 9.4));
  return (
    <>
      <Ring r={46} n={12} size={4.6} />
      <path className="rope" d={d} />
      <path className="rope" d={d} />
    </>
  );
}

/** A hundred beads in two rings: of 88 per cent twelve are open. In the middle a petal for each one it is a share of */
function Share({ part, of = 0 }: { part: number; of?: number }) {
  const full = Math.round(part * 100);
  const rings = [
    { r: 46.4, n: Math.ceil(full / 2) },
    { r: 40, n: Math.floor(full / 2) },
  ];
  const petals = of > 2 && of < 32 ? of : 12;
  const wide = 21 * Math.sin(Math.PI / petals) * 0.8;
  return (
    <>
      {rings.map(({ r, n }) => (
        <React.Fragment key={r}>
          <Ring r={r} n={n} of={50} size={r / 8.6} />
          {n < 50 && <Ring r={r} n={50 - n} of={50} first={n} size={r / 8.6} hollow />}
        </React.Fragment>
      ))}
      <path className="petal-band" d={times(petals, (i) => outline(KEEL, 19, wide, (360 * i) / petals, at(12, (360 * i) / petals))).join('')} />
      <Hoop r={8.5} edge={1.8} />
    </>
  );
}

/** Names and places, and one week after another: a twig, a leaf for each by turns left and right, the last at its tip */
function Twig({ n }: { n: number }) {
  const spine = (t: number): Point => [Math.sin(t * 3.9) * 5, 50 - t * (n > 1 ? 63 : 40)];
  const long = Math.min(39, 90 / Math.sqrt(n + 1), 210 / n);
  const leaves = times(n, (i) => {
    const last = i === n - 1;
    const t = last ? 1 : 0.2 + (0.7 * (i + 0.4)) / Math.max(1, n - 1);
    const side = i % 2 ? 1 : -1;
    const size = last ? 34 : long * (1 - 0.14 * t);
    const deg = last ? 6 : side * (72 - t * 22);
    return petal(last ? KEEL : flame(side), size, size * (last ? 0.27 : 0.25), deg, spine(t), 1.9);
  });
  return (
    <>
      <path className="stalk" d={`M${p(...spine(0))}C${p(...spine(0.36), ...spine(0.7), ...spine(1))}`} />
      <Petals of={leaves} />
    </>
  );
}

function Coin() {
  return (
    <>
      <Hoop r={49} edge={3} />
      <circle className="mill" r="42.4" pathLength="72" strokeDasharray=".34 .66" />
      <circle className="petal-line" r="38.5" />
      <Petals of={times(8, (i) => petal(OGEE, 23, 7.6, 45 * i, at(12, 45 * i), 1.7))} veined={false} />
      <Hoop r={8} edge={1.8} />
    </>
  );
}

/** How many grains stand on each ring of a round of them, from the outside in: `n` exactly, evenly spread */
export function grains(n: number, r: number, pitch: number): { r: number; n: number }[] {
  const rings: number[] = [];
  for (let room = 0, on = r; room < n && on > 0; on -= pitch * 0.92) {
    rings.push(on);
    room += (2 * Math.PI * on) / pitch;
  }
  let left = n;
  let way = rings.reduce((sum, on) => sum + on, 0);
  return rings.map((on) => {
    const share = Math.round((left * on) / way);
    left -= share;
    way -= on;
    return { r: on, n: share };
  });
}

/** More than anybody can count: grains without an end. They lie closest at the right edge, where they are cut off, and
 *  grow fewer and finer to the left, upwards and downwards. Placed like the seeds in a sunflower */
function Field() {
  const sizes = [4.8, 4, 3.2, 2.4];
  const rows = sizes.map(() => '');
  times(520, (i) => {
    const far = ((i + 2) / 522) ** 0.62;
    const [x, y] = at(100 * far, i * 137.508);
    if (x < 3) rows[Math.min(3, Math.floor(far * 4))] += `M${p(50 + x, y / 2)}h0`;
  });
  return (
    <g className="grains">
      {rows.map((d, i) => (
        <path className="body" d={d} style={{ '--w': `${sizes[i]}px` } as React.CSSProperties} key={i} />
      ))}
    </g>
  );
}

/** What is drawn for a fact in a circle of 50, or nothing: people and things are counted, and words are words */
export function signFor(d: Drawing): [kind: string, drawing: React.ReactNode] | null {
  if (d.kind === 'round') return ['round', <Wheel {...d} />];
  if (d.kind === 'turns') return ['turns', <Turns {...d} />];
  if (d.kind === 'share') return ['share', <Share {...d} />];
  if (d.kind === 'price') return ['price', <Coin />];
  if (d.kind === 'steps' || (d.kind === 'count' && d.of === 'names')) return ['names', <Twig n={d.n} />];
  return d.kind === 'count' && d.n > 1000 ? ['many', <Field />] : null;
}

/** Its middle is where a stem or a thread passes. How large it is says whoever hangs it up */
export function Sign({ drawing }: { drawing: Drawing }) {
  const [kind, sign] = signFor(drawing) || [];
  return kind ? (
    <svg className={`sign sign--${kind}`} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      {sign}
    </svg>
  ) : null;
}
