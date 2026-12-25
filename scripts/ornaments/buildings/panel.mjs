/**
 * A running vine, as carved on the wooden doors and beams of the Fatimid palaces: in every wave one split leaf
 * that curls into it, and a sprig in the corner that stays free. These are the paths of the left half, 34.5
 * wide and 43 high beside 0,0; the right half is the same, turned half round.
 */
import { placed } from './lib.mjs';

// the leaf from its foot at 0,0 over to the right, its tip below
const LEAF = 'M0 0C18-36 70-46 88-10C99 14 88 44 54 54C70 46 77 33 69 21C62 33 38 34 35 17C34 9 40 2 49 2C40 11 20 12 12 5C8 4 3 3 0 0Z';
const VEINS = 'M12-6C32-30 66-28 76-2C82 16 78 34 66 45M66-13C62-1 56 9 46 16M40-20C38-12 34-5 27 0';
const SPRIG = 'M0 0C2-16 16-26 44-24C36-18 38-6 26 0C18 4 4 6 0 0Z';

export const stem = 'M-34.5 0C-27.5-22.8-7-22.8 0 0';
export const leaf = placed(LEAF, -32.4, -4.2, 0.285);
export const veins = placed(VEINS, -32.4, -4.2, 0.285);
export const sprig = placed(SPRIG, -4, -8.6, 0.36);
