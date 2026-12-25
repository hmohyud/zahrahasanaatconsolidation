/**
 * What grows on the golden stem (stem.tsx): the drawing of one fact, and the crown round the words of the first one.
 * Months, hours, names and prices are the small signs that both designs share (signs.tsx). People are flowers here: up to twelve
 * have a petal each, more have a stalk each with a grain at its end, and of hundreds every grain is one.
 */
import React from 'react';
import type { Drawing } from '../../lib/facts';
import { Hoop, KEEL, OGEE, Petals, Ring, TONGUE, at, flame, grains, outline, p, petal, signFor, times, type Petal, type Point } from './signs';

/** Nothing drawn by hand is quite even: a little more or less, always the same for the same place */
export const near = (i: number, by: number) => by * Math.sin(i * 12.9898 + 4.1);

/** Grains at these places */
function Grains({ to, size, faint }: { to: Point[]; size: number; faint?: boolean }) {
  const d = to.map((point) => `M${p(...point)}h0`).join('');
  return (
    <g className="grains" style={{ '--w': `${size}px` } as React.CSSProperties}>
      {(faint ? ['body'] : ['rim', 'body', 'light']).map((name) => (
        <path className={name} d={d} key={name} />
      ))}
    </g>
  );
}
/** Petals that are there but not meant */
const Open = ({ d }: { d: string }) => (d ? <path className="petal faint" d={d} /> : null);
/** What the parts of a flower head grow from */
const Heart = ({ r, y }: { r: number; y: number }) => <circle className="petal-band" cy={p(y)} r={p(r)} />;
const lines = (of: [Point, Point][]) => of.map(([a, b]) => `M${p(...a)}L${p(...b)}`).join('');

/* ---- one fact, in a square of 100 around 0 0 with its foot at 0 50 */

/** Angles evenly over a fan, `most` to each side */
const spread = (n: number, step: number, most: number) => times(n, (i) => (n === 1 ? 0 : (i - (n - 1) / 2) * Math.min(step, (2 * most) / (n - 1))));
/** From the stem under it, or from the trunk at its side */
const Stalk = ({ to }: { to: number }) => (
  <>
    <path className="stalk shoot--wave" d={`M0 50V${p(to)}`} />
    <path className="stalk shoot--side" d={`M0 ${p(to)}C2 ${p(to + 24)} 42 ${p(to + 16)} 64 ${p(to + 42)}`} />
  </>
);

/** Up to twelve people: a palmette like a shell with a lobe for each, the next time a rosette. "8 to 10" and
 *  "9 out of 10" leave the rest of them open */
function Flower({ n, most = n, form }: { n: number; most?: number; form: number }) {
  const round = form % 2 > 0;
  const heart: Point = [0, round ? 0 : 9];
  const angles = round ? times(most, (i) => (360 * i) / most) : spread(most, 36, 116);
  const step = ((most > 1 ? angles[1] - angles[0] : 50) * Math.PI) / 180;
  const from = round ? 12.5 : 9;
  const petals = angles.map((a, i) => {
    const long = (round ? 35.5 : 39 + 12 * Math.cos((a * Math.PI) / 180)) * (1 + near(i, 0.02));
    return petal(TONGUE, long, Math.min(long * 0.26, step * (from + long * 0.72) * 0.44), a, at(from, a, heart), 1.7);
  });
  const spare = most - n;
  const open = (i: number) => i < Math.floor(spare / 2) || i >= most - Math.ceil(spare / 2);
  return (
    <>
      <Stalk to={round ? 46 : 14} />
      {!round && <path className="stalk" d={[1, -1].map((s) => `M0 17C${p(s * 3, 36, s * 21, 39, s * 21, 31)}C${p(s * 21, 26, s * 13, 27, s * 15, 32)}`).join('')} />}
      <Open d={petals.filter((_, i) => open(i)).map(({ band }) => band).join('')} />
      <Petals of={petals.filter((_, i) => !open(i))} />
      {round ? <Hoop r={9} edge={1.8} /> : <Heart r={6} y={heart[1]} />}
    </>
  );
}

/** Up to 160: fine stalks with a grain at the end of each, in arcs one behind the other */
function Rays({ n }: { n: number }) {
  const heart: Point = [0, 22];
  const arcs = n > 90 ? 4 : n > 44 ? 3 : n > 20 ? 2 : 1;
  const ends = times(n, (i) => {
    const a = (i - (n - 1) / 2) * (220 / n);
    return at((70 - (i % arcs) * 7.4) * (0.72 + 0.28 * Math.cos((a * Math.PI) / 180)), a, heart);
  });
  return (
    <>
      <Stalk to={24} />
      <path className="petal-line" d={lines(ends.map((end) => [heart, end]))} />
      <Grains to={ends} size={Math.min(5.4, 220 / n)} />
      <Heart r={5} y={heart[1]} />
    </>
  );
}

const FOOT: Point = [0, 44];
/** Hundreds and thousands: a fan of grains, every one of them up to 3,000; of more than that it has no edge */
function Fan({ n }: { n: number }) {
  const all = Math.min(n, 3000);
  const [r0, r1, half] = [18, 80, 35];
  const rows = Math.round(Math.sqrt((all * (r1 - r0)) / (((r0 + r1) / 2) * half * 0.035)));
  const radii = times(rows, (i) => r0 + ((r1 - r0) * (i + 0.5)) / rows);
  let left = all;
  let way = radii.reduce((sum, r) => sum + r, 0);
  const size = ((r1 - r0) / rows) * 0.74;
  /** the rim of a fan, `by` outside its grains */
  const rim = (by: number) => {
    const [out, into] = [r1 + by, r0 - by];
    const wide = half + by * 0.9;
    return `M${p(...at(out, -wide, FOOT))}A${p(out, out)} 0 0 1 ${p(...at(out, wide, FOOT))}L${p(...at(into, wide, FOOT))}A${p(into, into)} 0 0 0 ${p(...at(into, -wide, FOOT))}z`;
  };
  return (
    <>
      <Stalk to={46} />
      {n < 3001 && (
        <>
          <path className="petal-band" d={rim(3.6)} />
          <path className="petal" d={rim(1.6)} />
        </>
      )}
      <g className="grains" style={{ '--w': `${p(size)}px` } as React.CSSProperties}>
        {radii.map((r) => {
          const share = Math.round((left * r) / way);
          left -= share;
          way -= r;
          return share > 1 && <path className="body" pathLength={share - 1} strokeDasharray="0 1" d={`M${p(...at(r, -half, FOOT))}A${p(r, r)} 0 0 1 ${p(...at(r, half, FOOT))}`} key={r} />;
        })}
      </g>
      <Heart r={5} y={FOOT[1]} />
    </>
  );
}

/** Where a sentence has nothing to draw the stem puts out two leaves, the next time a single one */
function Leaves({ form }: { form: number }) {
  if (form % 2) {
    return (
      <>
        <path className="stalk" d="M0 50C0 40-1 34-3 26" />
        <Petals of={[petal(flame(1), 82, 17, 12, [-3, 32], 2)]} />
      </>
    );
  }
  return (
    <>
      <path className="stalk" d="M0 50C0 40 2 34 8 26" />
      <Petals of={[petal(flame(1), 86, 18, 26, [2, 36], 2), petal(flame(-1), 60, 14, -36, [0, 44], 2)]} />
    </>
  );
}

/** `form` counts the drawings of one kind in a box, so that they take turns. `bare`: without an svg of its own */
export function Bloom({ drawing: d, form, bare }: { drawing: Drawing; form: number; bare?: boolean }) {
  const [kind, sign] = d.kind === 'count' && d.n > 1000 ? [] : signFor(d) || [];
  const isSign = sign && kind !== 'names';
  const leans = kind === 'names' || (d.kind === 'count' ? d.of !== 'people' && d.n < 13 : !sign);
  const drawn = sign || (d.kind !== 'count' ? <Leaves form={form} /> : d.n > 160 ? <Fan n={d.n} /> : d.n > 12 ? <Rays n={d.n} /> : d.of === 'people' ? <Flower n={d.n} most={d.most} form={form} /> : <Twigs n={d.n} />);
  if (bare) return <>{drawn}</>;
  return (
    <svg className={`bloom bloom--${isSign ? 'sign' : leans ? 'twig' : 'head'}`} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      {isSign && (
        <>
          <path className="stalk shoot--side" d="M44 21C52 25 62 34 64 48" />
          <path className="stalk shoot--wave" d="M0 49V62" />
        </>
      )}
      {drawn}
    </svg>
  );
}
/** Things without names: buds on a twig like those that have names */
const Twigs = ({ n }: { n: number }) => <>{signFor({ kind: 'count', n, of: 'names' })![1]}</>;

/* ---- the crown of the first fact, round 0 0: its words have a circle of FREE in it, and it ends at 190 */

export const FREE = 137;
export const HOOP = 143;

/** A leaf as Cairo's woodcarvers cut it: broad and pointed, with a rib and three veins to each side */
function leaf(long: number, deg: number, foot: Point): { shape: string; veins: string } {
  const on = (along: number, aside: number): Point => at(aside * long, deg + 90, at(along * long, deg, foot));
  const veins = [0.2, 0.36, 0.52].flatMap((t, i) => [1, -1].map((s) => `M${p(...on(t, 0))}Q${p(...on(t + 0.07, s * 0.13), ...on(t + 0.2, s * [0.23, 0.21, 0.14][i]))}`));
  return { shape: outline(KEEL, long, long * 0.32, deg, foot), veins: `M${p(...on(0.1, 0))}L${p(...on(0.84, 0))}${veins.join('')}` };
}
/** The first `most` of them are meant */
export function Leaflets({ on, most = on.length }: { on: { foot: Point; deg: number; long: number }[]; most?: number }) {
  const all = on.map(({ foot, deg, long }) => leaf(long, deg, foot));
  const those = (part: 'shape' | 'veins', from: number, to?: number) => all.slice(from, to).map((one) => one[part]).join('');
  return (
    <>
      <Open d={those('shape', most)} />
      <path className="petal-band" d={those('shape', 0, most)} />
      <path className="petal-line" d={those('veins', 0, most)} />
    </>
  );
}

/** The great flower: a petal for each month or day, those that are meant in gold */
function Months({ of, on }: { of: number; on: number[] }) {
  const petals = times(of, (i) => {
    const deg = (360 * i) / of;
    const wide = Math.min(40, 163 * Math.sin(Math.PI / of));
    return { meant: on.includes(i), ...petal(OGEE, 52, wide, deg, at(HOOP - 5, deg), 3), glint: `M${p(...at(HOOP + 8, deg))}L${p(...at(HOOP + 32, deg))}` };
  });
  const those = (is: boolean, part: 'band' | 'leaf' | 'glint') => petals.filter(({ meant }) => meant === is).map((one) => one[part]).join('');
  return (
    <>
      <path className="petal" d={those(false, 'band')} />
      <path className="petal-line faint" d={those(false, 'glint')} />
      <path className="petal-band" d={those(true, 'band')} />
      <path className="petal-line" d={those(true, 'leaf') + those(true, 'glint')} />
    </>
  );
}

/** Many people or things: a stalk with a grain for each, or for hundreds a grain alone. Between two of them is room for
 *  the stem, at the lower right; .rays turns that to where the stem comes from */
function Sun({ n }: { n: number }) {
  if (n > 160) {
    const pitch = n > 1000 ? 7 : Math.sqrt(47000 / n) * 1.02;
    const rings = n > 1000 ? times(7, (i) => ({ r: 188 - i * 6.2, n: Math.round((1180 - i * 39) / (7 + (6 - i) * 0.5)) })) : grains(n, 190 - pitch / 2, pitch);
    return <>{rings.map((ring) => ring.n > 0 && <Ring {...ring} size={pitch * 0.76} key={ring.r} />)}</>;
  }
  const arcs = n > 72 ? 4 : n > 40 ? 3 : n > 22 ? 2 : 1;
  const ends = times(n, (i) => ({ a: 128 + 7 + (346 * (i + 0.5)) / n, r: 188 - (i % arcs) * 9 }));
  return (
    <g className="rays">
      <path className="petal-line" d={lines(ends.map(({ a, r }) => [at(HOOP + 2, a), at(r, a)]))} />
      <Grains to={ends.map(({ a, r }) => at(r, a))} size={Math.min(9, 700 / n)} />
    </g>
  );
}

export function Crown({ drawing: d }: { drawing: Drawing }) {
  return (
    <>
      {d.kind === 'round' ? <Months {...d} /> : <Sun n={d.kind === 'count' ? d.n : 100} />}
      <Hoop r={HOOP} edge={3.4} />
    </>
  );
}
