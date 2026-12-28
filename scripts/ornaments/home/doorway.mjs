/**
 * The doorways of the closing call: seven, as many as there are programmes, one behind the other, and light in
 * the last ("every doorway leads to another"). Keel arches after the front of the al-Aqmar mosque in Cairo
 * (519/1125): around the first run mouldings, a string of pearls, a vine carved into the stone, and the flutes of
 * a shell. x is 0 at the first arch's middle, y is 0 where it springs.
 *
 * Painted in white on black, back to front, as a mask: each wall hides what stands behind it outside its opening.
 */
import { f, curves } from '../tools.mjs';
import { between, ease, flow, keelArch, range } from './tools.mjs';

const P = (p) => `${f(p[0])} ${f(p[1])}`;

/** The vine in its band: the stem winds from side to side, and in every bend a shoot coils round to a leaf.
 *  `pts` is the line it follows (points with a direction, and its length), `half` half the band's width.
 *  The last piece runs straight to a boss at the arch's point, where the other half meets it. */
function vine({ pts, length }, half) {
  const way = length - half * 1.35;
  const n = Math.round(way / (half * 2.05));
  const step = way / n;
  const put = ([s, t]) => {
    const u = Math.min(pts.length - 1.001, Math.max(0, (s / length) * (pts.length - 1)));
    const [a, b, k] = [pts[Math.floor(u)], pts[Math.floor(u) + 1], u % 1];
    const d = [0, 1].map((i) => between(a[2][i], b[2][i], k));
    return [between(a[0], b[0], k) + d[1] * t, between(a[1], b[1], k) - d[0] * t];
  };
  const R = half * 0.9;
  const stem = [...range(n * 14, 0, way).map((s) => put([s, R * Math.sin((Math.PI * s) / step) * Math.min(1, (way - s) / (step * 0.3))])), put([length - half * 0.62, 0])];
  const [shoots, leaves] = [[], []];
  const leaf = [[0, 0], [1, -2.6, -1.4, -4, 0.6, -6], [2.6, -7.6, 5.4, -6, 5, -3.4], [7, -5, 10, -3, 12, 0.6], [9.4, 3.6, 6.6, 4.6, 4.8, 3], [5, 5.6, 2.4, 7, 0.6, 5.6], [-1.2, 4, 0.6, 2.4, 0, 0]];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? -1 : 1; // the stem passes on this side of the bend
    const coil = (u) => {
      const a = u * 5.15;
      const q = between(step / 2, R * 0.33, u ** 0.8);
      return [(i + 0.5) * step + q * Math.cos(a), -side * q * Math.sin(a) * between(R / (step / 2), 1, ease(0, 0.6, u))];
    };
    shoots.push(range(40, 0.02, 1).map((u) => put(coil(u))));
    const [p, q] = [coil(0.985), coil(1)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const k = half / 15;
    const on = (x, y) => put([q[0] + (d[0] * x - d[1] * y) * k, q[1] + (d[1] * x + d[0] * y) * k]);
    leaves.push({ start: on(...leaf[0]), by: leaf.slice(1).map((c) => [0, 2, 4].flatMap((j) => on(c[j], c[j + 1]))), close: true });
  }
  const [, y] = pts[pts.length - 1];
  const ring = (r) => `M${f(-r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0-${f(2 * r)} 0`;
  return { stem: flow([stem, ...shoots], 0.12), leaves: curves(leaves), boss: ring(half * 0.62) + ring(half * 0.3) };
}

/** The shell's flutes, side by side around the arch between the distances `foot` and `tip`: the ribs, their
 *  rounded ends, the hollow inside each, and a pearl between every two */
function flutes(arch, { foot, tip, n, cap }) {
  const step = 90 / n;
  const on = (d) => (deg) => arch.at(deg, d);
  const [low, high, over, end] = [foot, tip - cap, tip + cap * 0.32, foot + 9].map(on);
  const [ribs, caps, hollows, pearls] = [[], [], [], []];
  for (let i = 0; i <= 2 * n; i++) {
    const a = 180 - i * step;
    ribs.push(`M${P(low(a))}L${P(high(a))}`);
    if (i === 2 * n) break;
    const b = a - step;
    caps.push(`M${P(high(a))}C${P(over(a))} ${P(over(b))} ${P(high(b))}`);
    // the hollow keeps the same distance from the ribs all along
    const [p, q] = [high(a), high(b)];
    const inset = 6.5 / Math.hypot(p[0] - q[0], p[1] - q[1]);
    const [p0, q0] = [end(a), end(b)];
    const inset0 = 6.5 / Math.hypot(p0[0] - q0[0], p0[1] - q0[1]);
    const inner = on(tip + cap * 0.32 - 9.5);
    const [l, r, l0, r0] = [a - step * inset, b + step * inset, a - step * inset0, b + step * inset0];
    hollows.push(`M${P(end(l0))}L${P(high(l))}C${P(inner(l))} ${P(inner(r))} ${P(high(r))}L${P(end(r0))}Z`);
    if (i) pearls.push(`M${P(arch.at(a, tip - cap * 0.4))}h0`);
  }
  return { ribs: ribs.join(''), caps: caps.join(''), hollows: hollows.join(''), pearls: pearls.join('') };
}

/** A turned shape and its mirror image around x: [half width, height], or a curve to it */
const turnedOn = (x, parts) => [1, -1].map((s) => parts.map((p, i) => (i ? (p.length === 2 ? `L${f(x + s * p[0])} ${f(p[1])}` : `Q${f(x + s * p[0])} ${f(p[1])} ${f(x + s * p[2])} ${f(p[3])}`) : `M${f(x + s * p[0])} ${f(p[1])}`)).join('')).join('');

/** A slender column from the floor (y = 0) up to `tall`: base, a shaft with flutes twisting around it, a
 *  capital of leaves, and the block the arch stands on */
function column(x, tall) {
  const up = (y) => y - (tall - 218);
  const rule = (y, w) => `M${f(x - w)} ${f(y)}H${f(x + w)}`;
  const round = (w, y, r) => `M${f(x - w)} ${f(y)}a${r / 2} ${r / 2} 0 0 1 0-${r}H${f(x + w)}a${r / 2} ${r / 2} 0 0 1 0 ${r}Z`;
  const base = `M${f(x - 25)} 0V-13H${f(x + 25)}V0${round(22, -13, 9)}${turnedOn(x, [[18, -22], [18, -24.5], [14.6, -27, 14.8, -33], [14.8, -36]])}${round(16.4, -36, 7.2)}`;
  const w = 13;
  const [y0, y1] = [-47, up(-152)];
  const shaft = turnedOn(x, [[16, -43.2], [w, -43.6, w, y0], [w - 0.8, y1]]);
  const twist = [];
  for (let k = -2; k < (y0 - y1) / 26; k++) {
    const pts = range(24, -Math.PI / 2, Math.PI / 2).map((t) => [x + (w - 0.4) * Math.sin(t), y0 - 26 * k - 30 * (t / Math.PI + 0.5)]);
    const kept = pts.filter(([, y]) => y <= y0 + 1 && y >= y1);
    if (kept.length > 3) twist.push(kept);
  }
  const bell = turnedOn(x, [[11.6, up(-157.2)], [11.6, up(-175), 23.5, up(-195)]]);
  const leaf = (cx, y, h, half, lean = 0) =>
    `M${f(cx - half * 0.6)} ${f(y)}C${f(cx - half * 1.3)} ${f(y - h * 0.4)} ${f(cx - half * 1.1 + lean)} ${f(y - h * 0.8)} ${f(cx + lean)} ${f(y - h)}C${f(cx + half * 1.1 + lean)} ${f(y - h * 0.8)} ${f(cx + half * 1.3)} ${f(y - h * 0.4)} ${f(cx + half * 0.6)} ${f(y)}M${f(cx)} ${f(y)}Q${f(cx + lean * 0.3)} ${f(y - h * 0.5)} ${f(cx + lean)} ${f(y - h * 0.82)}`;
  const leaves = leaf(x, up(-157.2), 26, 6) + leaf(x - 9, up(-157.2), 25, 3.6, -5) + leaf(x + 9, up(-157.2), 25, 3.6, 5) + leaf(x - 6, up(-178), 17, 4.4, -2) + leaf(x + 6, up(-178), 17, 4.4, 2);
  const block = `M${f(x - 27)} ${f(up(-205))}V${f(up(-199))}Q${f(x)} ${f(up(-193))} ${f(x + 27)} ${f(up(-199))}V${f(up(-205))}M${f(x - 28)} ${f(-tall)}V${f(up(-205))}H${f(x + 28)}V${f(-tall)}Z`;
  return { bold: base + shaft + round(13.4, up(-152), 5.2) + bell + block, fine: rule(-24.5, 18) + leaves + flow(twist, 0.1) };
}

/** `arch` seven times in true perspective: equal distances, each drawn smaller about the point the eye is on.
 *  `dress(i, w)` gives what is drawn on the wall around opening i, where w(px) is a line that ends up px wide.
 *  `part`: 'all' of it, or for a moment in two layers (styles/looks/moments.css) the passage while it is still 'dark', and
 *  the 'light' alone, from the last doorway out over the steps */
function passage({ arch, floor, eye, box, apart, thick, light, dress, part = 'all' }) {
  const [x0, y0, w0, h0] = box;
  const at = (depth) => 1 / (1 + depth);
  const place = (k, body) => `<g transform='translate(${f(eye[0] * (1 - k))} ${f(eye[1] * (1 - k))})scale(${k.toFixed(4)})'>${body}</g>`;
  const opening = (d = 0) => `M-${f(arch.half + d)} ${f(floor)}V0${arch.head(d).replace(/^M\S+ 0/, '')}V${f(floor)}`;
  /** The opening as it stands `k` as large, all its places worked out: two of them in one path, and the second is a hole in the first */
  const openingAt = (k) => {
    const on = (n, i) => (eye[i] * (1 - k) + n * k).toFixed(2);
    return `${opening().replace(/([MLHVA])([^MLHVA]*)/g, (_, sign, given) => {
      const n = given.match(/-?\d*\.?\d+/g).map(Number);
      if (sign === 'H' || sign === 'V') return sign + on(n[0], sign === 'V' ? 1 : 0);
      const [x, y] = n.slice(-2);
      return `${sign}${sign === 'A' ? `${[n[0] * k, n[1] * k].map((r) => r.toFixed(2)).join(' ')} ${n.slice(2, 5).join(' ')} ` : ''}${on(x, 0)} ${on(y, 1)}`;
    })}Z`;
  };
  const grey = (v) => `#${Math.round(v * 255).toString(16).padStart(2, '0').repeat(3)}`;
  const spot = (k, x, y) => `${f(eye[0] + (x - eye[0]) * k)} ${f(eye[1] + (y - eye[1]) * k)}`;
  const out = [`<path d='M${x0} ${y0}h${w0}v${h0}h-${w0}z' fill='${part === 'dark' ? '#1d1d1d' : 'url(#l)'}' stroke='none'/>`];
  const alone = part === 'light';
  /** How strong the light is on the sides of doorway i, and on the floor behind it */
  const [onSides, onFloor] = { all: [(i) => 0.1 + 0.05 * i, (i) => 0.05 + 0.055 * i], dark: [(i) => 0.09 + 0.012 * i, (i) => 0.05 + 0.012 * i], light: [(i) => 0.05 + 0.095 * i, (i) => 0.07 + 0.09 * i] }[part];
  for (let i = 6; i >= 0; i--) {
    const [k, back] = [at(apart * i), at(apart * i + thick)];
    const w = (px) => (px / k).toFixed(2);
    const far = 4000;
    out.push(
      // the wall, and the depth of its opening catching a little of the light
      place(back, `<path d='M-${far}-${far}H${far}V${far}H-${far}Z${opening()}Z' fill='#000' fill-rule='evenodd' stroke='none'/>${alone ? '' : `<path d='${opening()}' stroke-width='${((0.7 * 1) / back).toFixed(2)}'/>`}`),
      `<path d='${openingAt(k)}${openingAt(back)}' fill='${grey(onSides(i))}' fill-rule='evenodd' stroke='none'/>`,
      alone ? '' : place(k, dress(i, w, opening)),
    );
    if (i) {
      // the floor up to the next wall, lighter the deeper it lies
      const near = at(apart * (i - 1) + thick);
      const h = arch.half;
      out.push(`<path d='M${spot(k, -h, floor)}L${spot(near, -h, floor)}H${f(eye[0] + (h - eye[0]) * near)}L${spot(k, h, floor)}Z' fill='${grey(onFloor(i))}'${alone ? " stroke='none'" : " stroke-width='.7'"}/>`);
      if (!alone) for (const x of [-0.5, 0, 0.5]) out.push(`<path d='M${spot(k, x * h, floor)}L${spot(near, x * h, floor)}' stroke-width='.6' stroke='#888'/>`);
    }
  }
  // it falls out over the steps
  if (alone) out.push(`<path d='M${-arch.half} ${floor}H${arch.half}L${arch.half + 60} ${y0 + h0}H${-arch.half - 60}Z' fill='url(#s)' stroke='none'/>`);
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box.map(f).join(' ')}'><defs><radialGradient id='l' gradientUnits='userSpaceOnUse' cx='${eye[0]}' cy='${eye[1]}' r='${light}'><stop stop-color='${alone ? '#fff' : '#e8e8e8'}'/><stop offset='1' stop-color='${alone ? '#8c8c8c' : '#777'}'/></radialGradient>${alone ? `<radialGradient id='s' gradientUnits='userSpaceOnUse' cx='${eye[0]}' cy='${floor}' r='${arch.half * 1.05}'><stop stop-color='${grey(0.26)}'/><stop offset='1' stop-color='#000'/></radialGradient>` : ''}</defs>` +
    `<mask id='m' maskUnits='userSpaceOnUse' x='${x0}' y='${y0}' width='${w0}' height='${h0}'><g fill='none' stroke='#fff' stroke-linejoin='round'>${out.join('')}</g></mask><path d='M${x0} ${y0}h${w0}v${h0}h-${w0}z' mask='url(#m)'/></svg>`
  );
}

/** For a window 1440 wide: the first arch's middle at 1230, so the window's right edge cuts its shoulder */
export function doors(part) {
  const arch = keelArch({ half: 300, round: 210, turn: 62, hollow: 1500 });
  const floor = 172;
  const v = vine(arch.side(36), 13.6);
  const s = flutes(arch, { foot: 58, tip: 142, n: 16, cap: 19 });
  const plain = flutes(arch, { foot: 30, tip: 78, n: 14, cap: 14 });
  const c = [-336, -424].map((x) => column(x / 0.7, floor / 0.7));
  const pearls = (d, n) => `stroke-linecap='round' pathLength='${n}' stroke-dasharray='0 1'`;
  const dress = (i, w, line) => {
    if (i === 0)
      return (
        `<path d='${s.hollows}' fill='#262626' stroke-width='.6'/><path d='${s.ribs}' stroke-width='.9'/><path d='${s.caps}' stroke-width='1.2'/><path d='${s.pearls}' stroke-width='3.4' stroke-linecap='round'/>` +
        `<path d='${line(1)}' stroke-width='1.8'/><path d='${line(6)}${line(17)}' stroke-width='.8'/><path d='${line(11.5)}' stroke-width='3' ${pearls(11.5, 172)}/>` +
        `<path d='${arch.head(20.5)}${arch.head(52)}' stroke-width='1.2'/><path d='${arch.head(55.5)}' stroke-width='.7'/>` +
        `<g id='v'><path d='${v.stem}' stroke-width='1.1'/><path d='${v.leaves}' fill='#444' stroke-width='.9'/></g><use href='#v' transform='scale(-1 1)'/><path d='${v.boss}' stroke-width='1.1'/>` +
        `<path d='M-355.5 0H-446v5H-355.5M-441 5v4H-355.5' stroke-width='1'/><g transform='translate(0 ${floor})scale(.7)'><path d='${c[0].bold}${c[1].bold}' stroke-width='1.7'/><path d='${c[0].fine}${c[1].fine}' stroke-width='1.1'/></g>` +
        // three steps up to it, the lowest reaching for the words
        `<path d='M-456 ${floor}H220M-456 ${floor}V${floor + 13}M-490 ${floor + 13}H220M-490 ${floor + 13}V${floor + 27}M-545 ${floor + 27}H220' stroke-width='1.2'/><path d='M-549 ${floor + 27}h0' stroke-width='6' stroke-linecap='round'/>`
      );
    if (i === 1)
      return (
        `<path d='${plain.ribs}' stroke-width='${w(0.7)}'/><path d='${plain.caps}' stroke-width='${w(0.9)}'/><path d='${line(1)}' stroke-width='${w(1.4)}'/><path d='${line(7)}${line(20)}' stroke-width='${w(0.7)}'/><path d='${line(13.5)}' stroke-width='${w(2.5)}' ${pearls(13.5, 150)}/><path d='${arch.head(27)}' stroke-width='${w(0.7)}'/>`
      );
    if (i < 4) return `<path d='${line(1)}' stroke-width='${w(1.2)}'/><path d='${line(9)}${line(27)}' stroke-width='${w(0.65)}'/><path d='${line(18)}' stroke-width='${w(2.2)}' ${pearls(18, 130)}/>`;
    return `<path d='${line(1)}' stroke-width='${w(1.1)}'/><path d='${line(14)}' stroke-width='${w(0.6)}'/>`;
  };
  return passage({ arch, floor, eye: [-70, 30], box: [-560, -540, 770, 755], apart: 0.42, thick: 0.05, light: 120, dress, part });
}

/** For a phone 390 wide: the same doorways at the foot of the section, fewer things on each */
export function doorsPhone() {
  const arch = keelArch({ half: 150, round: 105, turn: 62, hollow: 750 });
  const floor = 92;
  const v = vine(arch.side(24.5), 9.4);
  const s = flutes(arch, { foot: 39, tip: 88, n: 12, cap: 13 });
  const pearls = (n) => `stroke-linecap='round' pathLength='${n}' stroke-dasharray='0 1'`;
  const c = [-174.5, -226].map((x) => column(x / 0.42, floor / 0.42));
  const dress = (i, w, line) => {
    if (i === 0)
      return (
        `<path d='${s.hollows}' fill='#262626' stroke='none'/><path d='${s.ribs}' stroke-width='.8'/><path d='${s.caps}'/><path d='${s.pearls}' stroke-width='2.6' stroke-linecap='round'/>` +
        `<path d='${line(1)}' stroke-width='1.5'/><path d='${line(12)}' stroke-width='.7'/><path d='${line(7)}' stroke-width='2.4' ${pearls(104)}/><path d='${arch.head(14.6)}${arch.head(35)}'/>` +
        `<g id='v'><path d='${v.stem}' stroke-width='.9'/><path d='${v.leaves}' fill='#444' stroke-width='.7'/></g><use href='#v' transform='scale(-1 1)'/><path d='${v.boss}' stroke-width='.9'/>` +
        `<path d='M-187 0H-240v3.6H-187'/><g transform='translate(0 ${floor})scale(.42)'><path d='${c[0].bold}${c[1].bold}' stroke-width='2.3'/><path d='${c[0].fine}${c[1].fine}' stroke-width='1.5'/></g>` +
        `<path d='M-243 ${floor}H140M-243 ${floor}V${floor + 9}M-253 ${floor + 9}H140M-253 ${floor + 9}V${floor + 18}M-262 ${floor + 18}H140'/>`
      );
    if (i === 1) return `<path d='${line(1)}' stroke-width='${w(1.2)}'/><path d='${line(13)}' stroke-width='${w(0.7)}'/><path d='${line(7)}' stroke-width='${w(2)}' ${pearls(96)}/>`;
    return `<path d='${line(1)}' stroke-width='${w(1)}'/><path d='${line(i < 4 ? 9 : 7)}' stroke-width='${w(0.55)}'/>`;
  };
  return passage({ arch, floor, eye: [-36, 18], box: [-262, -286, 390, 404], apart: 0.42, thick: 0.05, light: 66, dress });
}
