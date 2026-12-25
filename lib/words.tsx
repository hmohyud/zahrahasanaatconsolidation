/**
 * Where a line may break: small things the browser doesn't know about.
 */
import React from 'react';

export const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
/** A dash or an upright bar with the word before it (it may end a line, but never begins the next); the letters of honour with the name before them */
const WITH_WHAT_IS_BEFORE = / (?=[-—–|] |(?:RA|TUS|AAB|QR|SAW|SA|AS)\b)/g;
/** A title with the name after it, a day with its month */
const WITH_WHAT_IS_AFTER = new RegExp(`\\b((?:Dr|Mr|Mrs|Ms|Prof|Smt|St|No|Rs)\\.|\\d{1,2}(?:st|nd|rd|th)?(?= (?:${MONTH})\\b)|(?:${MONTH})(?= \\d{1,2}\\b)) `, 'g');

/** Without the invisible signs by which the site editor knows a text (cms/shared/tagging.mjs): for whatever goes by its letters */
export const unsigned = (text?: string | null): string => (text || '').replace(/[\u2061-\u2064]+/g, '');

/** Words that belong together stay on one line. A narrow space between them (U+202F) would hardly be seen in these letters */
export const together = (text?: string): string => (text || '').replace(/\u202f/g, '\u00a0').replace(WITH_WHAT_IS_BEFORE, '\u00a0').replace(WITH_WHAT_IS_AFTER, '$1\u00a0');

/** How many letters the longest word has, or two that stay together (without the invisible signs of the site editor): a large title has to fit its place with it */
export const longestOf = (text?: string): number => Math.max(...together(text).split(/[ \n\u2061-\u2064]+/).map((word) => word.length));

/** The last two words stay on one line, where the browser does not see to it itself; not when they are longer than `most` together, or they might not fit a narrow card */
export const endsTogether = (text: string, most = 22): string =>
  text.replace(/(\S+) (\S+)$/, (pair, before, last) => (pair.length <= most ? `${before}\u00a0${last}` : pair));

const HYPHENED = /([^\s\u2061-\u2064]*[^\s\u2061-\u2064–-][-–][^\s\u2061-\u2064–-][^\s\u2061-\u2064]*)/;

/** A short word or name with a hyphen (one-off, Raudat-un-Noor), or a pair with a dash (27–28), stays in one piece. The
 *  invisible sign by which the site editor knows a text (cms/shared/tagging.mjs) ends it and stays outside, so that there
 *  the whole text can be clicked. `most`: up to so many characters, without the full stop or bracket around them */
export const whole = (text?: string, most = 16): React.ReactNode => {
  const parts = (text || '').split(HYPHENED);
  const short = (part: string) => part.replace(/^\W+|\W+$/g, '').length <= most;
  return parts.length < 2 ? text : parts.map((part, i) => (i % 2 && short(part) ? <span key={i} className="one-word">{part}</span> : part));
};

/** A dash with a space before it but none after it belongs to what comes after it: ” -Syedna … (at the end of a text, too, for the name may be in italics) */
const DASH_OF_THE_NEXT = /( [-—–])(?=\S|$)/;

/** All of it. Such a dash has an element of its own, and styles/globals.css sees to it that no line ends there: the text itself gets no
 *  letter more than it has, for the site editor counts them (cms/admin/text/arrange.ts) */
export const said = (text?: string, most?: number): React.ReactNode => {
  const parts = together(text).split(DASH_OF_THE_NEXT);
  if (parts.length < 2) return whole(parts[0], most);
  return parts.map((part, i) => <React.Fragment key={i}>{i % 2 ? <> <span className="dash">{part.slice(1)}</span></> : whole(part, most)}</React.Fragment>);
};
