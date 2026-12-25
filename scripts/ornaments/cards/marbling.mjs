/**
 * Marbled paper, as bookbinders line a cover with it: ink lies on water in lines, rings are dropped among them and push
 * them apart, and a stylus drawn through some of the rings makes blossoms of them.
 *
 * Whatever is done to the water moves all the ink that lies on it by then. So a line is a row of places, each taken
 * through all that was done after the line was laid.
 */
import { svg } from '../tools.mjs';

const RAD = Math.PI / 180;
const [WIDE, HIGH] = [640, 240];
const range = (n, each) => Array.from({ length: n }, (_, i) => each(i));

/** A drop pushes everything outwards */
const drop = ([cx, cy], r) => ([x, y]) => {
  const [u, v] = [x - cx, y - cy];
  const k = Math.sqrt(1 + (r * r) / (u * u + v * v || 1e-9));
  return [cx + u * k, cy + v * k];
};

/** A stylus drawn n times towards the middle of a ring of radius R. What it touches goes along: far at the ring, less
 *  towards the middle and outwards, where the lines only bow */
const stylus = ([cx, cy], R, n, turn) => ([x, y]) => {
  const [u, v] = [x - cx, y - cy];
  const r = Math.hypot(u, v) || 1e-9;
  const from = (Math.atan2(v, u) / RAD - turn) * (n / 360);
  const off = Math.min(1.5, Math.abs(from - Math.round(from)) * (360 / n) * RAD); // the angle to the nearest stroke
  const far = 0.7 * R * (r < R ? (r / R) ** 1.55 : Math.exp((1 - r / R) / 0.55));
  const fine = 0.065 * Math.max(1, r / R) ** 5;
  const k = 1 - (far * fine) / (fine + Math.sin(off) * Math.sqrt(r / R)) / r;
  return [cx + u * k, cy + v * k];
};

/** The places a line cannot do without: none is left out that lies farther than `slack` from the line without it */
function thin(pts, slack = 0.18) {
  const keep = new Set();
  const between = (i, j) => {
    keep.add(i).add(j);
    const [[ax, ay], [bx, by]] = [pts[i], pts[j]];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    let [most, place] = [slack, 0];
    for (let k = i + 1; k < j; k++) {
      const away = Math.abs((pts[k][0] - ax) * (by - ay) - (pts[k][1] - ay) * (bx - ax)) / long;
      if (away > most) [most, place] = [away, k];
    }
    if (place) [[i, place], [place, j]].forEach((part) => between(...part));
  };
  const middle = pts.length >> 1; // a ring ends where it begins
  between(0, middle);
  between(middle, pts.length - 1);
  return pts.filter((_, i) => keep.has(i));
}

/** Where the rings are dropped, how large, one inside the other, and how often the stylus is drawn through them */
const RINGS = [
  { place: [-150, -108], radii: [29, 25, 21, 17, 11, 6], strokes: 5, turn: -90 },
  { place: [-304, -60], radii: [18, 15, 12, 8, 4], strokes: 4, turn: 30 },
  { place: [-28, -46], radii: [21, 17, 13, 9, 5], strokes: 5, turn: 160 },
  { place: [-30, -170], radii: [18, 15, 11, 7, 4], strokes: 4, turn: 100 },
  { place: [-216, -24], radii: [9, 7, 5] },
  { place: [-428, -33], radii: [10, 8, 6, 3] },
  { place: [-240, -146], radii: [8, 6, 3.5] },
  { place: [-364, -104], radii: [6, 4] },
  { place: [-520, -48], radii: [5, 3] },
];

export function marbling() {
  const moves = [];
  const laid = []; // { since, at(t), from, to }: a line, and how much had been done to the water before it
  for (let i = 0, high = 3; high < HIGH - 12; i++) {
    const y = -high;
    laid.push({ since: 0, from: -WIDE * (1 - (high / HIGH) ** 1.25) - 50, to: 40, at: (x) => [x, y - (5.5 + i / 3) * Math.sin(x / 105 + 0.4) + 4 * Math.sin(x / 41 + i / 9)] });
    high += 5 + 3.9 * Math.sin(i * 1.7) ** 2;
  }
  for (const { place, radii } of RINGS) for (const r of radii) {
    moves.push(drop(place, r));
    laid.push({ since: moves.length, from: 0, to: 360, ring: true, at: (deg) => [place[0] + r * Math.cos(deg * RAD), place[1] + r * Math.sin(deg * RAD)] });
  }
  for (const { place, radii, strokes, turn } of RINGS) if (strokes) moves.push(stylus(place, Math.hypot(...radii), strokes, turn));

  // in tenths, each place from the one before: whole numbers make a small file
  const path = ({ since, from, to, at, ring }) => {
    const pts = thin(range(1500, (i) => moves.slice(since).reduce((p, move) => move(p), at(from + ((to - from) * i) / 1499)))).map((p) => p.map((n) => Math.round(n * 10)));
    return `M${pts[0]}l${pts.slice(1).map(([x, y], i) => `${x - pts[i][0]} ${y - pts[i][1]}`).join(' ').replace(/ -/g, '-')}${ring ? 'z' : ''}`;
  };
  const lines = laid.filter((l) => !l.ring).map(path);
  const every = (list, n, first) => list.filter((_, i) => (i % n === first)).join('');
  return svg(
    [-WIDE * 10, -HIGH * 10, WIDE * 10, HIGH * 10],
    `<g fill='none' stroke='#000' stroke-linejoin='round'><path d='${every(lines, 2, 0)}' stroke-width='8'/><path d='${every(lines, 4, 1)}' stroke-width='15'/><path d='${every(lines, 4, 3)}' stroke-width='11'/>` +
      `<path d='${laid.filter((l) => l.ring).map(path).join('')}' fill='#000' fill-opacity='.13' fill-rule='evenodd' stroke-width='12'/></g>`,
  );
}
