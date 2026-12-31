/**
 * Two drawings of the homepage are one long line, and it is laid while one looks: once, when it first comes into view.
 * public/site.js fetches this for a page that has such a drawing (data-draws), unless the visitor asked for less motion.
 *
 * Every drawing is there without it, whole. What is still below the window when this arrives is taken back and then drawn: the
 * part of it that shows is a clip-path, which grows with the line and is taken off again at its end. So nothing is ever hidden
 * that this does not also show; what is in view already stays as it is; and a window that changes its width has everything at once.
 */

/** The middle of the lines, in the measure of the sheets. scripts/ornaments/home/ways.mjs prints them from the numbers
 *  of the drawings. A way is a row of pieces [n, w, wait, x, y, x, y, …]: the gold reaches `n` to either side of the line when it is
 *  laid and `w` in the end; it spreads behind the tip, or with `wait` once the piece is whole */
const WAYS = {
  hub: [214, [[[3.6, 5, 0, 0, 200, 80, 200], [3.6, 36, 1, 80, 200, 90.6, 198.1, 99.8, 192.5, 106.5, 184, 171.7, 60.8, 173, 55.6, 171.7, 50.4, 168.1, 46.5, 163.1, 44.7, 157.8, 45.5, 17.8, 103.4, 13.6, 106.5, 11.3, 111, 11.3, 116.2, 13.6, 120.7, 17.8, 123.8, 157.8, 181.7, 162.8, 182.5, 167.7, 181, 171.4, 177.3, 172.9, 172.4, 172.1, 167.4, 114.2, 27.4, 111.1, 23.2, 106.6, 20.9, 101.4, 20.9, 96.9, 23.2, 93.8, 27.4, 35.9, 167.4, 35.1, 172.4, 36.6, 177.3, 40.3, 181, 45.2, 182.5, 50.2, 181.7, 190.2, 123.8, 194.4, 120.7, 196.7, 116.2, 196.7, 111, 194.4, 106.5, 190.2, 103.4, 50.2, 45.5, 44.9, 44.7, 39.9, 46.5, 36.3, 50.4, 35, 55.6, 36.3, 60.8, 101.5, 184, 108.2, 192.5, 117.4, 198.1, 128, 200], [3.6, 5, 0, 128, 200, 214, 200]]]],
  links: [246, [[[3.6, 5, 0, 0, 200, 28, 200], [3.6, 30, 1, 28, 200, 46.9, 196.7, 63.3, 187.4, 75, 173.4, 80.8, 156.7, 79.9, 140, 73, 125.6, 61.5, 115.8, 47.5, 112, 33.5, 114.9, 22, 124, 15.1, 138, 14.3, 154.9, 20, 171.9, 31.7, 186.6, 48.1, 196.5, 67, 200, 85.9, 196.4, 102.3, 186.1, 114, 170.5, 119.8, 151.8, 118.9, 132.9, 112, 116.4, 100.5, 105, 86.5, 100.5, 72.5, 103.5, 61, 113.8, 54.1, 129.7, 53.3, 148.8, 59, 168.2, 70.7, 184.8, 87.1, 196, 106, 200, 124.9, 196, 141.3, 184.5, 153, 167.3, 158.8, 146.9, 157.9, 126.5, 151, 109.1, 139.5, 97.4, 125.5, 93.4, 111.5, 97.4, 100, 109.1, 93.1, 126.5, 92.3, 146.9, 98, 167.3, 109.7, 184.5, 126.1, 196, 145, 200, 163.9, 196, 180.3, 184.8, 192, 168.2, 197.8, 148.8, 196.9, 129.7, 190, 113.8, 178.5, 103.5, 164.5, 100.5, 150.5, 105, 139, 116.4, 132.1, 132.9, 131.3, 151.8, 137, 170.5, 148.7, 186.1, 165.1, 196.4, 184, 200, 202.9, 196.5, 219.3, 186.6, 231, 171.9, 236.8, 154.9, 235.9, 138, 229, 124, 217.5, 114.9, 203.5, 112, 189.5, 115.8, 178, 125.6, 171.1, 140, 170.3, 156.7, 176, 173.4, 187.7, 187.4, 204.1, 196.7, 223, 200], [3.6, 5, 0, 223, 200, 246, 200]]]],
  bridge: [250, [[[9, 9, 0, 0, 200, 12, 200], [9, 44, 0, 12, 200, 14.8, 175.5, 22.9, 152.3, 36, 131.4, 53.4, 114, 74.3, 100.9, 97.5, 92.8, 122, 90, 146.5, 92.8, 169.7, 100.9, 190.6, 114, 208, 131.4, 221.1, 152.3, 229.2, 175.5, 232, 200], [9, 9, 0, 232, 200, 250, 200]]]],
  growth: [262, [[[5.5, 6, 0, 0, 200, 40, 200], [12, 12, 0, 40, 200, 64, 200], [3.6, 5, 0, 64, 200, 82.6, 199.3, 87.3, 197.2, 96.5, 189.7], [20, 20, 0, 91.9, 193.9, 101.1, 184.7, 124.3, 154.9, 133.5, 144.3], [3.6, 5, 0, 128.9, 149.3, 138.1, 140.1, 142.8, 136.8, 147.4, 134.7, 152, 134, 182, 134], [3.6, 25, 1, 182, 134, 188.3, 132.9, 193.8, 129.6, 197.9, 124.5, 234.7, 56, 235.5, 52.7, 234.7, 49.4, 232.4, 46.9, 229.2, 45.7, 225.8, 46.2, 147.3, 78.7, 144.7, 80.7, 143.2, 83.6, 143.2, 86.8, 144.7, 89.7, 147.3, 91.7, 225.8, 124.2, 229.1, 124.7, 232.2, 123.7, 234.5, 121.4, 235.5, 118.3, 235, 115, 202.5, 36.5, 200.5, 33.9, 197.6, 32.4, 194.4, 32.4, 191.5, 33.9, 189.5, 36.5, 157, 115, 156.5, 118.3, 157.5, 121.4, 159.8, 123.7, 162.9, 124.7, 166.2, 124.2, 244.7, 91.7, 247.3, 89.7, 248.8, 86.8, 248.8, 83.6, 247.3, 80.7, 244.7, 78.7, 166.2, 46.2, 162.8, 45.7, 159.6, 46.9, 157.3, 49.4, 156.5, 52.7, 157.3, 56, 194.1, 124.5, 198.2, 129.6, 203.7, 132.9, 210, 134], [3.6, 5, 0, 210, 134, 262, 134]]]],
  tree: [900, { trunk:[[26, 30, 0, 830, 804, 830, 450]], bough:[[9, 96, 0, 831, 454, 840.1, 408.7, 841.8, 391, 842.1, 371, 840.5, 350.5, 837.1, 329.8, 832, 309.1, 825.4, 288.6, 817.2, 269, 807.8, 250.4, 796.9, 232.7, 784.7, 215.9, 771.2, 200.3, 756.4, 185.9, 740.6, 172.9, 723.7, 161.3, 687.4, 141.9, 642.9, 124.9, 594.1, 112.2, 541.4, 103.5, 476.4, 98.2, 406, 97.3, 338.3, 100.4, 287.9, 107.7], [9, 46, 0, 287.9, 107.7, 258.1, 115.4, 228.9, 125.7, 201.7, 137.8, 176, 152], [9, 8, 0, 176, 152, 159.8, 163.7, 146.8, 177.5, 136.6, 193.9, 130.3, 210.3, 127.1, 230, 128.1, 249.4, 133.4, 268, 141.7, 283.6, 152.8, 296.9, 168.5, 308.7, 186, 316.1, 202, 318.9, 219.6, 317.9, 236, 313, 250.2, 304.5, 261.8, 293.3, 271.7, 276.1, 275.8, 259, 275, 242.2, 268.5, 224.3, 257.1, 210, 242.4, 200.6, 226.1, 196.5, 216.7, 196.6, 207.8, 198.4], [9, 60, 0, 207.8, 198.4, 193.9, 205.2, 182.2, 217.3, 176, 232.1, 175.2, 239.9, 176, 249.4]], inner:[[7, 10, 0, 815, 452, 808.5, 420.7, 802, 398, 793.2, 376.3, 781.9, 355.4], [7, 10, 0, 781.9, 355.4, 766, 333.6, 755.5, 322.5, 746.4, 314.5, 736.6, 307.5, 726.2, 301.6, 718, 298, 706.3, 294.2], [7, 10, 0, 706.3, 294.2, 694.6, 291.9, 683.5, 290.9, 674, 291.2, 665, 293.2, 656.9, 297.2, 650.1, 302.8, 645, 309.6, 641.3, 318.8, 640.5, 329.9, 641.7, 336, 643.9, 341.6, 647, 346.5, 651, 350.7, 655.5, 354, 661.8, 356.7, 667, 357.8, 673.5, 357.7, 678.4, 356.5, 683.9, 353.9, 687.7, 351, 691.5, 346.6, 694, 341.5, 695.3, 336.2], [7, 30, 0, 695.3, 336.2, 694.9, 328.8, 691.7, 321.4, 687, 316.5, 680.3, 313.3]], outer:[[7, 60, 0, 846, 452, 860.4, 397, 867.8, 351.3, 871.4, 298.3, 870.2, 246, 865, 196.3, 856.7, 159.4, 844.6, 129.9, 822, 92]] }],
  treePhone: [390, { trunk:[[12, 12, 0, 395, 340, 380, 260, 380, 204]], bough:[[4, 48, 0, 380.5, 202, 382.6, 182.5, 382.9, 165.2, 380.9, 148.1, 376.6, 130.8, 370, 114, 361, 98.1, 349.8, 83.9, 338.8, 73.6, 326.6, 65.2, 310.7, 57.3, 293.6, 51.4, 276, 47, 255.7, 43.6, 232.4, 41.4, 209, 41, 185.2, 42.2], [4, 40, 0, 185.2, 42.2, 152.9, 45.6, 123.7, 50.5], [4, 3.6, 0, 123.7, 50.5, 109.3, 54.1, 98, 58, 83.9, 64.3, 70.9, 71.5, 60, 79, 52.7, 85.5, 48.3, 91.5, 44.5, 100, 42.7, 110.5, 44.4, 122.5, 49.5, 132.8, 57.4, 140.6, 67, 145.2, 72.8, 146.4, 78.6, 146.4, 84.2, 145.4, 89.3, 143.4, 97.8, 137, 101.5, 131.8, 104.1, 124.9, 104.7, 117.7, 103.4, 110.9, 100.3, 105, 95, 99.6, 89.5, 96.7, 82.7, 95.5], [4, 28, 0, 82.7, 95.5, 75.2, 96.7, 68.3, 101.1, 64, 107.5, 62.8, 114.8]], inner:[[4, 18, 0, 374, 202, 368.2, 182.3, 362.6, 168.8, 355.3, 156.6, 348, 148, 338.6, 140.4, 330.7, 136.7, 325.5, 135.6, 320.7, 135.3, 314, 136, 309.4, 137.4, 305.6, 140, 302.4, 144, 300.9, 147.9, 300.6, 152.7, 301.8, 157.1, 304.3, 160.7, 307.6, 163.2, 312, 164.5, 315.9, 164.2, 319.7, 162.5, 322.2, 160, 323.8, 156.5, 324, 152.9, 322.7, 149.2, 320.1, 146.6, 316.8, 145.3]], outer:[[4, 28, 0, 386, 202, 386.9, 145.5, 385.9, 121.9, 384.1, 101, 381.5, 83.4, 377.8, 66.6, 373.3, 53.3, 367, 38]] }],
};

const SPREAD = 0.45; // how fast the gold spreads, for every 1 that the line grows
const NOTHING = 'inset(50%)';
const r = (v) => Math.round(v * 10) / 10;

/** A way on the page: `put` says where a point of the sheet lies in the drawing's box, `k` how large the sheet is there */
function wayOf(pieces, put, k) {
  const parts = [];
  let s = 0;
  for (const [n, w, wait, ...xy] of pieces) {
    const from = parts.length;
    for (let i = 0; i + 3 < xy.length; i += 2) {
      const [a, b] = [put(xy[i], xy[i + 1]), put(xy[i + 2], xy[i + 3])];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (long) parts.push({ a, b, long, s, n: n * k, w: w * k });
      s += long;
    }
    for (const part of parts.slice(from)) part.since = wait ? s : part.s + part.long;
  }
  return { parts, long: s, spread: Math.max(...parts.map((p) => p.since + (p.w - p.n) / SPREAD)) };
}

/** What shows of it once the line has grown to `tip`: round each part a shape with round ends, all of them together */
function laid(way, tip) {
  let d = '';
  for (const part of way.parts) {
    if (part.s >= tip) break;
    if (part.done) { d += part.done; continue; }
    const t = Math.min(1, (tip - part.s) / part.long);
    const half = Math.min(part.w, part.n + Math.max(0, tip - part.since) * SPREAD);
    const [x, y] = [part.a[0] + (part.b[0] - part.a[0]) * t, part.a[1] + (part.b[1] - part.a[1]) * t];
    const [u, v] = [(-(part.b[1] - part.a[1]) / part.long) * half, ((part.b[0] - part.a[0]) / part.long) * half];
    const arc = `A${r(half)} ${r(half)} 0 0 1 `;
    const shape = `M${r(part.a[0] + u)} ${r(part.a[1] + v)}${arc}${r(part.a[0] - u)} ${r(part.a[1] - v)}L${r(x - u)} ${r(y - v)}${arc}${r(x + u)} ${r(y + v)}Z`;
    if (t === 1 && half === part.w) part.done = shape;
    d += shape;
  }
  return d;
}

/** What clips a drawing: it is its element's ::before, which only an animation can reach. (It stands still, and holds one shape at
 *  a time. A custom property would do, too, but costs a slow phone three times as much) */
const clips = new Map();
function set(el, shape) {
  const frames = { clipPath: [shape, shape] };
  if (clips.has(el)) { clips.get(el).effect.setKeyframes(frames); return; }
  const clip = el.animate(frames, { duration: 1, fill: 'both', pseudoElement: '::before' });
  clip.pause();
  clips.set(el, clip);
}
const show = (el, d) => set(el, d ? `path("${d}")` : NOTHING);
function whole(el) {
  if (clips.has(el)) { clips.get(el).cancel(); clips.delete(el); }
}
const soft = (t) => 0.45 * t + 0.55 * t * t * (3 - 2 * t); // it starts and ends slower, and never stands still

const open = new Set(); // elements whose drawing is not whole yet

/** Takes the drawings of these elements back, and draws them within `time` once so much of the first one has come into
 *  the window (`after`, in pixels). `frame(t)` draws them, t from 0 to 1 */
function drawOnce(els, after, time, frame) {
  if (els[0].getBoundingClientRect().top < window.innerHeight) return; // it is in view, or was
  els.forEach((el) => { open.add(el); show(el); });
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    seen.disconnect();
    let began;
    let drawn = 0;
    requestAnimationFrame(function step(now) {
      if (!open.has(els[0])) return;
      began = began || now;
      if (now - drawn < 10) { requestAnimationFrame(step); return; } // a screen that is faster than that needn't have every step
      drawn = now;
      const t = Math.min(1, (now - began) / time);
      if (t < 1) { frame(soft(t)); requestAnimationFrame(step); } else els.forEach((el) => { whole(el); open.delete(el); });
    });
  }, { rootMargin: `0px 0px ${-Math.round(Math.min(after, window.innerHeight * 0.6))}px 0px` });
  seen.observe(els[0]);
}

/* ---- the homepage's four points, where they stand beside each other: one cord from the window's left edge through all of them to
   the right one. (Below each other each would begin by itself, under a finger that wants to scroll on: there they are simply whole) ---- */
function points() {
  const all = [];
  let line;
  document.querySelectorAll('.home--drawn .home-points > div').forEach((el) => {
    const kind = Object.keys(WAYS).find((name) => el.classList.contains('drawn--' + name));
    const css = getComputedStyle(el, '::before');
    const k = parseFloat(css.height) / 214;
    if (!kind || !k || css.content === 'none') return;
    const [wide, [pieces]] = WAYS[kind];
    const x0 = -parseFloat(css.marginLeft);
    const [first, last] = [pieces[0], pieces[pieces.length - 1]];
    const run = [3.6, 5, 0];
    const before = x0 > 1 ? [[...run, -x0 / k, first[4], 0, first[4]]] : [];
    const after = [[...run, wide, last[last.length - 1], (parseFloat(css.width) - x0) / k, last[last.length - 1]]];
    const top = el.getBoundingClientRect().top;
    line = line ?? top;
    all.push({ el, k, pace: kind === 'bridge' ? 1.7 : 1, beside: Math.abs(line - top) < 2, way: wayOf([...before, ...pieces, ...after], (x, y) => [x0 + x * k, y * k], k) });
  });
  if (all.length < 2 || !all.every((one) => one.beside)) return;
  let sum = 0;
  for (const one of all) { one.from = sum; sum += one.way.long * one.pace; }
  const end = Math.max(...all.map((one) => one.from + Math.max(one.way.long, one.way.spread) * one.pace));
  drawOnce(all.map((one) => one.el), 110 * all[0].k, Math.min(4000, 900 + end * 0.6), (t) => {
    for (const one of all) {
      const tip = (t * end - one.from) / one.pace;
      if (tip <= 0 || one.whole) continue;
      one.whole = tip > one.way.long && tip > one.way.spread;
      if (one.whole) whole(one.el); else show(one.el, laid(one.way, tip));
    }
  });
}

/* ---- the tree round the first figure: up the trunk, and out of its binding in three branches ---- */
function tree() {
  const section = document.querySelector('.home-figures.home--drawn');
  if (!section) return;
  const small = getComputedStyle(section, '::before').content === 'none';
  const el = small ? section.querySelector('.figure--first') : section;
  const k = parseFloat(getComputedStyle(el, '::before').width) / (small ? 390 : 900);
  if (!k) return;
  const ways = Object.entries(WAYS[small ? 'treePhone' : 'tree'][1]).map(([name, pieces]) => ({ way: wayOf(pieces, (x, y) => [x * k, y * k], k), when: WHEN[name] }));
  drawOnce([el], el.offsetHeight / 2, 3600, (t) => show(el, ways.map(({ way, when: [a, b] }) => (t > a ? laid(way, ((t - a) / (b - a)) * Math.max(way.long, way.spread)) : '')).join('')));
}
const WHEN = { trunk: [0, 0.2], bough: [0.19, 1], inner: [0.22, 0.75], outer: [0.19, 0.7] };

if (window.CSS && CSS.supports('clip-path', 'path("M0 0")') && window.KeyframeEffect && 'pseudoElement' in KeyframeEffect.prototype) {
  points();
  tree();
  const wide = window.innerWidth;
  const finish = () => { open.forEach(whole); open.clear(); };
  window.addEventListener('beforeprint', finish);
  document.addEventListener('view', finish); // larger letters, or no motion any more (public/view.js)
  window.addEventListener('resize', () => { if (window.innerWidth !== wide) finish(); }); // the height changes with a phone's address bar
}
