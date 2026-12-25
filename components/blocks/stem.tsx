/**
 * A list of facts as one drawing (styles/looks/stem.css): a golden stem makes a crown round the words of the first fact
 * and runs on from fact to fact. At each something grows on it that belongs to that fact (blossoms.tsx, signs.tsx).
 *
 * What the first fact is decides how: months are a great flower, many people a sun with a ray for each, a few things
 * stand as golden leaves on the ring the stem rolls itself into, or on an arch if little follows. On a wide screen the stem
 * is a wave across the box, computed here in units (1280 to the width); six facts and more hang on both sides of a
 * trunk. On a narrow screen every fact brings its own piece of the trunk, which so has the length of its words.
 */
import React from 'react';
import type { Drawing } from '../../lib/facts';
import type { Card } from './cards';
import { FactBox, pointsOf, type Point as Said } from './facts';
import { Bloom, Crown, FREE, HOOP, Leaflets, near } from './blossoms';
import { Hoop, KEEL, Petals, at, flame, p, petal, times, type Point } from './signs';

type Curve = [Point, Point, Point, Point];
type Form = 'flower' | 'sun' | 'scroll' | 'arch';

const pointOn = ([a, b, c, d]: Curve, t: number): Point => {
  const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3];
  return [0, 1].map((i) => k[0] * a[i] + k[1] * b[i] + k[2] * c[i] + k[3] * d[i]) as Point;
};
const moved = (curves: Curve[], x: number, y: number) => curves.map((curve) => curve.map(([a, b]) => [a + x, b + y]) as Curve);

/** A stem that thickens and thins: how wide it is where each curve begins, and at the end of the last */
function ribbon(curves: Curve[], widths: number[]): string {
  const side = (s: number) =>
    curves.map(([a, b, c, d], i): Curve => {
      const [m, n] = [[a, b], [c, d]].map(([from, to]) => {
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
        return [(from[1] - to[1]) / long, (to[0] - from[0]) / long];
      });
      const by = ([x, y]: Point, normal: number[], width: number): Point => [x + (normal[0] * width * s) / 2, y + (normal[1] * width * s) / 2];
      return [by(a, m, widths[i]), by(b, m, widths[i]), by(c, n, widths[i + 1]), by(d, n, widths[i + 1])];
    });
  const [there, back] = [side(1), side(-1).reverse()];
  return `M${p(...there[0][0])}${there.map(([, b, c, d]) => `C${p(...b, ...c, ...d)}`).join('')}L${p(...back[0][3])}${back.map(([a, b, c]) => `C${p(...c, ...b, ...a)}`).join('')}z`;
}
const Branch = ({ on, widths, className = '' }: { on: Curve[]; widths: number[]; className?: string }) => <path className={`petal-band ${className}`.trim()} d={ribbon(on, widths)} />;

/* ------------------------------------------------------------------ the first fact, round 0 0 in units */

/** The left half of the arch, and its legs */
const ARCH: Curve = [[-130, 10], [-130, -62], [-92, -104], [0, -152]];
const mirrored = (curve: Curve) => curve.map(([x, y]) => [-x, y]).reverse() as Curve;
const LEG: Curve = [[-130, 60], [-130, 44], [-130, 26], [-130, 10]];
/** The whole of it as one stem: from its foot on the left to where it goes on to the right */
const archOf = (foot: Curve, on: Curve[]) => [foot, LEG, ARCH, mirrored(ARCH), mirrored(LEG), ...on];
const ARCHED = [6, 3.8, 4.8, 3, 4.8, 3.8];
const FOOT: Curve = [[-310, 330], [-210, 170], [-130, 170], [-130, 60]];

/** From the crown to the trunk, which passes 200 to the right of it: on a phone it turns down there and is the trunk,
 *  between two columns it is a branch of it */
const SHORT: Curve[] = [[at(HOOP, 128), at(186, 127), [200, 158], [200, 244]]];
const TO_TRUNK: Record<Form, { phone: Curve[]; two: Curve[] }> = {
  flower: { phone: SHORT, two: SHORT },
  sun: { phone: SHORT, two: SHORT },
  scroll: { phone: [[[0, 142], [70, 142], [100, 184], [146, 202]], [[146, 202], [182, 215], [200, 220], [200, 244]]], two: [[[0, 142], [70, 142], [100, 184], [146, 202]], [[146, 202], [170, 210], [188, 224], [200, 246]]] },
  arch: { phone: archOf(FOOT, [[[130, 60], [130, 116], [138, 142], [160, 170]], [[160, 170], [184, 200], [200, 212], [200, 244]]]), two: archOf(FOOT, [[[130, 60], [130, 116], [138, 142], [160, 170]], [[160, 170], [178, 192], [190, 214], [200, 240]]]) },
};
/** Over the top to the trunk between two columns, on a wide screen */
const OVER: Curve[] = [[[0, -142], [0, -226], [80, -214], [190, -212]], [[190, -212], [370, -208], [602, -244], [602, -148]]];

function Lead({ fact, form, tree }: { fact: Drawing; form: Form; tree: boolean }) {
  const few = fact.kind === 'count' && fact.n < 13 ? fact : null;
  const all = few ? few.most || few.n : 0;
  const long = Math.min(56, 300 / Math.max(1, all));
  const onArch = (i: number) => {
    const u = all > 1 ? ((i * 2) / (all - 1) - 1) * (all < 4 ? 0.62 : 0.82) : 0;
    if (!u) return { foot: ARCH[3], deg: 0, long };
    const [x, y] = pointOn(ARCH, 1 - Math.abs(u));
    const [a, b] = [pointOn(ARCH, 0.97 - Math.abs(u)), pointOn(ARCH, Math.min(1, 1.03 - Math.abs(u)))];
    const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    return { foot: [Math.sign(-u) * x, y] as Point, deg: -Math.sign(-u) * deg * -1, long };
  };
  // a wreath: they lean the way it grows, from its foot up the left side, over the top and down
  const onRing = (i: number) => {
    const deg = (i - (all - 1) / 2) * Math.min(75, 300 / all) - 30;
    return { foot: at(HOOP - 2, deg), deg: deg + 42, long };
  };
  const { phone, two } = TO_TRUNK[form];
  const widths = form === 'arch' ? [...ARCHED, 3] : form === 'scroll' ? [3.6, 3] : [3.4];
  return (
    <svg className="crown" viewBox="-200 -200 400 400" aria-hidden="true" focusable="false">
      <g className="to-trunk">
        <Branch on={phone} widths={[...widths, 1.6]} className="to-trunk--phone" />
        <Branch on={two} widths={[...widths, 1.6]} className="to-trunk--two" />
        <g className="to-trunk--two">
          <Petals of={[petal(flame(-1), 26, 6, -46, [200, -150], 1.4), petal(KEEL, 38, 8.4, 5, [200, -159], 1.6)]} />
        </g>
      </g>
      {tree && <Branch on={OVER} widths={[4.4, 3, 1.6]} className="to-trunk to-trunk--wide" />}
      {form === 'arch' ? (
        <>
          <Leaflets on={times(all, onArch)} most={few?.n} />
          {!few && fact.kind !== 'words' && <Lamp drawing={fact} />}
          {all % 2 === 0 && few && (
            <g transform={`translate(0 ${ARCH[3][1]})`}>
              <Hoop r={7} />
            </g>
          )}
        </>
      ) : form === 'scroll' ? (
        <>
          <Leaflets on={times(all, onRing)} most={few?.n} />
          <Hoop r={HOOP} edge={3.6} />
        </>
      ) : (
        <Crown drawing={fact} />
      )}
    </svg>
  );
}
/** What is no small number hangs in the arch, like the lamp in a prayer niche: a flower head by its stalk, a sign on a cord */
const Lamp = ({ drawing }: { drawing: Drawing }) => (
  <>
    <path className="stalk" d="M0-150V-128" />
    <g transform={`translate(0 -91)scale(.76 ${drawing.kind === 'count' ? '-.76' : '.76'})`}>
      <Bloom drawing={drawing} form={1} bare />
    </g>
  </>
);

/** How large the first figure and its words can be set in the circle that is left free, if they fit at all */
function sizesIn({ text, fact }: Said): { figure: number; words: number } | null {
  if (!fact.figure) return null;
  const [from, to] = fact.figure;
  const [before, letters, after] = [from, to - from, text.length - to];
  const wide = /\d/.test(text.slice(from, to)) ? 0.47 : 0.45;
  let best = null as { figure: number; words: number } | null;
  for (const words of [21, 22, 23, 24]) {
    for (let figure = 124; figure > 36; figure -= 2) {
      const row = words * 1.26;
      const lines = [...(before ? Array(Math.ceil((before * words * 0.43) / 190)).fill(Math.min(190, before * words * 0.43)) : []), letters * wide * figure];
      const rows = Math.ceil((after * words * 0.45) / 215);
      const high = (lines.length - 1 + rows) * row + figure * 0.9;
      const inside = (y: number, w: number) => Math.hypot(y, w / 2) < FREE - 3;
      if (!inside(high / 2, before ? lines[0] : lines[0] * 0.9) || letters * wide * figure > 2 * FREE - 22) continue;
      if (rows && (!inside(high / 2 - 4, 120) || (rows > 1 && !inside(high / 2 - row, 200)))) continue;
      if (!best || figure + 9 * words >= best.figure + 9 * best.words) best = { figure, words };
      break;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ the others on a wide screen */

const WIDE = 1280;
/** The middle of the crown there; from LEFT on the others have room */
const HEART: Point = [200, -16];
const LEFT = 432;

type Place = { x: number; y: number; up: boolean };

/** Where the stem runs: 0 is the middle of the band it swings in. The words stand over it and under it by turns */
function course(n: number, form: Form) {
  const words = Math.min(340, (2 * (WIDE - LEFT) - 34 * (n - 1)) / (n + 1));
  const step = n > 1 ? (WIDE - LEFT - words) / (n - 1) : 0;
  const bloom = Math.min(164, n > 1 ? step * 0.72 : 164);
  const swing = bloom * 0.42;
  const places = times(n, (i): Place => {
    const up = i % 2 === 0;
    return { x: LEFT + 56 + (n > 1 ? i * step : (WIDE - LEFT - words) / 2), y: (up ? swing : -swing) * (1 + near(i + 3, 0.07)), up };
  });
  const [x, y] = HEART;
  const out = moved(form === 'arch' ? archOf([[-150, 1000], [-150, 500], [-130, 240], [-130, 60]], [[[130, 60], [130, 130], [148, 188], [200, 188]]]) : [[[0, 142], [56, 142], [92, 190], [150, 190]]], x, y);
  // to the first place: out of the ring at its foot, from one leg of the arch, or as a side shoot of the stalk
  const shoot = form === 'flower' || form === 'sun';
  const wave: Curve[] = shoot ? [] : out;
  const start: Point = shoot ? [186, 236] : out[out.length - 1][3];
  let last = start;
  places.forEach((place, i) => {
    const d = place.x - last[0];
    const ends = i === n - 1 && form !== 'scroll';
    const foot: Point = [place.x, place.y];
    const from: Point = [last[0] + d * 0.5, i || !shoot ? last[1] : last[1] - 30];
    if (ends) {
      // the last one grows from the tip itself, which turns up or down into it
      const way = place.up ? 1 : -1;
      const turn: Point = [place.x - 26, place.y + way * 20];
      wave.push([last, from, [turn[0] - d * 0.36, turn[1]], turn], [turn, [place.x - 9, turn[1]], [place.x, place.y + way * 13], foot]);
    } else wave.push([last, from, [place.x - d * 0.46, place.y], foot]);
    last = foot;
  });
  if (form === 'scroll') {
    // out of the window at the right, however wide it is
    const [from, high] = last;
    wave.push([last, [from + 90, high], [from + 170, high * -0.4], [WIDE + 120, high * -1.1]], [[WIDE + 120, high * -1.1], [WIDE + 230, high * -1.46], [WIDE + 420, high * -1.2], [WIDE + 700, high * 0.3]]);
  }
  const thick = times(wave.length + 1, (i) => (form === 'scroll' ? 3.2 + 2.4 * Math.min(1, i / (wave.length - 1)) : form === 'arch' ? ARCHED[i] || 3.8 - (0.16 * i) : 4.6 - (1.8 * i) / wave.length));
  if (form !== 'scroll') thick[wave.length] = 1.5;
  const stalk: Curve[] =
    form === 'flower' ? [[[-700, 150], [-430, 170], [-190, 238], [-90, 262]], [[-90, 262], [10, 286], [110, 262], start], [start, [204, 228], [200, 190], [200, 130]]]
    : form === 'sun' ? [[[128, 1000], [128, 620], [150, 330], start], [start, [198, 206], [200, 170], [200, 118]]]
    : [];
  return { places, words, bloom, wave, thick, stalk };
}

/* ------------------------------------------------------------------ the trunk on a narrow one */

/** Beside one fact, whatever its height: through the middle at its ends and halfway, where something grows. Strongest at
 *  the foot of the box, out of which it comes */
const TRUNK: Curve[] = [[[12, 0], [15.4, 17], [15.4, 33], [12, 50]], [[12, 50], [8.6, 67], [8.6, 83], [12, 100]]];
const Trunk = ({ foot }: { foot?: boolean }) => (
  <svg className="trunk" viewBox="0 0 24 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path className="petal-band" d={ribbon(TRUNK, [1.6, 3.6, foot ? 6 : 1.6])} />
  </svg>
);

/* ------------------------------------------------------------------ */

export function Stem(card: Card) {
  const points = pointsOf(card.list);
  const [first, ...others] = points;
  const n = others.length;
  const lead = first.fact.drawing;
  const sizes = sizesIn(first);
  const few = lead.kind === 'count' && lead.n < 13;
  const form: Form = !sizes ? 'arch' : lead.kind === 'round' ? 'flower' : few ? (n > 3 ? 'scroll' : 'arch') : lead.kind === 'count' ? 'sun' : 'arch';
  const tree = n > 5;
  const { places, words, bloom, wave, thick, stalk } = course(n, form);
  // beside the first fact as many as are as high as it is, then two by two
  const beside = n < 4 ? n : n % 2 ? 3 : 2;
  const seen: Record<string, number> = {};
  const { figure, words: small } = sizes && form !== 'arch' ? sizes : { figure: 104, words: 23 };

  return (
    <FactBox
      card={card}
      points={points}
      name={`stem ${tree ? 'on-trunk' : 'on-wave'} form--${form}${form === 'arch' && !few && lead.kind !== 'words' ? ' has-lamp' : ''}`}
      style={{ '--beside': beside, '--rows': Math.ceil(n / 2), '--words': Math.round(words), '--bloom': Math.round(bloom) } as React.CSSProperties}
      behind={
        !tree && (
          <svg className="wave" viewBox={`0 0 ${WIDE} 100`} aria-hidden="true" focusable="false">
            <g transform="translate(0 50)">
              <Branch on={wave} widths={thick} />
              {stalk.length > 0 && <Branch on={stalk} widths={[6.4, 6.4, 4.6, 3.4].slice(-1 - stalk.length)} />}
            </g>
          </svg>
        )
      }
      place={(point, i) => {
        if (!i) {
          return {
            name: 'fact--lead',
            style: { '--figure': figure, '--small': small } as React.CSSProperties,
            drawing: (
              <>
                <Lead fact={lead} form={form} tree={tree} />
                {n > 0 && <Trunk />}
              </>
            ),
          };
        }
        const { drawing } = point.fact;
        const kind = `${drawing.kind}${drawing.kind === 'count' ? drawing.of : ''}`;
        const { x, y, up } = places[i - 1];
        const right = i <= beside || (i - beside) % 2 === 0;
        return {
          name: up ? 'fact--up' : 'fact--down',
          // hundreds and thousands may be larger than their neighbours
          style: { ...(drawing.kind === 'count' && drawing.n > 160 && { '--bloom': Math.round(bloom * 1.3) }), '--x': p(x), '--y': p(y), '--two': right ? -1 : 1, '--tree': i % 2 ? 1 : -1, '--i': i } as React.CSSProperties,
          drawing: (
            <>
              <Trunk foot={i === n} />
              <Bloom drawing={drawing} form={tree || drawing.kind !== 'count' ? (seen[kind] = (seen[kind] ?? -1) + 1) : up ? 0 : 1} />
            </>
          ),
        };
      }}
    />
  );
}
