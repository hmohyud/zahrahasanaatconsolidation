/** Strapwork: lines that pass over and under each other in turn, as in carved and inlaid wood */
import { stem } from './plant.mjs';

/** Where two short pieces a-b and c-d cross, as parts of their lengths, or nothing */
function meet(a, b, c, d) {
  const [rx, ry, sx, sy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const [qx, qy] = [c[0] - a[0], c[1] - a[1]];
  const [t, u] = [(qx * sy - qy * sx) / den, (qx * ry - qy * rx) / den];
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? { t, u, sin: Math.abs(den) / (Math.hypot(rx, ry) * Math.hypot(sx, sy)) } : null;
}

/** Strands woven into each other. Each is { line, width }, `line` as measured() gives it; every one of them goes
 *  over at one crossing and under at the next. Gives them painted, back to front */
export function woven(strands, { first = true } = {}) {
  const passes = strands.map(() => []);
  const pairs = [];
  strands.forEach((a, i) => {
    for (let j = i; j < strands.length; j++) {
      const b = strands[j];
      const [p, q] = [a.line.pts, b.line.pts];
      for (let m = 0; m < p.length - 1; m++) {
        for (let n = i === j ? m + 2 : 0; n < q.length - 1; n++) {
          if (Math.abs(p[m][0] - q[n][0]) > 12 || Math.abs(p[m][1] - q[n][1]) > 12) continue;
          const x = meet(p[m], p[m + 1], q[n], q[n + 1]);
          if (!x) continue;
          const s = a.line.way[m] + x.t * (a.line.way[m + 1] - a.line.way[m]);
          const r = b.line.way[n] + x.u * (b.line.way[n + 1] - b.line.way[n]);
          if (i === j && (r - s < 8 || (s < 4 && a.line.length - r < 4))) continue; // a line's own start and end
          const pair = [{ of: i, s, other: b.width, sin: x.sin }, { of: j, s: r, other: a.width, sin: x.sin }];
          pair.forEach((one, k) => {
            one.twin = pair[1 - k];
            passes[one.of].push(one);
          });
          pairs.push(pair);
        }
      }
    }
  });
  for (const list of passes) list.sort((a, b) => a.s - b.s).forEach((one, k) => Object.assign(one, { list, k }));
  // over, under, over: from one crossing the rest follows
  const settle = (one, over) => {
    if (one.over !== undefined) return;
    one.over = over;
    const next = [one.list[one.k - 1], one.list[one.k + 1]].filter(Boolean);
    return [[one.twin, !over], ...next.map((o) => [o, !over])];
  };
  for (const [start] of pairs) {
    const todo = [[start, first]];
    while (todo.length) todo.push(...(settle(...todo.pop()) || []));
  }
  const whole = strands.map((x) => stem(x.line, () => x.width, { gap: 0 }));
  const over = pairs.map((pair) => {
    const one = pair.find((o) => o.over);
    const { line, width } = strands[one.of];
    const half = Math.min(18, one.other / 2 / Math.max(0.35, one.sin) + 2.4);
    return stem(line, () => width, { from: one.s - half, to: one.s + half });
  });
  return [...whole, ...over].join('');
}
