/**
 * What grows on the great tree (canopy.mjs): fig, olive, orange, mango, almond. Each piece lies along x, from its
 * stalk at 0 to its tip at 100, and gives its outline, the half of it that lies in shade, and its fine lines.
 */
import { frame, lay, other, points, whole } from './tools.mjs';

const leaf = (half, veins, ribs) => {
  const side = frame(half);
  const [foot, tip] = [side[0].start, side[0].by[side[0].by.length - 1].slice(4)];
  // the half in shade ends along the middle rib
  const back = [tip[0] - (tip[0] - foot[0]) / 3, 0, foot[0] + (tip[0] - foot[0]) / 3, 0, ...foot];
  return { outline: whole(side), shade: [{ start: foot, by: [...side[0].by, back], close: true }], fine: [...frame(veins), ...other(frame(veins)), ...frame(ribs)] };
};
export const LEAVES = {
  fig: leaf('M13 0C11 7 3 9 1 19C-1 30 9 38 20 34C26 32 29 28 30 23C30 38 38 51 51 50C63 49 67 37 61 26C60 23 58 20 55 17C63 25 79 26 89 17C95 11 98 5 102 0', 'M15 1C12 9 10 17 11 25M20 0C31 8 42 22 49 39M54 0C64 3 74 8 81 13', 'M0 0C30 0 62 0 93 0'),
  orange: leaf('M9 0C17 12 36 22 56 20C76 18 91 8 100 0', 'M28 0C35 4 41 9 46 15M52 0C59 4 66 8 71 12.5', 'M0 0C30 0 62 0 91 0'),
  olive: leaf('M7 0C20 9 40 12.5 58 11C78 9 92 3.5 100 0', '', 'M0 0C28 0 56 0 84 0'),
  mango: leaf('M7 0C16 9 36 13 58 11C80 8.5 94 3 100 0', '', 'M0 0C30 0 62 0 93 0M17 4C34 8.5 56 7.5 78 4'),
  almond: leaf('M8 0C22 11 42 15 60 13C78 10.5 91 4 100 0', '', 'M0 0C28 0 54 0 80 0'),
};

/** Fruits hang on their stalks along x */
const circle = (r, [x, y]) => {
  const k = r * 0.5523;
  return { start: [x + r, y], by: [[x + r, y + k, x + k, y + r, x, y + r], [x - k, y + r, x - r, y + k, x - r, y], [x - r, y - k, x - k, y - r, x, y - r], [x + k, y - r, x + r, y - k, x + r, y]], close: true };
};
export const FRUITS = {
  fig: { outline: frame('M14 0C17 7 26 9 36 17C50 28 58 40 78 40C100 40 112 20 112 0C112-20 100-40 78-40C58-40 50-28 36-17C26-9 17-7 14 0Z'), fine: frame('M0 0C5 0 9 0 14 0M36 8C54 16 72 26 98 21M36 0C60 1 84 2 106 0M36-8C54-16 72-26 98-21') },
  orange: { outline: [circle(0.45, [0.6, 0])], fine: frame('M0 0C5 0 10 0 15 0M15 0C18 6 24 8 31 7M15 0C18-6 24-8 31-7M86 27C93 19 96 11 96 2') },
  olive: { outline: frame('M16 0C21 23 45 31 66 27C87 22 99 10 101 0C99-10 87-22 66-27C45-31 21-23 16 0Z'), fine: frame('M0 0C6 0 11 0 16 0') },
  mango: { outline: frame('M14 0C13 22 32 40 57 38C85 36 104 18 112-6C108-10 100-10 92-14C78-22 63-34 44-34C26-34 14-20 14 0Z'), fine: frame('M0 0C5 0 9 0 14 0M27 4C30 17 42 26 59 24C75 22 88 12 97 1') },
};

/* Almond blossom, one unit from its middle to its rim */
const petal = 'M15 0C34-33 69-47 91-33C104-24 103-9 95 0C103 9 104 24 91 33C69 47 34 33 15 0Z';
const at = (r, deg) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
/** Seen from the front; `tilt` below 1 turns its face away */
export function blossom(tilt = 1) {
  const squash = (strokes) => strokes.map(({ start, by, close }) => ({ start: [start[0], start[1] * tilt], by: by.map((q) => q.map((v, i) => (i % 2 ? v * tilt : v))), close }));
  const five = [0, 1, 2, 3, 4].map((i) => 18 + 72 * i);
  return {
    outline: squash(five.flatMap((turn) => lay(frame(petal), { at: [0, 0], size: 1, turn }))),
    fine: squash(five.flatMap((d) => [0, 36].map((m) => ({ start: at(0.1, d + m), by: [[0.2, 0.3, m ? 0.34 : 0.42].flatMap((r) => at(r, d + m))] })))),
    dots: five.flatMap((d) => [0, 36].map((m) => at(m ? 0.38 : 0.47, d + m))).map(([x, y]) => [x, y * tilt]),
  };
}
/** From the side on its stalk, in bud, and one petal by itself */
export const CUP = {
  outline: frame('M30 0C28 22 48 44 78 46C84 36 82 24 74 16C86 22 98 20 106 12C108 4 108-4 106-12C98-20 86-22 74-16C82-24 84-36 78-46C48-44 28-22 30 0Z'),
  fine: frame('M0 0C8 0 16 0 22 0M22 0C20 8 25 13 32 12M22 0C20-8 25-13 32-12M74 16C66 10 56 8 48 8M74-16C66-10 56-8 48-8'),
};
export const BUD = {
  outline: frame('M34 0C38 20 58 28 76 22C92 16 100 6 104 0C100-6 92-16 76-22C58-28 38-20 34 0Z'),
  fine: frame('M0 0C10 0 18 0 26 0M26 0C25 9 32 14 42 13M26 0C25-9 32-14 42-13'),
};
export const PETAL = { outline: frame(petal), fine: frame('M30 0C46-3 60-4 74-3') };

/** The outlines as close points, for asking whether there is room */
export const reach = (piece, where) => lay(piece.outline, where).map((s) => points(s, 5));
