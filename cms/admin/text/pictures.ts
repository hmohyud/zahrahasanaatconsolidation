/**
 * The picture of a choice: the thing itself, drawn by the site with that choice, to be shown small (Tiles.tsx).
 * So a new look in lib/looks.mjs has its picture without anyone making one.
 */
import type { Node as PMNode } from '@tiptap/pm/model';
import type { SiteSettings } from '../../../components/Layout';
import { siteClasses } from '../../../lib/looks.mjs';
import { isPlaceholder, READY, sectionOf, type Ready } from '../../shared/ready.mjs';
import { chosen, drawn, toFile, type Drawn } from './arrange';
import type { Block } from './blocks';
import { drawArticle, drawHeader, drawLinks, type PageInfo, type Tree } from './drawing';
import { levelOf, type Section } from './sections';

/** `show`: the piece of it that the choice is about, which fills the picture's height or its width, or is seen `whole`. A `drawing`
 *  is as large as its box allows, in the middle of it, and so is the `mark` over a heading. `looks`: the classes of the whole site's looks */
export type Picture = { drawn: Drawn; show?: [selector: string, fills: 'height' | 'width' | 'whole' | 'drawing' | 'mark']; looks?: string };

const HEADING: Picture['show'] = ['.part--headed > :first-child', 'mark'];
const PHOTO: Picture['show'] = ['.media-row-media', 'whole'];
const SHOW: Record<string, Picture['show']> = { heading: HEADING, headings: HEADING, drawing: ['.opening-art', 'drawing'], frame: PHOTO, ratio: PHOTO, zoom: PHOTO, button: ['.btn-row a', 'whole'] };

const isTree = (child: Tree | string): child is Tree => typeof child !== 'string';
const isPart = (child: Tree | string): child is Tree => isTree(child) && /^part /.test(child.attrs.class || '');
/** One of the page's parts, by itself */
const only = (article: Tree, index: number): Drawn => ['article', article.attrs, drawn(article.children.filter(isPart)[index])];

const LINE = { type: 'p', children: [{ type: 'text', text: '…' }] };
const heading = (level: number) => ({ type: `h${level}`, children: [{ type: 'text', text: '…' }] });
const lookNode = (props: any) => ({ type: 'mdxJsxFlowElement', name: 'Section', props: chosen(props), children: [] });

/** The gold and the ground are seen best with a few words on them, or else with one block, the mark over a heading by itself;
 *  how words and topics are set is seen on the section's own */
function sample(name: string, blocks: PMNode[]): PMNode[] {
  if (name === 'heading') return [];
  if (name !== 'background' && name !== 'art') return blocks.slice(0, 9);
  const words = blocks.find((node) => node.type.name === 'paragraph' && node.content.size);
  return words ? [words.cut(0, Math.min(260, words.content.size))] : blocks.slice(0, 1);
}

/** A section with one of its looks changed. The others of the page are there in a word each, since the site lets grounds and medallions take turns */
export function sectionPicture(info: PageInfo, plain: PMNode, sections: Section[], section: Section, name: string, value?: string): Picture {
  const all: PMNode[] = [];
  plain.slice(section.from, section.to).content.forEach((node) => void (node.type.name === 'section' || all.push(node)));
  const shown = section.headed ? [all[0], ...sample(name, all.slice(1))] : sample(name, all);
  const look = { ...section.look, [name]: value };
  const top = levelOf(plain, sections);
  const own = (blocks: PMNode[]) => (blocks.length ? toFile(plain.type.create(null, blocks)).children : []);
  const nodes = sections.flatMap((s) => {
    if (s.index !== section.index) return [...(s.headed ? [heading(top)] : []), lookNode({}), LINE];
    if (!s.headed) return [lookNode(look), ...own(shown)];
    const title = all[0].type.create({ ...all[0].attrs, look: null }, all[0].content);
    // (some words, or else the look of a section below it that has no heading would be taken for its own)
    return [...own([title]), lookNode(look), ...(shown.length > 1 ? own(shown.slice(1)) : [LINE])];
  });
  return { drawn: only(drawArticle(info, nodes), section.index), show: SHOW[name] };
}

/** Blocks in a section without a heading */
const inBand = (info: PageInfo, ground: string, blocks: any[]) => only(drawArticle(info, [LINE, lookNode({ background: ground }), ...blocks]), 1);

/** A block with one of its settings changed, on the ground of its section */
export function blockPicture(info: PageInfo, { node }: Block, ground: string, name: string, kind: string, value?: string): Picture {
  const block = node.type.create({ ...node.attrs, [name]: value ?? null }, node.content);
  const [own] = toFile(node.type.schema.topNodeType.create(null, block)).children;
  return { drawn: inBand(info, ground, [own]), show: SHOW[kind] || ['.part > :first-child', 'width'] };
}

const LINE_TO_WRITE = { type: 'p', children: [{ type: 'text', text: 'Write here.' }] };
/** A few sentences in place of the words that are to be written, and some words in each cell of a table */
const SENTENCES = 'Write here what people should know about it. A few plain sentences are enough: what is done, for whom, and why it matters to them.';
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
  if (name === 'header') return { drawn: ['div', {}, drawn(drawHeader(page)), ...(value === 'joined' ? [['div', { class: 'page-main' }, only(drawArticle(page, opening), 0)] as Drawn] : [])] };
  if (name === 'drawing') return { drawn: only(drawArticle(page, opening), 0), show: SHOW.drawing };
  const nodes = name === 'ending' ? [LINE] : [LINE, { type: 'h2', children: [{ type: 'text', text: title }] }, LINE];
  return { drawn: only(drawArticle(page, nodes), nodes.length > 1 ? 1 : 0), show: SHOW[name] };
}
