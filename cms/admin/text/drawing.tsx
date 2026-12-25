/**
 * How the site draws the text of a page: its own components do it (components/ContentView.tsx), with a mark
 * around every piece of the text, and their markup is read back as a tree. By the marks, arrange.ts knows
 * where on the page each word stands. Nothing here runs a script or loads anything.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Article, Header, PageLinks } from '../../../components/ContentView';
import type { SiteSettings } from '../../../components/Layout';
import { Marking } from '../../../components/RichText';
import { TextLink } from '../../../components/blocks/links';
import type { Tile } from '../../../lib/content';
import { asset } from '../../../lib/url';

/** `from` and `to`: the stretch of the text drawn inside it (arrange.ts counts it) */
export type Tree = { tag: string; attrs: Record<string, string>; children: (Tree | string)[]; from: number; to: number };
/** `file`: the name of its file; `tiles`: a photo or a motif for each page that a link may lead to */
/** `written`: the page with every address as it was typed, for the boxes of the panels. In `doc` those that are wrong are left out */
export type PageInfo = { kind: 'page' | 'story'; doc: any; written?: any; file?: string; site: SiteSettings; tiles?: Record<string, Tile> };

/** A node that carries `cms` is drawn inside an element of this name, with `cms` as its attributes:
 *  `text` is a stretch of the text, "from,to"; `block` is the number of a block */
export const MARK = 'cms-mark';

const stretch = (words: any[]) => `${words[0].cms.text.split(',')[0]},${words[words.length - 1].cms.text.split(',')[1]}`;
const mark = (node: any, drawn: React.ReactNode) => {
  // photos from the text that the site sets beside the words as a photo row, or side by side as a gallery
  const { plain, children } = node.props || {};
  const photos = node.cms ? [] : ((plain ? [plain] : node.name === 'Gallery' && children?.children) || []).filter((p: any) => p.children[0]?.cms);
  const cms = photos.length ? { photos: photos.map((p: any) => stretch(p.children)).join(' '), caption: plain?.caption && stretch(plain.caption) } : node.cms;
  return cms ? React.createElement(MARK, cms, drawn) : drawn;
};

const NAMES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" };
const decoded = (text: string) => text.replace(/&(amp|lt|gt|quot|#x27);/g, (_, name) => NAMES[name]);
const PIECE = /<[/]([\w-]+)>|<([\w-]+)((?: [^\s=>]+="[^"]*")*)([/]?)>|([^<]+)/g;
const ATTRIBUTE = / ([^\s=>]+)="([^"]*)"/g;

const element = (tag: string, attrs: Tree['attrs'] = {}, children: Tree['children'] = []): Tree => ({ tag, attrs, children, from: 0, to: 0 });

/** Reads the markup React writes, which closes every element and quotes every attribute */
export function readMarkup(html: string): Tree {
  const root = element('');
  const open = [root];
  for (const [, end, tag, attrs, closed, text] of html.matchAll(PIECE)) {
    const around = open[open.length - 1];
    if (text) around.children.push(decoded(text));
    else if (end) open.pop();
    else {
      const el = element(tag, Object.fromEntries(Array.from(attrs.matchAll(ATTRIBUTE), ([, name, value]) => [name, decoded(value)])));
      around.children.push(el);
      if (!closed) open.push(el);
    }
  }
  return root;
}

/** The elements of a kind that no mark is around yet */
const all = (tree: Tree, tag: string): Tree[] =>
  tree.children.flatMap((child) => (typeof child === 'string' || child.tag === MARK ? [] : child.tag === tag ? [child] : all(child, tag)));

/** What is different while a page is edited: nothing is folded away, and other sites' pages are not loaded */
function prepare(tree: Tree): void {
  tree.children = tree.children.flatMap((child): (Tree | string)[] => {
    if (typeof child === 'string') return [child];
    prepare(child);
    if (child.tag === 'details') child.attrs.open = '';
    if (child.attrs.class === 'portal-wait') return [];
    if (child.tag === 'iframe' && child.attrs['data-moves'] === 'form') return [element('div', { class: 'cms-form', ...(child.attrs.style && { style: child.attrs.style }) })];
    if (child.tag === 'iframe') return [element('span', { class: 'cms-outside' }, [child.attrs.title || child.attrs.src || ''])];
    if (child.tag !== MARK || !child.attrs.photos) return [child];
    const texts = child.attrs.photos.split(' ');
    all(child, 'img').forEach((photo, i) => texts[i] && Object.assign(photo, element(MARK, { text: texts[i], whole: '' }, [{ ...photo }])));
    const [caption] = all(child, 'figcaption');
    if (caption && child.attrs.caption) caption.children = [element(MARK, { text: child.attrs.caption }, caption.children)];
    return child.children;
  });
}

/** In place of a photo that is still to be chosen */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><path fill="#d9ccb0" d="M0 0h1200v800H0z"/><g fill="#f7efe1"><circle cx="760" cy="290" r="54"/><path d="m340 560 180-230 130 160 70-80 140 150z"/></g></svg>')}`;
const pictures = (n: number) => ({ type: 'root', children: Array.from({ length: n }, () => ({ type: 'p', children: [{ type: 'img', url: PICTURE, alt: '' }] })) });
/** What the site is given for a block that is still without its photo, its pictures, its video or its details */
const STAND_INS: Record<string, (props: any) => any> = {
  MediaText: ({ image }) => !image && { image: PICTURE },
  Gallery: ({ children }) => !children?.children?.length && { children: pictures(3) },
  Carousel: ({ children }) => !children?.children?.length && { children: pictures(4) },
  ButtonRow: ({ children }) => !children?.children?.length && { children: { type: 'root', children: [{ type: 'p', children: [{ type: 'a', url: '#', children: [{ type: 'text', text: 'Button' }] }] }] } },
  Embed: ({ url }) => !url && { url: 'https://www.youtube.com/embed/00000000000' },
  VideoFile: ({ src }) => !src && { src: 'assets/video.mp4' },
  PortalEmbed: ({ url }) => !url && { url: 'https://apply.zahrahasanaat.org' },
  ContactCard: ({ email, phone, address }) => !(email || phone || address) && { email: 'name@example.org', phone: '000 000 000' },
};

/** What the site's build notes about a photo, by its address: its size, and whether it is only black lines. The site lays photos out by it.
 *  The sizes of those on the website are known here from the start, the others and `ink` once they have loaded */
export const photoSizes = new Map<string, { w: number; h: number; ink?: boolean }>([[PICTURE, { w: 1200, h: 800, ink: false }]]);
const noteOn = (src: unknown) => {
  const size = typeof src === 'string' && photoSizes.get(asset(src)!);
  return size ? { ...size, copies: [[src, size.w]] } : undefined;
};
/** Settings of the site or of a page with these notes beside their photos, as lib/content.ts puts them there */
export function withNotes(node: any): any {
  if (Array.isArray(node)) return node.map(withNotes);
  if (!node || typeof node !== 'object') return node;
  const [picture, heroPicture] = [noteOn(node.image || node.src), noteOn(node.heroImage)];
  return { ...Object.fromEntries(Object.entries(node).map(([k, v]) => [k, k === 'body' ? v : withNotes(v)])), ...(picture && { picture }), ...(heroPicture && { heroPicture }) };
}
/** The site's content with what only its build, or the person who writes, can add */
function completed(node: any): any {
  if (Array.isArray(node)) return node.map(completed);
  if (!node || typeof node !== 'object') return node;
  const standIn = STAND_INS[node.name]?.(node.props || {});
  if (standIn) return completed({ ...node, props: { ...node.props, ...standIn } });
  const picture = noteOn(node.type === 'img' ? node.url : node.image);
  return { ...Object.fromEntries(Object.entries(node).map(([k, v]) => [k, completed(v)])), ...(picture && { picture }) };
}

/** Whatever the site can draw, inside an element without a name */
export function drawAll(what: React.ReactElement): Tree {
  const root = readMarkup(renderToStaticMarkup(what));
  prepare(root);
  return root;
}
const drawn = (what: React.ReactElement) => drawAll(what).children[0] as Tree;
/** Where the site opens a link: it draws an arrow after one that leads to another site */
export const targetOf = (url: string): string | undefined => drawn(<TextLink url={url} />).attrs.target;
/** The article as the site draws it, around these nodes of the site's content */
export function drawArticle({ kind, doc, site }: PageInfo, nodes: any[]): Tree {
  const article = <Article kind={kind} doc={{ ...doc, body: { type: 'root', children: completed(nodes) } }} site={site} />;
  return drawn(<Marking.Provider value={mark}>{article}</Marking.Provider>);
}
export const drawHeader = ({ kind, doc, site }: PageInfo): Tree => drawn(<Header kind={kind} doc={withNotes(doc)} site={site} />);
/** The links that close the page, if this were the only group of them. They may be none */
export const drawLinks = ({ doc, file, site, tiles = {} }: PageInfo, group: any): Tree | undefined => drawn(<PageLinks doc={{ ...doc, related: [group] }} file={file} site={site} tiles={withNotes(tiles)} />);
