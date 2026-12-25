/**
 * How the photos of a gallery stand together (styles/looks/photos.css draws it). The rows are worked out
 * here, while the page is made: no script moves anything once it is open. The photos of a row share one
 * height, fill the width between them and are shown whole. A wide screen and a phone have rows of their own.
 */
type Place = { width: number; gap: number; aim: (photos: number) => number; most: number; lead: number };
export const WIDTH = 1280;
const WIDE: Place = { width: WIDTH, gap: 12, aim: (photos: number) => (photos > 12 ? 230 : photos > 8 ? 300 : 340), most: 6, lead: 0 };
const PHONE: Place = { width: 350, gap: 8, aim: (photos: number) => (photos > 6 ? 130 : photos > 2 ? 160 : 230), most: 2, lead: 0.2 };

/** A photo's share of its row, how many stand in the row, and its part of the whole gallery's width */
export type Seat = { share: number; of: number; part: number };
export type Arrangement = {
  wide: Seat[];
  phone: Seat[];
  /** with the first photo large: how many stand beside it, and how wide they are together */
  feature?: { beside: number; width: string };
};

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** How far a height is from the one it should have; twice as high counts as much as half */
const off = (height: number, aim: number) => Math.log(height / aim) ** 2;
const height = (row: number[], width: number, gap: number) => (width - gap * (row.length - 1)) / sum(row);
const seats = (rows: number[][], part = 1): Seat[] =>
  rows.flatMap((row) => row.map((shape) => ({ share: shape / sum(row), of: row.length, part: (part * shape) / sum(row) })));

/** The photos, or the last of `all`, in their order, divided so that the rows come nearest the height they should have */
function divide(shapes: number[], { width, gap, aim, most, lead }: Place, all = shapes.length): { rows: number[][]; cost: number } {
  const ideal = aim(all);
  // for every photo a row could begin with, the best way on from there
  const best = [{ rows: [] as number[][], cost: 0 }];
  for (let from = shapes.length - 1; from >= 0; from--) {
    let found = { rows: [] as number[][], cost: Infinity };
    for (let n = 1; n <= Math.min(most, shapes.length - from); n++) {
      const row = shapes.slice(from, from + n);
      const rest = best[n - 1];
      const same = rest.rows[0]?.length === n ? 0.03 : 0; // rows that differ look livelier
      const alone = from === 0 && n === 1 && all === shapes.length ? lead : 0; // on a phone the first photo may well be large
      const high = height(row, width, gap);
      const cost = off(high, ideal) * (high < ideal ? 2 : 1) + same - alone + rest.cost; // better too large than too small
      if (cost < found.cost - 1e-6) found = { rows: [row, ...rest.rows], cost };
    }
    best.unshift(found);
  }
  return best[0];
}

/** The first photo large, two or more others in rows beside it that end where it ends, the rest below */
function feature(shapes: number[]): Pick<Arrangement, 'wide' | 'feature'> | null {
  const { width, gap } = WIDE;
  const [first, ...others] = shapes;
  let found = { cost: Infinity, beside: [] as number[][], below: [] as number[][], w: 0, width: '' };
  // every way to set the next few photos in one to three rows
  const ways = (left: number[], rows: number[][]): void => {
    if (rows.length && sum(rows.map((r) => r.length)) > 1) {
      const slope = sum(rows.map((row) => 1 / sum(row)));
      const gaps = rows.length - 1 - sum(rows.map((row) => (row.length - 1) / sum(row)));
      const [a, b] = [1 + first * gaps, 1 + first * slope];
      const w = (width - gap * a) / b;
      const h = (width - gap - w) / first;
      const below = left.length ? divide(left, WIDE, shapes.length) : { rows: [], cost: 0 };
      const cost = 2 * off(h, 500) + sum(rows.map((row) => off(height(row, w, gap), 230))) / rows.length + below.cost;
      if (w > 0 && cost < found.cost - 1e-6)
        found = { cost, beside: rows, below: below.rows, w, width: `calc((100% - var(--gap) * ${a.toFixed(4)}) / ${b.toFixed(4)})` };
    }
    if (rows.length < 3) for (let n = 1; n <= Math.min(3, left.length); n++) ways(left.slice(n), [...rows, left.slice(0, n)]);
  };
  ways(others, []);
  if (!found.w) return null;
  const part = found.w / width;
  const wide = [{ share: 1, of: 1, part: 1 - part }, ...seats(found.beside, part), ...seats(found.below)];
  return { wide, feature: { beside: found.beside.flat().length, width: found.width } };
}

/** Equal tiles, as many across as leave the fewest places empty; on a phone two, and an odd one over them */
function tiles(photos: number): Arrangement {
  const empty = (across: number) => (across - (photos % across)) % across;
  const across = photos < 5 ? photos : (photos > 12 ? [5, 4, 3] : [4, 3]).reduce((best, n) => (empty(n) < empty(best) ? n : best));
  const seat = (of: number): Seat => ({ share: 1 / of, of, part: 1 / of });
  return { wide: Array(photos).fill(seat(across)), phone: Array.from({ length: photos }, (_, i) => seat(i === 0 && photos % 2 ? 1 : 2)) };
}

/** `shapes`: width by height of each photo. Its part of WIDTH says how large each is drawn on a wide screen.
 *  `lines`: each photo has words of its own under it. Photos beside the large one would then end at different heights, so
 *  they all stand below it */
export function arrange(shapes: number[], style?: string, lines = false): Arrangement {
  if (style === 'grid') return tiles(shapes.length);
  const below = (place: Place) => seats([shapes.slice(0, 1), ...divide(shapes.slice(1), place, shapes.length).rows]);
  if (style === 'feature' && lines && shapes.length > 2) return { phone: below(PHONE), wide: below(WIDE) };
  const large = style === 'feature' && shapes.length > 2 && feature(shapes);
  if (large) return { phone: below(PHONE), ...large };
  return { phone: seats(divide(shapes, PHONE).rows), wide: seats(divide(shapes, WIDE).rows) };
}
