/**
 * Character classes are built from code point numbers, so no source file here
 * ever contains an invisible character itself.
 */
const hex = (n) => '\\' + 'u' + n.toString(16).padStart(4, '0');

/** A regular expression matching any character in the given [from, to] ranges. */
export function charClass(ranges, extra = '') {
  const body = ranges.map(([a, b]) => (a === b ? hex(a) : `${hex(a)}-${hex(b)}`)).join('');
  return new RegExp(`[${body}${extra}]`);
}

// C0 and C1 control codes
const CONTROLS = [
  [0x00, 0x1f],
  [0x7f, 0x9f],
];
// zero-width characters, direction marks and overrides, line/paragraph separators
const INVISIBLE = [
  [0x200b, 0x200f],
  [0x2028, 0x202f],
  [0x2060, 0x206f],
  [0xfeff, 0xfeff],
];
// the invisible markers the editor uses to trace words on a page back to their fields
// (cms/shared/tagging.mjs); they must never be stored
const MARKERS = [[0x2061, 0x2064]];
// the marks that reverse or isolate the reading direction of the text after them
const BIDI_OVERRIDES = [
  [0x202a, 0x202e],
  [0x2066, 0x2069],
];
// spaces that are not the ordinary space (no-break, thin, ideographic and the like): in a web
// address they are invisible on screen and browsers do not agree on what to do with them
const ODD_SPACES = [
  [0x00a0, 0x00a0],
  [0x1680, 0x1680],
  [0x2000, 0x200a],
  [0x205f, 0x205f],
  [0x3000, 0x3000],
];

/** Not allowed anywhere in a link: controls, invisible marks, odd spaces, backslash and < > " ` */
export const BAD_URL_CHARS = charClass([...CONTROLS, ...INVISIBLE, ...ODD_SPACES], '\\\\<>"`');
/** Not allowed in one line of text. */
export const BAD_LINE_CHARS = charClass([...CONTROLS, ...BIDI_OVERRIDES, ...MARKERS]);
/** Not allowed in several lines of text (tab, new line and return are fine). */
export const BAD_TEXT_CHARS = charClass([
  [0x00, 0x08],
  [0x0b, 0x0c],
  [0x0e, 0x1f],
  [0x7f, 0x9f],
  ...BIDI_OVERRIDES,
  ...MARKERS,
]);
