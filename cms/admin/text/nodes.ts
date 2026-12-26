/**
 * What the text of a page can be made of: paragraphs, headings, lists, quotations, tables, links, pictures and
 * the site's own blocks. There is no HTML and no code. On the page every block is shown in the element the site
 * draws it in (its `dress`, see arrange.ts); blocks without words are shown as the site draws them.
 */
import { Extension, Mark, Node } from '@tiptap/core';
import { Blockquote } from '@tiptap/extension-blockquote';
import { Document } from '@tiptap/extension-document';
import { Image } from '@tiptap/extension-image';
import { Link } from '@tiptap/extension-link';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import { StarterKit } from '@tiptap/starter-kit';
import { isEmpty, isPlaceholder } from '../../shared/ready.mjs';
import { BLOCKS } from '../../shared/schema.mjs';
import { isSafeUrl } from '../../shared/urls.mjs';
import type { Drawn } from './arrange';
import { targetOf } from './drawing';

const editorName = (block: string) => block[0].toLowerCase() + block.slice(1);
const OWN = Object.fromEntries(Object.entries(BLOCKS).map(([name, def]) => [editorName(name), def as any]));
/** What lib/blocks.mjs says about one of the site's own blocks */
export const blockOf = (node: PMNode): any => OWN[node.type.name];
/** What it is called at its cog and over its panel: a photo is one with words beside it too */
export const nameOf = (node: PMNode): string => (/^(mediaText|image)$/.test(node.type.name) ? 'Photo' : blockOf(node)?.label || '');

/** Does a line still say what it was given to begin with, or a block still hold nothing? */
export function isUnfinished(node: PMNode): boolean {
  if (node.isTextblock) return isPlaceholder(node.textContent);
  const { type, attrs } = node;
  const children = { children: attrs.images || attrs.buttons?.filter((b: any) => b.url) };
  return isEmpty(type.name[0].toUpperCase() + type.name.slice(1), { ...attrs, children });
}

/* ------------------------------------------------------------ drawing them */

const SVG = 'http://www.w3.org/2000/svg';
export function draw([tag, attrs, ...inside]: Drawn, within = ''): HTMLElement {
  const space = tag === 'svg' ? SVG : within;
  const el = (space ? document.createElementNS(space, tag) : document.createElement(tag)) as HTMLElement;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...inside.map((child) => (typeof child === 'string' ? child : draw(child, space))));
  return el;
}

const SELECTED = 'ProseMirror-selectednode';
/** On whatever is another than in the version before (PageText.tsx), and for a moment on what someone was sent to */
export const CHANGED = 'data-cms-changed';
/** On what the open drawer is about */
export const CHOSEN = 'data-cms-sel';
export function pointOut(el: Element | null | undefined) {
  el?.setAttribute(CHANGED, '');
  window.setTimeout(() => el?.removeAttribute(CHANGED), 1800);
}
/** Gives an element other attributes; the signs of the editor on it stay */
function dressUp(el: HTMLElement, attrs: Record<string, string>) {
  const selected = el.classList.contains(SELECTED);
  for (const { name } of Array.from(el.attributes)) if (!(name in attrs) && name !== CHANGED && name !== CHOSEN) el.removeAttribute(name);
  for (const [name, value] of Object.entries(attrs)) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  if (selected) el.classList.add(SELECTED);
}
/** Makes one drawing into another and keeps the elements that are in both, so that no photo is loaded again */
function redraw(el: HTMLElement, [, , ...before]: Drawn, [, attrs, ...now]: Drawn) {
  dressUp(el, attrs);
  const old = Array.from(el.childNodes) as HTMLElement[];
  now.forEach((child, i) => {
    if (child === before[i]) return;
    if (typeof child !== 'string' && before[i]?.[0] === child[0]) return redraw(old[i], before[i], child);
    const made = typeof child === 'string' ? document.createTextNode(child) : draw(child, el.namespaceURI === SVG ? SVG : '');
    if (old[i]) old[i].replaceWith(made);
    else el.append(made);
  });
  old.slice(now.length).forEach((node) => node.remove());
}

const PLAIN: Record<string, string> = { paragraph: 'p', heading: 'h2', bulletList: 'ul', orderedList: 'ol', listItem: 'li', blockquote: 'blockquote', table: 'table', tableRow: 'tr', tableCell: 'td', tableHeader: 'th' };
const tagOf = (node: PMNode): string => node.attrs.dress?.tag || (node.attrs.level ? `h${node.attrs.level}` : PLAIN[node.type.name]) || 'div';

/** Where on the page the element of a block, or of a part of the page, stands */
const places = new WeakMap<Element, [node: () => PMNode, at: () => number | undefined]>();
/** The nearest block around an element that passes a test: its place on the page */
export function placeOf(el: Element | null, test: (node: PMNode) => boolean): number | undefined {
  for (; el; el = el.parentElement) {
    const known = places.get(el);
    if (known && test(known[0]())) return known[1]();
  }
}

/** A block with words in it. As long as its element stays the same, only the classes and styles on it change: nothing flickers */
function withWords(node: PMNode, _: unknown, at: () => number | undefined): NodeView {
  const tag = tagOf(node);
  const dom = document.createElement(tag);
  const contentDOM = tag === 'table' ? dom.appendChild(document.createElement('tbody')) : dom;
  const wear = (n: PMNode) => {
    dressUp(dom, n.attrs.dress?.attrs || {});
    dom.classList.toggle('cms-unfinished', isUnfinished(n));
    dom.classList.toggle('cms-label', n.type.name === 'paragraph' && /^h[1-6]$/.test(tag) && !n.attrs.look);
  };
  wear(node);
  places.set(dom, [() => node, at]);
  return {
    dom,
    contentDOM,
    update(next) {
      if (next.type !== node.type || tagOf(next) !== tag) return false;
      node = next;
      wear(node);
      return true;
    },
    // a class that the site's own script adds is no change to the text
    ignoreMutation: (m) => m.type === 'attributes',
  };
}

/** A piece without words, as the site draws it; a block the site draws nothing for has its name instead */
function withoutWords(node: PMNode, _: unknown, at: () => number | undefined): NodeView {
  const look = (n: PMNode): Drawn => n.attrs.drawn || n.attrs.dress?.drawn || ['div', { class: 'cms-outside' }, blockOf(n)?.label || ''];
  const dom = draw(look(node));
  dom.classList.toggle('cms-unfinished', isUnfinished(node));
  places.set(dom, [() => node, at]);
  return {
    dom,
    update(next) {
      if (next.type !== node.type || look(next)[0] !== look(node)[0]) return false;
      if (JSON.stringify(look(next)) !== JSON.stringify(look(node))) redraw(dom, look(node), look(next));
      node = next;
      dom.classList.toggle('cms-unfinished', isUnfinished(node));
      return true;
    },
    ignoreMutation: () => true,
  };
}
const unseen = (): NodeView => ({ dom: Object.assign(document.createElement('span'), { hidden: true }) });

const views = Object.fromEntries([
  ...['frame', ...Object.keys(PLAIN)].map((name) => [name, withWords]),
  ...['still', 'image', 'horizontalRule'].map((name) => [name, withoutWords]),
  ...Object.entries(OWN).map(([name, def]) => [name, def.marker ? unseen : def.nest ? withWords : withoutWords]),
]);

/* ------------------------------------------------------------ the page around them */

/** Kept in the editor: never taken from pasted text, never written into copied text */
const inside = (rest = {}) => ({ default: null, rendered: false, parseHTML: () => null, ...rest });
const EVERY = '(block | container | frame | still | section)+';

/** An element the site puts around some of the blocks. A part of the page is one: `part` says whether it begins
 *  with a heading ("headed") or not ("band"), and `look` is what a Section block before a band's first words says */
const Frame = Node.create({
  name: 'frame',
  content: EVERY,
  selectable: false,
  addAttributes: () => ({ dress: inside({ isRequired: true, default: undefined }), part: inside(), look: inside() }),
  renderHTML: () => ['div', 0],
});

/** What the site adds itself: a list of contents, a drawing, the thread between steps */
const Still = Node.create({
  name: 'still',
  atom: true,
  selectable: false,
  addAttributes: () => ({ drawn: inside({ isRequired: true, default: undefined }) }),
  renderHTML: () => ['span'],
});

/** An element the site puts around some of the words of a line, such as the date that an event begins with; there may be
 *  more of them inside it. `n` keeps two apart that are alike */
const Piece = Mark.create({
  name: 'piece',
  priority: 2000, // around bold words and links, not in them
  excludes: '',
  addAttributes: () => ({ tag: inside({ isRequired: true, default: undefined }), attrs: inside(), n: inside() }),
  renderHTML: ({ mark: { attrs } }) => [attrs.tag, attrs.attrs, 0],
});

/** Where the site breaks no line. It is inside of links and bold words, for they stay in one piece */
const Kept = Mark.create({
  name: 'kept',
  priority: 1,
  inclusive: false,
  addAttributes: () => ({ tag: inside({ isRequired: true, default: undefined }), attrs: inside() }),
  renderHTML: ({ mark: { attrs } }) => [attrs.tag, attrs.attrs, 0],
});

/** The space that a piece of a line begins with. The site does not show it either; it stays in the text, and is not typed on into */
const Gap = Mark.create({ name: 'gap', inclusive: false, renderHTML: () => ['span', { class: 'cms-gap' }, 0] });

function parsed(json: string | null): any {
  try {
    const value = JSON.parse(json || '');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const Dressed = Extension.create({
  name: 'dressed',
  addGlobalAttributes: () => [
    // `guest`: on the page the block stands inside another one, which in the file comes after it ("before") or before it ("after")
    { types: [...Object.keys(PLAIN), 'horizontalRule', ...Object.keys(OWN)], attributes: { dress: inside(), guest: inside() } },
    { types: ['image'], attributes: { dress: inside() } },
    {
      types: ['heading', 'paragraph'], // the look of the section it is the title of
      attributes: {
        look: { default: null, keepOnSplit: false, parseHTML: (el) => parsed(el.getAttribute('data-cms-look')), renderHTML: ({ look }) => (look ? { 'data-cms-look': JSON.stringify(look) } : {}) },
      },
    },
  ],
  addProseMirrorPlugins: () => [new Plugin({ props: { nodeViews: views } })],
});

/* ------------------------------------------------------------ the site's own blocks */

function ownBlock(name: string) {
  const def = OWN[name];
  const settings: string[] = def.fields.filter((f: any) => f.type !== 'richtext').map((f: any) => f.name);
  if (def.images) settings.push('images');
  if (def.buttons) settings.push('buttons', 'oneLine');
  return Node.create({
    name,
    group: def.marker ? undefined : def.nest ? 'container' : 'block',
    content: def.nest ? '(block | frame | still)+' : undefined,
    atom: !def.nest,
    selectable: !def.marker,
    defining: true,
    isolating: true,
    addAttributes: () => Object.fromEntries(settings.map((n) => [n, { default: null, rendered: false }])),
    parseHTML: () => [
      {
        tag: `div[data-cms-block="${name}"]`,
        getAttrs: (el) => {
          const given = parsed(el.getAttribute('data-cms-attrs')) || {};
          return Object.fromEntries(settings.map((n) => [n, given[n] ?? null]));
        },
      },
    ],
    renderHTML({ node }) {
      const given = Object.fromEntries(settings.map((n) => [n, node.attrs[n]]));
      const attrs = { 'data-cms-block': name, 'data-cms-attrs': JSON.stringify(given) };
      return def.nest ? ['div', attrs, 0] : ['div', attrs];
    },
  });
}

/* ------------------------------------------------------------ all of it */

// Frames, stills and pieces stand wherever the site may put them. They have to be made with a dress, so nothing but
// arrange() ever makes one, and in the plain document each block holds what it has always held.
export const extensions = [
  StarterKit.configure({
    document: false,
    bulletList: false,
    orderedList: false,
    listItem: false,
    blockquote: false,
    link: false,
    code: false,
    codeBlock: false,
    strike: false,
    underline: false,
    gapcursor: false,
    trailingNode: false,
    undoRedo: false, // the editor's own steps cover the whole page (cms/admin/DocEditor.tsx)
    heading: { levels: [1, 2, 3, 4, 5, 6] },
  }),
  Document.extend({ content: EVERY }),
  BulletList.extend({ content: 'still* listItem (listItem | still)*' }),
  OrderedList.extend({ content: 'still* listItem (listItem | still)*' }),
  ListItem.extend({ content: 'still* (paragraph | frame) (bulletList | orderedList | still | frame)*' }),
  Blockquote.extend({ content: 'still* (paragraph | frame) (paragraph | still | frame)*' }),
  Link.extend({
    inclusive: false,
    addAttributes: () => ({
      href: { default: null, renderHTML: ({ href }) => ({ href, target: targetOf(href || '') }) },
      title: { default: null },
    }),
  }).configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { rel: 'noopener noreferrer', target: null, class: null },
    isAllowedUri: (url: string) => isSafeUrl(url, 'link'),
  }),
  Image.extend({ addAttributes: () => ({ src: { default: null }, alt: { default: null }, title: { default: null } }), addNodeView: () => null }).configure({ inline: true, allowBase64: false }),
  Table.extend({ addAttributes: () => ({ tableProps: { default: null, rendered: false } }), addNodeView: () => null }).configure({ resizable: false }),
  TableRow,
  TableCell.extend({ content: 'paragraph+' }),
  TableHeader.extend({ content: 'paragraph+' }),
  ...Object.keys(OWN).map(ownBlock),
  Frame,
  Still,
  Piece,
  Kept,
  Gap,
  Dressed,
];
