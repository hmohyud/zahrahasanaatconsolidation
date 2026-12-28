/**
 * Gold drawings to stand beside a page's opening words, for the pages on learning, faith and giving. Each is
 * composed for its room, about seven wide and five high, to the right of the words: the weight on the right,
 * a last line, bead or bud reaching to them. How they are made: learning/kit.mjs.
 * The vine also stands on stories without a photo.
 */
import { book } from './learning/book.mjs';
import { dinar } from './learning/dinar.mjs';
import { letter } from './learning/letter.mjs';
import { rings } from './learning/rings.mjs';
import { rosette } from './learning/rosette.mjs';
import { scroll } from './learning/scroll.mjs';
import { star } from './learning/star.mjs';
import { sun } from './learning/sun.mjs';
import { vine } from './learning/vine.mjs';
import { vineSmall } from './learning/vine-small.mjs';

export const emblems = { book, rings, sun, star, rosette, scroll, letter, dinar, vine: vine('ivory') };
export const variables = { 'orn-vine': vine('dark'), 'orn-vine-small': vineSmall() };
