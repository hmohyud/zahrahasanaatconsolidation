/**
 * The two forms of a page's text in the editor:
 *
 *   the plain document   one block after the other, as in the page's file
 *   the page             the same blocks inside the elements the site draws around them (`frame`), each with
 *                        the site's own markup (`dress`), and with what the site adds itself (`still`).
 *                        Where the site cuts a line in pieces, each is marked with its elements (`piece`)
 *
 * arrange() makes the page from the plain document, flatten() goes back. The site's own components decide how
 * the page looks (drawing.tsx): none of their rules is repeated here. And whatever they do, no word is lost:
 * where flatten() would not give back the document that went in, that block is shown without its dress.
 */
import { Fragment, Mark, Node as PMNode, type Schema } from '@tiptap/pm/model';
import { Selection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { compose } from '../../../lib/compose';
import { editorToStored, storedToEditor } from '../../shared/convert.mjs';
import { drawArticle, MARK, type PageInfo, type Tree } from './drawing';

/** Markup that is shown and not typed in: [tag, attributes, ...what is inside] */
export type Drawn = [tag: string, attrs: Record<string, string>, ...inside: any[]];
/** The element the site draws a block in */
export type Dress = { tag: string; attrs: Record<string, string> };

/** A block and the stretch of the text it takes: a letter, a picture, a line break and a block without words count one each */
type Span = { node: PMNode; from: number; to: number; id: number; up: Span | null; inside: Span[]; bare: boolean };

const LISTS: Record<string, string> = { bulletList: 'ul', orderedList: 'ol' };
const isSection = (node?: PMNode | null) => node?.type.name === 'section';
const isEmptyLine = (node?: PMNode | null) => node?.type.name === 'paragraph' && !node.content.size;
const isElement = (child: Tree | string): child is Tree => typeof child !== 'string';
/** What the page adds to the words of a line */
export const isPiece = (mark: Mark) => /^(piece|kept|gap)$/.test(mark.type.name);
/** Settings without those that are left open */
export const chosen = (attrs: any) => Object.fromEntries(Object.entries(attrs || {}).filter(([, v]) => v !== null && v !== undefined && v !== ''));

/** Thrown when the drawing does not hold a piece of the text where it should */
class Misplaced extends Error {
  constructor(readonly at: number) {
    super(`a piece of the text is not where it should be (${at})`);
  }
}

/* ------------------------------------------------------------ the plain document, as the site reads it */

class Text {
  readonly spans: Span[] = [];
  readonly root: Span;

  /** `aside`: lines the site is not asked about. `bare`: blocks it is given as mere words */
  constructor(doc: PMNode, private aside: { has(i: number): boolean }, private bare = new Set<number>()) {
    this.root = this.span(doc, 0, null);
  }

  private span(node: PMNode, from: number, up: Span | null, bare = false, aside = false): Span {
    const span: Span = { node, from, to: from, id: this.spans.length, up, inside: [], bare };
    this.spans.push(span);
    if (isSection(node) || aside) return span;
    if (node.isTextblock && !bare) span.to += Math.max(1, node.content.size);
    else if (!node.childCount || bare) span.to += 1;
    else {
      node.forEach((child, _, i) => {
        const part = this.span(child, span.to, span, !up && this.bare.has(i), !up && this.aside.has(i));
        span.inside.push(part);
        span.to = part.to;
      });
    }
    return span;
  }

  /** The site's content, with marks that stay on a node when the site moves or copies it. `i` is a block's place in the document */
  content(): any[] {
    return this.root.inside.flatMap((span, i) => {
      if (this.aside.has(i)) return [];
      const node = { ...this.node(span), i };
      const { look } = span.node.attrs;
      // what the title of a section says about it stands in a block of its own after it
      return look ? [node, { type: 'mdxJsxFlowElement', name: 'Section', props: chosen(look), children: [] }] : [node];
    });
  }

  /** Is there nothing in this stretch but spaces and line breaks? The site leaves these out where it cuts a line in pieces */
  isBlank(from: number, to: number): boolean {
    if (from >= to) return true;
    return this.spans.every(({ node, from: start, to: end, inside }) => {
      const [a, b] = [Math.max(from, start), Math.min(to, end)];
      if (a >= b || inside.length) return true;
      return node.isTextblock && node.content.size > 0 && !node.textBetween(a - start, b - start, '', (leaf) => (leaf.type.name === 'hardBreak' ? ' ' : '.')).trim();
    });
  }
  /** Does this element hold all that there is of a block, and maybe more? */
  covers = (el: Tree, span: Span) => this.isBlank(span.from, el.from) && this.isBlank(el.to, span.to);

  private node(span: Span): any {
    const { node, inside } = span;
    const name = node.type.name;
    const cms = { block: String(span.id) };
    if (span.bare) return { type: name === 'heading' ? `h${node.attrs.level}` : 'p', cms, children: [{ type: 'text', text: node.textContent || ' ' }] };
    if (name === 'paragraph') return { type: 'p', children: words(span) };
    if (name === 'heading') return { type: `h${node.attrs.level}`, children: words(span) };
    if (name === 'blockquote') return { type: 'blockquote', children: inside.flatMap(words) };
    if (name === 'horizontalRule') return { type: 'hr', cms, children: [] };
    if (LISTS[name]) {
      const line = (c: Span) => (c.node.isTextblock ? { type: 'lic', children: words(c) } : this.node(c));
      return { type: LISTS[name], children: inside.map((item) => ({ type: 'li', children: item.inside.map(line) })) };
    }
    if (name === 'table') {
      const cell = (td: Span) => ({ type: 'td', children: [{ type: 'p', children: td.inside.flatMap(words) }] });
      return { type: 'table', props: node.attrs.tableProps, children: inside.map((row) => ({ type: 'tr', children: row.inside.map(cell) })) };
    }
    const block: any = editorToStored({ type: 'doc', content: [{ type: name, attrs: node.attrs }] }).children[0];
    if (inside.length) block.props.children = { type: 'root', children: inside.map((c) => this.node(c)) };
    return isSection(node) ? block : { ...block, cms };
  }
}

/** The words, links, pictures and breaks of a line, each with the stretch it takes */
function words({ node, from }: Span): any[] {
  if (!node.content.size) return [{ type: 'text', text: '', cms: { text: `${from},${from + 1}` } }];
  const out: any[] = [];
  let link: any = null;
  node.forEach((child, offset) => {
    const [start, end] = [from + offset, from + offset + child.nodeSize];
    const mark = (name: string) => child.marks.find((m) => m.type.name === name);
    const cms = { text: `${start},${end}` };
    let piece: any = { type: 'break', cms, children: [] };
    if (child.isText) piece = { type: 'text', text: child.text, cms, ...(mark('bold') && { bold: true }), ...(mark('italic') && { italic: true }) };
    if (child.type.name === 'image') piece = { type: 'img', url: child.attrs.src || '', alt: child.attrs.alt || '', caption: child.attrs.title, cms, children: [] };
    const to = mark('link');
    if (to && link?.to.eq(to)) {
      link.node.children.push(piece);
      link.node.cms = { text: `${link.start},${end}` };
      return;
    }
    out.push(to ? { type: 'a', url: to.attrs.href || '', title: to.attrs.title, cms, children: [piece] } : piece);
    link = to ? { to, start, node: out[out.length - 1] } : null;
  });
  return out;
}

/* ------------------------------------------------------------ from the drawing to the page */

const rangeOf = (mark: Tree) => mark.attrs.text.split(',').map(Number);
const holdsText = (child: Tree | string) => isElement(child) && child.to > child.from;
/** Between two elements, or an element where the site would have had words to put */
const isNothing = (child: Tree | string) => (isElement(child) ? child.tag === 'span' && !child.children.length && !Object.keys(child.attrs).length : !child.trim());
const dressOf = ({ tag, attrs }: Tree): Dress => ({ tag, attrs });
export const drawn = (tree: Tree | string): Drawn => (isElement(tree) ? [tree.tag === MARK ? 'span' : tree.tag, tree.tag === MARK ? {} : tree.attrs, ...tree.children.map((c) => (isElement(c) ? drawn(c) : c))] : ['span', {}, tree]);

const textOf = (tree: Tree | string): string => (isElement(tree) ? tree.children.map(textOf).join('') : tree);

/** How much of the text a mark holds: all of its stretch, or less where the site cut a line in two */
function sizeOf(tree: Tree): number {
  if (tree.tag === MARK) {
    const [from, to] = rangeOf(tree);
    if (to - from === 1 || 'whole' in tree.attrs) return to - from;
  }
  return tree.children.reduce((sum, c) => sum + (isElement(c) ? sizeOf(c) : c.length), 0);
}

/** Notes on every element which stretch of the text it holds, and checks that all of it is there, once and in its order */
function measure(tree: Tree, next: number, text: Text): number {
  if (tree.tag === MARK && tree.attrs.text) {
    const [from, to] = rangeOf(tree);
    if (!text.isBlank(next, from)) throw new Misplaced(next);
    tree.from = Math.max(next, from);
    tree.to = tree.from + sizeOf(tree);
    if (tree.to > to) throw new Misplaced(from);
    return tree.to;
  }
  const block = tree.tag === MARK && text.spans[+tree.attrs.block];
  const first = tree.children.findIndex((c) => isElement(c) && holdsMark(c));
  if (block && !block.inside.length) {
    if (block.from < next || !text.isBlank(next, block.from)) throw new Misplaced(Math.min(next, block.from));
    next = block.from + 1;
  }
  tree.children.forEach((child) => isElement(child) && (next = measure(child, next, text)));
  tree.from = block && !block.inside.length ? block.from : first < 0 ? next : (tree.children[first] as Tree).from;
  return (tree.to = next);
}
const holdsMark = (tree: Tree): boolean => tree.tag === MARK || tree.children.some((c) => isElement(c) && holdsMark(c));

/** An element that holds the words of a line and nothing else: in one piece, or in several where the site cut it */
function isLine(el: Tree): boolean {
  const inside = el.children.filter((c) => !isNothing(c));
  return inside.every(holdsText) && (inside.length > 1 || (inside[0] as Tree).tag === MARK);
}

/** Where the site breaks no line in a stretch of the text: at a space that it makes one that does not break, and in the words that it puts an element around */
function onOneLine(tree: Tree, text: string): [from: number, to: number, Dress][] {
  const out: [number, number, Dress][] = [];
  for (const { index } of textOf(tree).matchAll(/\u00a0/g)) if (text[index] === ' ') out.push([index, index + 1, { tag: 'span', attrs: { style: 'white-space: nowrap' } }]);
  let at = 0;
  const read = (child: Tree | string) => {
    if (!isElement(child)) return void (at += child.length);
    const from = at;
    child.children.forEach(read);
    if (child.attrs.class === 'one-word') out.push([from, at, dressOf(child)]);
  };
  tree.children.forEach(read);
  return out;
}

class Arranger {
  /** The block that the next piece without words stands for */
  private pending: Span | null = null;
  /** The blocks before this one have their place on the page */
  private next = 0;
  private parts = 0;
  private top: Span[];

  constructor(
    private schema: Schema,
    private text: Text,
    private aside: Map<number, number>,
    private headed: boolean[],
  ) {
    this.top = text.root.inside;
  }

  page(article: Tree): PMNode {
    const content = this.fill(article.children, null);
    this.unseen(this.top.length, content);
    return this.schema.topNodeType.createChecked(null, content);
  }

  /** What is inside an element, as blocks of the page. `within` is the block that is being drawn, if any; `pieces` are of a line
   *  that stands beside other things, or began in another element: that line has no element of its own */
  private fill(children: Tree['children'], within: Span | null, pieces: Tree[] = []): PMNode[] {
    const out: PMNode[] = [];
    const line = () => {
      if (!pieces.length) return;
      const span = this.spanAt(pieces[0].from, within);
      if (!this.text.isBlank(span.from, pieces[0].from) || !this.text.isBlank(pieces[pieces.length - 1].to, span.to)) throw new Misplaced(span.from);
      this.put(out, span, this.line(span, within, pieces));
      pieces = [];
    };
    for (const tree of children) {
      if (!holdsText(tree)) {
        if (isNothing(tree)) continue;
        line();
        this.still(out, tree, within);
        continue;
      }
      const el = tree as Tree;
      const span = this.spanAt(el.from, within);
      const isMark = el.tag === MARK;
      const all = el.to <= span.to && this.text.covers(el, span);
      const goesOn = pieces.length > 0 && this.spanAt(pieces[0].from, within) === span;
      if (span.node.isTextblock && !span.bare && el.to <= span.to && (isMark || !all)) {
        if (!goesOn) line();
        pieces.push(el);
        continue;
      }
      if (goesOn) {
        this.frame(out, el, within, pieces);
        pieces = [];
        continue;
      }
      line();
      if (isMark) this.block(out, el, within);
      else if (span.node.isTextblock && all && isLine(el)) this.put(out, span, this.line(span, within, [el], el));
      else if (all && this.isOwn(el, span, within)) this.put(out, span, this.make(span, within, dressOf(el), this.fill(insideOf(el), span)));
      else this.frame(out, el, within);
    }
    line();
    return out;
  }

  /** The block that has this part of the text: one of those inside `within`, or one of the page's that is drawn there too */
  private spanAt(at: number, within: Span | null): Span {
    const has = (s: Span) => s.from <= at && at < s.to;
    return within?.inside.find(has) || this.top.find(has)!;
  }

  /** Is an element with all of a block in it the list, the point, the quotation or the table itself? */
  private isOwn(el: Tree, span: Span, within: Span | null): boolean {
    if (within && span.up === within && (LISTS[within.node.type.name] || within.node.type.spec.tableRole)) return true;
    return el.tag === (LISTS[span.node.type.name] || span.node.type.name);
  }

  /** A block of the site's own, a line across the page, or a block shown as mere words */
  private block(out: PMNode[], mark: Tree, within: Span | null) {
    const span = this.text.spans[+mark.attrs.block];
    if (span.bare) return this.put(out, span, this.make(span, within, null, span.node.content));
    if (span.inside.length) {
      for (const child of mark.children.filter(isElement)) {
        const own = holdsText(child) && this.text.covers(child, span);
        if (own) this.put(out, span, this.make(span, within, dressOf(child), this.fill(child.children, span)));
        else out.push(...this.fill([child], within));
      }
      return;
    }
    // its first piece without words stands for the block: words of the page may be drawn between its pictures
    this.pending = span;
    out.push(...this.fill(mark.children, within));
    if (this.pending) this.still(out, null, within);
  }

  private still(out: PMNode[], tree: Tree | string | null, within: Span | null) {
    const span = this.pending;
    this.pending = null;
    if (span) this.put(out, span, this.make(span, within, tree && { drawn: drawn(tree) }));
    else out.push(this.schema.nodes.still.create({ drawn: drawn(tree!) }));
  }

  private frame(out: PMNode[], el: Tree, within: Span | null, pieces?: Tree[]) {
    const { frame, section } = this.schema.nodes;
    if (within || !(el.attrs.class || '').split(' ').includes('part')) return void out.push(frame.create({ dress: dressOf(el) }, this.fill(el.children, within, pieces)));
    const headed = this.headed[this.parts++];
    const first = this.top.indexOf(this.spanAt(el.from, null));
    let at = first;
    while (this.aside.get(at - 1) === first) at -= 1;
    // a Section block right before the words of a part without a heading is the part's look
    const before = this.top[at - 1]?.node;
    const look = !headed && before?.type === section ? chosen(before.attrs) : null;
    this.unseen(look ? at - 1 : at, out);
    this.next = Math.max(this.next, at);
    out.push(frame.create({ dress: dressOf(el), part: headed ? 'headed' : 'band', look }, this.fill(el.children, null)));
  }

  /** A line of words, with its pictures as the site draws them. Without an element of its own it has one that takes no part in the layout */
  private line(span: Span, within: Span | null, pieces: Tree[], own?: Tree): PMNode {
    const { node, from: start } = span;
    const { piece: pieceMark, kept, gap } = this.schema.marks;
    const around: [from: number, to: number, mark: Mark][] = [];
    const pictures = new Map<number, Drawn>();
    const text = node.textBetween(0, node.content.size, '', '.');
    const read = (tree: Tree | string) => {
      if (!isElement(tree)) return;
      if (tree.tag !== MARK) {
        const [from, to] = [tree.from - start, tree.to - start];
        if (tree !== own && to > from) around.push([from, to, pieceMark.create({ ...dressOf(tree), n: around.length })]);
        // a space of the text that the site leaves out there
        if (from && text[from] === ' ' && !textOf(tree).startsWith(' ')) around.push([from, from + 1, gap.create()]);
      } else if (sizeOf(tree) === 1 || 'whole' in tree.attrs) {
        const picture = tree.children.find(isElement);
        if (picture) pictures.set(rangeOf(tree)[0], drawn(picture));
        return;
      } else {
        const inside = tree.children.filter((c) => isElement(c) && c.tag === MARK);
        const at = tree.from - start;
        if (!inside.length) for (const [from, to, dress] of onOneLine(tree, text.slice(at))) around.push([at + from, at + to, kept.create(dress)]);
        return inside.forEach(read);
      }
      tree.children.forEach(read);
    };
    pieces.forEach(read);
    // the photo of a photo row is the only one in its line
    const whole = pieces.some((piece) => 'whole' in piece.attrs);
    const words: PMNode[] = [];
    node.forEach((child, from) => {
      const to = from + child.nodeSize;
      const ends = [from, to, ...around.flat().filter((at): at is number => typeof at === 'number' && at > from && at < to)].sort((a, b) => a - b);
      ends.slice(1).forEach((end, i) => {
        if (end === ends[i]) return;
        const marks = around.filter(([a, b]) => a <= ends[i] && end <= b).reduce((set, [, , mark]) => mark.addToSet(set), child.marks);
        if (child.isText) words.push(child.cut(ends[i] - from, end - from).mark(marks));
        else words.push(child.type.create('dress' in child.attrs ? { ...child.attrs, dress: { drawn: pictures.get(start + (whole ? 0 : from)) || null } } : null, null, marks));
      });
    });
    return this.make(span, within, own ? dressOf(own) : { tag: 'cms-line', attrs: {} }, words);
  }

  private make(span: Span, within: Span | null, dress: Dress | { drawn: Drawn } | null, content?: PMNode[] | Fragment): PMNode {
    // a block of the page that the site draws inside another one, such as the words beside a small photo
    const guest = within && span.up !== within ? (span.from < within.from ? 'before' : 'after') : null;
    return span.node.type.createChecked({ ...span.node.attrs, dress, guest }, content);
  }

  /** Puts a block on the page, together with the empty lines that belong right before or after it */
  private put(out: PMNode[], span: Span, made: PMNode) {
    if (this.pending) throw new Misplaced(this.pending.from);
    const i = this.top.indexOf(span);
    if (i < 0) return void out.push(made);
    const empty = (j: number) => this.top[j].node.type.create({ ...this.top[j].node.attrs, guest: made.attrs.guest });
    let [first, last] = [i, i];
    while (this.aside.get(first - 1) === i) first -= 1;
    while (this.aside.get(last + 1) === i) last += 1;
    this.unseen(first, out);
    for (let j = first; j <= last; j++) out.push(j === i ? made : empty(j));
    this.next = Math.max(this.next, last + 1);
  }

  /** A Section block that is no part's look stays in the text where it is, unseen */
  private unseen(until: number, out: PMNode[]) {
    for (; this.next < until; this.next++) if (isSection(this.top[this.next].node)) out.push(this.top[this.next].node);
  }
}

/** The rows of a table stand in a head and a body: the editor has them all in one */
const insideOf = (el: Tree) => (el.tag === 'table' ? el.children.flatMap((c) => (isElement(c) && /^t(head|body)$/.test(c.tag) ? c.children : [c])) : el.children);

/** Empty lines next to words. The site is not asked about them, so the page keeps its shape until something is typed there */
function emptyLines(doc: PMNode): Map<number, number> {
  const out = new Map<number, number>();
  const wordsAt = (i: number, step: number) => {
    while (isEmptyLine(doc.maybeChild(i))) i += step;
    return /^(paragraph|bulletList|orderedList|blockquote)$/.test(doc.maybeChild(i)?.type.name || '') ? i : -1;
  };
  doc.forEach((node, _, i) => {
    if (!isEmptyLine(node)) return;
    const [before, after] = [wordsAt(i - 1, -1), wordsAt(i + 1, 1)];
    if (before >= 0 || after >= 0) out.set(i, before >= 0 ? before : after);
  });
  return out;
}

export type Page = { doc: PMNode; article: Dress };

export function arrange(plain: PMNode, info: PageInfo): Page {
  const aside = emptyLines(plain);
  const bare = new Set<number>();
  for (;;) {
    const text = new Text(plain, aside, bare);
    let wrong: number;
    try {
      const content = text.content();
      const article = drawArticle(info, content);
      measure(article, 0, text);
      if (!text.isBlank(article.to, text.root.to)) throw new Misplaced(article.to);
      const headed = compose(content).map((part) => !!part.heading);
      const doc = new Arranger(plain.type.schema, text, aside, headed).page(article);
      const back = flatten(doc).doc;
      if (back.eq(plain)) return { doc, article: dressOf(article) };
      wrong = Array.from({ length: plain.childCount }, (_, i) => i).find((i) => !back.maybeChild(i)?.eq(plain.child(i))) ?? -1;
    } catch (e) {
      wrong = e instanceof Misplaced ? text.root.inside.findIndex((s) => s.from <= e.at && e.at < s.to) : -1;
      if (!(e instanceof Misplaced)) console.error(e);
    }
    if (wrong < 0 || bare.has(wrong)) return undressed(plain);
    bare.add(wrong);
  }
}

/** One band with everything in it, should the site not be able to draw the page */
function undressed(plain: PMNode): Page {
  const { frame } = plain.type.schema.nodes;
  const band = (name: string) => ({ dress: { tag: 'div', attrs: { class: name } } });
  const content = frame.create({ ...band('part part--ivory'), part: 'band' }, frame.create(band('prose prose--page'), plain.content));
  return { doc: plain.type.create(null, content), article: { tag: 'article', attrs: { class: 'page-content' } } };
}

/* ------------------------------------------------------------ from the page back to the plain document */

/** Where a block of the page is in the plain document. `size`: how much is the same in both, all of a line and nothing of a list */
type Spot = { page: number; plain: number; size: number };
type Item = { node: PMNode; at: number; inside?: Item[] };
export type Flat = { doc: PMNode; spots: Spot[] };
const known = new WeakMap<PMNode, Flat>();

function itemsIn(parent: PMNode, start: number): Item[] {
  const out: Item[] = [];
  parent.forEach((node, offset) => {
    const at = start + offset;
    const { nodes } = node.type.schema;
    if (node.type === nodes.still) return;
    if (node.type === nodes.frame) {
      if (node.attrs.look) out.push({ node: nodes.section.create(node.attrs.look), at });
      out.push(...itemsIn(node, at + 1));
    } else if (node.isTextblock || !node.childCount) out.push({ node, at });
    else {
      const inside = itemsIn(node, at + 1);
      const by = (guest: string | null) => inside.filter((item) => (item.node.attrs.guest ?? null) === guest);
      out.push(...by('before'), { node, at, inside: by(null) }, ...by('after'));
    }
  });
  return out;
}

/** The words of a line on the page, as they are in the plain document */
export function undress(words: Fragment): Fragment {
  if (!words.content.some((child) => 'dress' in child.attrs || child.marks.some(isPiece))) return words;
  return Fragment.from(
    words.content.map((child) => {
      const marks = child.marks.filter((mark) => !isPiece(mark));
      return 'dress' in child.attrs ? child.type.create({ ...child.attrs, dress: null }, null, marks) : child.mark(marks);
    }),
  );
}
const plainNode = (node: PMNode, content: Fragment | PMNode[] = undress(node.content)): PMNode => node.type.create({ ...node.attrs, ...('dress' in node.attrs && { dress: null, guest: null }) }, content);
/** What is pasted, without what it claims to look like: a stranger's page could hide words from the one who pastes them that way */
export const plainly = (pasted: Fragment): Fragment => Fragment.from(pasted.content.map((node) => (node.isText ? node : plainNode(node, plainly(node.content)).mark(node.marks))));

export function flatten(page: PMNode): Flat {
  let flat = known.get(page);
  if (flat) return flat;
  const spots: Spot[] = [];
  const place = (items: Item[], at: number): PMNode[] =>
    items.map(({ node, at: page, inside }) => {
      const spot: Spot = { page, plain: at, size: 0 };
      spots.push(spot);
      const made = inside ? plainNode(node, place(inside, at + 1)) : plainNode(node);
      if (!inside && !isSection(node)) spot.size = made.nodeSize;
      at += made.nodeSize;
      return made;
    });
  const content = place(itemsIn(page, 0), 0);
  flat = { doc: page.type.create(null, content.length ? content : page.type.schema.nodes.paragraph.create()), spots };
  known.set(page, flat);
  return flat;
}

/** A place in one form of the text, in the other form */
const across = (spots: Spot[], pos: number, from: 'page' | 'plain', to: 'page' | 'plain'): number => {
  const spot =
    spots.find((s) => s[from] < pos && pos < s[from] + s.size) || // in a line
    spots.find((s) => s[from] === pos) || // right before a block
    [...spots].reverse().find((s) => s[from] + s.size <= pos); // after one
  return spot ? spot[to] + Math.min(pos - spot[from], spot.size) : 0;
};
export const toPlain = ({ spots }: Flat, pos: number) => across(spots, pos, 'page', 'plain');
export const toPage = ({ spots }: Flat, pos: number) => across(spots, pos, 'plain', 'page');

/** The same selection in another document; `place` says where each of its ends is there */
export function moved(selection: Selection, doc: PMNode, place: (pos: number) => number): Selection {
  const json = selection.toJSON();
  for (const end of ['anchor', 'head']) if (end in json) json[end] = place(json[end]);
  try {
    return Selection.fromJSON(doc, json);
  } catch {
    return Selection.near(doc.resolve(Math.min(json.head ?? json.anchor ?? 0, doc.content.size)));
  }
}

/* ------------------------------------------------------------ files */

/** Which blocks are the titles of parts */
export const titlesIn = (doc: PMNode) => new Set(compose(new Text(doc, emptyLines(doc)).content()).map((part) => part.heading?.i));

/**
 * A Section block right after the title of its part is kept by that title, as its `look`: so a line can be added
 * after the title, and the look goes wherever the title goes. A line that is no title any more gives it back.
 */
export function settle<T extends Transform>(tr: T): T {
  const { doc } = tr;
  const { section } = doc.type.schema.nodes;
  const titles = titlesIn(doc);
  // from the end, so that the places before stay as they are
  let at = doc.content.size;
  let after: PMNode[] = [];
  for (let i = doc.childCount - 1; i >= 0; i--) {
    const node = doc.child(i);
    at -= node.nodeSize;
    if (isSection(node)) {
      after.unshift(node);
      continue;
    }
    const behind = at + node.nodeSize;
    if (titles.has(i) && after.length) tr.delete(behind, behind + after.length).setNodeAttribute(at, 'look', chosen(after[after.length - 1].attrs));
    else if (node.attrs.look && !titles.has(i)) tr.insert(behind, section.create(node.attrs.look)).setNodeAttribute(at, 'look', null);
    after = [];
  }
  return tr;
}

export const fromFile = (root: any, schema: Schema): PMNode => settle(new Transform(PMNode.fromJSON(schema, storedToEditor(root)))).doc;

export function toFile(plain: PMNode): any {
  const { content } = plain.toJSON() as { content: any[] };
  return editorToStored({ type: 'doc', content: content.flatMap((node) => (node.attrs?.look ? [node, { type: 'section', attrs: node.attrs.look }] : [node])) });
}
