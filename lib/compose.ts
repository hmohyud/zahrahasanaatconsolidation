/**
 * What stands together on a page. Its text falls into parts, each beginning at a heading. Inside a part,
 * words are gathered into runs, which a wide screen sets in two even columns; photo rows, galleries,
 * short topics and cards take the page's whole width. Every piece stays, in the order it was written.
 * A Section block after the heading carries the looks someone chose for the part (lib/looks.mjs); what it
 * leaves open is decided here. The looks are styled in styles/page.css.
 */
import { ONLY_BESIDE, UNDER_WORDS, WORDS_BESIDE } from './looks.mjs';
import { youtubeId } from './video';
import { MONTH } from './words';

type Node = any;

export type RunLook =
  /** words in two columns */
  | 'columns'
  /** words in one column, no wider than is easy to read */
  | 'page'
  /** a short paragraph, centred */
  | 'centre'
  /** the same, larger */
  | 'lead'
  /** paragraphs along a line, each with the year or the day it names */
  | 'timeline'
  /** one piece across the page */
  | 'whole'
  /** cards side by side */
  | 'cards'
  /** videos side by side */
  | 'videos'
  /** pictures side by side, each under a line of its own */
  | 'titled'
  /** drawings with their text, two to a row */
  | 'cells';
export type Run = { look: RunLook; nodes: Node[] };
/** What a Section block says about its part: a choice from lib/looks.mjs, or nothing for each */
export type SectionLook = { background?: string; image?: string; picture?: any; focus?: string; art?: string; heading?: string; text?: string; topics?: string; lists?: string };
/** `beside`: the runs that share their width with a drawing, a list, a card or a photo, where the words were put on one side.
 *  `with`: it is a card or a photo row, the first of the other runs */
export type Part = { heading?: Node; look: SectionLook; beside?: Run[]; with?: 'card' | 'photo'; runs: Run[] };

const PHOTO = 480; // a photo in the text takes as much room as so many characters
const LONG = 3200; // more than this in two columns, and a reader has to scroll back up to start the second
const STRETCH = 2300; // a story is read from its first word to its last: both its columns stay within one screen
const SHORT = 480;
const LEAD = 350;
const BESIDE = 1300; // the words that stand beside a photo from the text are no longer than this

export const isHeading = (n: Node): boolean => /^h[1-6]$/.test(n?.type || '');
/** A heading that says two things, the second in bold ("Academic year **Last day: May 31**"), says them on two lines */
const inLines = (heading: Node): Node => {
  const bold = heading.children.findIndex((n: Node) => n.bold);
  return bold < 1 ? heading : { ...heading, children: [heading.children.slice(0, bold), heading.children.slice(bold)].map((children) => ({ type: 'line', children })) };
};
/** A title of a word or two, or of three short ones */
export const isBrief = (title: string): boolean => title.length < 18;
/** The sprig goes round a brief title in very large letters: they stand on two lines, as even as the words allow. All other spaces do not break */
const onTwoLines = (heading: Node): Node => {
  const title = textOf(heading);
  if (!isBrief(title)) return heading;
  const uneven = (at: number) => Math.abs(title.length - 1 - 2 * at);
  const [end] = Array.from(title.matchAll(/ /g), (space) => space.index as number).sort((a, b) => uneven(a) - uneven(b));
  let read = 0;
  const join = (n: Node): Node => {
    if (typeof n.text !== 'string') return n.children ? { ...n, children: n.children.map(join) } : n;
    const start = read;
    read += n.text.length;
    return { ...n, text: n.text.replace(/ /g, (space: string, at: number) => (start + at === end ? space : '\u00a0')) };
  };
  return join(heading);
};
const level = (n: Node): number => +n.type.slice(1);

export function textOf(n: Node): string {
  if (n == null) return '';
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n.text === 'string') return n.text;
  return textOf(n.children) + textOf(n.props?.children);
}
const holds = (n: Node, type: string): boolean =>
  Array.isArray(n) ? n.some((c) => holds(c, type)) : !!n && (n.type === type || holds(n.children || [], type));
const size = (nodes: Node[]): number => nodes.reduce((sum, n) => sum + textOf(n).length + (holds(n, 'img') ? PHOTO : 0), 0);

/** The part of a text from one of its characters to another, with its bold, italic and links */
export function cut(nodes: Node[], from: number, to: number): Node[] {
  let end = 0;
  return nodes.flatMap((n) => {
    const start = end;
    end += textOf(n).length;
    if (start >= to || (end === start ? start < from : end <= from)) return [];
    if (typeof n.text === 'string') return [{ ...n, text: n.text.slice(Math.max(0, from - start), to - start) }];
    return [n.children ? { ...n, children: cut(n.children, from - start, to - start) } : n];
  });
}

export const isArabic = (n: Node): boolean => {
  const text = textOf(n).replace(/\s/g, '');
  return (text.match(/[؀-ۿ]/g) || []).length > text.length * 0.5;
};
/** Small words of Arabic, "not" and "to" and "in", never end a line: they belong to the word after them */
const BOUND = /^[وف]?(?:لا|ما|لم|لن|من|في|عن|الى|إلى|على)$/;
const VOWEL_SIGNS = /[\u064b-\u0652]/g;
/** A line of Arabic that needs two is broken where one pauses in saying it, the two parts being pieces of their own: at its comma or,
 *  if it has none, before the "not" that begins what follows. A text of several lines runs on as it is */
const withPauses = (n: Node): Node => {
  if (n?.type !== 'p' || !isArabic(n)) return n;
  const bound = (words: string) => words.replace(/\S+ (?=\S)/g, (word) => (BOUND.test(word.trim().replace(VOWEL_SIGNS, '')) ? `${word.trim()}\u00a0` : word));
  const children = n.children.map((c: Node) => (typeof c.text === 'string' ? { ...c, text: bound(c.text) } : c));
  const said = textOf(n);
  const pause = said.replace(VOWEL_SIGNS, '').length > 90 ? 0 : said.search(/[،؛] (?=\S)/) + 1 || Math.max(0, said.search(/ (?=ل[\u064b-\u0652]*ا[\u064b-\u0652]* )/));
  // (a link over the pause stays whole: cut, it would be two links, and the space between them a third)
  const upTo = (i: number) => textOf({ children: children.slice(0, i) }).length;
  const isLinked = children.some((c: Node, i: number) => c.type === 'a' && upTo(i) <= pause && upTo(i + 1) > pause);
  return { ...n, children: pause && !isLinked ? [{ type: 'phrase', children: cut(children, 0, pause) }, ...cut(children, pause, pause + 1), { type: 'phrase', children: cut(children, pause + 1, Infinity) }] : children };
};
/** What a verse or a hadith says in English: the quotation under its line of Arabic, and one whose source is the Qur’an, or somebody
 *  with the letters of honour of the Prophet or an Imam.
 *  No machine translates that (public/languages.js) */
const isVerse = (n: Node, before: Node): boolean =>
  n?.type === 'blockquote' ? (!!before && isArabic(before)) || /\bQur[’']?an\b|\bSura[ht]\b|[—–][^—–]*\b(?:SA|SAW|AS)\W*$/.test(textOf(n)) : n?.type === 'p' && !!before && isArabic(before) && /^\s*[“"]/.test(textOf(n));
const withVerses = (nodes: Node[]): Node[] => nodes.map((n, i) => (isVerse(n, nodes[i - 1]) ? { ...n, verse: true } : n));
const isWords = (n: Node): boolean => isHeading(n) || (/^(ul|ol|code_block)$/.test(n?.type) && !n.look) || (n?.type === 'p' && !isArabic(n));
const isPlain = (n: Node): boolean => isWords(n) && !isHeading(n) && !holds(n, 'img');
const isBlock = (n: Node, name: string): boolean => n?.name === name;
const isPhotoRow = (n: Node, layout: string): boolean => isBlock(n, 'MediaText') && n.props?.layout === layout;
const isVideo = (n: Node): boolean => isBlock(n, 'VideoFile') || (isBlock(n, 'Embed') && !!youtubeId(n.props?.url));
const isInset = (n: Node): boolean => isPhotoRow(n, 'inset');
const isDrawing = (n: Node): boolean => isInset(n) && !!n.props.illustration;
/** What there is in a paragraph, without the spaces around it */
const pieces = (n: Node): Node[] => (n?.children || []).filter((c: Node) => c.type !== 'text' || c.text.trim());
/** A photo that stands by itself in the text */
const isPhoto = (n: Node): boolean => n?.type === 'p' && pieces(n).length === 1 && pieces(n)[0].type === 'img';
/** A link that is a line of its own: where to go on from here */
export const isOnward = (n: Node): boolean => n?.type === 'p' && pieces(n).length === 1 && pieces(n)[0].type === 'a' && !holds(n, 'img');
const isBold = (n: Node): boolean => n?.type === 'p' && pieces(n).length > 0 && pieces(n).every((c) => c.bold);
/** A short line in bold, which people write where a heading could stand. Longer ones are statements, set large */
const isLabel = (n: Node): boolean => isBold(n) && textOf(n).length < 90;
/** A few words in bold right before the buttons are a call ("**GET IN TOUCH**") */
const withCalls = (nodes: Node[]): Node[] => nodes.map((n, i) => (isBold(n) && textOf(n).length < 30 && isBlock(nodes[i + 1], 'ButtonRow') ? { ...n, mark: 'call' } : n));
const onOneSide = (look: SectionLook): boolean => /^(left|right)$/.test(look.text || '');
/** Did someone choose gold, or a photo, for its ground? */
export const isDrawn = (look?: SectionLook): boolean => !!look?.image || (!!look?.art && look.art !== 'none');
/** Does it need the page's whole width? All but words, short topics and buttons do */
const isWide = ({ look, nodes: [n] }: Run): boolean => !/^(columns|centre)$/.test(look) && !/^(Topics|ButtonRow)$/.test(n.name) && !/^(p|blockquote|hr)$/.test(n.type);
const isCard = (run?: Run): boolean => run?.look === 'whole' && isBlock(run.nodes[0], 'CoverCard');
const firstOf = (n: Node): Node => (n?.props?.children?.children || n?.props?.children || [])[0];

/** Words that end in a list about as long as they are: it has the second column to itself, and no paragraph is cut in two for it */
function besideList(run: Node[]): Node[] {
  const isPoints = (n: Node): boolean => /^[uo]l$/.test(n.type);
  const lines = (n: Node): number => (isPoints(n) ? all(n.children) : Math.ceil(textOf(n).length / 60) + 0.5);
  const all = (nodes: Node[]): number => nodes.reduce((sum, n) => sum + lines(n), 0);
  const at = run.findIndex(isPoints);
  const even = at > 0 && at === run.length - 1 && Math.abs(all(run.slice(0, at)) - lines(run[at])) < 4;
  return even ? [...run.slice(0, at), { ...run[at], mark: 'second-column' }] : run;
}

/** A paragraph of about four lines isn't cut in two: its last one would stand alone at the top of the second column (.kept, styles/page.css) */
const uncut = (n: Node): Node => (n.type === 'p' && !n.mark && size([n]) < 300 ? { ...n, mark: 'kept' } : n);

/** Words between two blocks, cut where they run longer than `long` */
function runsOfWords(words: Node[], long: number): Run[] {
  const runs: Run[] = [];
  let run: Node[] = [];
  const close = () => {
    if (!run.length) return;
    const text = run.filter((n) => !isHeading(n));
    const line = text.length === 1 && text[0].type === 'p' && size(run) < SHORT;
    runs.push({ look: !line ? 'columns' : isBold(text[0]) && !isLabel(text[0]) ? 'lead' : 'centre', nodes: line ? run : besideList(run).map(uncut) });
    run = [];
  };
  for (const n of words) {
    if (size([...run, n]) > long && run.length && !isHeading(run[run.length - 1])) close();
    run.push(n);
  }
  close();
  return runs;
}

function runsOf(nodes: Node[], long: number): Run[] {
  const runs: Run[] = [];
  let words: Node[] = [];
  const flush = () => {
    // a heading right before a photo row or a gallery belongs to it, not to the words above
    const titles: Node[] = [];
    while (words.length && isHeading(words[words.length - 1])) titles.unshift(words.pop());
    runs.push(...runsOfWords(words, long), ...titles.map((n): Run => ({ look: 'whole', nodes: [n] })));
    words = [];
  };
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (isWords(n) || (n.type === 'hr' && isHeading(nodes[i - 1]) && words.length)) {
      words.push(n);
      continue;
    }
    // several drawings with their text and a line between them
    let next = i;
    while (isDrawing(nodes[next]) && nodes[next + 1]?.type === 'hr' && isDrawing(nodes[next + 2])) next += 2;
    if (next > i) {
      flush();
      runs.push({ look: 'cells', nodes: nodes.slice(i, next + 1) });
      i = next;
      continue;
    }
    // one small photo stands beside the words around it, from the heading above to the next one
    if (isInset(n) && !isHeading(firstOf(n))) {
      const { plain, caption } = n.props;
      let from = Math.max(0, words.map(isHeading).lastIndexOf(true));
      while (plain && size(words.slice(from)) > BESIDE) from++;
      const before = plain || size(words.slice(from)) < 1000 ? words.splice(from) : [];
      // a photo from the text that comes before a heading is that heading's
      const after: Node[] = plain && !before.length && isHeading(nodes[i + 1]) ? [nodes[++i]] : [];
      while (isPlain(nodes[i + 1]) && size([...before, n, ...after, nodes[i + 1]]) < (plain ? BESIDE : 1400)) after.push(nodes[++i]);
      // a last short paragraph would be left alone under them
      if (before.length + after.length && isPlain(nodes[i + 1]) && !isPlain(nodes[i + 2]) && size([nodes[i + 1]]) < SHORT) after.push(nodes[++i]);
      flush();
      const alone = plain && !before.length && !after.length;
      // with no words around it, a long caption is what stands beside it
      if (alone && textOf(caption).length > 120) runs.push({ look: 'whole', nodes: [{ ...n, props: { ...n.props, caption: undefined, note: true, after: [{ type: 'p', children: caption }] } }] });
      else runs.push(alone ? { look: 'centre', nodes: [plain] } : { look: 'whole', nodes: [{ ...n, props: { ...n.props, before, after } }] });
      continue;
    }
    // a photo as wide as the page takes the small heading before it, and its text runs on into the words after it
    if (isPhotoRow(n, 'wide')) {
      const before: Node[] = isHeading(words[words.length - 1]) ? words.splice(-1) : [];
      const after: Node[] = [];
      while (isPlain(nodes[i + 1]) && size([n, ...after, nodes[i + 1]]) < LONG) after.push(nodes[++i]);
      flush();
      runs.push({ look: 'whole', nodes: [{ ...n, props: { ...n.props, before, after } }] });
      continue;
    }
    flush();
    if (isVideo(n) && isVideo(nodes[i + 1])) {
      const videos = [n];
      while (isVideo(nodes[i + 1])) videos.push(nodes[++i]);
      runs.push({ look: 'videos', nodes: videos });
      continue;
    }
    const cards = [n];
    while (isBlock(n, 'CoverCard') && isBlock(nodes[i + 1], 'CoverCard')) cards.push(nodes[++i]);
    runs.push(cards.length > 1 ? { look: 'cards', nodes: cards } : { look: 'whole', nodes: [n] });
  }
  // nothing follows: a last heading stays with the words
  if (words.length) runs.push(...runsOfWords(words, long));
  return runs;
}

/** `drawings`: whether this site has any (lib/looks.mjs: drawsGold) */
export function compose(content: Node[], drawings = true): Part[] {
  const nodes = withCalls(withTopics(withCaptions(withRows(withLevels(withVerses(content))))));
  const levels = nodes.filter(isHeading).map(level);
  const top = Math.min(...levels);
  const parts: { heading?: Node; look: SectionLook; nodes: Node[] }[] = [{ look: {}, nodes: [] }];
  for (const n of nodes) {
    const here = parts[parts.length - 1];
    // a photo that a Section puts on one side takes the heading after it to the other
    const photo = !here.heading && onOneSide(here.look) && here.nodes.length === 1 && isPhoto(here.nodes[0]);
    if (isHeading(n) && level(n) === top && !photo) parts.push({ heading: inLines(n), look: {}, nodes: [] });
    // right after a heading it is the look of that part; after some words a new part begins there, and a smaller
    // heading or a line in bold right before it becomes the title
    else if (isBlock(n, 'Section') && here.nodes.length) {
      const last = here.nodes[here.nodes.length - 1];
      parts.push({ heading: isHeading(last) || isLabel(last) ? here.nodes.pop() : undefined, look: n.props || {}, nodes: [] });
    } else if (isBlock(n, 'Section')) here.look = n.props || {};
    else here.nodes.push(withPauses(n));
  }
  return parts
    .filter((p) => p.heading || p.nodes.length)
    .map(({ heading: title, look: chosen, nodes }) => {
      const art = drawings ? chosen.art : 'none';
      const heading = title && art === 'sprig' ? onTwoLines(title) : title;
      // some drawings can stand under the words, with a list beside both; it stays there where the drawing is left out
      const path = chosen.lists === 'path' && UNDER_WORDS.includes(chosen.art || '');
      const beside = (WORDS_BESIDE as Record<string, string>)[art || ''];
      // large words, too, stand beside a drawing that has a side of its own
      const large = chosen.text === 'lead' && !!beside;
      // over the whole width they would lie on some drawings; and the strands of the rope run out to the right, each to a point of its list
      const aside = ONLY_BESIDE.includes(art || '') && (!onOneSide(chosen) || (art === 'rope' && nodes.some((n) => n.type === 'ol')));
      const look = { ...chosen, art, text: (!large && !aside && chosen.text) || beside || (path ? 'left' : undefined) };
      // words on one side leave the other to a drawing, or else to the photos among them, to the list they lead to, or to the
      // card or the photo row that follows them; with none of these, they stand in the middle
      const side = onOneSide(look);
      const drawn = isDrawn(look);
      const photos = side && !drawn && nodes.some(isPhoto);
      const list = side && (!drawn || path) && !photos && look.lists && (heading || !isList(nodes[0])) ? nodes.find(isList) : undefined;
      const dated = look.text === 'timeline' && nodes.some(beginsWithDate);
      const placed = photos ? nodes.map((n) => (isPhoto(n) ? besideWords(n, look.text === 'left') : n)) : dated ? withEvents(nodes) : nodes;
      const styled = (look.lists ? withLists(placed, look.lists, list) : placed).map((n) => (isBlock(n, 'Topics') ? { ...n, props: { style: look.topics, ...n.props } } : n));
      const text = large ? 'lead' : side ? !photos && 'page' : !dated && look.text;
      const runs = runsOf(styled, text && text !== 'columns' ? Infinity : LONG); // one column can be as long as it likes
      // a few lines are not cut into two columns of a line each, and one paragraph makes no timeline: these stay as they are by themselves
      const enough = (run: Run): boolean => (text === 'columns' ? size(run.nodes) >= SHORT : text !== 'timeline' || run.nodes.filter((n) => !isHeading(n)).length > 1);
      const words = (run: Run): Run => (text && /columns|centre/.test(run.look) && enough(run) ? { ...run, look: text as RunLook, nodes: text === 'timeline' ? run.nodes.map(withDate) : run.nodes } : run);
      // beside it stand the words, up to the first piece that needs the whole width; a card or a form that comes first stands with them
      const wide = runs.findIndex((run, i) => isWide(run) && !(i === 0 && (isCard(run) || isBlock(run.nodes[0], 'PortalEmbed'))));
      const row = runs[wide]?.nodes[0];
      const other = !side || drawn || photos || list ? undefined : isCard(runs[wide]) ? 'card' : isPhotoRow(row, 'split') ? 'photo' : undefined;
      if (!list && !other && !(side && drawn)) return { heading, look, runs: runs.map(words) };
      if (other === 'photo') runs[wide] = { look: 'whole', nodes: [{ ...row, props: { ...row.props, mediaRight: look.text === 'left' } }] };
      const end = wide < 0 ? runs.length : wide;
      const column = runs.slice(0, end).map((run) => (run.look === 'centre' && !large ? run : words(run)));
      return { heading, look, beside: list ? withLeadIn(column) : column, with: other, runs: runs.slice(end) };
    });
}

/**
 * A story has the same parts, unless a look was chosen for one. But a short first paragraph leads the others
 * in, larger; a label over a paragraph is a small heading; a picture stands beside its words, and pictures
 * that each have a line of their own beside each other; longer text falls into even stretches; and a few
 * lines are not cut in two, or the last would stand alone over the second column.
 */
export function composeStory(content: Node[], drawings = true): Part[] {
  const isText = (run?: Run): boolean => /columns|centre/.test(run?.look || '');
  return compose(content, drawings).map((part, i) => {
    if (part.look.text) return part;
    const runs: Run[] = [];
    for (let k = 0; k < part.runs.length; k++) {
      if (!isText(part.runs[k])) {
        runs.push(part.runs[k]);
        continue;
      }
      let words = part.runs[k].nodes;
      while (isText(part.runs[k + 1])) words = [...words, ...part.runs[++k].nodes];
      // a line in italics right under a film says what it shows
      if (isVideo(runs[runs.length - 1]?.nodes[0]) && words[0].type === 'p' && pieces(words[0]).every((c) => c.italic)) {
        runs.push({ look: 'whole', nodes: [{ ...words[0], mark: 'film-caption' }] });
        words = words.slice(1);
        if (!words.length) continue;
      }
      words = words.flatMap(apart).map((n, j, all) => {
        if (isLabel(n) && all[j + 1]?.type === 'p') return { type: 'h2', level: (part.heading?.level || 1) + 1, children: n.children.map(({ bold, ...c }: Node) => c) };
        return n.type === 'p' && size([n]) < 300 ? { ...n, mark: 'uncut' } : n;
      });
      const titled = words.splice(titledFrom(words));
      const leads = !i && !part.heading && !runs.length && words[0]?.type === 'p' && size([words[0]]) < LEAD;
      if (leads && besidePicture(words)) words[0] = { ...words[0], mark: 'lead' };
      else if (leads) runs.push({ look: 'lead', nodes: [words.shift()] });
      runs.push(...(besidePicture(words) || stretches(words)));
      if (titled.length) runs.push({ look: 'titled', nodes: titled });
    }
    return { ...part, runs };
  });
}
/** A picture and the words before or after it in one paragraph, as paragraphs of their own */
function apart(n: Node): Node[] {
  const [at, second] = n.type === 'p' ? n.children.flatMap((c: Node, i: number) => (c.type === 'img' ? [i] : [])) : [];
  if (at === undefined || second) return [n];
  const inside = [n.children.slice(0, at), [n.children[at]], n.children.slice(at + 1)];
  return inside.map((children) => ({ ...n, children })).filter((p) => pieces(p).length);
}
/** Where the pictures begin that close a text, two to four of them, each under a line of its own */
function titledFrom(words: Node[]): number {
  const isTitled = (at: number) => words[at]?.type === 'p' && size([words[at]]) < 120 && words[at + 1].type === 'p' && holds(words[at + 1], 'img') && !textOf(words[at + 1]).trim();
  let from = words.length;
  while (isTitled(from - 2)) from -= 2;
  const many = (words.length - from) / 2;
  return many > 1 && many < 5 ? from : words.length;
}
/** The one picture among a few words, on the side where it comes: before them or after */
function besidePicture(words: Node[]): Run[] | undefined {
  const at = words.findIndex((n) => holds(n, 'img'));
  const [before, after] = [words.slice(0, at), words.slice(at + 1)];
  if (at < 0 || !isPhoto(words[at]) || holds(after, 'img') || isHeading(words[at - 1]) || size([...before, ...after]) > BESIDE) return;
  if (words.length === 1) return [{ look: 'centre', nodes: words }];
  const row = besideWords(words[at], before.length > 0);
  return [{ look: 'whole', nodes: [{ ...row, props: { ...row.props, before, after } }] }];
}
function stretches(words: Node[]): Run[] {
  const most = size(words) / Math.ceil(size(words) / STRETCH);
  const runs: Node[][] = [[]];
  for (const n of words) {
    const run = runs[runs.length - 1];
    const last = run[run.length - 1];
    if (last && !isHeading(last) && !holds(last, 'img') && size(run) + size([n]) / 2 > most) runs.push([n]);
    else run.push(n);
  }
  return runs.flatMap((run) => runsOfWords(run, LONG));
}

/**
 * How deep each heading stands under the page's title, for screen readers. Writers choose a heading by its
 * size, and a title is often followed by a small one: its `level` is 2 all the same.
 */
function withLevels(nodes: Node[], above: number[] = []): Node[] {
  return nodes.map((n) => {
    const inside = n.props?.children?.children;
    if (inside) return { ...n, props: { ...n.props, children: { ...n.props.children, children: withLevels(inside, above) } } };
    const written = isHeading(n) ? level(n) : isBlock(n, 'ContactCard') && n.props?.heading ? 3 : 0;
    if (!written) return n;
    while (above[above.length - 1] >= written) above.pop();
    const found = { level: above.push(written) + 1 };
    return isHeading(n) ? { ...n, ...found } : { ...n, props: { ...n.props, ...found } };
  });
}

/** A photo from the text as a small photo row: runsOf() gives it the words around it. `plain` is the photo as it was written */
function besideWords(n: Node, mediaRight: boolean): Node {
  const { url: image, alt, picture } = pieces(n)[0];
  const props = { layout: 'inset', plain: n, image, alt, picture, mediaRight, caption: n.caption };
  return { type: 'mdxJsxFlowElement', name: 'MediaText', children: [{ type: 'text', text: '' }], props };
}

/** Photos that follow each other in the text stand in a row, as in a gallery */
function withRows(nodes: Node[]): Node[] {
  const out: Node[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const photos: Node[] = [];
    while (isPhoto(nodes[i + photos.length])) photos.push(nodes[i + photos.length]);
    if (photos.length < 2) {
      out.push(nodes[i]);
      continue;
    }
    out.push({ type: 'mdxJsxFlowElement', name: 'Gallery', children: [{ type: 'text', text: '' }], props: { children: { type: 'root', children: photos } } });
    i += photos.length - 1;
  }
  return out;
}

/**
 * Lines in italics right after a photo, a gallery or a video say what is seen there and stay with it: they
 * are its `caption`, or its `captions`. A quotation, a translation and a longer note belong to the words.
 */
function withCaptions(nodes: Node[]): Node[] {
  const photosIn = (n: Node): Node[] => {
    if (isVideo(n)) return [n];
    if (isBlock(n, 'Gallery')) return (n.props?.children?.children || []).flatMap(pieces);
    return n.type === 'p' && pieces(n).length === 1 && holds(pieces(n)[0], 'img') ? pieces(n) : [];
  };
  const isCaption = (n: Node, photos: Node[]): boolean => {
    if (n?.type !== 'p' || !pieces(n).length || !pieces(n).every((c) => c.type === 'text' && c.italic)) return false;
    const line = textOf(n).trim();
    const apart = line.length > 200 || /^["'“‘«]/.test(line) || photos.some((photo) => /calligraphy|quotation/i.test(photo.alt || ''));
    return !apart || photos.some((photo) => (photo.alt || '').trim() === line);
  };
  const out: Node[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const photos = photosIn(n);
    const lines: Node[] = [];
    while (lines.length < photos.length && isCaption(nodes[i + 1 + lines.length], photos)) lines.push(nodes[i + 1 + lines.length].children);
    i += lines.length;
    out.push(!lines.length ? n : n.type === 'p' ? { ...n, caption: lines[0] } : { ...n, props: { ...n.props, captions: lines } });
  }
  return out;
}

/** Paragraphs that begin with a date in bold become the events of a timeline, each with the words that follow it */
const beginsWithDate = (n: Node): boolean => n?.type === 'p' && !!n.children?.[0]?.bold && /\d/.test(textOf(n.children[0]));
function withEvents(nodes: Node[]): Node[] {
  const out: Node[] = [];
  let events: { date: Node[]; words: Node[] }[] | undefined;
  for (const n of nodes) {
    if (beginsWithDate(n)) {
      if (!events) out.push({ type: 'mdxJsxFlowElement', name: 'Timeline', children: [{ type: 'text', text: '' }], props: { events: (events = []) } });
      const [date, ...rest] = n.children;
      events.push({ date: [date], words: textOf(rest).trim() ? [{ ...n, children: rest }] : [] });
    } else if (events && isPlain(n)) {
      events[events.length - 1].words.push(n);
    } else {
      out.push(n);
      events = undefined;
    }
  }
  return out;
}

/** On a timeline of paragraphs without such dates, each has the year that it names, or else the day ("the 23rd of January") */
const YEAR = /\b(?:1\d|20)\d\d\b/;
const DAY = new RegExp(`\\b(\\d{1,2}(?:st|nd|rd|th)?)(?:\\sof)?\\s(${MONTH})\\b`);
function withDate(n: Node): Node {
  if (n.type !== 'p') return n;
  const [year] = YEAR.exec(textOf(n)) || [];
  const [, day, month] = (!year && DAY.exec(textOf(n))) || [];
  return { ...n, year, day: day && `${day} ${month}` };
}

/**
 * The look chosen for a section's lists goes to its numbered lists, and to bulleted ones that hold none; not to a list
 * inside those. `beside` is the list that itself stands beside the words
 */
const isList = (n: Node): boolean => n?.type === 'ol' || (n?.type === 'ul' && !holds(n, 'ol'));
function withLists(nodes: Node[], look: string, beside?: Node): Node[] {
  return nodes.map((n) => {
    if (isList(n)) return { ...inColumns(withActions(n), n === beside), look };
    if (isBlock(n, 'Topics')) return { ...n, props: { ...n.props, topics: withLists(n.props.topics, look) } };
    return n.children ? { ...n, children: withLists(n.children, look) } : n;
  });
}

/** Side by side the points are an even grid: `cols` to a row. In a last row that is not full the longest takes the `places` that are left */
function inColumns(list: Node, beside: boolean): Node {
  const n = list.children.length;
  const cols = beside ? 1 : n < 4 ? n : n % 4 === 0 || n % 4 === 3 ? 4 : 3;
  const row: Node[] = list.children.slice(n - (n % cols || cols));
  const longest = row.length < cols && row.reduce((a, b) => (size([b]) > size([a]) ? b : a));
  return { ...list, cols, beside, children: list.children.map((point: Node) => (point === longest ? { ...point, places: cols - row.length + 1 } : point)) };
}

/** In such a list a short point that begins with a link is the thing to do there ("[Click here](…) for the form") */
const withActions = (n: Node): Node =>
  n.type === 'lic' && pieces(n)[0]?.type === 'a' && textOf(n).length < 70 ? { ...n, type: 'action' } : n.children ? { ...n, children: n.children.map(withActions) } : n;

/** A short last line that ends in a colon is the beginning of the list beside it, and larger */
function withLeadIn(runs: Run[]): Run[] {
  const nodes = runs[runs.length - 1]?.nodes || [];
  const last = nodes[nodes.length - 1];
  if (last?.type !== 'p' || !/^.{1,90}:\s*$/.test(textOf(last))) return runs;
  const before: Run[] = nodes.length > 1 ? [{ ...runs[runs.length - 1], nodes: nodes.slice(0, -1) }] : [];
  return [...runs.slice(0, -1), ...before, { look: 'lead', nodes: [last] }];
}

/**
 * Three or more short topics in a row, each a small heading and its text, are set side by side; so are
 * those that all begin with a photo over the heading. Fewer than three are where they stand right under the
 * heading of a part, which a second heading below it would crowd: there the small heading stands beside its
 * text. A topic that runs on into a photo stands by itself.
 */
function withTopics(nodes: Node[]): Node[] {
  const isText = (n: Node): boolean => !/^(img|mdx|html|table)/.test(n?.type || '') && (n?.children || []).every(isText);
  const out: Node[] = [];
  for (let i = 0; i < nodes.length; ) {
    const topics: Node[] = [];
    let next = i;
    const photo = isPhoto(nodes[i]) ? 1 : 0;
    const Tag = nodes[i + photo]?.type;
    while (/^h[34]$/.test(Tag) && nodes[next + photo]?.type === Tag && (!photo || isPhoto(nodes[next]))) {
      const text = next + photo + 1;
      let end = text;
      while (nodes[end] && /^(p|ul|ol)$/.test(nodes[end].type) && isText(nodes[end])) end++;
      const after = nodes[end];
      const apart = !after || isHeading(after) || /^(CoverCard|Section)$/.test(after.name) || (after.name === 'MediaText' && isHeading(firstOf(after))) || (photo && isPhoto(after));
      if (end === text || !apart) break;
      topics.push({ type: 'root', children: nodes.slice(next, end) });
      next = end;
    }
    const above = nodes[i - (isBlock(nodes[i - 1], 'Section') ? 2 : 1)];
    const crowded = isHeading(above) && isHeading(nodes[i]) && level(above) < level(nodes[i]);
    if (topics.length >= 3 || (topics.length && crowded)) {
      const props = topics.length < 3 ? { topics, style: 'list' } : { topics };
      out.push({ type: 'mdxJsxFlowElement', name: 'Topics', children: [{ type: 'text', text: '' }], props });
      i = next;
    } else {
      out.push(nodes[i++]);
    }
  }
  return out;
}
