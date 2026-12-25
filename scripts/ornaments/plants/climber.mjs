/** Two stems that climb round each other up the edge, with heart-shaped leaves and trumpets. */
import { add, gap, way, mix, last, through, lengths, headings, twin, leaf, stem, tendril, outlines, ribbon, Sheet } from '../arabesque.mjs';

const HEART_LEAF = twin({
  edge: [[[0, 0], [-6, 5], [-14, 15], [-16, 29], [-6, 42], [12, 47], [32, 42], [52, 29], [74, 12], [100, 0]]],
  spine: [[4, 0], [40, 0], [90, 0]],
  veins: [[[3, 1], [2, 14], [10, 29]], [[6, 1], [20, 12], [40, 24]], [[24, 0.5], [44, 9], [66, 11]]],
});
const CUP = twin({ edge: [[[-4, 2.5], [4, 9], [16, 13], [32, 12.5]], [[32, 12.5], [23, 6], [19, 0]]] });
/** A trumpet from the side, looking a little into it: the rim, the tube, the cup */
const TRUMPET = [
  { edge: [[[78, 0], [80, 22], [82, 40], [90, 52]], [[90, 52], [97, 40], [101, 28]], [[101, 28], [108, 14], [110, 0]], [[110, 0], [108, -14], [101, -28]], [[101, -28], [97, -40], [90, -52]], [[90, -52], [82, -40], [80, -22], [78, 0]]], veins: [[[84, 0], [92, 18], [101, 28]], [[84, 0], [92, -18], [101, -28]], [[84, 0], [98, 0], [110, 0]]] },
  twin({ edge: [[[0, 3], [16, 5], [40, 8], [60, 18], [74, 34], [90, 52]], [[90, 52], [82, 38], [79, 20], [78, 0]]], spine: [[16, 0], [50, 0], [76, 0]], veins: [[[22, 3], [54, 9], [76, 28]]] }),
  CUP,
];
/** A bud, still rolled up */
const TWIST = [{ edge: [[[0, 3], [20, 9], [44, 13], [70, 10], [100, 0]], [[100, 0], [72, -8], [44, -11], [20, -8], [0, -3]]], veins: [[[16, 8], [34, 2], [50, -10.5]], [[36, 12], [54, 5], [70, -8]], [[56, 12], [72, 5], [86, -4]]] }, CUP];
/** Two stems that climb round each other along a line; `turn` is how far round they are where it begins */
function twine(axis, { sway = [13, 6], every = [150, 96], wide = [3.4, 1.3], turn = 0 }) {
  const run = lengths(axis);
  const a = headings(axis);
  const both = [[], []];
  axis.forEach((p, i) => {
    const t = run[i] / last(run);
    if (i) turn += ((run[i] - run[i - 1]) * 2 * Math.PI) / mix(...every, t);
    [1, -1].forEach((s, j) => both[j].push(add(p, way(a[i] + Math.PI / 2, s * mix(...sway, t) * Math.sin(turn)))));
  });
  return both.map((line) => stem(line, wide));
}
const L = [HEART_LEAF];
/** `behind` and `before`: what the stems carry, each on a stalk of its own: [shapes, foot, direction, size, bend, how
 *  wide each half is]. `curls`: tendrils, [from where, direction, size, turn]; `tip`: the one at the end. `shoots`: single
 *  stems that leave the two, each [its line from there on, its width, its tip] */
function climber({ box, axis, form, behind, before, curls, tip, shoots = [] }) {
  const sheet = new Sheet(box);
  const both = twine(through(axis), form);
  const nearest = (x, stems) => stems.map((st) => ({ st, i: st.p.reduce((best, p, i) => (gap(p, x) < gap(st.p[best], x) ? i : best), 0) })).sort((m, n) => gap(m.st.p[m.i], x) - gap(n.st.p[n.i], x))[0];
  const stems = [...both, ...shoots.map(([[from, ...line], wide]) => {
    const { st, i } = nearest(from, both);
    return stem(through([...[15, 10, 5, 0].map((back) => st.p[i - back]), ...line]), wide, { parent: st });
  })];
  const on = (x) => nearest(x, stems);
  const carry = ([shapes, foot, a, size, bend, wide]) => {
    const { st, i } = on(foot);
    const from = st.p[Math.max(0, i - Math.round(size / 14))];
    const stalk = through([from, add([mix(from[0], foot[0], 0.55), mix(from[1], foot[1], 0.55)], way(a + Math.PI / 2, 5)), foot]);
    sheet.lay({ outline: [ribbon(stem(stalk, [1.7, 1.2]))], halo: 1.2 });
    shapes.forEach((kind, j) => {
      const l = leaf(kind, { at: foot, a, size, bend, side: 1, wide });
      sheet.lay({ outline: [l.edge], fine: l.veins, halo: j ? 0 : 1.4 });
    });
  };
  behind.forEach(carry);
  for (const [x, a, size, turn] of curls) sheet.lay({ lines: [tendril(on(x).st.p[on(x).i], a, size, turn, 2)] });
  sheet.lay({ outline: stems.map(ribbon), drawn: false, lines: outlines(stems) });
  before.forEach(carry);
  const end = (st, how) => how && sheet.lay({ lines: [tendril(last(st.p), ...how)] });
  end(both[0], tip);
  shoots.forEach((shoot, i) => end(stems[i + 2], shoot[2]));
  return sheet.svg({ tol: 0.25 });
}
export const climberWide = () =>
  climber({
    box: [0, 0, 671, 560],
    axis: [[596, 600], [604, 500], [586, 400], [604, 300], [578, 200], [500, 130], [400, 112], [300, 142], [232, 140]],
    form: { sway: [12, 5], every: [136, 84], wide: [3.2, 2.5, 1.6, 0.5] },
    behind: [
      [L, [642, 566], -0.75, 104, 0.4, [0.8, 1]],
      [L, [642, 446], -0.95, 96, 0.5],
      [L, [558, 546], -2.75, 124, -0.4, [1, 0.8]],
      [L, [636, 322], -0.75, 82, 0.5, [0.8, 1]],
      [TRUMPET, [506, 446], -2.95, 82, -0.3],
      [L, [548, 372], -2.75, 98, 0.4],
      [L, [612, 208], -0.9, 72, 0.4],
    ],
    curls: [[[592, 420], 2.4, 50, -1], [[330, 132], -2.2, 42, -1]],
    before: [
      [L, [610, 496], 2.2, 78, 0.5, [1, 0.75]],
      [TRUMPET, [516, 284], -2.75, 84, 0.2],
      [L, [556, 232], 2.8, 76, 0.4, [1, 0.75]],
      [TRUMPET, [520, 84], -1.2, 70, 0.2],
      [L, [470, 160], 2.2, 70, 0.4],
      [L, [430, 92], -2, 58, -0.4],
      [TWIST, [456, 76], -1.1, 46, 0.2],
      [L, [378, 138], 2.3, 60, 0.4, [0.8, 1]],
      [TWIST, [330, 104], -2.2, 42, -0.2],
      [L, [300, 168], 1.9, 50, 0.4],
      [L, [262, 122], -2.7, 44, -0.4],
      [L, [226, 152], 2.4, 38, 0.4],
    ],
    tip: [3.3, 58, -1, 1.9],
  });
export const climberLow = () =>
  climber({
    box: [0, 0, 390, 200],
    axis: [[440, 186], [372, 164], [296, 138], [216, 142], [140, 124], [78, 128]],
    form: { sway: [9, 4], every: [104, 70], wide: [2.6, 2.1, 1.5, 0.5] },
    behind: [
      [L, [372, 128], -1.2, 68, 0.4],
      [L, [340, 186], 2.4, 66, 0.4, [1, 0.8]],
      [TRUMPET, [306, 92], -2.1, 60, -0.3],
      [L, [262, 118], -2.4, 54, -0.4],
    ],
    curls: [[[190, 134], -2.3, 34, -1]],
    before: [
      [L, [392, 176], 2.9, 56, -0.4, [1, 0.8]],
      [L, [250, 164], 2.5, 54, 0.4],
      [L, [186, 162], 2.1, 42, 0.4, [0.8, 1]],
      [TWIST, [196, 104], -2, 36, -0.2],
      [L, [146, 98], -2.4, 42, -0.4],
      [L, [118, 142], 2.3, 36, 0.4],
      [L, [82, 112], -2.6, 30, -0.4],
      [L, [76, 137], 2.7, 26, 0.4],
    ],
    tip: [3.2, 40, -1, 1.9],
  });
/** To climb beside a form (styles/looks/give.css): at first it is seen down to about 1680, and further when the form grows while it
 *  is filled in. Down to 1180 the left half of the sheet is left to the words that stand there */
export const climberTall = () =>
  climber({
    box: [0, 0, 500, 2340],
    axis: [[384, 2426], [372, 2340], [396, 2225], [410, 2105], [384, 1985], [352, 1865], [372, 1740], [388, 1620], [362, 1500], [376, 1380], [408, 1260], [396, 1140], [356, 1020], [352, 900], [388, 790], [410, 680], [384, 570], [352, 470], [372, 380], [404, 296], [398, 214], [360, 150], [336, 100], [334, 58]],
    form: { sway: [16.6, 4], every: [180.4, 74], wide: [4.2, 4, 3.7, 3.2, 2.6, 1.9, 1.2, 0.5], turn: 4.73 },
    behind: [
      // what comes into sight when the form grows
      [L, [440, 2326], -0.65, 124, 0.4],
      [L, [312, 2280], -2.65, 118, -0.4, [1, 0.8]],
      [L, [452, 2206], -0.8, 120, 0.4, [0.8, 1]],
      [L, [462, 2084], -0.6, 118, 0.4],
      [TRUMPET, [446, 1950], -1.0, 90, 0.2],
      [L, [410, 1862], -0.6, 118, 0.4, [0.8, 1]],
      [TRUMPET, [300, 1786], -2.85, 92, -0.3],
      [L, [436, 1738], -0.75, 118, 0.4],
      [L, [282, 1960], -2.1, 90, 0.4],
      [TRUMPET, [178, 1986], -2.4, 88, 0.2],
      [L, [104, 2050], -2.55, 68, -0.4],
      // the foot
      [L, [440, 1610], -0.7, 124, 0.4, [0.8, 1]],
      [L, [430, 1500], -0.85, 116, 0.5],
      [L, [328, 1546], -2.7, 118, -0.4, [1, 0.8]],
      [TRUMPET, [262, 1330], -2.2, 90, -0.3],
      [L, [196, 1352], -2.0, 84, -0.4],
      [L, [212, 1556], -2.3, 104, 0.4],
      [TRUMPET, [118, 1560], -2.5, 86, -0.2],
      [L, [92, 1406], -2.6, 64, -0.4],
      // beside the words
      [L, [450, 1360], -0.6, 112, 0.4],
      [TRUMPET, [448, 1258], -1.15, 90, 0.2],
      [L, [344, 1300], -2.7, 104, 0.4],
      [TRUMPET, [334, 1126], -2.8, 82, -0.3],
      [L, [404, 980], -0.8, 92, 0.4],
      [L, [318, 940], -2.6, 78, -0.4],
      [L, [434, 830], -0.4, 84, 0.4],
      [TRUMPET, [350, 700], -2.7, 72, 0.3],
      [L, [446, 640], -0.7, 72, 0.4],
      [L, [340, 590], -2.6, 64, -0.4],
      [L, [398, 480], -0.7, 60, 0.4],
      [TWIST, [414, 388], -0.8, 50, 0.2],
      [L, [440, 320], -0.4, 46, 0.4],
      [L, [424, 210], -0.8, 40, 0.4],
      [L, [372, 108], -0.7, 32, 0.4],
    ],
    curls: [[[398, 1172], 2.7, 48, 1], [[384, 570], 0.4, 40, 1], [[250, 1388], -1.0, 40, 1]],
    before: [
      [L, [396, 2286], 2.4, 114, 0.5, [1, 0.75]],
      [L, [414, 2168], 0.6, 108, -0.4, [1, 0.8]],
      [L, [360, 2130], 2.4, 110, 0.4],
      [L, [230, 2066], 2.1, 94, 0.4, [1, 0.8]],
      [L, [126, 2124], 2.4, 80, 0.4],
      [L, [420, 2042], 0.6, 104, -0.4],
      [L, [344, 1846], 2.35, 108, 0.4, [1, 0.8]],
      [L, [384, 1786], 0.6, 104, -0.4, [1, 0.8]],
      [L, [404, 1597], 2.4, 112, 0.5, [1, 0.75]],
      [L, [396, 1450], 0.6, 104, -0.4, [1, 0.8]],
      [L, [298, 1446], 2.3, 96, 0.4],
      [L, [160, 1420], 2.2, 78, 0.4],
      [L, [262, 1610], 2.0, 96, 0.4, [1, 0.8]],
      [L, [100, 1660], 2.6, 80, 0.4],
      [L, [384, 1230], 2.5, 96, 0.4, [1, 0.8]],
      [L, [403, 1080], 0.5, 92, -0.4],
      [L, [330, 1010], 2.4, 84, 0.4, [1, 0.8]],
      [TRUMPET, [410, 890], -0.3, 76, 0.2],
      [L, [342, 850], 2.5, 76, 0.4],
      [L, [380, 740], 2.3, 68, 0.4, [1, 0.75]],
      [L, [430, 740], 0.6, 66, -0.4],
      [L, [396, 540], 0.5, 58, -0.4],
      [L, [322, 488], 2.6, 56, 0.4],
      [TWIST, [330, 424], -2.6, 44, -0.2],
      [L, [348, 366], 2.4, 48, 0.4],
      [L, [376, 270], 2.5, 44, 0.4],
      [TWIST, [350, 196], -2.5, 38, -0.2],
      [L, [336, 152], 2.5, 34, 0.4],
      [L, [314, 82], 2.8, 26, 0.4],
      [L, [327, 52], -2.1, 20, 0.3],
    ],
    tip: [-1.2, 40, -1, 1.9],
    shoots: [
      [[[396, 2070], [340, 2024], [262, 2008], [184, 2038], [116, 2092], [60, 2112]], [3, 2.2, 1.4, 0.5], [2.8, 36, 1, 1.8]],
      [[[362, 1466], [318, 1424], [250, 1388], [176, 1396], [112, 1446], [64, 1462]], [2.6, 1.9, 1.2, 0.5], [2.8, 34, 1, 1.8]],
      [[[388, 1640], [320, 1590], [236, 1584], [150, 1622], [108, 1644]], [2.8, 2.2, 1.6, 0.8]],
    ],
  });
