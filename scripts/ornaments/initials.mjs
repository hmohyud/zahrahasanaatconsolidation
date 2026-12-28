/**
 * Initials: the gold ground on which the large first letter of a page stands, on phones and tablets held upright (lib/looks.mjs:
 * INITIALS; styles/looks/initials.css). The letter itself is text (styles/page.css); its ground
 * lies behind it, comes in at the edge of the window and dissolves over the first line of words, in the space that is there anyway.
 * Each is the pattern of its own page, and what it loses at its rim it loses piece by piece, as worn gold leaf does.
 *
 * Drawn at a phone's size. 0, 0 is the top left corner of the first paragraph: the edge of the window is at x = -20, the end of the
 * section before at y = -40, the letter stands from y = 9 to 50, and the third line of words begins at y = 60.
 */
const P = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const chance = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ------------------------------------------------------------------ paper: whole numbers, five to a pixel */
const U = 5;
const PHONE = [-52, -40, 312, 200];
class Paper {
  constructor(box) { this.box = box; this.fill = ''; this.lines = {}; this.dots = {}; this.once = {}; this.used = ''; this.pen = [0, 0]; }
  /** closed curves: [start, [c1, c2, end], …] or straight ends [end] */
  shape(start, parts) { this.fill = this.put(this.fill, 'at', start, parts) + 'z'; this.at = this.home; }
  line(start, parts, wide = 0.8) { this.lines[wide] = this.put(this.lines[wide] || '', 'at' + wide, start, parts); }
  put(d, key, start, parts) {
    let [x, y] = (this[key] ||= [0, 0]); const go = ([a, b]) => { const [u, v] = [Math.round(a * U), Math.round(b * U)]; return [u, v]; };
    const s = go(start); d += `m${s[0] - x} ${s[1] - y}`; [x, y] = s;
    for (const p of parts) { const q = p.map(go); d += (q.length === 3 ? 'c' : 'l') + q.map(([a, b]) => `${a - x} ${b - y}`).join(' '); [x, y] = q[q.length - 1]; }
    this[key] = [x, y]; this.home = s; if (key === 'at') this.at = s; return d;
  }
  /** a shape given along a line of length 1 from 0, 0: turned by a, as long as L */
  lay(shape, x, y, a, L, wide = 1) { const [c, s] = [Math.cos(a) * L, Math.sin(a) * L]; const p = ([u, v]) => [x + u * c - v * wide * s, y + u * s + v * wide * c]; for (const [start, ...parts] of shape) this.shape(p(start), parts.map((q) => q.map(p))); }
  /** a round dot takes no more than a few letters */
  dot(x, y, r) { (this.dots[Math.round(r * 5) / 5] ||= []).push([Math.round(x * U), Math.round(y * U)]); }
  /** something drawn once, around 0, 0, and used often */
piece(id, draw, x, y, a = 0, k = 1) {
    if (!this.once[id]) { const p = new Paper(this.box); draw(p); this.once[id] = p.body(); }
    const [u, v, t] = [Math.round(x * U), Math.round(y * U), Math.round((a * 180) / P)];
    this.used += t || k !== 1 ? `<use href='#${id}' transform='translate(${u} ${v})${t ? `rotate(${t})` : ''}${k === 1 ? '' : `scale(${Math.round(k * 100) / 100})`}'/>` : `<use href='#${id}' x='${u}' y='${v}'/>`;
  }
  body() {
    const tidy = (d) => d.replace(/ -/g, '-').replace(/^m/, 'M'); const line = (d, w) => `<path d='${tidy(d)}' fill='none' stroke='#000' stroke-width='${Math.round(w * 10) / 10}' stroke-linecap='round' stroke-linejoin='round'/>`;
    const dots = (list) => { let [x, y] = [0, 0]; return list.map(([a, b]) => { const d = `m${a - x} ${b - y}h0`; [x, y] = [a, b]; return d; }).join(''); };
    return (this.fill && `<path d='${tidy(this.fill)}'/>`) + Object.entries(this.dots).map(([r, list]) => line(dots(list), r * 2 * U)).join('') + Object.entries(this.lines).map(([k, d]) => line(d, k * U)).join('') + this.used;
  }
  svg() {
    const [x, y, w, h] = this.box.map((v) => v * U); const defs = Object.entries(this.once).map(([id, b]) => `<g id='${id}'>${b}</g>`).join('');
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${x} ${y} ${w} ${h}' width='${w / U}' height='${h / U}'>${defs && `<defs>${defs}</defs>`}${this.body()}</svg>`;
  }
}
const LENS = [[[-0.5, 0], [[-0.22, 0.24], [0.22, 0.24], [0.5, 0]], [[0.22, -0.24], [-0.22, -0.24], [-0.5, 0]]]];
const PETAL = [[[0, 0], [[0.3, -0.2], [0.75, -0.42], [1, -0.08]], [[1.03, 0.02], [1.03, 0.02], [1, 0.08]], [[0.75, 0.42], [0.3, 0.2], [0, 0]]]];

/* ------------------------------------------------------------------ where the ground lies */
/** How much of it is left at a place, from 1 to 0. `right`: where the letter ends; `far`: how far it runs on over the first line */
const ground = ({ right = 40, far = 225, dense = 20, deep = 155, top = -60, lean = 1.5 } = {}) => (x, y) => {
  const above = (1 - soft(-6, 3, y)) * (1 - soft(dense, far, x + lean * (y + 40))) ** 1.5;
  const beside = (1 - soft(right - 9, right + 3, x)) * 0.85;
  const margin = 1 - soft(-10, -4, x);
  const down = y < 50 ? 1 : Math.max(margin, 1 - soft(50, 57, y));
  return clamp(Math.min(Math.max(above, beside), down)) * (1 - soft(35, deep, y)) * soft(top, top + 9, y);
};
/** Places packed side by side, the large ones first: [x, y, r, w] */
function packed(rnd, on, [x0, y0, w, h], sizes, { gap = 0.8, tries = 2600, least = 0.05 } = {}) {
  const out = []; for (const [k, size] of sizes.entries()) for (let i = 0; i < (tries[k] ?? tries); i++) { const x = x0 + rnd() * w, y = y0 + rnd() * h; const a = on(x, y); if (a < least) continue; const r = size; if (r > sizes[0] * (0.25 + a)) continue; if (out.every(([u, v, s]) => Math.hypot(u - x, v - y) > r + s + gap)) out.push([x, y, r, a]); }
  return out;
}

/* ------------------------------------------------------------------ the grounds */
const all = {
  /** education: the sun with which the great manuscripts open */
  sun(p) {
    const c = [23.4, 29], on = ground({ right: 49, dense: 30, far: 230, deep: 190, lean: 0.8 }); const at = (r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    const N = 28; for (let i = 0; i < N; i++) { const a = ((i + 0.5) * 2 * P) / N, k = 0.5 - Math.cos(a) / 2; p.lay(PETAL, ...at(24.8, a), a, mix(5, 10.5, k), mix(0.75, 0.62, k)); }
    for (let i = 0; i < 12; i++) p.lay(LENS, ...at(8.6, (i * P) / 6), (i * P) / 6, 9.4, 0.95); p.dot(...c, 1.7);
    for (let i = 0; i < 112; i++) { const a = (i * 2 * P) / 112; const s = 38 + (i % 2) * 2; const long = i % 8 === 0 ? 260 : i % 4 === 0 ? 96 : i % 2 === 0 ? 58 : 47; if (on(...at(s + 3, a)) < 0.25) continue;
      let e = s; while (e < long && on(...at(e, a)) > 0.06) e += 1; if (e - s < 5) continue; const w = i % 4 === 0 ? 0.62 : 0.45; const n = [Math.cos(a + P / 2) * w, Math.sin(a + P / 2) * w]; const A = at(s, a), B = at(e, a); p.shape([A[0] + n[0], A[1] + n[1]], [[B], [[A[0] - n[0], A[1] - n[1]]]]); if (i % 4 === 0) p.dot(...at(e + 3, a), 0.75); }
  },
  /** hek: circles that share their edges */
  lenses(p) {
    const rnd = chance(9), on = ground({ right: 48, dense: 10, top: -35 }), q = 12.2;
    for (let i = -12; i < 26; i++) for (let j = -8; j < 16; j++) { for (const [u, v, a] of [[0.5, 0, 0], [0, 0.5, P / 2]]) { const [x, y] = [(i + u) * q + 5, (j + v) * q - 5.4]; const w = on(x, y); if (w < 0.015 || (w < 0.5 && rnd() > w * 1.9 + 0.08)) continue; const lose = 1 - soft(0.12, 0.5, w); p.lay(LENS, x + (rnd() - 0.5) * 7 * lose, y + (rnd() - 0.5) * 5 * lose, a + (rnd() - 0.5) * 2.4 * lose, mix(5, q * 0.95, Math.sqrt(w)), 1); } const [x, y] = [(i + 0.5) * q + 5, (j + 0.5) * q - 5.4]; if (on(x, y) > 0.35) p.dot(x, y, 1.05); }
  },
  /** interfaith: strands from two sides hold each other; further out each goes its own way */
  weave(p) {
    const rnd = chance(12), on = ground({ right: 48, dense: 10, far: 235, top: -35 }), q = 5.4; const BAR = [[[-0.5, 0], [[-0.4, -0.15], [-0.2, -0.17], [0, -0.17]], [[0.2, -0.17], [0.4, -0.15], [0.5, 0]], [[0.4, 0.15], [0.2, 0.17], [0, 0.17]], [[-0.2, 0.17], [-0.4, 0.15], [-0.5, 0]]]];
    const strand = (l, a) => (g) => g.lay(BAR, 0, 0, a, l, 0.92);
    for (let i = -30; i < 44; i++) for (let j = -30; j < 44; j++) { const [x, y] = [(i + j) * q, (i - j) * q + 7]; const w = on(x, y); if (w < 0.015 || (w < 0.45 && rnd() > w * 2.1 + 0.05)) continue; const up = (i + j) & 1; const lose = 1 - soft(0.08, 0.45, w); const l = Math.round(mix(4.5, 11.4, w ** 0.4)); p.piece((up ? 'u' : 'd') + l, strand(l, up ? P / 4 : -P / 4), x, y, (rnd() - 0.5) * lose); }
  },
  /** the conference of 2025: one hall, arch beside arch */
  niches(p) {
    const rnd = chance(4), on = ground({ right: 48, dense: 10 }), [q, h] = [11.6, 11]; const bow = (k, f) => [[-k, f], [[[-k, -0.1 * k], [-0.62 * k, -0.62 * k], [0, -1.18 * k]], [[0.62 * k, -0.62 * k], [k, -0.1 * k], [k, f]]]];
    const arch = (r) => (g) => { const [a, b] = bow(4.9 * r, 4.2 * r); g.line(a, b, 0.8); const [c, d] = bow(2.55 * r, 4.4 * r); g.shape(c, d); };
    for (let j = -5; j < 20; j++) for (let i = -8; i < 26; i++) { const x = (i + (j & 1 ? 0.5 : 0)) * q + 2, y = j * h + 5; const w = on(x, y); if (w < 0.02 || (w < 0.5 && rnd() > w * 1.9 + 0.08)) continue; const s = Math.round(mix(0.5, 1, Math.sqrt(w)) * 6) / 6; p.piece('a' + Math.round(s * 6), arch(s), x, y); }
  },
  /** the scholarship, and what is given: seed leaves, row upon row */
  sprouts(p) {
    const rnd = chance(6), on = ground({ right: 38, dense: 10 }), [q, h] = [12, 10]; const sprout = (s) => (g) => { for (const m of [1, -1]) { g.shape([0, 0.5 * s], [[[m * 0.05 * s, -0.25 * s], [m * 0.4 * s, -0.75 * s], [m * 1.02 * s, -0.72 * s]], [[m * 0.98 * s, -0.1 * s], [m * 0.6 * s, 0.38 * s], [0, 0.5 * s]]]); } g.line([0, 0.5 * s], [[[0, 1.05 * s]]], 0.8); g.dot(0, -0.72 * s, 0.17 * s); };
    for (let j = -5; j < 20; j++) for (let i = -8; i < 26; i++) { const x = (i + (j & 1 ? 0.5 : 0)) * q + 2, y = j * h + 4; const w = on(x, y); if (w < 0.02 || (w < 0.5 && rnd() > w * 1.9 + 0.08)) continue; const s = Math.round(mix(2.2, 5.2, Math.sqrt(w))); p.piece('s' + s, sprout(s), x, y, (rnd() - 0.5) * (1 - w) * 1.4); }
  },
  /** what is given to the scholarship: scales, as on the lustre bowls; each rests on two others and carries two */
  scales(p) {
    const rnd = chance(7), on = ground({ right: 58, dense: 15, far: 240 }), [q, h] = [14, 7]; const bow = (r) => { const k = 0.5523 * r; return [[-r, 0], [[[-r, -k], [-k, -r], [0, -r]], [[k, -r], [r, -k], [r, 0]]]]; };
    const whole = (g) => { g.line(...bow(6.4), 0.85); g.shape(...((b) => [b[0], b[1]])(bow(3.5))); };
    for (let j = -10; j < 28; j++) for (let i = -10; i < 24; i++) { const x = (i + (j & 1 ? 0.5 : 0)) * q + 2, y = j * h + 6; const w = on(x, y - 3); if (w < 0.02 || (w < 0.4 && rnd() > w * 2.2 + 0.06)) continue; const lose = 1 - soft(0.05, 0.4, w); if (w > 0.3) p.piece('w', whole, x, y); else p.dot(x + (rnd() - 0.5) * 6 * lose, y - 1.5 + (rnd() - 0.5) * 5 * lose, mix(0.7, 2.1, w / 0.3)); }
  },
  /** grants and loans: a net of lozenges, full and open by turns, in which one holds the other */
  lozenges(p) {
    const rnd = chance(15), on = ground({ right: 35, dense: 10, far: 235 }), [q, h] = [6.1, 8.4]; const D = (a, b, k, back) => { const c = [[a, 0], [0, b], [-a, 0], [0, -b]].map(([x, y]) => [x * k, y * k]); if (back) c.reverse(); return [c[0], c.slice(1).map((v) => [v])]; };
    const full = (k) => (g) => g.shape(...D(4.9, 6.9, k)); const open = (k) => (g) => { g.shape(...D(4.9, 6.9, k)); g.shape(...D(3.6, 5.1, k, true)); g.shape(...D(1.5, 2.1, k)); };
    for (let j = -6; j < 26; j++) for (let i = -10; i < 46; i++) { if ((i + j) & 1) continue; const x = i * q + 1, y = j * h * 0.98 + 4; const w = on(x, y); if (w < 0.02 || (w < 0.5 && rnd() > w * 1.9 + 0.08)) continue; const k = Math.round(mix(0.35, 0.96, Math.sqrt(w)) * 8) / 8; const o = w > 0.3 && !(j & 1); p.piece((o ? 'o' : 'f') + k * 8, (o ? open : full)(k), x, y); }
  },
  /** wellness: rings on water */
  rings(p) {
    const c = [23, 27], on = ground({ right: 47, dense: 30, far: 250, deep: 190, lean: 0.8 }); for (let r = 27, k = 0; r < 260; r += 4.2 + k * 0.45, k++) { const n = Math.max(12, Math.round((2 * P * r) / 9)); for (let i = 0; i < n; i++) { const a = ((i + (k % 2) / 2) * 2 * P) / n; const x = c[0] + r * Math.cos(a), y = c[1] + r * Math.sin(a); const w = on(x, y); if (w < 0.04) continue; p.lay(LENS, x, y, a + P / 2, mix(3, 8.2, Math.sqrt(w)), mix(0.8, 0.62, w)); } }
  },
};

export const files = Object.fromEntries(Object.entries(all).map(([name, draw]) => { const p = new Paper(PHONE); draw(p); return [`initial-${name}`, p.svg()]; }));
