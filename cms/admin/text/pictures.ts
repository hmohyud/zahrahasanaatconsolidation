/**
 * The picture of a choice: the thing itself, drawn by the site with that choice, to be shown small (Tiles.tsx).
 * So a new look in lib/looks.mjs has its picture without anyone making one.
 */
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import type { SiteSettings } from '../../../components/Layout';
import { textOf } from '../../../lib/compose';
import { CARDS, LISTS, siteClasses, TEXTS, TOPICS } from '../../../lib/looks.mjs';
import { isPlaceholder, READY, sectionOf, type Ready } from '../../shared/ready.mjs';
import { chosen, drawn, toFile, type Drawn } from './arrange';
import type { Block } from './blocks';
import { drawArticle, drawHeader, drawLinks, type PageInfo, type Tree } from './drawing';
import { levelOf, type Section } from './sections';

/** `show`: the piece of it that the choice is about, which fills the picture's height or its width, there from its `top` on, or is seen `whole`. A `drawing`
 *  is as large as its box allows, in the middle of it, and so is the `mark` over a heading. Of a `gold` ground only the gold is seen.
 *  `looks`: the classes of the whole site's looks. `whole`: all of what it stands for, if it is
 *  a sample. `differs`: what tells one of a row from another, where that is not how it looks */
export type Picture = { drawn: Drawn; show?: [selector: string, fills: 'height' | 'width' | 'top' | 'whole' | 'drawing' | 'mark' | 'gold' | 'letter']; looks?: string; whole?: Drawn; differs?: string };

const HEADING: Picture['show'] = ['.part--headed > :first-child', 'mark'];
const PHOTO: Picture['show'] = ['.media-row-media', 'whole'];
const SHOW: Record<string, Picture['show']> = { heading: HEADING, headings: HEADING, drawing: ['.opening-art', 'drawing'], initial: ['.prose--first > p:first-child', 'letter'], frame: PHOTO, ratio: PHOTO, zoom: PHOTO, button: ['.btn-row a', 'whole'], background: ['.part p', 'width'], topics: ['.topics', 'top'], lists: ['.part :is(ol, ul:not(:has(ol)))', 'top'], art: ['.part', 'gold'], header: ['.page-hero', 'gold'] };
/** What is seen of a ground, a drawing in it and the mark over a heading: their classes */
const CLASSES: Record<string, RegExp> = { background: /^part--(?!headed|left|right)/, art: /^(art--|part--(left|right))/, heading: /^(medal|ruled)/ };

const isTree = (child: Tree | string): child is Tree => typeof child !== 'string';
const isPart = (child: Tree | string): child is Tree => isTree(child) && /^part /.test(child.attrs.class || '');
/** One of the page's parts, by itself */
const only = (article: Tree, index: number): Drawn => ['article', article.attrs, drawn(article.children.filter(isPart)[index])];

const classesOf = ([, , part]: any): string[] => (part[1].class || '').split(' ');

const LINE = { type: 'p', children: [{ type: 'text', text: '…' }] };
const SENTENCES = 'Write here what people should know about it. A few plain sentences are enough: what is done, for whom, and why it matters to them.';
const WORDS = { type: 'p', children: [{ type: 'text', text: SENTENCES }] };
const heading = (level: number) => ({ type: `h${level}`, children: [{ type: 'text', text: '…' }] });
const lookNode = (props: any) => ({ type: 'mdxJsxFlowElement', name: 'Section', props: chosen(props), children: [] });

/** The first few topics and points with a few words each: enough to see how they are set. Of topics only the lists, if it is about
 *  those, or else `most` texts under each */
function brief(blocks: PMNode[], isOfLists: boolean, most = 1): PMNode[] {
  const isList = (node: PMNode) => /List$/.test(node.type.name);
  const short = (node: PMNode, letters = 60): PMNode => {
    if (node.isTextblock) return node.cut(0, Math.min(node.type.name === 'heading' ? 20 : letters, node.content.size));
    if (!isList(node)) return node;
    const points: PMNode[] = [];
    node.forEach((point) => {
      const parts: PMNode[] = [];
      point.forEach((part, _, i) => void ((!i || isList(part)) && parts.push(short(part, 24))));
      points.push(point.copy(Fragment.from(parts)));
    });
    // (one with points of its own is among them: the look is for those)
    const deep = points.find((point) => point.childCount > 1);
    return node.copy(Fragment.from(deep ? points.filter((point) => point === points[0] || point === deep) : points.slice(0, 4)));
  };
  let [topics, texts] = [0, 0];
  return blocks.flatMap((node) => {
    if (node.type.name === 'heading') [topics, texts] = [topics + 1, 0];
    else if (isOfLists && node.isTextblock) return [];
    else if (node.isTextblock || isList(node)) texts += 1;
    return topics > 4 || texts > most ? [] : [short(node)];
  });
}

/** A section of the page with this look and these blocks. The others are there in a word each, since the site lets grounds and medallions take turns */
function drawnWith(info: PageInfo, plain: PMNode, sections: Section[], section: Section, look: any, blocks: PMNode[]): Drawn {
  const own = (shown: PMNode[]) => (shown.length ? toFile(plain.type.create(null, shown)).children : []);
  const nodes = sections.flatMap((s) => {
    if (s.index !== section.index) return [...(s.headed ? [heading(levelOf(plain, sections))] : []), lookNode({}), LINE];
    const title = s.headed ? [blocks[0].type.create({ ...blocks[0].attrs, look: null }, blocks[0].content)] : [];
    const rest = own(blocks.slice(title.length));
    // (some words, or else the look of a section below it that has no heading would be taken for its own)
    return [...own(title), lookNode(look), ...(rest.length ? rest : [WORDS])];
  });
  return only(drawArticle(info, nodes), section.index);
}

/** How the first of its words are set: in columns, in the middle and so on */
const settingOf = (made: Drawn): string | undefined => /prose--(?!first)\w+/.exec(JSON.stringify(made))?.[0];
const SETS: Record<string, { value: string }[]> = { text: TEXTS, topics: TOPICS, lists: LISTS };
/** What has been drawn of a state of the text to see which choices come out the same */
const compared = new WeakMap<PMNode, Map<string, Drawn>>();

/** A section with one of its looks changed */
export function sectionPicture(info: PageInfo, plain: PMNode, sections: Section[], section: Section, name: string, value?: string): Picture {
  // (large words beside the heading: there is none)
  if (name === 'text' && value === 'beside' && !section.headed) value = 'lead';
  const all: PMNode[] = [];
  plain.slice(section.from, section.to).content.forEach((node) => void (node.type.name === 'section' || all.push(node)));
  const [title, rest] = section.headed ? [all.slice(0, 1), all.slice(1)] : [[], all];
  const make = (blocks: PMNode[], one?: string) => drawnWith(info, plain, sections, section, { ...section.look, [name]: one }, [...title, ...blocks]);
  if (SETS[name]) {
    const known = compared.get(plain) || new Map<string, Drawn>();
    compared.set(plain, known);
    const all = (one?: string): Drawn => {
      const key = JSON.stringify([section.index, section.look, info.doc.look, name, one]);
      if (!known.has(key)) known.set(key, make(rest, one));
      return known.get(key)!;
    };
    // what the site takes by itself goes by how long the words are, so it is shown as the choice that comes out the same
    const same = value || SETS[name].find((one) => JSON.stringify(all(one.value)) === JSON.stringify(all()))?.value;
    // (the ends of short paragraphs show on which side their lines begin; but fewer words than there are can be set in another way)
    const some = name === 'text' ? rest.slice(0, 7).map((node) => (node.type.name === 'paragraph' ? node.cut(0, Math.min(200, node.content.size)) : node)) : brief(rest, name === 'lists');
    const sample = same && make(some, same);
    return { drawn: sample && (name !== 'text' || settingOf(sample) === settingOf(all(same))) ? sample : all(same), show: SHOW[name], whole: all(value) };
  }
  if (!CLASSES[name]) return { drawn: make(rest.slice(0, 9), value), show: SHOW[name] };
  // the ground is seen best with a few words on it, the gold in it and the mark over a heading by themselves
  const made = make([], value);
  const differs = classesOf(made).filter((one) => CLASSES[name].test(one));
  return { drawn: made, show: SHOW[name], differs: [...differs, name === 'background' && section.look.image].join(' ') };
}

/** Blocks in a section without a heading */
const inBand = (info: PageInfo, ground: string, blocks: any[]) => only(drawArticle(info, [LINE, lookNode({ background: ground }), ...blocks]), 1);

/** A block with one of its settings changed, on the ground of its section */
export function blockPicture(info: PageInfo, { node }: Block, ground: string, name: string, kind: string, value?: string): Picture {
  const make = (one = value, content = node.content) => {
    const block = node.type.create({ ...node.attrs, [name]: one ?? null }, content);
    return inBand(info, ground, toFile(node.type.schema.topNodeType.create(null, block)).children);
  };
  const show = SHOW[kind] || (['.part > :first-child', 'width'] as Picture['show']);
  if (kind !== 'card') return { drawn: make(), show };
  // (a card, like a topic, is known by a few of its points)
  const same = value || CARDS.find((one) => JSON.stringify(make(one.value)) === JSON.stringify(make(undefined)))?.value;
  const blocks: PMNode[] = [];
  node.forEach((child) => void blocks.push(child));
  return { drawn: same ? make(same, Fragment.from(brief(blocks, false, 2))) : make(), show, whole: make() };
}

const LINE_TO_WRITE = { type: 'p', children: [{ type: 'text', text: 'Write here.' }] };
/** A few sentences in place of the words that are to be written, and some words in each cell of a table */
const written = (node: any): any => {
  const [first] = node.children || [];
  const words = node.type === 'p' && (first.text === '' ? 'Some words' : isPlaceholder(first.text || '') && first.text.endsWith('.') && SENTENCES);
  if (words) return { ...node, children: [{ type: 'text', text: words }] };
  return { ...node, ...(node.children && { children: node.children.map(written) }), ...(node.props?.children && { props: { ...node.props, children: written(node.props.children) } }) };
};

/** One of the ready-made pieces, as a section of the page */
export function readySection(info: PageInfo, ready: Ready): Picture {
  return { drawn: only(drawArticle(info, [LINE, ...sectionOf(ready).map(written)]), 1) };
}
/** The same in the text of a section */
export function readyBlock(info: PageInfo, { blocks }: Ready): Picture {
  const isSmall = blocks.some(({ type, name }) => type === 'hr' || name === 'ButtonRow');
  return { drawn: inBand(info, 'ivory', blocks.map(written)), show: ['.part > :first-child', isSmall ? 'height' : 'width'] };
}

/** A band that is cut in two */
export function herePicture(info: PageInfo): Picture {
  const words = written(LINE_TO_WRITE);
  const article = drawArticle(info, [LINE, lookNode({ background: 'ivory' }), words, lookNode({ background: 'sand' }), words]);
  return { drawn: ['article', article.attrs, ...article.children.filter(isPart).slice(1).map(drawn)] };
}

/** The links that close a page, in one of their looks */
export function linksPicture(info: PageInfo, group: any): Picture {
  const links = drawLinks(info, group);
  return { drawn: links ? drawn(links) : ['div', {}] };
}

/** A page of a site with these looks: its top, its opening words and a button */
export function sitePicture(site: SiteSettings, name: string): Picture {
  const page: PageInfo = { kind: 'page', site, doc: { title: site.siteTitle, look: { header: 'colonnade' } } };
  const words = [written(LINE_TO_WRITE), ...READY.find((ready) => ready.name === 'buttons')!.blocks.map(written)];
  return { drawn: ['div', {}, drawn(drawHeader(page)), drawn(drawArticle(page, words))], show: name === 'titles' ? ['h1', 'width'] : undefined, looks: siteClasses(chosen(site.look)) };
}

/** The top of the page, its opening words or a story's last ones, or its first heading, with one of the page's own looks changed */
export function pagePicture(info: PageInfo, name: string, value?: string, title = '…'): Picture {
  const page = { ...info, doc: { ...info.doc, look: chosen({ ...info.doc.look, [name]: value }) } };
  const [first] = info.doc.body?.children || [];
  const opening = [...(first?.name === 'Section' ? [first] : []), LINE];
  if (name === 'photo') return { drawn: drawn(drawHeader(page)) };
  // (some are one with the page's opening, and stand on its ground)
  if (name === 'header' && value === 'joined') return { drawn: ['div', {}, drawn(drawHeader(page)), ['div', { class: 'page-main' }, only(drawArticle(page, opening), 0)] as Drawn] };
  if (name === 'header') return { drawn: drawn(drawHeader(page)), show: SHOW.header };
  if (name === 'drawing') return { drawn: only(drawArticle(page, opening), 0), show: SHOW[name] };
  // (the page's own first words, on their ground as a phone shows them)
  if (name === 'initial') {
    const first = info.doc.body?.children.find(({ type }: any) => type === 'p');
    const words = { type: 'p', children: [{ type: 'text', text: first ? textOf(first).slice(0, 150) : SENTENCES }] };
    return { drawn: only(drawArticle({ ...page, doc: { ...page.doc, look: { ...page.doc.look, drawing: 'none' } } }, [words]), 0), show: SHOW[name] };
  }
  const nodes = name === 'ending' ? [LINE] : [LINE, { type: 'h2', children: [{ type: 'text', text: title }] }, LINE];
  return { drawn: only(drawArticle(page, nodes), nodes.length > 1 ? 1 : 0), show: SHOW[name] };
}
