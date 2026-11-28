/**
 * Writing a document out as the files the site is built from, and making sure
 * it reads back as the same thing.
 *
 * The check after writing matters: the site does not build from the document
 * that was approved, it builds from the file, read back by lib/content.ts. If
 * some text could change meaning on the way (MDX gives a few characters
 * special meanings), the file is refused rather than published as something
 * nobody approved.
 *
 * Two things use this file: the publish step (through cms/pipeline/format.ts)
 * and the editor, which runs the very same check in the browser before a
 * request is sent, so the person who wrote the page hears about a problem
 * while they can still fix it. Everything here must therefore work in a
 * browser: nothing from Node may be loaded.
 */
import * as tmdx from '@tinacms/mdx';
import frontStringify from 'gray-matter/lib/stringify.js';
import frontParse from 'gray-matter/lib/parse.js';
import { bodyField } from '../../tina/templates';
import { editorToStored, storedToEditor } from './convert.mjs';
import { KINDS } from './schema.mjs';
import { validateDoc } from './validate.mjs';

const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const BACKSLASH = String.fromCharCode(92);
const WHITE_SPACE = new RegExp(`${BACKSLASH}s+`, 'g');

/* ------------------------------------------------- the settings at the top of a page's file */

/*
 * A page's title and other settings sit at the top of its file between two
 * lines of "---" (its "front matter"). They are written and read here with
 * gray-matter's own code, the package the site's build reads them with
 * (lib/content.ts), so the two always agree. Only gray-matter's front door
 * (its index.js) is left out, because it loads Node's file-system module,
 * which a browser does not have; the two parts used here do the actual work.
 * cms/tests/content.test.mjs checks, for every page and story on the site,
 * that what is written and read here is exactly what gray-matter itself gives.
 */
const OPEN = '---';
const CLOSE = `${LF}---`;
const LINE_END = new RegExp(`${CR}?${LF}`);
const COMMENT_LINES = new RegExp(`^${BACKSLASH}s*#[^${LF}]+`, 'gm');

/** A file: the settings, then the page's text. (What gray-matter's stringify does for a text and its settings.) */
function withFront(front: Record<string, any>, content: string): string {
  return frontStringify({ content, data: {} }, front);
}

/** The settings and the text of a file. (The steps of gray-matter's own reader, for the files written above.) */
function splitFront(text: string): { data: any; content: string } {
  let rest = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (rest.slice(0, OPEN.length) !== OPEN || rest.charAt(OPEN.length) === '-') return { data: {}, content: rest };
  rest = rest.slice(OPEN.length);
  // gray-matter reads a word on the opening line as the name of another format to read the settings in (one of
  // them is JavaScript, which it would run). Nothing written here has one, so a file that does is not read at all.
  const firstLineEnd = rest.search(LINE_END);
  if ((firstLineEnd === -1 ? rest : rest.slice(0, firstLineEnd)).trim() !== '') throw new Error('the settings at the top of the file do not start with a line of ---');
  const end = rest.indexOf(CLOSE);
  const block = end === -1 ? rest : rest.slice(0, end);
  const data = block.replace(COMMENT_LINES, '').trim() === '' ? {} : frontParse('yaml', block);
  let content = end === -1 ? '' : rest.slice(end + CLOSE.length);
  if (content.charAt(0) === CR) content = content.slice(1);
  if (content.charAt(0) === LF) content = content.slice(1);
  return { data, content };
}

/* ----------------------------------------------------------------- writing and reading back */

/**
 * A page's text without the empty lines at its two ends. Only line ends are
 * taken off. (A non-breaking space at the very start or end is part of the
 * text; taking it off as well could leave a "#" or "-" starting the file, or a
 * line break ending it, which the file format reads as something else.)
 */
function withoutBlankLines(text: string): string {
  let from = 0;
  let to = text.length;
  while (from < to && (text.charAt(from) === LF || text.charAt(from) === CR)) from += 1;
  while (to > from && (text.charAt(to - 1) === LF || text.charAt(to - 1) === CR)) to -= 1;
  return text.slice(from, to);
}

/** The file contents for a document: MDX with front matter for pages and stories, JSON otherwise. */
export function render(kind: string, data: any): string {
  if (kind === 'home' || kind === 'site' || kind === 'hek') return `${JSON.stringify(data, null, 2)}${LF}`;
  const { body, ...rest } = data;
  const front: Record<string, any> = {};
  for (const field of (KINDS as any)[kind].fields) {
    if (field.name !== 'body' && rest[field.name] !== undefined && rest[field.name] !== null) front[field.name] = rest[field.name];
  }
  const mdx = tmdx.serializeMDX(body, bodyField as any, (u: string) => u);
  return withFront(front, `${LF}${withoutBlankLines(String(mdx))}${LF}`);
}

/** Reads a file back exactly as the site's build does (lib/content.ts). */
export function readBack(kind: string, text: string): any {
  if (kind === 'home' || kind === 'site' || kind === 'hek') return JSON.parse(text);
  const { data, content } = splitFront(text);
  return { ...data, body: tmdx.parseMDX(content, bodyField as any, (u: string) => u) };
}

/** The shape of a body: every part except plain text and links, in order. */
function shape(node: any, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((n) => shape(n, out));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  // a web or email address typed as text is turned into a link when read back; that is expected
  if (node.type && node.type !== 'text' && node.type !== 'a' && node.type !== 'root') out.push(node.type === 'mdxJsxFlowElement' ? `<${node.name}>` : node.type);
  if (node.type === 'mdxJsxFlowElement' && node.props) {
    for (const key of Object.keys(node.props).sort()) {
      const v = node.props[key];
      if (v && typeof v === 'object' && v.type === 'root') {
        out.push(`${key}:`);
        shape(v.children, out);
      }
    }
  }
  if (node.children) shape(node.children, out);
  return out;
}

/**
 * Every word a visitor can read in a body, including picture descriptions and
 * block settings.
 *
 * Within one line the pieces of text are joined with nothing between them,
 * however they are split up: an address typed as plain text comes back as a
 * link with the sentence's full stop in a separate piece after it, and that
 * must still compare as the same sentence. Everything that is not text or a
 * link (a paragraph, a line break, a picture, a block, a table cell...) is set
 * apart from its neighbours, so words can never move from one part of the page
 * to another without the comparison noticing.
 */
function words(node: any, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((n) => words(n, out));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'text') {
    if (typeof node.text === 'string') out.push(node.text);
    return out;
  }
  const apart = node.type !== 'a'; // a link is part of the line it sits in
  if (apart) out.push(GAP);
  if (node.type === 'img') out.push(String(node.alt || ''), GAP, String(node.caption || ''));
  if (node.type === 'mdxJsxFlowElement' && node.props) {
    for (const key of Object.keys(node.props).sort()) {
      const v = node.props[key];
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out.push(`${key}=${v}`, GAP);
      else if (v && typeof v === 'object' && v.type === 'root') words(v.children, out);
    }
  }
  if (node.children) words(node.children, out);
  if (apart) out.push(GAP);
  return out;
}
// What stands between two parts of a page in the comparison. It is a character that text can never
// hold (the validator refuses it), so a gap is never mistaken for a space between two words.
const GAP = String.fromCharCode(0);
/** The words as one string to compare: any run of spaces and line ends counts as one space, and empty parts as nothing. */
const flat = (list: string[]) =>
  list
    .join('')
    .replace(WHITE_SPACE, ' ')
    .split(GAP)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .join(GAP);

/**
 * Problems found when the written file is read back: empty when the file says
 * exactly what the approved document says.
 */
export function readBackProblems(kind: string, data: any, text: string): string[] {
  let back: any;
  try {
    back = readBack(kind, text);
  } catch (e: any) {
    return [`the file could not be read back (${String(e && e.message ? e.message : e).slice(0, 120)})`];
  }
  const problems = validateDoc(kind, back).map((p: string) => `read back: ${p}`);
  if (kind === 'home' || kind === 'site' || kind === 'hek') {
    if (JSON.stringify(back) !== JSON.stringify(data)) problems.push('the file does not read back as the same content');
    return problems;
  }
  for (const field of (KINDS as any)[kind].fields) {
    if (field.name === 'body') continue;
    if (JSON.stringify(back[field.name] ?? null) !== JSON.stringify(data[field.name] ?? null)) problems.push(`"${field.label}" does not read back the same`);
  }
  if (shape(back.body).join('|') !== shape(data.body).join('|')) problems.push('the page would be laid out differently once published');
  if (flat(words(back.body)) !== flat(words(data.body))) problems.push('some of the text would change once published');
  return problems.length ? problems : unsettled(kind, back);
}

/** One spelling of a document, whatever order its parts were made in, so that two can be compared. */
const canon = (value: any) =>
  JSON.stringify(value, (key, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

// The one way known for text typed in the editor to fail the two checks below: a web or email address
// typed as plain text is turned into a link when the file is read, and that goes wrong if it touches
// other text. So the message says what to do about it.
const ADDRESS_HINT = ' (if an email or web address typed as plain text runs straight into other words or formatting, put a space either side of it or make it a link)';

/**
 * Whether a page, as it reads back from its file, will stay as it is from now on.
 *
 * Once a file is on the website, the check of the whole site's content
 * (cms/tests/content.test.mjs, which runs before anything is committed)
 * expects two more things of it: opening it in the editor and storing it again
 * changes nothing, and writing it out and reading it back once more gives the
 * same page. A file that failed there would stop every later publish run, for
 * every page. So the same two things are asked here, of this one page, before
 * its file is written: it alone is refused, and the person sending it is told.
 * Anything stored by the editor passes (cms/shared/convert.mjs stores only
 * what does); this catches content put into the database some other way.
 */
function unsettled(kind: string, back: any, rounds = 3): string[] {
  let again: any;
  try {
    again = editorToStored(storedToEditor(back.body));
  } catch (e: any) {
    return [`the editor could not open the page as published (${String(e && e.message ? e.message : e).slice(0, 120)})`];
  }
  if (canon(again) !== canon(back.body)) return [`the page would be stored differently if it were opened in the editor and saved again${ADDRESS_HINT}`];
  let twice: any;
  try {
    twice = readBack(kind, render(kind, back));
  } catch (e: any) {
    return [`the page could not be written out and read back a second time (${String(e && e.message ? e.message : e).slice(0, 120)})`];
  }
  if (canon(twice) === canon(back)) return [];
  // The second reading may cut the same text into pieces at different places (after an address typed as
  // plain text, for one). That is no change to the page, but then the second reading is what the check
  // of the whole site will see next, so it has to be settled itself.
  if (rounds > 1 && canon(joined(twice)) === canon(joined(back))) return unsettled(kind, twice, rounds - 1);
  return [`the page would not read back from its file the same way twice${ADDRESS_HINT}`];
}

/** A copy in which neighbouring pieces of text with the same formatting are one piece. */
function joined(node: any): any {
  if (Array.isArray(node)) {
    const out: any[] = [];
    for (const item of node.map(joined)) {
      const last = out[out.length - 1];
      const text = (n: any) => n && n.type === 'text' && typeof n.text === 'string';
      if (text(last) && text(item) && canon({ ...last, text: '' }) === canon({ ...item, text: '' })) out[out.length - 1] = { ...last, text: last.text + item.text };
      else out.push(item);
    }
    return out;
  }
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, joined(value)]));
}
