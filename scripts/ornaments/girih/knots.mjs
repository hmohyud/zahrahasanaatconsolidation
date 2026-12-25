import { at, beads, bezier, f, ngon, spin, svg } from '../tools.mjs';
import { add, inset, plait, sub } from '../girih.mjs';
import { define, put, shape } from './tools.mjs';

const RAD = Math.PI / 180;
const length = ([x, y]) => Math.hypot(x, y);
const angle = ([x, y]) => Math.atan2(y, x) / RAD;

/* ------------------------------------------------------------------ the weave */

/** Straps woven after a plan. Every line of the plan (- and |) is a crossing of two straps, every point (o) an eye
 *  that they go around. Where a line is left out they pass each other by, and where a row ends they turn back: no
 *  strap has an end. `place` says where a sign of the plan (column, row) lies. */
function weave(plan, place, width) {
  const eyes = new Map();
  plan.forEach((row, r) => [...row].forEach((sign, k) => {
    if (sign !== '-' && sign !== '|') return;
    const [x, y] = sign === '-' ? [1, 0] : [0, 1];
    const [a, b] = [place(k - x, r - y), place(k + x, r + y)];
    const crossing = { c: add(a, sub(b, a), 0.5), from: [], to: [] };
    // straps run straight on through the weave, so the longer an eye is the flatter they cross
    const lean = Math.atan2(length(sub(place(k + y, r + x), place(k - y, r - x))), length(sub(b, a))) / RAD;
    for (const [key, c, other] of [[`${k - x} ${r - y}`, a, b], [`${k + x} ${r + y}`, b, a]]) {
      if (!eyes.has(key)) eyes.set(key, { c, sides: [] });
      eyes.get(key).sides.push({ crossing, lean, turn: angle(sub(other, c)) });
    }
  }));
  for (const eye of eyes.values()) {
    eye.sides.sort((a, b) => a.turn - b.turn);
    // round the eye from each crossing to the next; an arc lies on top where it begins and goes under where it ends
    eye.arcs = eye.sides.map((side, i) => {
      const next = eye.sides[(i + 1) % eye.sides.length];
      const arc = { from: side.crossing, to: next.crossing, way: next === side ? point(eye.c, side, width) : bow(side, next, width) };
      arc.from.from.push(arc);
      arc.to.to.push(arc);
      return arc;
    });
  }
  return [...eyes.values()];
}
/** From a along one direction to b, where it arrives against the other; `bend` is how far it turns on the way */
function arch(a, go, b, come, bend) {
  const reach = 0.39 * length(sub(b, a));
  const n = Math.max(1, Math.round(Math.abs(bend) / 27));
  return Array.from({ length: n + 1 }, (_, i) => bezier([a, add(a, at(reach, go)), add(b, at(reach, come)), b], i / n));
}
function bow(side, next, width) {
  const [go, come] = [side.turn + 180 - side.lean, next.turn + 180 + next.lean];
  const [a, b] = [add(side.crossing.c, at(0.64 * width, go)), add(next.crossing.c, at(0.64 * width, come))]; // straight where straps cross
  return arch(a, go, b, come, ((next.turn - side.turn + 360) % 360) - 180 + side.lean + next.lean);
}
/** The end of a row, where a strap turns back: a keel arch lying on its side */
function point(c, { crossing, turn, lean }, width) {
  const half = length(sub(c, crossing.c));
  const top = [half, 0.32 * half + 0.45 * width];
  const tip = 2.3 * half;
  const shoulder = at(1.8 * width, 155, tip);
  const side = [...arch(at(0.64 * width, lean), lean, top, 180, 60), ...arch(top, 0, shoulder, 155, 60).slice(1)];
  return [...side.map(([x, y]) => [x, -y]), [tip, 0], ...side.reverse()].map((p) => add(crossing.c, spin(p, turn + 180)));
}
/** The arcs joined to straps, for plait(): on along one arc, back along the one that it meets below a crossing */
function straps(eyes) {
  const left = new Set(eyes.flatMap((eye) => eye.arcs));
  const other = (list, arc) => list.find((o) => o !== arc);
  const ways = [];
  for (let [arc] = left; arc; [arc] = left) {
    const way = [];
    for (; left.delete(arc); arc = other(arc.from.from, arc)) {
      way.push(...arc.way);
      arc = other(arc.to.to, arc);
      left.delete(arc);
      way.push(...[...arc.way].reverse());
    }
    ways.push([...way, way[0]]);
  }
  return ways;
}
/** Runs of points as one path that is round where they bend a little: a point there is the control point of a curve
 *  from the middle of the line before it to the middle of the next */
function curved(list) {
  let pen = [0, 0];
  const step = (p) => {
    const to = p.map((n) => Math.round(n * 10));
    const [x, y] = to.map((n, i) => f((n - pen[i]) / 10));
    pen = to;
    return x + (y[0] === '-' ? '' : ' ') + y;
  };
  return list.map((points) => {
    const [first, ...rest] = points.map((p, i) => {
      const [before, after] = [points[i - 1], points[i + 1]];
      const bend = before && after ? Math.abs(((angle(sub(after, p)) - angle(sub(p, before)) + 540) % 360) - 180) : 180;
      return { p, bend, near: before && after && Math.min(length(sub(p, before)), length(sub(after, p))) / 2 };
    }).filter(({ bend }) => bend > 1);
    const isRound = (o) => o?.bend < 40;
    const towards = (o, to) => add(o.p, sub(to.p, o.p), o.near / length(sub(to.p, o.p)));
    let path = `m${step(first.p)}`;
    rest.forEach((o, i) => {
      const [before, after] = [rest[i - 1] || first, rest[i + 1]];
      if (!isRound(o)) path += `l${step(o.p)}`;
      else if (isRound(before)) path += `t${step(isRound(after) ? add(o.p, sub(after.p, o.p), 0.5) : towards(o, after))}`;
      else {
        path += `l${step(towards(o, before))}`;
        const start = pen;
        const control = step(o.p);
        pen = start; // both points of a curve are counted from where it starts
        path += `q${control} ${step(isRound(after) ? add(o.p, sub(after.p, o.p), 0.5) : towards(o, after))}`;
      }
    });
    return path;
  }).join('');
}

/* ------------------------------------------------------------------ the stars */

/** An inlaid star of straps: n points that reach to r, each joined to the k-th after it. One of its rays is drawn and
 *  turned around. `hole` is a ring with pearls and a flower in it, for a star whose lines would crowd in the middle. */
function star(n, k, r, hole) {
  const width = Math.min(3.4, 0.13 * r);
  const tips = ngon(n, r);
  const ways = [];
  for (const left = new Set(tips.keys()); left.size; ) {
    const [start] = left;
    const way = [tips[start]];
    for (let i = start; left.delete(i); way.push(tips[i])) i = (i + k) % n;
    ways.push(way);
  }
  const isFirst = (points) => (angle(points[0].map((_, i) => points.reduce((sum, p) => sum + p[i], 0))) / 360 + 1.4 / n + 1) % 1 < 1 / n;
  const meets = (m) => (r * Math.cos((k * Math.PI) / n)) / Math.cos((m * Math.PI) / n); // how far out a line meets the m-th after it
  const inlay = [0.3, 0.12, 0.24].slice(0, k / 2).map((wash, d) => {
    const rhomb = [[0, 0], [1, 1], [2, 0], [1, -1]].map(([ring, side]) => at(meets(k - d - ring), (180 * (d + side)) / n));
    return shape(`stroke='none' fill-opacity='${wash}'`, [inset(rhomb, width)]);
  });
  const id = `ray${n}`;
  const rays = `<g id='${id}'>${inlay.join('')}${shape("fill='none'", plait(ways, width).filter(isFirst), '')}</g>` +
    tips.slice(1).map((_, i) => `<use href='#${id}' transform='rotate(${(360 * (i + 1)) / n})'/>`).join('');
  if (!hole) return `${rays}<circle r='${f(0.7 * width)}' stroke='none'/>`;
  const petals = Array.from({ length: 8 }, (_, i) => {
    const [one, tip, other] = [[0.54, -26], [0.96, 0], [0.54, 26]].map(([d, a]) => at(d * (hole - 6), 45 * i + a).map(f).join(' '));
    return `M0 0Q${one} ${tip}Q${other} 0 0`;
  });
  const ring = (R) => `M${-R} 0a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`;
  return `<clipPath id='hole'><path clip-rule='evenodd' d='${ring(2 * r)}${ring(hole)}'/></clipPath><g clip-path='url(#hole)'>${rays}</g>` +
    `<g fill='none'><circle r='${hole}'/><circle r='${hole - 5}' stroke-width='.8'/>${beads(hole - 2.5, 28, 1.7)}</g><path fill-opacity='.3' stroke-width='.7' d='${petals.join('')}'/>`;
}

/* ------------------------------------------------------------------ the piece */

/** Straps with pearls, woven around stars. Towards the words crossing after crossing is left out: of the fabric three
 *  strands go on, without pearls and with less and less inlay, and turn back. `value` falls from 1 at the edge to 0. */
function knot({ box, plan, place, value, width, line, stars }) {
  const eyes = weave(plan, place, width);
  const lines = (style, list) => `<path ${style} d='${curved(list.filter((points) => points.some(([x]) => x < box[0] + box[2])))}'/>`;
  const inlay = [0.07, 0.14, 0.21, 0.28].map((wash, i) => {
    const some = eyes.filter(({ c }) => Math.min(4, Math.ceil(4 * value(c))) === i + 1);
    return lines(`stroke='none' fill-opacity='${wash}'`, some.map(({ arcs }) => inset(arcs.flatMap((arc) => [arc.from.c, ...arc.way]), 0.74 * width)).map((eye) => [...eye, eye[0]]));
  });
  const tight = eyes.flatMap((eye) => eye.arcs).filter(({ way }) => value(way[way.length >> 1]) > 0.55);
  const set = plan.flatMap((row, r) => [...row].flatMap((sign, k) => (stars[sign] ? [put(sign, place(k, r))] : [])));
  return svg(box, `${define(stars)}<g stroke='#000'>${inlay.join('')}${set.join('')}${lines(`fill='none' stroke-width='${line}'`, plait(straps(eyes), width))}` +
    `${lines(`fill='none' stroke-width='${f(width / 5.5)}' stroke-linecap='round' stroke-dasharray='.1 ${f(width / 2)}'`, tight.map((arc) => [arc.from.c, ...arc.way]))}</g>`);
}
export function knots() {
  return {
    'girih-knots': knot({
      box: [-44, 0, 716, 556], // the longest strand stops short of the words
      plan: [
        '          o-o-o-o-o-o-o',
        '            | | | | | |',
        'o-o-o-o-o-o-o-o-o-o-o-o',
        '    | | | | | |     | |',
        '  o-o-o-o-o-o-o     o-o',
        '            | |  S  | |',
        '            o-o     o-o',
        '            | |     | |',
        '    o-o-o-o-o-o-o-o-o-o',
        '        | | | | |   | |',
        '      o-o-o-o-o-o s o-o',
        '              | |   | |',
        '              o-o-o-o-o',
        '              | | | | |',
        '        o-o-o-o-o-o-o-o',
        '            | | | | | |',
        '          o-o-o-o-o-o-o',
        '                  | | |',
        '                o-o-o-o',
      ],
      place: (k, r) => [704 - (52 * (1.024 ** (11 - k / 2) - 1)) / 0.024, 29 * r - 3],
      value: ([x]) => (x - 90) / 470,
      width: 11,
      line: 1.15,
      stars: { S: star(16, 6, 60, 27), s: star(8, 3, 31) },
    }),
    'girih-knots-small': knot({
      box: [0, 0, 390, 128],
      plan: [
        '            o-o-o-o-o',
        '              | | | |',
        'o-o-o-o-o-o-o-o-o-o-o',
        '              |   | |',
        '    o-o-o-o-o-o s o-o',
        '              |   | |',
        '        o-o-o-o-o-o-o',
      ],
      place: (k, r) => [408 - (32 * (1.03 ** (10 - k / 2) - 1)) / 0.03, 17.5 * r - 3],
      value: ([x]) => (x - 20) / 290,
      width: 7.4,
      line: 1.05,
      stars: { s: star(8, 3, 18) },
    }),
  };
}
